import { zeigeTeil } from './beutezug.js';
import './karte-popup.js';
import { showHoflaeden, hoefeDerRoute, einkaufAn } from './hoflaeden.js';
import { setupEinkaufFrage } from './einkauf-frage.js';
import { setupEinkaufstour } from './einkaufstour.js';
import { setupGenuss } from './genuss.js';
import { setupUeberraschung } from './ueberraschung.js';
import { setupKinder } from './kinder.js';
import { setupReise } from './reise.js';
import { setupMarktsuche } from './marktsuche.js';
import { setupSpezial } from './spezial.js';
import { loadAuto, saveAuto, normalizeAuto, fillLiters, fullRangeKm, istElektro, AKKU_GRENZEN, DEFAULT_AKKU } from './auto.js';
import { setLadenAn, ladenAn } from './laden.js';
import { holeStoppInfos, ladePrices, ladeplanHtml } from './ladeplan.js';
import { ANHAENGER, mitAnhaenger } from './gespann-core.js';
import { hauptadresse } from './adresse.js';
import { buildShareUrl, parseShareParams, shareText } from './share.js';
import { setTrip, setupLive, liveActive, resumeLive, losfahren, unlockAudio, RESUME_KEY } from './live.js';
import { FORM_KEY, FORM_EVENT, formularGueltig } from './update-core.js';
import { detectRefuel, buildEntry, addEntry, startReference } from './getankt.js';
import { setupErsparnis } from './ersparnis.js';
import { attachLocation } from './standort.js';
import { flagge, penceText, inGb } from './gb-core.js';
import { gbPreiseFuer } from './gb-sprit.js';
import { holeStandort, standortFehlerText } from './geo-hilfe.js';
import { showTraffic } from './verkehr.js';
import { ankunftUhr } from './live-core.js';
import { showWetter, ladeWetter, gefahrenDerRouten, gewaehlteAbfahrt, setzeAbfahrt, tagUhr } from './wetter.js';
import { zeitbedarf, spaetesteAbfahrt } from './zeitplan-core.js';
import { istBerufsfahrer } from './live-pause.js';
import { sichererGrund } from './strassen-core.js';
import { datenschutzBereit } from './datenschutz-zustimmung.js';
import { setupLoeschen } from './loeschen.js';
import { setupSprache } from './sprache.js';
import { setupStrecken, renderMerken } from './strecken.js';
import { bewerteRouten, waehle, unterschied, sichererVorschlag, stuetzpunkt, ART_TEXT, RICHTPREIS } from './routenwahl-core.js';

const $ = (sel) => document.querySelector(sel);
const form = $('#plan');
const statusEl = $('#status');
const FUEL_NAMES = { diesel: 'Diesel', e10: 'Super E10', e5: 'Super E5', elektro: 'Elektro' };

const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const literPrice = (n) => `${n.toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} €/l`;
// Preis wie an der Zapfsäule: 1,65⁹
const pumpPrice = (n) => {
  const t = n.toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  return `${t.slice(0, -1)}<sup>${t.slice(-1)}</sup>`;
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const LIST_KEY = 'tankplaner-einkaufsliste';

let map;
let layer;
let einkaufData;
let lastStart;
// Ziel mit fester Lage (z. B. von einer Hof-Seite), solange der Zieltext nicht geändert wird.
let lastEnd = null;
let lastTrip;
let fromSharedLink = false;
let planning = false;
// Ausweichroute: Stellen (Stau, Sperrung), die umfahren werden. Gilt nur für dieselbe Fahrt.
let detour = { trip: '', avoid: [] };
// Routenwahl: alle Routen der letzten Planung und die gerade gewählte.
let wahl = null; // { start, end, varianten, bewertet, index, avoid, tripKey, auto, fill, data, rangeKm }
const WAHL_KEY = 'tankplaner-routenwahl';

setupLoeschen();
setupSprache();
restoreAuto();
updateAutoInfo();
setupTabs();
setupInstall();
setupUeberraschung();
setupKinder();
setupReise();
setupGenuss();
setupMarktsuche();
setupSpezial();
setupEinkaufstour();
setupEinkaufFrage();
setupLive();
setupErsparnis();
loadEinkauf();
// Restreichweite erhöht, nachdem eine Fahrt geplant ist? Dann wurde wohl getankt: gleich neu planen.
form.elements.rangeKm.addEventListener('change', () => {
  if (!planning && refuelFromForm(false)) form.requestSubmit();
});
// Reichweite von außen (z. B. Sprachbefehl „Reichweite 600“). Während der Live-Fahrt kümmert sich live.js.
window.addEventListener('tankplaner:reichweite', (e) => {
  if (liveActive()) return;
  const km = e.detail?.voll ? fullRangeKm(normalizeAuto(readAuto())) : Number(e.detail?.km);
  if (!Number.isFinite(km) || km < 0) return;
  form.elements.rangeKm.value = String(Math.round(km));
  updateAutoInfo();
  if (!planning && refuelFromForm(false)) form.requestSubmit();
});
// Verbrauch von außen (Sprachbefehl „Verbrauch 5,7“ oder Knopf in der Live-Fahrt): in Mein Auto speichern.
// Steht schon eine Route da, neu planen, damit Tankplan, Füllmenge und Kosten stimmen. Während der Live-Fahrt rechnet live.js.
window.addEventListener('tankplaner:verbrauch', (e) => {
  const l = Number(e.detail?.l);
  const elektro = form.elements.fuel.value === 'elektro';
  const [min, max] = elektro ? AKKU_GRENZEN.kwh100 : [2, 30];
  if (!Number.isFinite(l) || l < min || l > max) return;
  form.elements[elektro ? 'kwh100' : 'consumption'].value = String(l);
  storeAuto();
  updateAutoInfo();
  if (!liveActive() && !planning && !$('#result').hidden && form.elements.start.value && form.elements.end.value) form.requestSubmit();
});
// Kraftstoff und Größe angetippt (fahrzeug.js): in Mein Auto übernehmen, das Übrige (Name, Anhänger) bleibt.
window.addEventListener('tankplaner:fahrzeug', (e) => {
  for (const [k, v] of Object.entries(e.detail)) form.elements[k].value = String(v);
  form.elements.fuel.dispatchEvent(new Event('change', { bubbles: true })); // speichert und richtet die Anzeige ein
  const ampel = $('#ampel-fuel');
  if (e.detail.fuel !== 'elektro' && ampel.value !== e.detail.fuel) { ampel.value = e.detail.fuel; ampel.dispatchEvent(new Event('change')); }
  const alarm = $('#alarm-form')?.elements.fuel;
  if (alarm && e.detail.fuel !== 'elektro') alarm.value = e.detail.fuel;
  if (!liveActive() && !planning && !$('#result').hidden && form.elements.start.value && form.elements.end.value) form.requestSubmit();
});
form.addEventListener('input', updateAutoInfo);
form.addEventListener('input', renderMerken);
form.addEventListener('change', (e) => {
  if (e.target.closest('#auto')) storeAuto();
  // Elektro gewählt: Ladesäulen auch bei Höfen, Märkten und Ausflügen zeigen, bei anderem Kraftstoff wieder aus.
  if (e.target.name === 'fuel' && ladenAn() !== (e.target.value === 'elektro')) setLadenAn(e.target.value === 'elektro');
  updateAutoInfo();
});
$('#swap').addEventListener('click', () => {
  const { start, end } = form.elements;
  [start.value, end.value] = [end.value, start.value];
  renderMerken();
});
$('#locate').addEventListener('click', useMyLocation);
form.elements.start.addEventListener('input', () => { lastStart = null; });
form.elements.end.addEventListener('input', () => { lastEnd = null; });
setupStrecken(() => {
  const von = form.elements.start.value.trim();
  const nach = form.elements.end.value.trim();
  return {
    von, nach,
    vonGps: !!lastStart?.fromGps && lastStart.label === form.elements.start.value,
    nachCoord: lastEnd && !lastEnd.fromGps && lastEnd.label === form.elements.end.value ? lastEnd.coord : undefined,
  };
});
// Gemerkte Strecke (Liste, Startseite oder Sprachbefehl): eintragen und mit frischen Preisen planen, mit `los` gleich losfahren.
window.addEventListener('tankplaner:strecke', async (e) => {
  const { strecke: s, los } = e.detail;
  if (planning || liveActive() || $('#locate').disabled) return;
  if (los) unlockAudio(); // muss noch im Antippen passieren (iPhone)
  showTab('route');
  const { start, end } = form.elements;
  start.value = s.hier ? '' : s.von;
  end.value = s.nach;
  form.elements.ankunft.value = e.detail.ankunft || '';
  lastStart = s.vonCoord ? { label: s.von, country: '', coord: s.vonCoord } : null;
  lastEnd = s.nachCoord ? { label: s.nach, country: '', coord: s.nachCoord } : null;
  fromSharedLink = false;
  $('#shared-hint').hidden = true;
  renderMerken();
  statusEl.scrollIntoView({ block: 'center' });
  if (s.hier && !(await useMyLocation())) return;
  // Während der Standort kam, etwas anderes eingetippt? Dann nicht dazwischenfunken.
  if (end.value !== s.nach || planning) return;
  form.requestSubmit(form.querySelector(los ? '[data-losfahren]' : '.nur-planen'));
});
$('#stations-mehr').addEventListener('click', () => { $('#stations').classList.add('alle'); $('#stations-mehr').hidden = true; });
$('#share-btn').addEventListener('click', shareTrip);
$('#share-copy').addEventListener('click', copyTripLink);
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// Falsche Zahl in einem zugeklappten Bereich: aufklappen, sonst passiert beim Antippen scheinbar nichts.
form.addEventListener('invalid', (e) => {
  for (let d = e.target.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
}, true);
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  // Ton muss schon beim Antippen freigeschaltet werden (iPhone), also vor der Standortabfrage.
  const los = e.submitter?.hasAttribute('data-losfahren') ?? false;
  if (los) unlockAudio();
  // Kein Start eingetragen: ab dem aktuellen Standort.
  if (!form.elements.start.value.trim() && !(await startAmStandort())) return;
  const data = Object.fromEntries(new FormData(form));
  // Eine geteilte Fahrt soll das eigene gespeicherte Auto nicht überschreiben (z. B. anderer Kraftstoff im Link).
  const auto = fromSharedLink ? normalizeAuto(readAuto()) : storeAuto();
  fromSharedLink = false;
  const rangeKm = data.rangeKm === '' ? null : Number(data.rangeKm);
  const fill = fillLiters(auto, rangeKm);
  // „Losfahren“: nach der Suche startet die Live-Fahrt von selbst. Geteilte Fahrten und automatisches Neuplanen
  // haben keinen Knopf (submitter) und planen nur.
  const buttons = form.querySelectorAll('button[type=submit]');
  buttons.forEach((b) => { b.disabled = true; });
  planning = true;
  // Getankt? (Restreichweite für dieselbe Fahrt deutlich erhöht.) Wird hier gemerkt und gleich ausgewertet.
  const refuel = refuelFromForm(true);
  if (refuel) lastStart = lastTrip.start;
  try {
    const ankunft = leseAnkunft();
    setStatus('Suche Start und Ziel …');
    const [start, end] = await Promise.all([
      lastStart && lastStart.label === data.start ? lastStart : findPlace(data.start),
      lastEnd && lastEnd.label === data.end ? lastEnd : findPlace(data.end),
    ]);

    setStatus('Berechne Routen …');
    const tripKey = `${start.label}|${end.label}`;
    const avoid = detour.trip === tripKey ? detour.avoid : [];
    const antwort = mitAnhaenger(await api('/api/route', { start: start.coord, end: end.coord, varianten: true, ...(avoid.length ? { avoid } : {}) }), auto);
    const varianten = antwort.varianten?.length ? antwort.varianten : [antwort];
    // Feste Ankunftszeit: Wetter für die ungefähre Abfahrt prüfen, genau gerechnet wird in zeigeZeitplan.
    if (ankunft) setzeAbfahrt(spaetesteAbfahrt(ankunft, zeitbedarf({ fahrMin: Math.min(...varianten.map((v) => v.durationMin)), beruf: istBerufsfahrer() }).gesamt));
    else if (wahl?.ankunft) setzeAbfahrt(0);
    setStatus('Prüfe das Wetter auf den Routen …');
    const mitWetter = await bewerteMitWetter(varianten, auto);
    const index = waehle(mitWetter.bewertet, ladeVorliebe())?.index ?? 0;
    wahl = { start, end, varianten, ...mitWetter, index, ankunft, avoid, tripKey, auto, fill, data, rangeKm, refuel };
    await planeRoute(index);
    // Steht eine Straßenwarnung über dem Ergebnis, soll sie mit zu sehen sein.
    $(['#zeitplan', '#strassen-hinweis', '#summary'].find((x) => !$(x).hidden)).scrollIntoView({ behavior: 'smooth', block: 'start' });
    // Mit fester Ankunftszeit startet die Navigation nicht schon Stunden vorher.
    if (los && !(ankunft && gewaehlteAbfahrt() - Date.now() > 15 * 60000)) {
      await losfahren(() => setStatus('Suche Hofläden für deinen Einkauf, dann geht es los …'));
      setStatus('');
    }
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
    planning = false;
  }
});

// Prüft, ob die eingetragene Restreichweite nach Tanken aussieht (gleiche Fahrt, mindestens 40 km mehr).
// Mit `record` wird der Tankvorgang gespeichert (Vergleich: Tankstellen am Startort gegen den geplanten Stopp).
function refuelFromForm(record) {
  if (!lastTrip || lastTrip.prices.elektro || form.elements.fuel.value === 'elektro') return null;
  const { start, end, rangeKm } = form.elements;
  if (start.value !== lastTrip.inputs.start || end.value !== lastTrip.inputs.end || rangeKm.value === '') return null;
  const beforeKm = lastTrip.rangeKm === '' || lastTrip.rangeKm == null ? null : Number(lastTrip.rangeKm);
  const det = detectRefuel({ beforeKm, afterKm: Number(rangeKm.value), remainingKm: lastTrip.route.distanceKm });
  if (!det || !record) return det;
  const p = lastTrip.prices;
  const station = p.plan?.stops?.[0]?.station
    || [...(p.stations || []), ...(p.nlStations || []), ...(p.gbStations || [])].filter((x) => x.reachable !== false).sort((a, b) => a.total - b.total)[0]
    || null;
  const entry = addEntry(buildEntry({
    beforeKm, afterKm: Number(rangeKm.value), auto: normalizeAuto(readAuto()), station, assumed: true,
    ref: startReference(p), trip: `${lastTrip.start.label} → ${lastTrip.end.label}`,
  }));
  window.dispatchEvent(new CustomEvent('tankplaner:getankt', { detail: entry }));
  return { ...det, entry };
}

// Routen bewerten, Straßenverhältnisse inklusive. `wetter`: Abruf je Route, den die Wetterkarte weiterverwendet.
async function bewerteMitWetter(varianten, auto) {
  const wetter = varianten.map((v) => ladeWetter(v));
  const wetterDaten = [];
  wetter.forEach((p, i) => p.then((d) => { wetterDaten[i] = d; }));
  const gefahren = await gefahrenDerRouten(varianten, wetter);
  return { wetter, wetterDaten, gefahren, bewertet: bewerteRouten(varianten, { ...wahlWerte(auto), gefahr: gefahren?.map((g) => g.wert) ?? null }) };
}

// „Wann willst du da sein?“ als ms oder null. Vergangenes wird geleert, damit es beim nächsten Mal nicht stört.
function leseAnkunft() {
  const feld = form.elements.ankunft;
  if (!feld.value) return null;
  const ms = Date.parse(feld.value);
  if (!(ms > Date.now())) {
    feld.value = '';
    throw new Error('Die Ankunftszeit ist schon vorbei. Ich habe sie gelöscht, bitte trag sie neu ein oder plane ohne.');
  }
  if (ms > Date.now() + 9 * 86400000) throw new Error('Die Ankunftszeit darf höchstens 9 Tage in der Zukunft liegen, weiter reicht die Wettervorhersage nicht.');
  return ms;
}

const uhrzeit = (ms) => new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

// Ankunft im Überblick: mit Stau und, wenn eine spätere Abfahrt gewählt ist, ab dieser.
function zeigeAnkunft() {
  const chip = $('#chip-ankunft');
  if (!chip || !wahl) return;
  const ab = gewaehlteAbfahrt();
  const fahrMin = wahl.varianten[wahl.index].durationMin;
  chip.textContent = wahl.ankunft && ab ? `Ankunft bis ${uhrzeit(wahl.ankunft)}`
    : ab ? `Abfahrt ${tagUhr(ab)}, Ankunft ca. ${ankunftUhr(fahrMin, new Date(ab))}`
      : `Ankunft ca. ${wahl.ankunft ? uhrzeit(wahl.da) : ankunftUhr(fahrMin + wahl.stau)}`;
}

// Feste Ankunftszeit: rückwärts rechnen und oben zeigen, wann es spätestens losgeht. Läuft bei Stau und Wetter neu.
function zeigeZeitplan() {
  const el = $('#zeitplan');
  const w = wahl;
  el.hidden = !w.ankunft;
  if (!w.ankunft) { zeigeAnkunft(); return; }
  const route = w.varianten[w.index];
  const p = w.prices;
  const stopps = p.elektro || p.getankt || p.reachesDestination === true ? 0 : p.plan?.stops?.length || 0;
  const rechne = (stauMin) => zeitbedarf({
    fahrMin: route.durationMin, distanceKm: route.distanceKm, stauMin, tankStopps: stopps, ladeMin: p.ladeplan?.minuten || 0,
    einkauf: einkaufAn(), beruf: istBerufsfahrer(), warnungen: w.wetterDaten[w.index]?.warnungen,
  });
  let bedarf = rechne(0);
  // Der heutige Stau sagt nur etwas, wenn es bald losgeht.
  const bald = spaetesteAbfahrt(w.ankunft, bedarf.gesamt) - Date.now() < 60 * 60000;
  if (bald && w.stau) bedarf = rechne(w.stau);
  const ab = spaetesteAbfahrt(w.ankunft, bedarf.gesamt);
  const jetzt = Date.now();
  setzeAbfahrt(ab);
  const da = jetzt + bedarf.ohnePuffer * 60000;
  w.da = da;
  const zuSpaet = Math.ceil((da - w.ankunft) / 60000);
  const schnellste = Math.min(...w.varianten.map((v) => v.durationMin));
  const ziel = `um ${uhrzeit(w.ankunft)} Uhr in ${esc(w.end.label)}`;
  const [titel, text] = ab > jetzt
    ? [`Fahr spätestens ${tagUhr(ab)} los`, `Dann bist du voraussichtlich ${ziel}.`]
    : zuSpaet <= 0 ? ['Fahr am besten sofort los', `Dann schaffst du es voraussichtlich noch ${ziel}, aber fast ohne Puffer.`]
      : [`Du kommst etwa ${formatDuration(zuSpaet)} zu spät`, `Auch wenn du jetzt losfährst, bist du erst gegen ${uhrzeit(da)} Uhr da. Sag am besten kurz Bescheid, statt dich zu beeilen.`];
  el.classList.toggle('spaet', ab <= jetzt);
  el.innerHTML = `<h2><span class="h-icon" aria-hidden="true">⏰</span> ${titel}</h2>
    <p>${text}</p>
    ${ab <= jetzt && route.durationMin - schnellste >= 5 ? `<p class="meta">Die schnellste Route spart ${formatDuration(route.durationMin - schnellste)}. Du findest sie unter „Deine Route wählen“.</p>` : ''}
    <ul class="zeitplan-teile">${bedarf.teile.map((t) => `<li><span>${t.name}</span><span>${formatDuration(t.min)}</span></li>`).join('')}</ul>
    ${inGb(w.start.coord) !== inGb(w.end.coord) ? '<p class="meta">Alle Zeiten gelten in der Uhrzeit deines Handys, in Großbritannien ist es eine Stunde früher. Check-in und Wartezeit an Fähre oder Tunnel sind nicht eingerechnet, plane dafür Zeit ein.</p>' : ''}
    ${ab > jetzt && !bald ? '<p class="meta">Stau ist noch nicht eingerechnet, den kennt die App erst kurz vorher. Plane etwa eine Stunde vor der Abfahrt noch einmal.</p>' : ''}
    ${ab - jetzt > 15 * 60000 ? '<p class="meta">Die Navigation startest du weiter unten mit „Live-Fahrt starten“, wenn es so weit ist.</p>' : ''}`;
  zeigeAnkunft();
  if (w.angesagt !== titel) {
    w.angesagt = titel;
    window.dispatchEvent(new CustomEvent('tankplaner:zeitplan', { detail: `${titel}.` }));
  }
}

// Warum wegen des Wetters eine andere Route empfohlen ist: „+12 min, dafür Gefahr auf etwa 20 statt 90 km“
function wetterTausch(neu, alt) {
  const d = wahl.varianten[neu].durationMin - wahl.varianten[alt].durationMin;
  const zeit = Math.abs(d) < 1 ? 'etwa gleich schnell' : `${d > 0 ? '+' : '−'}${formatDuration(Math.abs(d))}`;
  return `${zeit}, ${d >= 1 ? 'dafür ' : ''}${sichererGrund(wahl.gefahren[neu].km, wahl.gefahren[alt].km)}`;
}

function zeigeWetter(route) {
  const w = wahl;
  const an = w.bewertet.find((r) => r.index === w.index);
  const neu = sichererVorschlag(w.bewertet, w.index);
  showWetter({
    route, map, daten: w.wetter[w.index],
    grund: an?.statt != null ? `Diese Route ist wegen des Wetters empfohlen: ${wetterTausch(an.index, an.statt)}.` : '',
    sicherer: neu && { text: `Auf der empfohlenen Route ist weniger Gefahr gemeldet: ${wetterTausch(neu.index, w.index)}.`, nehmen: () => routeWaehlen(neu.index) },
    festeAnkunft: Boolean(w.ankunft),
    // Andere Abfahrt: Routen neu bewerten. Wer der Empfehlung (oder „günstigste“, „schnellste“) folgt,
    // bekommt die dann passende Route. Eine andere, selbst gewählte bleibt.
    onAbfahrt: async () => {
      // Wer die Abfahrt selbst wählt, plant nicht mehr nach der Ankunftszeit.
      w.ankunft = null;
      form.elements.ankunft.value = '';
      const folgt = waehle(w.bewertet, ladeVorliebe())?.index === w.index;
      const mitWetter = await bewerteMitWetter(w.varianten, w.auto);
      if (wahl !== w) return;
      Object.assign(w, mitWetter);
      const index = folgt ? waehle(w.bewertet, ladeVorliebe())?.index ?? w.index : w.index;
      if (index !== w.index) {
        planeRoute(index).catch((err) => setStatus(err.message, true));
        return;
      }
      renderRoutenwahl(w.prices);
      zeigeZeitplan();
      zeigeWetter(w.varianten[w.index]);
    },
  });
}

// Preise, Tankplan, Hofläden und Live-Fahrt für eine der Routen berechnen.
async function planeRoute(index) {
  const { start, end, varianten, avoid, tripKey, auto, fill, data, rangeKm, refuel } = wahl;
  wahl.index = index;
  const route = varianten[index];
  const elektro = istElektro(auto);
  setStatus(elektro ? 'Suche Schnelllader entlang der Strecke …' : 'Lade aktuelle Spritpreise entlang der Strecke …');
  const prices = elektro ? await ladePrices({ route, rangeKm, auto }) : await api('/api/stations', {
    coords: route.coords,
    distanceKm: route.distanceKm,
    rangeKm,
    fuel: auto.fuel,
    liters: fill.liters,
    consumption: auto.consumption,
    ...await gbPreiseFuer(route.coords, auto.fuel),
  });
  if (wahl.varianten !== varianten) return; // inzwischen neu geplant
  // Reicht die Reichweite nach dem Tanken bis zum Ziel, plant die App keinen Tankstopp mehr ein.
  if (refuel) Object.assign(prices, { refuel, getankt: prices.reachesDestination === true });

  render({ start, end, route, prices, fuel: auto.fuel, auto, fill });
  Object.assign(wahl, { prices, stau: 0 });
  renderRoutenwahl(prices);
  zeigeZeitplan();
  // Kam das Wetter zu spät für die erste Rechnung, zieht der Zeitplan nach.
  if (wahl.ankunft && !wahl.wetterDaten[index]) {
    const w = wahl;
    w.wetter[index].then(() => { if (wahl === w && w.ankunft && w.index === index) zeigeZeitplan(); });
  }
  lastTrip = { start, end, route, prices, fuel: auto.fuel, rangeKm: data.rangeKm, inputs: { start: data.start, end: data.end } };
  if (elektro && prices.ladeplan?.stopps.length) {
    holeStoppInfos(prices.ladeplan).then((ok) => { if (ok && lastTrip?.prices === prices) renderLadeplan(prices); });
  }
  renderShare();
  renderMerken();
  $('#shared-hint').hidden = true;
  showHoflaeden({ route, getMap: () => map });
  // Live-Fahrt fragt unterwegs mit denselben Werten nach (Füllmenge und Verbrauch aus „Mein Auto“).
  // Bei einer Alternativroute führt die Neuberechnung durch einen Stützpunkt, damit die gewählte Strecke bleibt.
  const stuetz = route.alt > 0 ? stuetzpunkt(route.coords, varianten[0].coords) : null;
  setTrip({
    start, end, route, prices, fuel: auto.fuel, avoid,
    wahl: { preference: route.preference || 'fastest', stuetz },
    wetterGrund: wahl.bewertet.find((r) => r.index === index)?.statt != null,
    settings: { ...data, liters: elektro ? 0 : fill.liters, consumption: elektro ? auto.kwh100 : auto.consumption },
  });
  showTraffic({
    start, end, route, map, avoid,
    onDelay: (min) => {
      const chip = $('#chip-stau');
      if (!chip) return;
      chip.hidden = !min;
      chip.textContent = `+${formatDuration(min)} Stau`;
      if (wahl?.varianten !== varianten || wahl.index !== index) return;
      wahl.stau = min;
      zeigeZeitplan();
    },
    onUse: (points) => {
      detour = { trip: tripKey, avoid: points };
      lastStart = start;
      form.requestSubmit();
    },
  });
  zeigeWetter(route);
  // Erst der Hinweis auf den Grenzort, dann (falls die Route durch NL führt) der beste Einkaufsort an der Strecke.
  renderEinkaufTeaser(start, end).catch(() => {});
  setStatus('');
}

// Womit Zeit und Weg der Routen abgewogen werden. Beim E-Auto zählt 1 kWh mit 50 Cent, ein Mittelwert nur für die Auswahl.
const KWH_RICHTPREIS = 0.5;
const wahlWerte = (auto) => (istElektro(auto) ? { consumption: auto.kwh100, price: KWH_RICHTPREIS } : { consumption: auto.consumption });

// Literpreis, mit dem die Spritkosten der Routen verglichen werden: der Preis des Tankplans, sonst der beste
// oder mittlere Preis der Strecke, sonst der Durchschnitt.
function vergleichsPreis(p) {
  return p.plan?.stops?.[0]?.station?.price ?? p.stations?.[0]?.price ?? p.referencePrice ?? p.deAverage?.price
    ?? p.nlStations?.[0]?.price ?? p.gbStations?.[0]?.price ?? p.nl?.price ?? RICHTPREIS;
}

function renderRoutenwahl(prices) {
  const el = $('#routenwahl');
  const { varianten, auto } = wahl;
  const elektro = istElektro(auto);
  if (varianten.length < 2) {
    el.hidden = true;
    return;
  }
  const price = elektro ? KWH_RICHTPREIS : vergleichsPreis(prices);
  // Mit dem echten Preis neu rechnen; welche Route günstigste/schnellste/empfohlene ist, bleibt wie bei der Auswahl.
  const echt = bewerteRouten(varianten, { ...wahlWerte(auto), price });
  const arten = new Map(wahl.bewertet.map((r) => [r.index, r.arten]));
  const liste = wahl.bewertet.map((b) => ({ ...echt.find((r) => r.index === b.index), arten: arten.get(b.index) }));
  const wetterZeile = (i) => {
    const g = wahl.gefahren?.[i];
    if (!g || !wahl.gefahren.some((x) => x.wert)) return '';
    return g.wert ? `<span class="rw-wetter">⚠️ Gefährliches Wetter möglich${g.km ? ` auf etwa ${g.km} km` : ''}</span>` : '<span class="rw-wetter frei">Kein gefährliches Wetter gemeldet</span>';
  };
  const basis = liste.find((r) => r.index === wahl.index);
  el.innerHTML = `
    <h2><span class="h-icon" aria-hidden="true">🛣️</span> Deine Route wählen</h2>
    <div class="routen" role="radiogroup" aria-label="Route wählen">
      ${liste.map((r) => {
        const an = r.index === wahl.index;
        const tags = r.arten.map((a) => `<span class="rw-tag rw-${a}">${a === 'optimal' ? '★ ' : ''}${elektro && a === 'guenstig' ? 'Sparsamste' : ART_TEXT[a]}</span>`).join('')
          || '<span class="rw-tag">Weitere Route</span>';
        return `<button type="button" class="route-opt${an ? ' is-on' : ''}" role="radio" aria-checked="${an}" data-route="${r.index}">
          <span class="rw-tags">${tags}</span>
          <span class="rw-werte"><strong>${formatDuration(r.durationMin)}</strong><span>${r.distanceKm.toLocaleString('de-DE')} km</span><span>${elektro ? `ca. ${Math.round(r.liter)} kWh` : `${eur(r.kosten)} Sprit`}</span></span>
          ${wetterZeile(r.index)}
          <span class="meta">${r.ueber.length ? `über ${esc(r.ueber.join(', '))}` : ''}${!an ? `${r.ueber.length ? ' · ' : ''}${esc(elektro ? minutenMehr(r, basis) : unterschied(r, basis, eur))}` : ''}</span>
        </button>`;
      }).join('')}
    </div>
    <p class="meta">${elektro ? 'Fahrzeit ohne Laden. Ladeplan, Hofläden und Live-Fahrt richten sich nach der gewählten Route.' : `Spritkosten: ${basis.liter.toLocaleString('de-DE')} l für diese Strecke bei ${literPrice(price)}. Empfohlen ist der beste Kompromiss:
      jede Minute Fahrzeit zählt mit 20 ct, dazu Glätte, Schnee und anderes gefährliches Wetter. Tankplan, Hofläden und Live-Fahrt richten sich nach der gewählten Route.`}</p>`;
  el.hidden = false;
  el.querySelectorAll('[data-route]').forEach((b) => b.addEventListener('click', () => routeWaehlen(Number(b.dataset.route))));
}

function minutenMehr(r, basis) {
  const d = r.durationMin - basis.durationMin;
  return Math.abs(d) >= 1 ? `${d > 0 ? '+' : '−'}${Math.abs(d)} min` : 'etwa gleich schnell';
}

async function routeWaehlen(index) {
  if (!wahl || index === wahl.index) return;
  const r = wahl.bewertet.find((x) => x.index === index);
  // Die Art merken (z. B. immer die günstigste), damit die nächste Planung gleich so startet.
  if (r?.arten.length) speichereVorliebe(r.arten.includes('optimal') ? 'optimal' : r.arten[0]);
  try {
    await planeRoute(index);
  } catch (err) {
    setStatus(err.message, true);
  }
}

function ladeVorliebe() {
  try { return localStorage.getItem(WAHL_KEY) || 'optimal'; } catch { return 'optimal'; }
}

function speichereVorliebe(v) {
  try { localStorage.setItem(WAHL_KEY, v); } catch { /* privater Modus */ }
}

// Erst jetzt, da der Absende-Handler hängt, eine geteilte Fahrt aus dem Link öffnen,
// und erst, wenn die Datenschutzhinweise bestätigt sind (sonst gingen Orte schon vorher an den Server).
datenschutzBereit().then(() => {
  const weiter = nachUpdateWeiter();
  if (!weiter) openSharedTrip();
});

// ---------- Automatisches Update (update.js): Eingaben und geplante Fahrt mitnehmen ----------
window.addEventListener(FORM_EVENT, () => {
  const { start, end, rangeKm } = form.elements;
  const f = {
    at: Date.now(), start: start.value, end: end.value, rangeKm: rangeKm.value,
    lastStart: lastStart && lastStart.label === start.value ? lastStart : null,
    geplant: !$('#result').hidden, ansicht: document.body.dataset.ansicht,
  };
  try { sessionStorage.setItem(FORM_KEY, JSON.stringify(f)); } catch { /* egal */ }
});

function nachUpdateWeiter() {
  let f = null;
  try {
    f = JSON.parse(sessionStorage.getItem(FORM_KEY) || 'null');
    sessionStorage.removeItem(FORM_KEY);
  } catch { /* egal */ }
  // Fahrt oder geplante Route von vor dem Update: wieder zur Planung, nicht auf die Startseite.
  let fahrt = false;
  try { fahrt = !!sessionStorage.getItem(RESUME_KEY); } catch { /* egal */ }
  if (fahrt || (f?.geplant && !f.ansicht)) showTab('route');
  const live = resumeLive();
  if (!formularGueltig(f)) return live;
  const { start, end, rangeKm } = form.elements;
  start.value = f.start;
  end.value = f.end;
  rangeKm.value = f.rangeKm ?? '';
  if (f.lastStart?.coord) lastStart = f.lastStart;
  updateAutoInfo();
  // Die geplante Fahrt mit frischen Preisen wieder anzeigen. Während der Live-Fahrt nicht nötig.
  if (f.geplant && !live && f.start && f.end) form.requestSubmit();
  return true;
}

async function findPlace(text) {
  const res = await fetch(`/api/geocode?q=${encodeURIComponent(text)}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'Ortssuche fehlgeschlagen');
  if (!body.results.length) throw new Error(`„${text}“ wurde nicht gefunden.`);
  return body.results[0];
}

async function api(path, payload) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || `Fehler bei ${path}`);
  return body;
}

function render({ start, end, route, prices, fuel, auto, fill }) {
  $('#result').hidden = false;
  const best = prices.stations[0] || (prices.nurGb ? prices.gbStations?.[0] : null);
  const { elektro } = prices;
  document.body.classList.toggle('plan-elektro', Boolean(elektro));
  $('#summary').innerHTML = `
    <div class="trip">
      <div class="trip-line" aria-hidden="true"><span></span><i></i><span></span></div>
      <div class="trip-places"><strong>${esc(start.label)}</strong><strong>${esc(end.label)}</strong></div>
    </div>
    <div class="chips">
      <span class="chip">${route.distanceKm.toLocaleString('de-DE')} km</span>
      <span class="chip" id="chip-dauer">ca. ${formatDuration(route.durationMin)}${route.anhaengerZeit ? ' mit Anhänger' : ''}</span>
      <span class="chip chip-stau" id="chip-stau" hidden></span>
      <span class="chip" id="chip-ankunft">Ankunft ca. ${ankunftUhr(route.durationMin)}</span>
      <span class="chip">${FUEL_NAMES[fuel]}</span>
      ${auto ? `<span class="chip chip-auto">${auto.name ? `${esc(auto.name)} · ` : ''}${elektro ? `${auto.akkuKwh.toLocaleString('de-DE')} kWh` : `${fill.estimated ? 'ca. ' : ''}${fill.liters} l tanken`}</span>` : ''}
      ${prices.ladeplan?.minuten ? `<span class="chip">+ ca. ${formatDuration(prices.ladeplan.minuten)} laden</span>` : ''}
    </div>
    <div class="merken-zeile"><button type="button" class="ghost merken-knopf" data-ziel-merken hidden><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 20.3S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.5 2.8c0 6.2-8.5 11.1-8.5 11.1z"/></svg>Ziel merken</button><button type="button" class="ghost merken-knopf" data-strecke-merken hidden><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 3.5h12v17l-6-4.5-6 4.5z"/></svg>Strecke merken</button></div>
    ${elektro ? '' : prices.nurGb && !best ? '<p>Auf dieser Strecke wurden keine Tankstellen mit Preis gefunden.</p>' : prices.dePricesUnavailable && !prices.nurGb ? `<p>${prices.deAverage
        ? `${FUEL_NAMES[fuel]} kostet in Deutschland im Schnitt etwa <strong>${literPrice(prices.deAverage.price)}</strong>
          <span class="meta">(Durchschnitt laut ${esc(prices.deAverage.source)}, Stand ${esc(prices.deAverage.date)}).</span>`
        : `Für ${FUEL_NAMES[fuel]} liegt kein Durchschnittspreis für Deutschland vor.`}
      ${prices.deLimit
        ? 'Heute haben schon sehr viele gesucht, deshalb holt die App bis Mitternacht keine neuen Live-Preise mehr. Einzelne Tankstellen findest du so lange bei'
        : 'Live-Preise einzelner Tankstellen sind noch nicht freigeschaltet. Bis dahin findest du sie bei'}
      <a href="https://www.clever-tanken.de" target="_blank" rel="noopener">clever-tanken.de</a> oder
      <a href="https://www.adac.de/verkehr/tanken-kraftstoff-antrieb/kraftstoffpreise/" target="_blank" rel="noopener">ADAC Spritpreise</a>.</p>`
      : best ? `<div class="best">
        <div class="best-price"><span class="pump">${best.estimated ? '<small>ca.</small> ' : ''}${pumpPrice(best.price)}</span><span class="unit">€/l</span></div>
        <div class="best-text"><span class="eyebrow">Beste Wahl</span>
          <strong>${flag(best)} ${esc(best.brand || best.name)}</strong>${best.place ? `<span>${esc(best.place)}</span>` : ''}${best.pence ? `<span>An der Säule: ${penceText(best)} je Liter</span>` : ''}
          <span class="meta">Füllung (${prices.liters} l) inkl. Umweg: <strong>${eur(best.total)}</strong></span></div>
      </div>
      ${prices.fetchedAt && !prices.nurGb ? `<p class="meta">Preise von ${formatTime(prices.fetchedAt)} Uhr. Quelle: <a href="https://creativecommons.tankerkoenig.de" target="_blank" rel="noopener">Tankerkönig</a>, Daten der MTS-K (CC BY 4.0).
        Damit die App für alle schnell bleibt, gelten abgerufene Preise 5 Minuten, bei viel Andrang höchstens 15.</p>` : ''}
      ${prices.dePartial && prices.deLimit ? '<p class="meta">Heute haben schon sehr viele gesucht. Für einen Teil der Strecke gibt es deshalb erst ab Mitternacht wieder neue Preise.</p>'
        : prices.dePartial ? '<p class="meta">Für einen Teil der Strecke kamen gerade keine Preise. Viele Nutzer gleichzeitig? In ein paar Minuten noch einmal versuchen.</p>' : ''}`
      : prices.deUnavailable ? '<p>Die Live-Preise für Deutschland sind gerade nicht erreichbar (viele Anfragen gleichzeitig). Bitte in ein paar Minuten noch einmal versuchen.</p>'
      : '<p>Auf dieser Strecke wurden keine geöffneten Tankstellen in Deutschland gefunden.</p>'}`;

  if (elektro) {
    $('#nl').hidden = true;
    $('#gb').hidden = true;
    $('#stations-title').hidden = true;
    $('#stations').innerHTML = '';
    $('#stations-mehr').hidden = true;
    renderLadeplan(prices);
    renderMap(route, (prices.ladeplan?.stopps || []));
    return;
  }
  $('#stations-title').hidden = false;
  renderPlan(prices, fuel);
  renderNl(prices, fuel);
  renderGb(prices, fuel);
  renderStations(prices);
  renderMap(route, [...prices.stations, ...(prices.nlStations || []), ...(prices.gbStations || [])]);
}

function renderLadeplan(prices) {
  const el = $('#tankplan');
  el.innerHTML = ladeplanHtml(prices, hoefeDerRoute());
  el.hidden = false;
}
// Sobald die Hofläden der Strecke da sind: zeigen, welcher vom Ladestopp aus zu Fuß erreichbar ist.
window.addEventListener('tankplaner:hoflaeden', () => { if (lastTrip?.prices.elektro) renderLadeplan(lastTrip.prices); });

function renderNl({ nl, nlComparison, liters, dePricesUnavailable, deAverage, verdict: countryResult, nurGb }, fuel) {
  const el = $('#nl');
  el.hidden = false;
  if (countryResult?.nl || nurGb) {
    // Die Route führt durch die Niederlande: das Urteil steht schon im Tankplan. Ganz in Großbritannien hilft der Vergleich nicht.
    el.hidden = true;
    return;
  }
  if (dePricesUnavailable && !nlComparison && nl?.price) {
    el.innerHTML = `<strong>Niederlande:</strong> ${FUEL_NAMES[fuel]} kostet dort im Schnitt ${literPrice(nl.price)}
      <span class="meta">(${esc(nl.source)}, Stand ${esc(nl.date)}). Vergleiche das mit dem Preis bei dir vor Ort.</span>`;
    return;
  }
  if (!nlComparison) {
    el.innerHTML = `<strong>Niederlande:</strong> Für ${FUEL_NAMES[fuel]} liegt gerade kein Vergleichspreis vor.`;
    return;
  }
  const { savingsInNl, nlPrice, bestDePrice } = nlComparison;
  const verdict = savingsInNl > 0
    ? `<span class="good">In den Niederlanden sparst du etwa ${eur(savingsInNl)}</span> pro Füllung (${liters} l), ohne die Anfahrt.`
    : `<span class="bad">Nein, lohnt sich gerade nicht.</span> In Deutschland tankst du etwa ${eur(-savingsInNl)} günstiger pro Füllung (${liters} l).`;
  el.innerHTML = `<strong>Lohnt sich Tanken in den Niederlanden?</strong><br>${verdict}<br>
    <span class="meta">${dePricesUnavailable
      ? `Durchschnitt DE: ${literPrice(bestDePrice)} (${esc(deAverage.source)}, Stand ${esc(deAverage.date)})`
      : `Bester Preis auf deiner Strecke in DE: ${literPrice(bestDePrice)}`}, NL geschätzt: ca. ${literPrice(nlPrice)}
    (Landesdurchschnitt, ${esc(nl.source)}, Stand ${esc(nl.date)}). Einzelne Automaten-Tankstellen in NL können günstiger sein als der Durchschnitt.</span>`;
}

// Hinweise für Strecken in Großbritannien: Was kostet Sprit dort, woher kommen die Preise, woran muss ich denken?
function renderGb({ gb, gbStations = [], nurGb }, fuel) {
  const el = $('#gb');
  el.hidden = gb === undefined; // undefined = die Strecke führt nicht hin
  if (el.hidden) return;
  const preis = !gb ? '<p>Spritpreise für Großbritannien sind gerade nicht erreichbar.</p>'
    : `<p>${FUEL_NAMES[fuel]} kostet dort im Schnitt etwa <strong>${literPrice(gb.price)}</strong>, das sind ${penceText(gb)} je Liter.
      ${gb.live ? 'Die Preise der Tankstellen sind echte Meldungen der Betreiber.' : gbStations.length ? 'Die Preise der einzelnen Tankstellen sind daraus geschätzt. Echte Preise gibt die amtliche Stelle nur im Land heraus: Plan die Fahrt dort noch einmal, am besten in einem britischen WLAN.' : ''}
      ${fuel === 'e5' ? 'Super E5 heißt dort „Super Unleaded“ und ist deutlich teurer. Verträgt dein Auto E10, nimm „Unleaded“.' : ''}</p>
      <p class="meta">Durchschnitt: gov.uk, Woche ab ${datumKurz(gb.date)}${fuel === 'e5' ? ', für E5 geschätzt' : ''}. Kurs: 1 € = ${gb.kurs.toLocaleString('de-DE', { maximumFractionDigits: 4 })} £ (EZB, ${datumKurz(gb.kursDate)}).
      ${gb.live ? 'Tankstellenpreise: Fuel Finder, gov.uk.' : ''} <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noopener">Open Government Licence v3.0</a></p>`;
  el.innerHTML = `<strong>🇬🇧 Unterwegs in Großbritannien</strong>${preis}
    <details${nurGb ? '' : ' open'}><summary>Gut zu wissen</summary><ul class="tips plain">
      <li><strong>Links fahren.</strong> Im Kreisverkehr geht es im Uhrzeigersinn, Vorfahrt hat, wer von rechts kommt.</li>
      <li><strong>Meilen auf den Schildern.</strong> In der Live-Fahrt steht das Tempolimit in km/h und darunter in mph.</li>
      <li><strong>Diesel hat oft schwarze Zapfpistolen, Benzin grüne.</strong> Lies vor dem Tanken, was draufsteht.</li>
      <li><strong>Einreise:</strong> Deutsche brauchen einen Reisepass und die elektronische Genehmigung ETA (20 £, zwei Jahre gültig). Der Personalausweis reicht nicht. <a href="https://www.auswaertiges-amt.de/de/reiseundsicherheit/grossbritanniensicherheit-206408" target="_blank" rel="noopener">Auswärtiges Amt</a></li>
      <li><strong>London:</strong> Melde dein Auto vorher bei Transport for London an, sonst kann die Umweltzone teuer werden.</li>
      <li><strong>Vom Hofladen nach Hause:</strong> Fleisch, Wurst, Milch und Käse darfst du auf der Rückreise nicht einfach in die EU mitnehmen. Genieß sie lieber vor Ort.</li>
    </ul><p class="meta">Stand 02.01.2027, ohne Gewähr.</p></details>`;
}
const datumKurz = (d) => String(d).split('-').reverse().join('.');

function renderStations({ stations, nlStations = [], gbStations = [], referencePrice, rangeKm }) {
  // Erreichbare zuerst, innerhalb davon nach Kosten der Füllung inkl. Umweg.
  const all = [...stations, ...nlStations, ...gbStations].sort((a, b) =>
    (b.reachable !== false) - (a.reachable !== false) || a.total - b.total);
  $('#stations-title').textContent = rangeKm != null
    ? `Beste Tankstellen mit ${rangeKm.toLocaleString('de-DE')} km Restreichweite`
    : 'Günstigste Tankstellen auf der Strecke';
  // Die drei besten genügen meistens, der Rest klappt auf.
  $('#stations').classList.remove('alle');
  $('#stations-mehr').hidden = all.length <= 3;
  $('#stations-mehr').textContent = `Alle ${Math.min(20, all.length)} Tankstellen zeigen`;
  $('#stations').innerHTML = all.slice(0, 20).map((s, i) => `
    <li class="station${s.reachable === false ? ' unreachable' : ''}${i === 0 && s.reachable !== false ? ' is-best' : ''}">
      <div class="st-price">
        <span class="pump">${pumpPrice(s.price)}</span>
        <span class="unit">${s.estimated ? 'ca. ' : ''}€/l</span>
      </div>
      <div class="st-body">
        <div class="st-name">${flag(s)} <strong>${esc(s.brand || s.name)}</strong>
          ${s.estimated ? `<span class="badge">${s.motorway ? 'Autobahn, ' : s.unstaffed ? 'Automat, ' : ''}Preis geschätzt</span>` : ''}</div>
        <div class="meta">${[s.address, s.place].filter(Boolean).map(esc).join(', ')}</div>
        <div class="chips">
          <span class="chip">km ${s.routeKm}</span>
          ${s.pence ? `<span class="chip">an der Säule ${penceText(s)}</span>` : ''}
          <span class="chip">Umweg ${s.detourKm.toLocaleString('de-DE')} km · ${eur(s.detourCost)}</span>
          ${s.reachable === false ? '<span class="chip bad">nur mit Vortanken erreichbar</span>'
            : s.rangeLeftKm != null ? `<span class="chip">Reichweite danach ca. ${s.rangeLeftKm} km</span>` : ''}
        </div>
        <div class="st-total">Füllung inkl. Umweg <strong>${eur(s.total)}</strong>
          ${!s.estimated && s.savings > 0 && (s.country !== 'GB' || !stations.length) ? `<span class="chip good" title="gegenüber dem Mittelwert der Strecke (${literPrice(referencePrice)})">${eur(s.savings)} günstiger</span>` : ''}</div>
      </div>
      <a class="st-nav" href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}" target="_blank" rel="noopener" aria-label="Navigation zu ${esc(s.brand || s.name)}">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 11l18-8-8 18-2-8z"/></svg><span>Los</span></a>
    </li>`).join('') || '<li class="meta">Keine Tankstellen mit Preis gefunden.</li>';
}

function flag(s) {
  return flagge(s.country);
}

function stationLabel(s) {
  return `${flag(s)} <strong>${esc(s.brand || s.name)}</strong>${s.place ? `, ${esc(s.place)}` : ''}`;
}

function renderPlan(p, fuel) {
  const el = $('#tankplan');
  const parts = [];
  if (p.getankt) {
    el.innerHTML = `<h2><span class="h-icon" aria-hidden="true">⛽</span> Dein Tankplan</h2>
      <p class="getankt-ok"><strong>✅ Getankt erkannt. Die Reichweite reicht bis zum Ziel.</strong></p>
      <p>Mit ${p.rangeKm} km Restreichweite kommst du ohne weiteren Tankstopp an (${p.routeKm} km, ${p.reserveKm} km Reserve eingeplant).
        Der Tankstopp ist erledigt, die Live-Fahrt lotst dich direkt zum Ziel und meldet keine Tankstelle mehr.</p>
      ${refuelSavedLine(p.refuel)}`;
    el.hidden = false;
    fadeRefuelNote(el);
    return;
  }
  if (p.refuel) {
    parts.push(`<p class="getankt-ok"><strong>⛽ Getankt erkannt (+${p.refuel.gainedKm} km).</strong>
      Die Reichweite reicht aber noch nicht bis zum Ziel, darum ist der Tankplan neu berechnet.</p>${refuelSavedLine(p.refuel)}`);
  }
  if (p.rangeKm != null) {
    parts.push(p.reachesDestination
      ? `<p>Mit ${p.rangeKm} km Restreichweite kommst du ohne Tankstopp ans Ziel (${p.routeKm} km, ${p.reserveKm} km Reserve eingeplant).
         Tanken lohnt sich trotzdem dort, wo es am günstigsten ist:</p>`
      : `<p>Mit ${p.rangeKm} km Restreichweite reicht es nicht bis ans Ziel (${p.routeKm} km). Eingeplant sind ${p.reserveKm} km Reserve.</p>`);
  }
  if (!p.plan) {
    if (p.rangeKm != null && (p.stations.length || p.nlStations?.length || p.gbStations?.length)) {
      parts.push('<p class="bad"><strong>Keine Tankstelle mit Preis ist mit deiner Reichweite und Reserve sicher erreichbar.</strong> Tanke an der nächsten Tankstelle.</p>');
    } else if (!parts.length) {
      el.hidden = true;
      return;
    }
  } else if (p.plan.type === 'split') {
    const [a, b] = p.plan.stops;
    parts.push(`<p><strong>Erst wenig, dann voll.</strong></p>
      <ol class="steps">
        <li>Bei km ${a.station.routeKm}: ${stationLabel(a.station)} nur <strong>${a.liters} l</strong> für ${a.station.estimated ? 'ca. ' : ''}${literPrice(a.station.price)} (${eur(a.cost)}).</li>
        <li>Bei km ${b.station.routeKm}: ${stationLabel(b.station)} den Rest, <strong>${b.liters} l</strong> für ${b.station.estimated ? 'ca. ' : ''}${literPrice(b.station.price)} (${eur(b.cost)}).</li>
      </ol>
      <p>Zusammen <strong>${eur(p.plan.total)}</strong> für ${p.liters} l inkl. Umwege, <span class="good">${eur(p.plan.savingsVsBestSingle)} günstiger</span>
      als einmal voll an der besten sofort erreichbaren Tankstelle (${stationLabel(p.plan.bestSingle.stops[0].station)}).</p>`);
  } else {
    const a = p.plan.stops[0];
    parts.push(`<p class="plan-single">Bei km ${a.station.routeKm} ${stationLabel(a.station)} volltanken,
      ${a.liters} l für ${a.station.estimated ? 'ca. ' : ''}${literPrice(a.station.price)}, zusammen <strong>${eur(a.cost)}</strong> inkl. Umweg.
      ${a.station.rangeLeftKm != null || p.rangeKm != null ? `Bei Ankunft hast du noch etwa ${Math.round(p.rangeKm - a.station.routeKm - a.station.detourKm / 2)} km Reichweite.` : ''}</p>`);
  }
  const v = p.verdict;
  if (v?.nl && v?.de) {
    const head = v.winner === 'NL'
      ? `<span class="good">Niederlande ist die bessere Wahl</span>, etwa ${eur(v.diff)} günstiger pro Füllung.`
      : v.winner === 'DE'
        ? `<span class="bad">Tanken in den Niederlanden lohnt sich gerade nicht.</span> Deutschland ist etwa ${eur(-v.diff)} günstiger pro Füllung.`
        : 'Deutschland und die Niederlande liegen etwa gleich auf (Unterschied unter 1,50 €).';
    parts.push(`<p><strong>Niederlande oder Deutschland?</strong> ${head}<br>
      <span class="meta">Bestes DE-Angebot: ${stationLabel(v.de.station)} ${literPrice(v.de.station.price)} (${eur(v.de.total)}) ·
      bestes NL-Angebot: ${stationLabel(v.nl.station)} ca. ${literPrice(v.nl.station.price)} (${eur(v.nl.total)}).
      NL-Preise sind geschätzt (CBS-Durchschnitt ${literPrice(p.nl.price)}, Stand ${esc(p.nl.date)}), DE-Preise live.</span></p>`);
  } else if (v?.nl && !v.de) {
    parts.push(`<p class="meta">${p.dePricesUnavailable ? 'Für deutsche Tankstellen fehlen gerade Live-Preise, deshalb steht hier nur ein Vorschlag in den Niederlanden.' : 'Erreichbar sind nur Tankstellen in den Niederlanden.'} Preise dort sind geschätzt (CBS-Durchschnitt ${literPrice(p.nl.price)}).
      ${p.dePricesUnavailable && p.deAverage ? `Zum Vergleich: DE-Durchschnitt ${literPrice(p.deAverage.price)}.` : ''}</p>`);
  }
  const g = p.gbVerdict;
  if (g) {
    parts.push(`<p><strong>In Großbritannien tanken oder vorher?</strong> ${g.winner === 'GB' ? `<span class="good">Drüben ist es günstiger</span>, etwa ${eur(g.diff)} pro Füllung.`
      : g.winner === 'sonst' ? `<span class="good">Tank vor der Überfahrt voll.</span> Das ist etwa ${eur(-g.diff)} günstiger pro Füllung.`
        : 'Der Unterschied liegt unter 1,50 € pro Füllung.'}<br>
      <span class="meta">${stationLabel(g.sonst.station)} ${g.sonst.station.estimated ? 'ca. ' : ''}${literPrice(g.sonst.station.price)} · ${stationLabel(g.gb.station)} ${g.gb.station.estimated ? 'ca. ' : ''}${literPrice(g.gb.station.price)} (${penceText(g.gb.station)})</span></p>`);
  }
  el.innerHTML = `<h2><span class="h-icon" aria-hidden="true">⛽</span> Dein Tankplan</h2>${parts.join('')}`;
  el.hidden = false;
  fadeRefuelNote(el);
}

// Die grüne „Getankt erkannt“-Meldung nach 12 Sekunden ausblenden. Der Plan darunter bleibt.
function fadeRefuelNote(el) {
  const note = el.querySelector('.getankt-ok');
  if (!note) return;
  setTimeout(() => {
    note.classList.add('weg');
    setTimeout(() => note.remove(), 600);
  }, 12000);
}

function refuelSavedLine(refuel) {
  const e = refuel?.entry;
  if (!e) return '';
  const where = e.station ? `${esc(e.station.name)}${e.price ? ` für ${literPrice(e.price)}` : ''}` : 'unbekannter Tankstelle';
  const saved = e.savedEur == null ? '' : e.savedEur >= 0
    ? ` Gegenüber den ${esc(e.refLabel)} gespart: <strong class="good">${eur(e.savedEur)}</strong>.`
    : ` Gegenüber den ${esc(e.refLabel)} ${eur(-e.savedEur)} teurer.`;
  return `<p class="meta">Gemerkt in „Deine Ersparnis“: ca. ${e.liters} l bei ${where}${e.stationAssumed ? ' (angenommen, laut Tankplan)' : ''}.${saved}
    Stimmt etwas nicht? Liter und Preis kannst du dort ändern.</p>`;
}

function renderMap(route, stations) {
  if (!window.L) return;
  if (!map) {
    map = L.map('map');
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap',
    }).addTo(map);
    attachLocation(map);
  }
  if (layer) layer.remove();
  const latlngs = route.coords.map(([lon, lat]) => [lat, lon]);
  const casing = L.polyline(latlngs, { color: '#ffffff', weight: 9, opacity: 0.9 });
  const line = L.polyline(latlngs, { color: '#1d5a49', weight: 5 });
  const ends = [latlngs[0], latlngs[latlngs.length - 1]].map((p, i) =>
    L.circleMarker(p, { radius: 7, color: '#fff', weight: 3, fillColor: i ? '#c9a45c' : '#112620', fillOpacity: 1 }));
  const cheapest = Math.min(...stations.filter((s) => s.reachable !== false).map((s) => s.price));
  // Die anderen Routen der Auswahl dünn und grau, antippen wählt sie aus.
  const andere = (wahl?.varianten || []).map((v, i) => [v, i]).filter(([v]) => v !== route).map(([v, i]) =>
    L.polyline(v.coords.map(([lon, lat]) => [lat, lon]), { color: '#8b8678', weight: 5, opacity: 0.55, dashArray: '2 8' })
      .bindTooltip(`${formatDuration(v.durationMin)} · ${v.distanceKm.toLocaleString('de-DE')} km · antippen zum Wählen`)
      .on('click', () => routeWaehlen(i)));
  const markers = stations.map((s) => (s.laden
    ? L.marker([s.lat, s.lng], {
      title: s.brand, icon: L.divIcon({ className: '', html: `<span class="pin best">⚡ ${s.kw} kW</span>`, iconSize: null, iconAnchor: [0, 0] }), zIndexOffset: 1000,
    }).bindPopup(`<strong>${esc(s.brand)}</strong><br>bis ${s.kw} kW<br>etwa ${s.minuten} Minuten laden`)
    :
    L.marker([s.lat, s.lng], {
      title: s.name,
      icon: L.divIcon({
        className: '',
        html: `<span class="pin${s.price === cheapest ? ' best' : ''}${s.reachable === false ? ' off' : ''}${s.country === 'NL' || s.country === 'GB' ? ' nl' : ''}">${s.estimated ? 'ca. ' : ''}${s.price.toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</span>`,
        iconSize: null,
        iconAnchor: [0, 0],
      }),
      zIndexOffset: s.price === cheapest ? 1000 : 0,
    }).bindPopup(
      `${flag(s)} <strong>${esc(s.brand || s.name)}</strong><br>${s.estimated ? 'ca. ' : ''}${literPrice(s.price)}${s.estimated ? ' (geschätzt)' : ''}
       <br>${esc(s.place)}${s.reachable === false ? '<br>nur mit Vortanken erreichbar' : ''}`,
    )),
  );
  layer = L.featureGroup([...andere, casing, line, ...ends, ...markers]).addTo(map);
  map.fitBounds(layer.getBounds(), { padding: [20, 20] });
}

// ---------- Fahrt teilen ----------

function renderShare() {
  const el = $('#share');
  const gps = Boolean(lastTrip?.start.fromGps);
  $('#share-gps').hidden = !gps;
  $('#share-gps-check').checked = false;
  $('#share-gps-label').textContent = gps ? lastTrip.start.label : '';
  $('#share-status').textContent = '';
  el.hidden = !lastTrip;
}

function tripShareData() {
  const t = lastTrip;
  // Startort aus dem GPS-Standort nur mit ausdrücklicher Zustimmung mitschicken.
  const withStart = !t.start.fromGps || $('#share-gps-check').checked;
  const url = buildShareUrl(hauptadresse(location.origin), {
    start: withStart ? t.start.label : '',
    end: t.end.label,
    rangeKm: t.rangeKm,
    fuel: t.fuel,
  });
  const text = shareText({
    startLabel: withStart ? t.start.label : '',
    endLabel: t.end.label,
    distanceKm: t.route.distanceKm,
    fuelName: FUEL_NAMES[t.fuel],
    prices: t.prices,
  });
  return { url, text };
}

async function shareTrip() {
  if (!lastTrip) return;
  const { url, text } = tripShareData();
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Meine Fahrt in der Goldroute', text, url });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  // Ohne Teilen-Menü (meist am Computer): WhatsApp im neuen Fenster öffnen.
  window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, '_blank', 'noopener');
}

async function copyTripLink() {
  if (!lastTrip) return;
  const { url, text } = tripShareData();
  const st = $('#share-status');
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    st.textContent = 'Kopiert. Jetzt einfach in WhatsApp oder eine Mail einfügen.';
  } catch {
    st.textContent = url;
  }
}

// Ein Hof, Markt oder Lieblingsziel wird das Ziel. Ohne eingetragenen Start geht es am Standort los.
window.addEventListener('tankplaner:ziel', (e) => {
  const { label, coord, start } = e.detail;
  form.elements.end.value = label;
  lastEnd = coord ? { label, country: '', coord } : null;
  if (start && !form.elements.start.value) { form.elements.start.value = start.label; lastStart = start; }
  renderMerken();
  showTab('route');
  setStatus(`Ziel übernommen. ${form.elements.start.value ? '' : 'Ohne Eingabe bei „Start“ geht es an deinem Standort los. '}Tippe auf „Losfahren“ oder „Nur planen und ansehen“.`);
});

function openSharedTrip() {
  const trip = parseShareParams(location.search);
  if (!trip) return;
  const { start, end, rangeKm, fuel } = form.elements;
  start.value = trip.start;
  end.value = trip.end;
  rangeKm.value = trip.rangeKm ?? '';
  // Wer elektrisch fährt, plant auch eine geteilte Fahrt mit dem eigenen Auto.
  if (trip.fuel && fuel.value !== 'elektro') fuel.value = trip.fuel;
  lastEnd = trip.zielCoord ? { label: trip.end, country: '', coord: trip.zielCoord } : null;
  updateAutoInfo();
  showTab('route');
  const hint = $('#shared-hint');
  hint.textContent = trip.start
    ? 'Dir wurde eine Fahrt geschickt. Die Preise werden gerade frisch berechnet.'
    : 'Dir wurde ein Ziel geschickt. Ohne Eingabe bei „Start“ geht es an deinem Standort los. Tippe auf „Losfahren“ oder „Nur planen und ansehen“.';
  hint.hidden = false;
  // Adresse aufräumen, damit ein Neuladen nicht wieder die geteilte Fahrt lädt.
  history.replaceState(null, '', location.pathname + location.hash);
  if (trip.start) {
    fromSharedLink = true;
    form.requestSubmit();
  }
}

// ---------- Einkaufen in den Niederlanden ----------

async function loadEinkauf(point) {
  const qs = point ? `?lat=${point[1]}&lon=${point[0]}` : '';
  try {
    const res = await fetch(`/api/einkauf${qs}`);
    if (!res.ok) throw new Error();
    einkaufData = await res.json();
    renderEinkauf();
    return einkaufData;
  } catch {
    $('#einkauf').innerHTML = '<p class="meta">Einkaufstipps konnten nicht geladen werden.</p>';
    return null;
  }
}

function renderEinkauf() {
  const d = einkaufData;
  const liste = loadList();
  const item = (i, check) => `<li>
      ${check ? `<label class="check"><input type="checkbox" data-id="${esc(i.id)}" ${liste.has(i.id) ? 'checked' : ''}>
        <span><strong>${esc(i.was)}</strong></span></label>` : `<strong>${esc(i.was)}</strong>`}
      <div class="meta">${esc(i.hinweis)}${i.beispiel ? `<br>Beispiel: ${esc(i.beispiel)}` : ''}</div>
    </li>`;
  $('#einkauf').innerHTML = `
    <h2>Was lohnt sich in den Niederlanden?</h2>
    <p class="meta">Hake an, was du mitnehmen willst. Die Liste bleibt auf diesem Gerät gespeichert.</p>
    <h3 class="good">Günstiger als in Deutschland</h3>
    <ul class="tips">${d.guenstiger.map((i) => item(i, true)).join('')}</ul>
    <h3 class="bad">Lieber in Deutschland kaufen</h3>
    <ul class="tips">${d.teurer.map((i) => item(i, false)).join('')}</ul>
    <h3>Gut zu wissen</h3>
    <ul class="tips plain">${d.tipps.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    <p class="meta">Stand ${esc(d.stand)}. Durchschnittswerte, einzelne Angebote können abweichen. Quellen:
      ${d.quellen.map((q) => `<a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.titel)}</a>`).join(' · ')}</p>`;
  $('#einkauf').querySelectorAll('input[type=checkbox]').forEach((cb) =>
    cb.addEventListener('change', () => {
      const l = loadList();
      if (cb.checked) l.add(cb.dataset.id); else l.delete(cb.dataset.id);
      saveList(l);
    }));
}

async function renderEinkaufTeaser(start, end) {
  const el = $('#einkauf-teaser');
  const nlPlace = end.country === 'NL' ? end : start.country === 'NL' ? start : null;
  const d = await loadEinkauf(nlPlace ? null : start.coord);
  if (!d) { el.hidden = true; return; }
  const liste = loadList();
  const top = d.guenstiger.slice(0, 3).map((i) => esc(i.was)).join(', ');
  if (nlPlace) {
    el.innerHTML = `<strong>🛒 Einkaufen in ${esc(nlPlace.label)}</strong><br>
      Günstiger als in Deutschland: ${top} und mehr.
      ${liste.size ? `Auf deiner Liste: ${liste.size} Sachen.` : ''}
      <div class="actions"><button type="button" class="primary compact" data-go-einkauf="tipps">Einkaufstipps ansehen</button></div>`;
  } else if (d.grenzort) {
    el.innerHTML = `<strong>🛒 Einkaufen in den Niederlanden</strong><br>
      Nächster Einkaufsort hinter der Grenze: <strong>${esc(d.grenzort.name)}</strong>, etwa ${d.grenzort.km} km Luftlinie von deinem Start.
      Günstiger als in Deutschland: ${top} und mehr.
      <div class="actions"><button type="button" class="ghost compact" data-go-einkauf="tipps">Einkaufstipps ansehen</button></div>`;
  }
  el.hidden = false;
  el.querySelector('[data-go-einkauf]')?.addEventListener('click', () => { zeigeTeil('holland'); showTab('einkauf'); });
}

function loadList() {
  try { return new Set(JSON.parse(localStorage.getItem(LIST_KEY) || '[]')); } catch { return new Set(); }
}

function saveList(set) {
  try { localStorage.setItem(LIST_KEY, JSON.stringify([...set])); } catch { /* privater Modus */ }
}

// ---------- Bedienung am Handy ----------

function setupTabs() {
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));
  const tabAusHash = () => {
    const fromHash = location.hash.slice(1);
    if (['route', 'einkauf', 'regional', 'alarm', 'wuensche', 'betrieb'].includes(fromHash)) showTab(fromHash);
    // Betreiber melden sich einmal über …/#admin an; danach zeigt die App den Reiter „Betrieb“.
    if (fromHash === 'admin') showTab('betrieb');
  };
  tabAusHash();
  window.addEventListener('hashchange', tabAusHash);
  // Zurück-Taste: aus einem Bereich wieder auf die Startseite. In der Live-Fahrt gehört die Taste live.js.
  window.addEventListener('popstate', () => {
    if (!location.hash && !liveActive() && !document.body.classList.contains('live-on')) showTab('start');
  });
  document.querySelectorAll('[data-zum-start]').forEach((el) => el.addEventListener('click', (e) => {
    e.preventDefault();
    showTab('start');
  }));
}

function showTab(name) {
  const vorher = document.body.dataset.ansicht;
  document.body.dataset.ansicht = name;
  $('#tab-start').hidden = name !== 'start';
  document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
  $('#tab-route').hidden = name !== 'route';
  $('#tab-einkauf').hidden = name !== 'einkauf';
  $('#tab-regional').hidden = name !== 'regional';
  $('#tab-alarm').hidden = name !== 'alarm';
  $('#tab-wuensche').hidden = name !== 'wuensche';
  $('#tab-betrieb').hidden = name !== 'betrieb';
  const adresse = name === 'start' ? location.pathname : `#${name}`;
  // Von der Startseite aus ein neuer Schritt, damit die Zurück-Taste wieder dorthin führt.
  if (vorher === 'start' && name !== 'start' && !location.hash) history.pushState(null, '', adresse);
  else history.replaceState(null, '', adresse);
  if (name === 'route' && map) setTimeout(() => map.invalidateSize(), 0);
  window.dispatchEvent(new CustomEvent('tankplaner:tab', { detail: name }));
  window.scrollTo({ top: 0 });
  document.body.scrollTo({ top: 0 }); // am Handy scrollt der body
}

function setupInstall() {
  let deferred;
  const btn = $('#install');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
  });
  btn.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice.catch(() => {});
    deferred = null;
    btn.hidden = true;
  });
  window.addEventListener('appinstalled', () => { btn.hidden = true; });
}

// Leerer Start beim Planen: Standort holen, solange bleiben die Knöpfe gesperrt.
async function startAmStandort() {
  if (planning) return false;
  const buttons = form.querySelectorAll('button[type=submit]');
  buttons.forEach((b) => { b.disabled = true; });
  planning = true;
  try {
    return await useMyLocation();
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
    planning = false;
  }
}

// Liefert true, sobald der Standort als Start eingetragen ist, sonst false (mit Meldung).
async function useMyLocation() {
  if (!navigator.geolocation) { setStatus('Dein Browser kann den Standort nicht bestimmen.', true); return false; }
  const btn = $('#locate');
  btn.disabled = true;
  setStatus('Bestimme deinen Standort …');
  return holeStandort().then(async (pos) => {
    try {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      const res = await fetch(`/api/geocode?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Standortsuche fehlgeschlagen');
      const place = body.results[0] || { label: 'Mein Standort', country: '', coord: [lon, lat] };
      place.coord = [lon, lat];
      place.fromGps = true;
      lastStart = place;
      form.elements.start.value = place.label;
      renderMerken();
      setStatus('');
      return true;
    } catch (err) {
      setStatus(err.message, true);
      return false;
    } finally {
      btn.disabled = false;
    }
  }, (err) => {
    btn.disabled = false;
    setStatus(standortFehlerText(err), true);
    return false;
  });
}

function readAuto() {
  const f = form.elements;
  const gespeichert = loadAuto();
  return { ...(f.fuel.value === 'elektro' || gespeichert.akkuKwh != null ? { akkuKwh: f.akkuKwh.value, kwh100: f.kwh100.value, ladeKw: f.ladeKw.value } : {}), name: f.autoName.value, fuel: f.fuel.value, tankL: f.tankL.value, consumption: f.consumption.value,
    anhaenger: f.anhaenger.value, tempo100: f.tempo100.checked, reifenKmh: f.reifenKmh.value };
}

function storeAuto() {
  const auto = saveAuto(readAuto());
  $('#auto-intro').hidden = true;
  $('#auto').classList.remove('neu');
  return auto;
}

function restoreAuto() {
  const auto = loadAuto();
  const f = form.elements;
  f.autoName.value = auto.name;
  f.fuel.value = auto.fuel;
  f.tankL.value = auto.tankL;
  f.consumption.value = auto.consumption;
  for (const k of Object.keys(DEFAULT_AKKU)) f[k].value = auto[k] ?? DEFAULT_AKKU[k];
  f.anhaenger.value = auto.anhaenger || '';
  f.tempo100.checked = Boolean(auto.tempo100);
  f.reifenKmh.value = auto.reifenKmh || '';
  // Seltenes (Anhänger, Reifen) nur aufgeklappt, wenn etwas davon eingetragen ist.
  $('#auto-mehr').open = Boolean(auto.anhaenger || auto.reifenKmh || $('#berufsfahrer').checked);
  // Noch kein Auto eingetragen: nicht gleich alle Felder aufklappen, aber sagen, womit gerechnet wird.
  $('#auto-intro').hidden = auto.saved;
  $('#auto').classList.toggle('neu', !auto.saved);
}

function autoLabel(auto) {
  if (istElektro(auto)) {
    return [auto.name, '⚡ Elektro', `${auto.akkuKwh.toLocaleString('de-DE')} kWh`, `${auto.kwh100.toLocaleString('de-DE')} kWh/100 km`, ANHAENGER[auto.anhaenger] ? 'mit Anhänger' : '']
      .filter(Boolean).join(' · ');
  }
  return [auto.name, FUEL_NAMES[auto.fuel], `${auto.tankL}\u2011l\u2011Tank`, `${auto.consumption.toLocaleString('de-DE')} l/100 km`, ANHAENGER[auto.anhaenger] ? 'mit Anhänger' : '']
    .filter(Boolean).join(' · ');
}

function updateAutoInfo() {
  const raw = readAuto();
  const elektro = raw.fuel === 'elektro';
  document.body.classList.toggle('auto-elektro', elektro);
  $('[data-tab-route]').textContent = elektro ? 'Route & Laden' : 'Route & Tanken';
  // Ausgeblendete Felder abschalten, sonst hält eine falsche Zahl darin das Absenden auf.
  document.querySelectorAll('#auto .nur-sprit input').forEach((x) => { x.disabled = elektro; });
  document.querySelectorAll('#auto .nur-strom input').forEach((x) => { x.disabled = !elektro; });
  const auto = { ...raw, tankL: Number(raw.tankL), consumption: Number(String(raw.consumption).replace(',', '.')) };
  const zahl = (k) => Number(String(raw[k]).replace(',', '.'));
  const valid = elektro ? Object.entries(AKKU_GRENZEN).every(([k, [min, max]]) => zahl(k) >= min && zahl(k) <= max)
    : auto.tankL >= 10 && auto.tankL <= 150 && auto.consumption >= 2 && auto.consumption <= 30;
  const shown = valid ? (elektro ? normalizeAuto(raw) : auto) : loadAuto();
  $('#settings-summary').textContent = autoLabel(shown);
  $('#anhaenger-mehr').hidden = !ANHAENGER[raw.anhaenger];
  $('#reifen-hint').hidden = !raw.reifenKmh;
  const rangeVal = form.elements.rangeKm.value;
  if (elektro) {
    $('#auto-fill').textContent = valid
      ? `Voller Akku reicht etwa ${fullRangeKm(raw).toLocaleString('de-DE')} km. Statt Tankstellen plant die App Schnelllader ein. Der Akku zählt mit der nutzbaren Größe, die Ladeleistung steht als „DC“ in den Daten deines Autos.`
      : 'Bitte Akku (10 bis 250 kWh), Verbrauch (8 bis 80 kWh/100 km) und Ladeleistung (20 bis 500 kW) prüfen.';
    return;
  }
  const fill = fillLiters(shown, rangeVal === '' ? null : Number(rangeVal));
  $('#auto-fill').textContent = !valid
    ? 'Bitte Tankgröße (10 bis 150 l) und Verbrauch (2 bis 30 l/100 km) prüfen.'
    : `Voller Tank reicht etwa ${fullRangeKm(shown).toLocaleString('de-DE')} km. `
      + (fill.estimated
        ? `Ohne Restreichweite rechnen wir mit ${fill.liters} l Füllmenge (Tank fast leer).`
        : `Bei ${Number(rangeVal).toLocaleString('de-DE')} km Restreichweite passen noch etwa ${fill.liters} l rein.`);
}

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

function formatDuration(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', isError);
  // Laufende Schritte enden mit „…“ und bekommen einen Lade-Kreisel.
  statusEl.classList.toggle('loading', !isError && text.endsWith('…'));
}
