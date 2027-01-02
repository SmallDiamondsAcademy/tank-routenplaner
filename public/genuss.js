// Genussrouten: Ausflug für einen halben Tag, einen Tag oder das Wochenende. Verbindet besondere Hofläden
// (Saison-Specials, Hoffeste, eigene Preisliste) mit Unternehmungen in der Nähe (Aussicht, Burg, Museum, See,
// Natur) zu einer Rundfahrt mit Uhrzeiten. Start per Live-Fahrt oder Probefahrt.
// Jeder Stopp lässt sich tauschen, weglassen oder ergänzen; die Uhrzeiten rechnet die App jedes Mal neu.
// Fertige Ausflüge kann man als Geschenkkarte verschicken (geschenk.js), geschenkte ab dem eigenen Start planen.
// Gespeichert wird nur auf diesem Gerät: eingetippter Startort, Dauer, Tag und Interessen (nie der GPS-Standort).
import { zeigeTeil } from './beutezug.js';
import { ARTEN as ERZEUGER, artIcon, artName, ortText } from './hof-arten.js';
import { ARTEN, DAUER, HOF_ARTEN, PAUSE_MINUTEN, ausflugTage, brauchtZeiten, fernster, planeStopps, planeTag, regionenBei, weitereVorschlaege, zeitenAm } from './genuss-core.js';
import { bestaetigtSchild, fahrtkosten, oeffnungDeutsch, zeitenText } from './hof-core.js';
import { ausHash, entpacke, packe, dauerText, themenText, mitFrischenDaten, umkreis } from './geschenk-core.js';
import { verschenke } from './geschenk.js';
import { merkeGeschenk } from './geschenk-merken.js';
import { installierKasten } from './installieren.js';
import { datenschutzBereit } from './datenschutz-zustimmung.js';
import { hoefeMitFesten, festZeile } from './hof-feste.js';
import { REGIONEN, TEILE } from './regionen.js';
import { specialBoxHtml, festBoxHtml } from './hoflaeden.js';
import { loadAuto } from './auto.js';
import { mitAnhaenger } from './gespann-core.js';
import { holeStandort, standortFehlerText } from './geo-hilfe.js';
import { startGenuss } from './live.js';
import { merkKnopf } from './liebling.js';
import { kontaktHtml } from './hof-kontakt.js';
import { hofPfad } from './hof-seite-core.js';
import { hilfeKnopf } from './hilfe-inhalt.js';
import { ergaenzeLaden, ladenHinweisHtml, ladenHtml, ladenAn, schalterHtml } from './laden.js';
import { saeuleText } from './laden-core.js';
import { preisText } from './kinder-core.js';

export const GENUSS_KEY = 'tankplaner-genuss';
const GESCHENK_KEY = 'tankplaner-geschenk'; // sessionStorage: nur bis der Tab zugeht
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const kmText = (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });
const WOCHENTAG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const WANN = { heute: 'Heute', samstag: 'Samstag', sonntag: 'Sonntag', datum: 'Anderer Tag' };
const MAX_STOPPS = 8; // so viele Zwischenziele erlaubt /api/route

const STANDORT = 'standort'; // Auswahl „Aktueller Standort“ in der Gegend-Liste, wird nicht gespeichert
const START_LEER = 'Mein Standort oder Ort';
const START_GESCHENK = 'z. B. Wohnort der Beschenkten';
let gpsStart = null; // { label, coord } aus „Mein Standort“
let ergebnis = null; // { start, tage: [{ ...plan, route }], alle, ziele, raus, … }
let beschaeftigt = false;
const melden = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
const VERSCHENKEN = ['#verschenken', '#verschenken-los']; // der geteilte Link und der Knopf auf der Seite /verschenken
let schenken = false; // über „Zeit verschenken“ gekommen: der Bereich spricht vom Geschenk
// Vor allem anderen lesen: Beim Reiterwechsel räumt die App den Teil hinter dem # auf.
const startHash = typeof location === 'undefined' ? '' : location.hash;
let karten = [];

export function setupGenuss() {
  const el = $('#genuss');
  if (!el) return;
  const saved = loadSaved();
  const interessen = new Set(saved.interessen || Object.keys(ARTEN).filter((id) => !ARTEN[id].wunsch));
  const hofArten = new Set(saved.hofArten || HOF_ARTEN);
  const heute = isoTag(new Date());
  el.innerHTML = `
    <div id="genuss-schenk-modus" class="genuss-geschenk" hidden>
      <h2><span class="h-icon" aria-hidden="true">🎁</span> Zeit verschenken ${hilfeKnopf('verschenken')}</h2>
      <p>Plane hier den Ausflug, den du verschenken möchtest. Danach schreibst du deinen Gruß und verschickst ihn als Geschenkkarte.</p>
      <button type="button" class="primary compact" data-schenk-thema>Überraschungstag nach Themen</button>
      <button type="button" class="ghost compact" data-schenk-ende>Doch für mich selbst planen</button>
    </div>
    <h2 data-nur-selbst><span class="h-icon" aria-hidden="true">🍯</span> Genussrouten ${hilfeKnopf('genuss')}</h2>
    <p class="meta" data-nur-selbst>Eine Rundfahrt mit Uhrzeiten: besondere Hofläden, dazu Burgen, Museen, Seen und Aussicht in der Nähe.</p>
    <div id="genuss-geschenk" class="genuss-geschenk" hidden></div>
    <button type="button" class="primary genuss-jetzt" data-nur-selbst data-genuss-jetzt>📍 Was ist jetzt bei mir offen?</button>
    <p class="meta genuss-oder" data-nur-selbst>Oder stell dir den Ausflug selbst zusammen:</p>
    <form id="genuss-form" class="tour-form genuss-form">
      <label>Start und Ziel <input name="start" placeholder="${START_LEER}" autocomplete="street-address" value="${esc(saved.start || '')}"></label>
      <div class="row genuss-start-knoepfe">
        <button type="button" class="ghost compact" data-genuss-gps>📍 Mein Standort</button>
        <label class="genuss-region">oder eine Gegend entdecken
          <select name="region"><option value="">wählen …</option><option value="${STANDORT}">📍 Aktueller Standort</option>${gegendenHtml(saved.region)}</select>
        </label>
      </div>
      <fieldset class="genuss-wahl"><legend>Wie lange?</legend>
        ${Object.entries(DAUER).map(([id, d]) => `<label class="hof-check"><input type="radio" name="dauer" value="${id}" ${(saved.dauer || 'tag') === id ? 'checked' : ''}> <span>${esc(d.label)}</span></label>`).join('')}
      </fieldset>
      <fieldset class="genuss-wahl" data-genuss-wann><legend>Wann?</legend>
        ${Object.entries(WANN).map(([id, t]) => `<label class="hof-check"><input type="radio" name="wann" value="${id}" ${(saved.wann || 'samstag') === id ? 'checked' : ''}> <span>${t}</span></label>`).join('')}
        <label class="genuss-datum" hidden>Datum <input type="date" name="datum" min="${heute}" value="${heute}"></label>
      </fieldset>
      <details class="genuss-mehr"><summary>Genauer wählen: Ziele, Höfe, Laden</summary>
      <fieldset class="genuss-wahl"><legend>Was magst du unterwegs?</legend>
        ${Object.entries(ARTEN).map(([id, a]) => `<label class="hof-check"><input type="checkbox" name="interesse" value="${id}" ${interessen.has(id) ? 'checked' : ''}> <span>${a.icon} ${esc(a.label)}</span></label>`).join('')}
      </fieldset>
      <fieldset class="genuss-wahl"><legend>Wo möchtest du einkaufen?</legend>
        ${HOF_ARTEN.map((id) => `<label class="hof-check"><input type="checkbox" name="hofart" value="${id}" ${hofArten.has(id) ? 'checked' : ''}> <span>${ERZEUGER[id].icon} ${esc(ERZEUGER[id].mehrere)}</span></label>`).join('')}
      </fieldset>
      <fieldset class="genuss-wahl"><legend>Laden und genießen</legend>${schalterHtml()}</fieldset>
      </details>
      <button type="submit" class="primary">Genussroute planen</button>
    </form>
    <p id="genuss-status" class="meta" role="status" aria-live="polite"></p>
    <div id="genuss-result" hidden></div>`;

  const form = el.querySelector('#genuss-form');
  const wannBox = el.querySelector('[data-genuss-wann]');
  const dauerWechsel = () => {
    wannBox.hidden = form.elements.dauer.value === 'wochenende';
    wannBox.querySelector('.genuss-datum').hidden = form.elements.wann.value !== 'datum';
  };
  form.addEventListener('change', (e) => { if (e.target.name === 'dauer' || e.target.name === 'wann') dauerWechsel(); });
  dauerWechsel();
  form.elements.start.addEventListener('input', () => { gpsStart = null; if (form.elements.start.value || form.elements.region.value === STANDORT) form.elements.region.value = ''; });
  form.elements.region.addEventListener('change', () => {
    if (form.elements.region.value === STANDORT) { useGps(form); return; }
    if (!form.elements.region.value && gpsStart) { form.elements.start.value = ''; gpsStart = null; }
    if (form.elements.region.value) { form.elements.start.value = ''; gpsStart = null; status(''); }
  });
  el.querySelector('[data-genuss-gps]').addEventListener('click', () => useGps(form));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    plan(form);
  });
  el.querySelector('#genuss-result').addEventListener('click', onResultClick);
  window.addEventListener('tankplaner:laden', async () => {
    const tour = ergebnis;
    if (!tour || tour.geheim || beschaeftigt) return;
    await ergaenzeLaden(tour.alle, tour.ziele, tour.tage.flatMap((t) => t.stopps.map((s) => s.item)));
    if (ergebnis === tour && !beschaeftigt) render({ springe: false });
  });
  el.querySelector('[data-genuss-jetzt]').addEventListener('click', async () => {
    if (beschaeftigt) return;
    form.elements.dauer.value = new Date().getHours() < 12 ? 'tag' : 'halb';
    form.elements.wann.value = 'heute';
    dauerWechsel();
    form.elements.region.value = STANDORT;
    if (await useGps(form)) plan(form);
  });
  // Von der Startseite: Ausflug für sich selbst, ein früherer Geschenk-Modus gilt dann nicht mehr.
  window.addEventListener('tankplaner:ausflug', () => { schenkModus(false); zeigen(); });
  const zeigen = () => {
    zeigeTeil('genuss');
    document.querySelector('.tab[data-tab="einkauf"]')?.click();
    setTimeout(() => el.scrollIntoView({ block: 'start' }), 50);
  };
  const schenkModus = (an) => {
    // Ein Geschenk beginnt bei den Beschenkten: den eigenen Standort nicht aus einer früheren Planung übernehmen.
    if (an && !schenken && (gpsStart || form.elements.region.value === STANDORT)) {
      gpsStart = null;
      form.elements.start.value = '';
      form.elements.region.value = '';
    }
    schenken = an;
    form.elements.start.placeholder = an ? START_GESCHENK : START_LEER;
    melden('tankplaner:schenkmodus');
    el.querySelector('#genuss-schenk-modus').hidden = !an;
    el.querySelectorAll('[data-nur-selbst]').forEach((x) => { x.hidden = an; });
    form.querySelector('[type=submit]').textContent = an ? 'Ausflug zum Verschenken planen' : 'Genussroute planen';
    if (ergebnis) render({ springe: false });
  };
  const verschenken = () => {
    zeigen();
    schenkModus(true);
    // Der Reiterwechsel räumt die Adresse auf. Hier bleibt sie stehen, damit ein Neuladen (auch nach einem Update) wieder hier landet.
    history.replaceState(null, '', `${location.pathname}${VERSCHENKEN[1]}`);
  };
  el.querySelector('[data-schenk-ende]').addEventListener('click', () => { schenkModus(false); zeigen(); });
  el.querySelector('[data-schenk-thema]').addEventListener('click', () => melden('tankplaner:ueberraschung', { schenken: true }));
  // Von der Startseite oder Hilfe: Überraschungstag für sich selbst.
  window.addEventListener('tankplaner:ueberraschung', (e) => { if (!e.detail?.schenken) schenkModus(false); });
  if (VERSCHENKEN.includes(startHash)) verschenken();
  const empfangen = (g) => { schenkModus(false); zeigen(); try { sessionStorage.setItem(GESCHENK_KEY, packe(g)); } catch { /* egal */ } merkeGeschenk(g); setupEmpfang(g); };
  const ausLink = ausHash(startHash);
  let gemerkt = null; // nach einem automatischen Update der App: das Geschenk bleibt da
  try { gemerkt = entpacke(sessionStorage.getItem(GESCHENK_KEY)); } catch { /* egal */ }
  if (ausLink) datenschutzBereit().then(() => empfangen(ausLink));
  else if (gemerkt) setupEmpfang(gemerkt);
  window.addEventListener('hashchange', () => {
    const g = ausHash(location.hash);
    if (g) empfangen(g);
    else if (VERSCHENKEN.includes(location.hash)) verschenken();
  });
}

function gegendenHtml(gewaehlt) {
  return TEILE.map((teil) => `<optgroup label="${esc(teil)}">${REGIONEN.filter((r) => r.teil === teil)
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    .map((r) => `<option value="${esc(r.id)}" ${gewaehlt === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</optgroup>`).join('');
}

function useGps(form) {
  const f = form.elements;
  if (!navigator.geolocation) {
    f.region.value = '';
    status('Dein Gerät gibt keinen Standort heraus.', true);
    return Promise.resolve(false);
  }
  gpsStart = null;
  f.start.value = '';
  f.region.value = STANDORT;
  status('Bestimme deinen Standort …');
  return holeStandort().then(
    (pos) => {
      if (f.region.value !== STANDORT) return false; // inzwischen etwas anderes gewählt
      gpsStart = { label: 'Mein Standort', coord: [pos.coords.longitude, pos.coords.latitude] };
      f.start.value = 'Mein Standort';
      status('');
      return true;
    },
    (err) => {
      if (f.region.value !== STANDORT) return false;
      f.region.value = '';
      status(standortFehlerText(err), true);
      return false;
    },
  );
}

async function startOrt(form) {
  if (gpsStart) return gpsStart;
  if (form.elements.region.value === STANDORT) throw new Error('Dein Standort wird noch bestimmt. Tippe gleich noch einmal auf „Genussroute planen“.');
  const region = REGIONEN.find((r) => r.id === form.elements.region.value);
  if (region) return { label: region.name, coord: [region.lng, region.lat], region: true };
  const text = form.elements.start.value.trim();
  if (text) return ort(text);
  if (schenken) throw new Error('Gib ein, wo der Ausflug für die Beschenkten starten soll, oder wähle eine Gegend.');
  // Nichts eingetragen: ab dem aktuellen Standort. Wer währenddessen doch etwas einträgt, bekommt das.
  if (await useGps(form)) return gpsStart;
  return form.elements.start.value.trim() || form.elements.region.value ? startOrt(form) : null;
}

/** Wird gerade ein Geschenk geplant? Dann gilt der eigene Standort nicht als Start. */
export const istSchenken = () => schenken;

export async function ort(text) {
  const body = await getJson(`/api/geocode?q=${encodeURIComponent(text)}`);
  if (!body.results?.length) throw new Error(`„${text}“ wurde nicht gefunden.`);
  return body.results[0];
}

export const isoTag = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

async function plan(form) {
  if (beschaeftigt) return;
  const f = form.elements;
  const dauer = f.dauer.value || 'tag';
  const wann = f.wann.value || 'samstag';
  const gewaehlt = (name) => new Set([...form.querySelectorAll(`input[name="${name}"]:checked`)].map((c) => c.value));
  const interessen = gewaehlt('interesse');
  const hofArten = gewaehlt('hofart');
  if (!interessen.size && !hofArten.size) return status('Hake mindestens eine Sache an, die du magst.', true);
  if (dauer !== 'wochenende' && wann === 'datum' && !(f.datum.value >= isoTag(new Date()))) return status('Wähle ein Datum ab heute.', true);
  saveSaved({ start: gpsStart ? '' : f.start.value.trim(), region: f.region.value === STANDORT ? '' : f.region.value, dauer, wann, interessen: [...interessen], hofArten: [...hofArten] });
  await arbeite(async () => {
    platziere(null);
    $('#genuss-result').hidden = true;
    status('Suche den Startort …');
    const start = await startOrt(form);
    if (!start) return; // Standort nicht verfügbar, die Meldung steht schon da
    const auto = loadAuto();
    status('Suche besondere Hofläden und schöne Ziele in der Gegend …');
    const data = await getJson(`/api/genuss?lat=${start.coord[1]}&lon=${start.coord[0]}&km=${DAUER[dauer].km}&fuel=${auto.fuel}`);
    await ergaenzeLaden(data.hoflaeden, data.ziele);
    const tage = dauer === 'wochenende' ? ausflugTage('wochenende') : ausflugTage(wann === 'datum' ? f.datum.value : wann);
    ergebnis = { start, um: start.coord, tage: [], auto, sprit: data.sprit, alle: data.hoflaeden || [], ziele: data.ziele || [], fehlt: data.fehlt || [], dauer, interessen, hofArten, raus: new Set() };
    status('Berechne die Strecke …');
    for (const datum of tage) {
      const i = ergebnis.tage.length;
      ergebnis.tage.push({ stopps: [], datum });
      const waehle = (faktor) => planeTag({
        start: start.coord, hoefe: ergebnis.alle, ziele: ergebnis.ziele, datum, dauer, interessen, hofArten, faktor,
        ausschluss: new Set([...ergebnis.raus, ...andereTage(i)]),
      });
      ergebnis.tage[i] = await mitStrecke(waehle);
    }
    status('');
    if (ergebnis.tage.every((t) => !t.stopps.length)) {
      const spaet = wann === 'heute' && dauer !== 'wochenende' && new Date().getHours() >= 17;
      $('#genuss-result').innerHTML = `<p>${spaet ? 'Für heute ist es dafür zu spät. Wähle Samstag, Sonntag oder einen anderen Tag.'
        : `Rund um ${esc(start.label)} hat die App für diese Auswahl nichts Passendes gefunden. Versuch „Ganzer Tag“, einen anderen Tag oder mehr Interessen.`}</p>`;
      $('#genuss-result').hidden = false;
      ergebnis = null;
      return;
    }
    render();
  });
}

const andereTage = (i) => ergebnis.tage.flatMap((t, n) => (n === i ? [] : t.stopps.map((s) => s.item.id)));

// Immer nur eine Berechnung zur Zeit; Fehler landen in der Statuszeile.
const arbeite = (tun) => exklusiv(tun).catch((err) => status(err.message, true));

export async function exklusiv(tun) {
  if (beschaeftigt) return;
  beschaeftigt = true;
  document.querySelectorAll('#genuss button').forEach((b) => { b.disabled = true; });
  try {
    await tun();
  } finally {
    beschaeftigt = false;
    document.querySelectorAll('#genuss button').forEach((b) => { b.disabled = false; });
  }
}

// Echte Strecke zum Plan holen. `planen(faktor)` liefert den Plan; `faktor` gleicht die geschätzte an die echte Fahrzeit an.
// Führt zu einem Stopp keine Straße, kommt er auf die Liste `raus`, und es wird neu geplant.
async function mitStrecke(planen, { fest = false } = {}) {
  let faktor = 1;
  let t = planen(faktor);
  for (let versuch = 0; versuch < 6 && t.stopps.length; versuch++) {
    let route;
    try {
      const start = ergebnis.start.coord;
      route = mitAnhaenger(await getJson('/api/route', { start, end: start, via: t.stopps.map((s) => [s.item.lng, s.item.lat]), ausflug: true }), loadAuto());
    } catch (err) {
      const weg = t.stopps[err.punkt];
      if (!weg) return { ...t, route: null }; // ohne echte Strecke bleibt die Schätzung
      ergebnis.raus.add(weg.item.id);
      t = planen(faktor);
      continue;
    }
    const echt = (faktor * route.durationMin) / Math.max(1, t.fahrMin);
    if (!fest && echt > 2.5 && t.stopps.length > 2 && versuch < 5) {
      // Dazwischen liegt eine Fähre oder ein Berg: lieber etwas auf dieser Seite.
      ergebnis.raus.add(fernster(ergebnis.start.coord, t.stopps).item.id);
      t = planen(faktor);
      continue;
    }
    const genau = Math.min(2.5, Math.max(0.6, echt));
    if (Math.abs(genau / faktor - 1) < 0.08) return { ...t, route };
    const neu = planen(genau);
    const gleich = neu.stopps.length === t.stopps.length && neu.stopps.every((s, i) => s.item.id === t.stopps[i].item.id);
    if (gleich || versuch === 5) return { ...(gleich ? neu : t), route };
    faktor = genau;
    t = neu;
  }
  return { ...t, route: null };
}

// Tag i mit genau diesen Stopps neu rechnen (nach Tauschen, Weglassen, Dazunehmen oder bei einem Geschenk).
const mitStopps = (i, stopps) => mitStrecke((faktor) => {
  const da = stopps.filter((s) => !ergebnis.raus.has(s.item.id));
  const { datum } = ergebnis.tage[i];
  return da.length ? planeStopps({ start: ergebnis.start.coord, stopps: da, datum, dauer: ergebnis.dauer, faktor }) : { stopps: [], datum };
}, { fest: true });

const vorschlaege = (i, max) => weitereVorschlaege({
  start: ergebnis.start.coord, um: ergebnis.um, hoefe: ergebnis.alle, ziele: ergebnis.ziele, plan: ergebnis.tage[i], dauer: ergebnis.dauer,
  interessen: ergebnis.interessen, hofArten: ergebnis.hofArten, ausschluss: new Set([...ergebnis.raus, ...andereTage(i)]), max,
});

function aendere(i, art, id) {
  const t = ergebnis.tage[i];
  const alt = t.stopps.find((s) => s.item.id === id);
  const rest = t.stopps.filter((s) => s !== alt);
  let stopps = rest;
  if (art === 'dazu') {
    const neu = vorschlaege(i, 4).find((v) => v.item.id === id);
    if (!neu) return;
    if (t.stopps.length >= MAX_STOPPS) return status(`Mehr als ${MAX_STOPPS} Stopps passen nicht in einen Tag.`, true);
    stopps = [...t.stopps, neu];
  } else if (!alt) {
    return;
  }
  if (art === 'weg' && !rest.length) return status('Ein Stopp muss bleiben.', true);
  if (art === 'tausch') {
    // Der beste Vorschlag gleicher Sorte, der bei der Ankunft auch offen hat.
    const passt = vorschlaege(i, 8).filter((v) => v.typ === alt.typ).find((v) => {
      const p = planeStopps({ start: ergebnis.start.coord, stopps: [...rest, v], datum: t.datum, dauer: ergebnis.dauer });
      return !p.stopps.some((s) => s.item.id === v.item.id && (s.offen === false || s.dunkel));
    });
    if (!passt) return status('In der Nähe gibt es an dem Tag nichts anderes, das passt.', true);
    stopps = [...rest, passt];
  }
  arbeite(async () => {
    status('Rechne den Ausflug neu …');
    const vorher = new Set(ergebnis.raus);
    if (art !== 'dazu') ergebnis.raus.add(id);
    const neu = await mitStopps(i, stopps);
    if (!neu.stopps.length || (art === 'dazu' && ergebnis.raus.has(id))) {
      ergebnis.raus = new Set([...vorher, id]);
      return status('Dorthin führt leider keine Straße.', true);
    }
    ergebnis.tage[i] = neu;
    render({ springe: false });
    status('Ausflug angepasst.');
  });
}

// ---------- Überraschungstag (Fenster „Lass dich leiten“ in ueberraschung.js) ----------

// Rechnet einen Überraschungstag durch. `waehle(data)` liefert planen(faktor) aus den Orten der Gegend. → Tour wie `ergebnis`.
// Für den Kindertag: `filter` sucht die Ziele aus, `waehlbar` sagt, was beim Tauschen in Frage kommt, `ort` den Bereich.
export async function ueberrasche({ start, datum, dauer, km, themen, waehle, melde, filter = (z) => z, waehlbar = {}, ort: bereich = null }) {
  let tour = null;
  await exklusiv(async () => {
    $('#genuss-result').hidden = true;
    melde('Ich schaue mich in der Gegend um …');
    const auto = loadAuto();
    const data = await getJson(`/api/genuss?lat=${start.coord[1]}&lon=${start.coord[0]}&km=${km}&fuel=${auto.fuel}`);
    data.ziele = filter(data.ziele || []);
    await ergaenzeLaden(data.hoflaeden, data.ziele);
    const raus = new Set();
    ergebnis = { start, um: start.coord, tage: [{ stopps: [], datum }], auto, sprit: data.sprit, alle: data.hoflaeden || [], ziele: data.ziele || [], fehlt: data.fehlt || [], dauer, interessen: null, hofArten: null, ...waehlbar, raus, themen, bereich, geheim: true };
    melde('Ich packe deine Überraschung …');
    ergebnis.tage[0] = await mitStrecke(waehle({ hoefe: ergebnis.alle, ziele: ergebnis.ziele, ausschluss: raus }));
    tour = ergebnis;
    await ladeWissen(tour);
  });
  return tour;
}

// Kurztexte aus Wikipedia dazuholen. Fehlen sie, fehlt nur der Text.
async function ladeWissen(tour) {
  const ziele = tour.tage.flatMap((t) => t.stopps.map((s) => s.item)).filter((it) => /^de:/.test(it.wiki || ''));
  if (!ziele.length) return;
  const { texte = {} } = await getJson(`/api/wissen?${ziele.slice(0, 6).map((it) => `wiki=${encodeURIComponent(it.wiki)}`).join('&')}`).catch(() => ({}));
  for (const it of ziele) if (texte[it.wiki]) it.wissen = texte[it.wiki];
}

/** Tour aufdecken: wie eine Genussroute anzeigen, mit Karte, Tauschen und Verschenken. */
export function zeigeTour(tour) {
  ergebnis = tour;
  tour.geheim = false;
  status('');
  render();
}

// ---------- Geschenkter Ausflug ----------

// Stopps von einer Karte ab eigenem Start und Tag planen, mit frischen Öffnungszeiten.
export async function planeGeschenk(g, start, tag1, melde = status) {
  melde('Suche Öffnungszeiten und Strecke …');
  const auto = loadAuto();
  const u = umkreis(g.tage.flat());
  // Ohne frische Daten geht es mit dem weiter, was auf der Karte steht.
  const data = await getJson(`/api/genuss?lat=${u.lat}&lon=${u.lng}&km=${u.km}&fuel=${auto.fuel}`).catch(() => ({ fehlt: ['hoefe', 'kultur', 'natur'] }));
  const t0 = new Date(`${tag1}T12:00:00`);
  const datum = (i) => isoTag(new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + i, 12));
  ergebnis = { start, um: [u.lng, u.lat], tage: g.tage.map((_, i) => ({ stopps: [], datum: datum(i) })), auto, sprit: data.sprit, alle: data.hoflaeden || [], ziele: data.ziele || [], fehlt: data.fehlt || [], dauer: g.dauer, interessen: null, hofArten: null, raus: new Set(), geschenk: g, themen: g.themen, geheim: Boolean(g.geheim) };
  for (let i = 0; i < g.tage.length; i++) ergebnis.tage[i] = await mitStopps(i, mitFrischenDaten(g.tage[i], data));
  await ergaenzeLaden(ergebnis.alle, ergebnis.ziele, ergebnis.tage.flatMap((t) => t.stopps.map((s) => s.item)));
  await ladeWissen(ergebnis);
  return ergebnis;
}

function setupEmpfang(g) {
  const box = $('#genuss-geschenk');
  const samstag = ausflugTage('samstag')[0];
  box.innerHTML = `
    <h3>🎁 ${g.von ? `Ein Geschenk von ${esc(g.von)}` : 'Dein Geschenk'}</h3>
    <p>${esc(g.geheim ? `Ein Überraschungstag${g.themen ? ` mit ${themenText(g)}` : ''}, ${dauerText(g)}.` : g.gegend ? `Ein Ausflug: ${g.gegend}, ${dauerText(g)}.` : `Ein Ausflug, ${dauerText(g)}.`)} Sag nur noch, wo und wann ihr startet.</p>
    <form class="tour-form">
      <label>Start und Ziel <input name="start" placeholder="z. B. deine Adresse oder ein Ort" autocomplete="street-address"></label>
      <button type="button" class="ghost compact" data-geschenk-gps>📍 Mein Standort</button>
      <label>${g.tage.length > 1 ? 'Erster Tag' : 'Tag'} <input type="date" name="datum" required min="${isoTag(new Date())}" value="${samstag}"></label>
      <button type="submit" class="primary">Geschenk einlösen</button>
    </form>
    <div class="installieren" hidden></div>`;
  box.hidden = false;
  installierKasten(box.querySelector('.installieren'), {
    text: 'Leg die Goldroute zu deinen Apps, dann findest du dein Geschenk jederzeit wieder.',
    iphone: 'Dein Geschenk öffnest du am iPhone weiter über den Link in deiner Nachricht.',
  });
  const form = box.querySelector('form');
  let gps = null;
  form.elements.start.addEventListener('input', () => { gps = null; });
  box.querySelector('[data-geschenk-gps]').addEventListener('click', () => {
    status('Bestimme deinen Standort …');
    holeStandort().then((pos) => {
      gps = { label: 'Mein Standort', coord: [pos.coords.longitude, pos.coords.latitude] };
      form.elements.start.value = gps.label;
      status('');
    }, (err) => status(standortFehlerText(err), true));
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = form.elements.start.value.trim();
    if (!text) return status('Gib einen Startort ein oder nimm deinen Standort.', true);
    const tag1 = form.elements.datum.value;
    arbeite(async () => {
      platziere(null);
      $('#genuss-result').hidden = true;
      const tour = await planeGeschenk(g, gps || await ort(text), tag1);
      status('');
      if (g.geheim) return melden('tankplaner:geheim', tour); // die Ziele bleiben verdeckt
      render();
    });
  });
}

export const tagName = (datum) => {
  const d = new Date(`${datum}T12:00:00`);
  return `${WOCHENTAG[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}.`;
};

// Offen bei der Ankunft? Und was steht für genau diesen Tag in der Karte?
function offenSchild(s) {
  if (s.dunkel) return '<span class="badge">dann schon dunkel</span>';
  if (s.offen === true) return '<span class="badge good">dann offen</span>';
  if (s.offen === false) return '<span class="badge warn">hat dann zu</span>';
  return '';
}

export function zeitenZeile(it, datum) {
  const amTag = zeitenAm(it, datum);
  const alle = zeitenText(it);
  const tag = WOCHENTAG[new Date(`${datum}T12:00:00`).getDay()];
  if (amTag) return `<div class="meta"><strong>${tag}: ${esc(amTag)}</strong>${alle && amTag !== 'rund um die Uhr' ? ` <span class="small">(${esc(alle)})</span>` : ''}</div>`;
  return alle ? `<div class="meta">Geöffnet: ${esc(alle)}</div>` : '';
}

// Zum Nachsehen, auch wenn der Anbieter keine Webseite hat: der Eintrag in OpenStreetMap.
export function kartenLinkHtml(it) {
  const m = /^osm-(node|way|relation)-(\d+)$/.exec(it.id || '');
  return m ? `<a href="https://www.openstreetmap.org/${m[1]}/${m[2]}" target="_blank" rel="noopener">Auf der Karte ansehen</a>` : '';
}

export function wikiLink(it) {
  if (!it.wiki || !/^[a-z]{2,3}:/.test(it.wiki)) return '';
  const url = `https://${it.wiki.split(':')[0]}.wikipedia.org/wiki/${encodeURIComponent(it.wiki.slice(it.wiki.indexOf(':') + 1).replace(/ /g, '_'))}`;
  return `<a href="${esc(url)}" target="_blank" rel="noopener">Wikipedia</a>`;
}

export const hofName = (it) => (it.eingetragen ? `<a href="${esc(hofPfad({ id: it.id.replace(/^hof-/, ''), name: it.name }))}" target="_blank" rel="noopener">${esc(it.name)}</a>` : esc(it.name));

function stoppHtml(s, tag, datum) {
  const it = s.item;
  const pause = s.pauseUm ? `<li class="genuss-pause"><span class="genuss-zeit">${esc(s.pauseUm)}</span> <span>🥪 Mittagspause, ${PAUSE_MINUTEN} Min. Picknick mit dem Eingekauften oder einkehren.</span></li>` : '';
  const knoepfe = `<div class="genuss-stopp-knoepfe">
    <button type="button" class="link-btn" data-aendern="tausch" data-tag="${tag}" data-id="${esc(it.id)}" aria-label="${esc(it.name)} tauschen">Tauschen</button>
    <button type="button" class="link-btn" data-aendern="weg" data-tag="${tag}" data-id="${esc(it.id)}" aria-label="${esc(it.name)} weglassen">Weglassen</button>${merkKnopf(it)}</div>`;
  if (s.typ === 'hof') {
    const gruende = (s.gruende || []).filter((g) => g !== 'Bio' && !/^[🎁🎪]/u.test(g)).slice(0, 3);
    const wo = [it.adresse, ortText(it)].filter(Boolean).join(', ');
    return `${pause}<li class="genuss-stopp genuss-hof">
      <div class="genuss-zeit">${esc(s.ankunft)}</div>
      <div>
        <div class="hof-head"><strong>${artIcon(it)} ${hofName(it)}</strong>
          ${it.bio ? '<span class="badge good">Bio</span>' : ''} ${bestaetigtSchild(it)} ${offenSchild(s)}</div>
        <div class="meta">${esc([artName(it), ...gruende].join(' · '))}</div>
        ${specialBoxHtml(it)}${festBoxHtml(it)}
        ${it.mehr ? `<div class="meta">Spezialitäten: ${esc(it.mehr)}</div>` : it.beschreibung && !/^https?:\S+$/.test(it.beschreibung) ? `<div class="meta">${esc(it.beschreibung)}</div>` : ''}
        ${zeitenZeile(it, datum) || '<div class="meta">Öffnungszeiten nicht bekannt, bitte vorher nachfragen.</div>'}
        ${ladenHtml(it)}
        ${kontaktHtml(it)}
        <div class="meta small">ca. ${s.bleibMin} Min${wo ? ` · ${esc(wo)}` : ''}${kartenLinkHtml(it) ? ` · ${kartenLinkHtml(it)}` : ''}</div>
        ${knoepfe}
      </div></li>`;
  }
  const a = ARTEN[it.art] || { icon: '📍', label: '' };
  const links = [wikiLink(it), it.website && `<a href="${esc(it.website)}" target="_blank" rel="noopener">Webseite</a>`, kartenLinkHtml(it)].filter(Boolean);
  return `${pause}<li class="genuss-stopp genuss-ziel">
    <div class="genuss-zeit">${esc(s.ankunft)}</div>
    <div>
      <div class="hof-head"><strong>${a.icon} ${esc(it.name)}</strong> <span class="badge">${esc(it.was || a.label)}</span> ${offenSchild(s)} ${preisText(it) ? `<span class="badge">${preisText(it)}</span>` : ''}</div>
      ${it.wissen ? `<div class="meta">${esc(it.wissen)}</div>` : it.beschreibung ? `<div class="meta">${esc(it.beschreibung)}</div>` : ''}
      ${zeitenZeile(it, datum) || (it.art === 'burg' ? '<div class="meta">Von außen ansehen. Ob man hineinkommt, bitte vorher prüfen.</div>' : brauchtZeiten(it) ? '<div class="meta">Öffnungszeiten nicht bekannt, bitte vorher prüfen.</div>' : '')}
      ${ladenHtml(it)}
      ${it.ab || it.wc ? `<div class="meta">${[it.ab && `Ab ${it.ab} Jahren`, it.wc && 'Toilette vorhanden'].filter(Boolean).join(' · ')}</div>` : ''}
      <div class="meta small">ca. ${s.bleibMin} Min${links.length ? ` · ${links.join(' · ')}` : ''}</div>
      ${knoepfe}
    </div></li>`;
}

// „Das geht auch“: was an dem Tag sonst noch offen ist, zum Dazunehmen.
function vorschlaegeHtml(i) {
  const { datum } = ergebnis.tage[i];
  const liste = vorschlaege(i, 4);
  if (!liste.length) return '';
  return `<details class="genuss-mehr"><summary>Das geht an dem Tag auch in der Nähe (${liste.length})</summary>
    <ul>${liste.map((v) => {
      const it = v.item;
      const hof = v.typ === 'hof';
      const zeit = zeitenAm(it, datum);
      const link = it.website ? `<a href="${esc(it.website)}" target="_blank" rel="noopener">Webseite</a>` : (!hof && wikiLink(it)) || kartenLinkHtml(it);
      return `<li><div><strong>${hof ? artIcon(it) : ARTEN[it.art]?.icon || '📍'} ${hof ? hofName(it) : esc(it.name)}</strong>
        <div class="meta">${[esc(hof ? artName(it) : it.was || ARTEN[it.art]?.label), hof && esc(ortText(it)), zeit ? `offen: ${esc(zeit)}` : (hof || brauchtZeiten(it)) && 'Zeiten nicht bekannt', !hof && preisText(it), ladenAn() && it.laden?.fuss && '⚡ Laden zu Fuß erreichbar', link].filter(Boolean).join(' · ')}</div></div>
        <button type="button" class="ghost compact" data-aendern="dazu" data-tag="${i}" data-id="${esc(it.id)}" aria-label="${esc(it.name)} dazunehmen">Dazu</button></li>`;
    }).join('')}</ul></details>`;
}

// Das Ergebnis steht in dem Bereich, aus dem heraus geplant wurde: Genussrouten oder Erlebnistag für Kinder.
function platziere(bereich) {
  const ziel = (bereich && document.getElementById(bereich)) || $('#genuss');
  if ($('#genuss-result').parentElement === ziel) return;
  ziel.append($('#genuss-status'), $('#genuss-result'));
  melden('tankplaner:genuss-ort', ziel.id);
}

function render({ springe = true } = {}) {
  platziere(ergebnis.bereich);
  const out = $('#genuss-result');
  const { start, um, tage, auto, sprit, alle, fehlt, dauer, geschenk } = ergebnis;
  const d = DAUER[dauer];
  const imPlan = new Set(tage.flatMap((t) => t.stopps.map((s) => s.item.id)));
  const feste = hoefeMitFesten(alle.filter((h) => !imPlan.has(h.id)), { max: 3 });
  const regionen = regionenBei(um, d.km);
  const schenkBox = `<div class="genuss-schenken"><div><strong>🎁 Diesen Ausflug verschenken</strong>
      <span class="meta">Mit deinem Gruß als Geschenkkarte, zum Beispiel per WhatsApp.</span></div>
      <button type="button" class="primary compact" data-genuss-schenken>Zeit verschenken</button></div>`;
  out.innerHTML = `
    ${schenken && !geschenk ? schenkBox : ''}
    ${regionen.length ? `<div class="genuss-region-box"><strong>🗺️ Typisch für die Gegend:</strong>
      ${regionen.map(({ region, dinge }) => `${esc(region.name)}: ${dinge.slice(0, 4).map((x) => `${x.icon} ${esc(x.text)}`).join(', ')}`).join(' · ')}</div>` : ''}
    ${tage.map((t, i) => {
      if (!t.stopps.length) return `<h3>${esc(tagName(t.datum))}</h3><p class="meta">Für diesen Tag ist nichts mehr übrig. Versuch mehr Interessen oder einen anderen Startort.</p>`;
      const strecke = t.route ? t.route.distanceKm : t.km;
      const fahrMin = t.route ? t.route.durationMin : t.fahrMin;
      const kosten = sprit?.price && !ladenAn() ? fahrtkosten(strecke, auto.consumption, sprit.price) : null;
      const gmaps = `https://www.google.com/maps/dir/?api=1&origin=${start.coord[1]},${start.coord[0]}&destination=${start.coord[1]},${start.coord[0]}`
        + `&waypoints=${t.stopps.map((s) => `${s.item.lat},${s.item.lng}`).join('%7C')}&travelmode=driving`;
      return `<section class="genuss-tag">
        <h3>${tage.length > 1 ? `Tag ${i + 1}: ` : ''}${esc(tagName(t.datum))}</h3>
        <div class="tour-summary">
          <div><span class="big">${kmText(strecke)} km</span><span class="meta">Rundfahrt${t.route ? '' : ', geschätzt'}</span></div>
          <div><span class="big">${fahrMin} Min</span><span class="meta">reine Fahrzeit</span></div>
          <div><span class="big">${esc(t.ende)}</span><span class="meta">wieder da (Start ${esc(t.startUhr)})</span></div>
          ${kosten != null ? `<div><span class="big">${eur(kosten)}</span><span class="meta">Sprit</span></div>` : ''}
        </div>
        <p class="tour-home">${esc(t.startUhr)} Start: ${esc(start.label)}</p>
        ${t.stopps.some((s) => s.typ === 'hof') || ergebnis.hofArten?.size === 0 ? '' : '<p class="meta">In dieser Tour ist kein Hof dabei: An diesem Tag hat keiner sicher offen, oder die Auswahl passt nicht.</p>'}
        <ol class="genuss-stopps">${t.stopps.map((s) => stoppHtml(s, i, t.datum)).join('')}</ol>
        <p class="tour-home">${esc(t.ende)} zurück: ${esc(start.label)}</p>
        ${vorschlaegeHtml(i)}
        <div class="genuss-karte" id="genuss-karte-${i}"></div>
        <div class="row genuss-knoepfe">
          ${t.route ? `<button type="button" class="primary compact" data-genuss-live="${i}">▶ Live-Fahrt starten</button>
          <button type="button" class="ghost compact" data-genuss-probe="${i}">Probefahrt</button>` : ''}
          <a class="ghost compact button-link" href="${gmaps}" target="_blank" rel="noopener">Google Maps</a>
        </div>
      </section>`;
    }).join('')}
    ${geschenk || schenken ? '' : schenkBox}
    ${feste.length ? `<div class="hof-specials-route hof-feste-route"><h3><span aria-hidden="true">🎪</span> Hoffeste in der Gegend</h3>
      ${feste.map(({ hof: h, fest: f }) => `<p><strong>${esc(h.name)}</strong> ${h.ort ? `<span class="meta">${esc(h.ort)}</span>` : ''}<br>${esc(festZeile(f))}${f.text ? ` · <span class="meta">${esc(f.text)}</span>` : ''}</p>`).join('')}</div>` : ''}
    <p class="meta">Die Fahrzeiten kommen aus der Strecke, die Aufenthalte sind typische Werte. Höfe und Museen, die bei deiner Ankunft sicher zu haben, plant die App nicht ein, auch an Feiertagen. Öffnungszeiten kleiner Höfe trotzdem bitte vorher prüfen.
      Die App wählt Höfe nach Besonderheit (Hoffest, Saison-Special, eigene Preisliste, Bio) und Ausflugsziele nach Bekanntheit und kurzem Umweg.
      Keine Handelsketten. Freizeitparks und Schwimmbäder kommen nur vor, wenn du „Für Kinder“ wählst.
      ${fehlt.includes('kultur') && fehlt.includes('natur') ? 'Ausflugsziele waren gerade nicht abrufbar, deshalb nur Höfe. ' : fehlt.includes('kultur') || fehlt.includes('natur') ? 'Ein Teil der Ausflugsziele war gerade nicht abrufbar. ' : ''}${fehlt.includes('hoefe') ? 'Hofläden aus OpenStreetMap waren gerade nicht abrufbar. ' : ''}
      Daten aus OpenStreetMap und von Höfen, die sich selbst eingetragen haben.</p>
    ${ladenHinweisHtml()}`;
  out.hidden = false;
  drawMaps();
  if (springe) zeigeTeil(out.parentElement.id);
  if (springe) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function onResultClick(e) {
  const a = e.target.closest('[data-aendern]');
  if (a && ergebnis) return aendere(Number(a.dataset.tag), a.dataset.aendern, a.dataset.id);
  if (e.target.closest('[data-genuss-schenken]') && ergebnis) return verschenke(ergebnis);
  const live = e.target.closest('[data-genuss-live]');
  const probe = e.target.closest('[data-genuss-probe]');
  const b = live || probe;
  if (!b || !ergebnis) return;
  const t = ergebnis.tage[Number(b.dataset.genussLive ?? b.dataset.genussProbe)];
  if (!t?.route) return;
  if (live && !navigator.geolocation) {
    status('Dein Gerät gibt keinen Standort heraus. Die Probefahrt funktioniert trotzdem.', true);
    return;
  }
  startGenuss({
    start: ergebnis.start.coord,
    label: ergebnis.start.label,
    route: t.route,
    simulate: Boolean(probe),
    stopps: t.stopps.map((s) => ({ id: s.item.id, name: s.item.name, typ: s.typ, art: s.item.art, lat: s.item.lat, lng: s.item.lng, angebot: s.item.produkte?.map((p) => p.id), zahlung: s.item.zahlung })),
  });
}

function drawMaps() {
  if (!window.L) return;
  karten.forEach((m) => m.remove());
  karten = [];
  const { start, tage } = ergebnis;
  tage.forEach((t, i) => {
    const el = document.getElementById(`genuss-karte-${i}`);
    if (!el || !t.stopps.length) return;
    const map = L.map(el);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
    const items = [L.circleMarker([start.coord[1], start.coord[0]], { radius: 8, color: '#fff', weight: 3, fillColor: '#112620', fillOpacity: 1 }).bindPopup(esc(start.label))];
    if (t.route?.coords) {
      const ll = t.route.coords.map(([lon, lat]) => [lat, lon]);
      items.push(L.polyline(ll, { color: '#ffffff', weight: 9, opacity: 0.9 }), L.polyline(ll, { color: '#1d5a49', weight: 5 }));
    }
    t.stopps.forEach((s, n) => items.push(L.marker([s.item.lat, s.item.lng], {
      title: s.item.name,
      icon: L.divIcon({ className: '', html: `<span class="genuss-nr">${n + 1}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] }),
    }).bindPopup(`<strong>${n + 1}. ${esc(s.item.name)}</strong><br>${esc(s.ankunft)} Uhr`)));
    if (ladenAn()) {
      const saeulen = new Map(t.stopps.map((s) => s.item.laden?.fuss).filter(Boolean).map((s) => [`${s.lat},${s.lng}`, s]));
      for (const s of saeulen.values()) {
        items.push(L.marker([s.lat, s.lng], { title: 'Ladesäule', icon: L.divIcon({ className: '', html: '<span class="laden-pin">⚡</span>', iconSize: [22, 22], iconAnchor: [11, 11] }) })
          .bindPopup(`<strong>⚡ Ladesäule</strong><br>${esc(saeuleText(s))}`));
      }
    }
    const layer = L.featureGroup(items).addTo(map);
    map.fitBounds(layer.getBounds(), { padding: [30, 30] });
    karten.push(map);
  });
}

async function getJson(url, post) {
  const res = await fetch(url, post ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(post) } : undefined);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || 'Anfrage fehlgeschlagen'), { punkt: body.punkt });
  return body;
}

function status(text, bad = false) {
  const el = $('#genuss-status');
  el.textContent = text;
  el.classList.toggle('bad', bad);
}

function loadSaved() {
  try { return JSON.parse(localStorage.getItem(GENUSS_KEY) || '{}') || {}; } catch { return {}; }
}

function saveSaved(v) {
  try { localStorage.setItem(GENUSS_KEY, JSON.stringify(v)); } catch { /* privater Modus */ }
}
