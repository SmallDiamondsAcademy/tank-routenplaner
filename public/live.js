import './karte-popup.js';
// Live-Fahrt: Die Karte folgt dem GPS-Standort entlang der geplanten Route, zeigt die nächste
// Tankstelle aus dem Tankplan und schlägt rechtzeitig Alarm (Ton, Vibration, Ansage, Mitteilung).
// Am zuverlässigsten, solange die App offen und der Bildschirm an ist (Wake Lock hält ihn wach).
// Im Hintergrund (Telefonat, anderes App vorne) kommt meist kein GPS mehr: Dann schätzt die App die
// Strecke weiter und sagt das Abbiegen trotzdem an, und eine Mitteilung zeigt das nächste Manöver.
// Auf dem iPhone hält iOS Web-Apps im Hintergrund ganz an; dort geht das nicht.
import {
  buildTrack, locate, targetsFrom, nextTarget, key, dueStage, rangeNow, rangeStatus,
  etaMitStau, liveZoom, ankunftUhr, zielKarteZeigen, bearing, pointAt, remainingCoords, bestAhead, haversineKm, OFF_ROUTE_KM,
  turnText, turnAngle, nextStep, dueTurnCall, formatDistance, spokenDistance, spokenTurn, ohneNamen,
  VOICE_KEY, VOICE_LABELS, voiceLevelFrom, nextVoiceLevel, speaks, rangeForConsumption,
  schaetzeFortschritt, spokenTurnGeschaetzt, hintergrundText,
  NORDEN_KEY, naechsterWinkel, drehKante, punktHoehe, kartenKurs,
  stepsAufStrecke, vorbereitungText, manoeverEndeKm, turnStages,
} from './live-core.js';
import { fetchTraffic, verkehrPin, stauLinien } from './verkehr.js';
import { fetchWetter, wetterPins } from './wetter.js';
import { ARTEN, wetterPunkte, punktBei, faelligeWarnungen, wetterAnsage, wetterAnsageArt } from './wetter-core.js';
import {
  detectRefuel, reach, buildEntry, addEntry, startReference, nearestStation, freeLiters, stationsAhead, topUpOffer, TOPUP_MIN_L,
} from './getankt.js';
import { loadAuto, saveAuto, fullRangeKm, AKKU_GRENZEN } from './auto.js';
import { holeLadeplan, stoppText } from './ladeplan.js';
import { ladeInfos, nichtsFrei, preisText, statusText } from './ladepreise.js';
import { saeuleText } from './laden-core.js';
import { ladeMinuten } from './ladeplan-core.js';
import { GB_UMRISS, flagge, inGb, penceText } from './gb-core.js';
import { gbPreiseFuer } from './gb-sprit.js';
import { ANHAENGER, laenderNahe, fahrzeugLimit, gespannWarnText, mitAnhaenger } from './gespann-core.js';
import { hofStart, hofRoute, hofUpdate, hofEnde, hofStopErledigt, hofZiel, hofListe, hofNichtMehr } from './live-hof.js';
import { artName, artAm, artIcon } from './hof-arten.js';
import { loadList, einkaufAn, setEinkaufAn, einkaufPlan, hoefeFehler } from './hoflaeden.js';
import { produkt, istArtWahl } from './hof-produkte.js';
import { regionStart, regionUpdate, regionEnde } from './live-region.js';
import { treffer } from './hof-core.js';
import { nurBar, zahlungText } from './zahlung.js';
import { ankunftStand, naeherungText, seiteAn, abseitsText } from './ankunft-core.js';
import { ersatzFrage, ersatzSuche, ersatzZu, ersatzOffen, ersatzPhase } from './live-ersatz.js';
import { stoppsEinordnen } from './genuss-core.js';
import {
  tileOf, tilesNear, matchWay, limitOf, zeitSchild, createWatch, watchStep, OVER_FACTOR, TEMPO_KEY,
} from './tempo-core.js';
import { spurHilfe, abfahrtInfo, einordnen, schildFuerMich } from './spur-core.js';
import { pauseStart, pauseRoute, pauseUpdate, pauseEnde, pauseStopErledigt, pauseJetzt, pauseSnapshot, pauseSichtbar, setupBerufsfahrer } from './live-pause.js';
import { significant, voiceKind, avoidPoints, delaySum, compareRoutes, kostenText, spokenMessage, dueMessages, shortLine,
  stauMinuten, imStau } from './verkehr-core.js';
import { versionText } from './update-core.js';
import { spieleKlang } from './glocken.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const price3 = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const pump = (n) => { const t = price3(n); return `${t.slice(0, -1)}<sup>${t.slice(-1)}</sup>`; };
const km1 = (n) => (n < 10 ? n.toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) : Math.round(n).toLocaleString('de-DE'));
const flag = (s) => flagge(s.country);
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Preise unterwegs höchstens alle 10 Minuten neu prüfen (Tankerkönig-Limit, geteilter 5-Minuten-Speicher).
const REFRESH_EVERY_MS = 10 * 60 * 1000;
const REFRESH_WITHIN_KM = 20;
const SOUND_KEY = 'tankplaner-live-ton'; // alter Schalter (nur an/aus), wird in VOICE_KEY übernommen
// Navigation: ab 100 m neben der Route (3 Mal hintereinander) neu berechnen, höchstens alle 30 s,
// höchstens 20 Mal pro Fahrt (openrouteservice: ca. 2.000 Routen pro Tag für alle Nutzer).
const REROUTE_OFF_KM = 0.1;
const REROUTE_EVERY_MS = 30 * 1000;
const REROUTE_MAX = 20;
// Verkehr: Meldungen alle 5 Minuten für die nächsten 200 km prüfen, ab 60 km Entfernung ansagen.
// Ausweichroute höchstens 4 Mal pro Fahrt suchen und nur, wenn die Stelle noch mindestens 4 km entfernt ist.
// Wetter: alle 20 Minuten für die nächsten 200 km (nach Fehler nach 5 Minuten), Ansage ab 40 km.
const WETTER_EVERY_MS = 20 * 60 * 1000;
const WETTER_RETRY_MS = 5 * 60 * 1000;
const WETTER_AHEAD_KM = 200;
const TRAFFIC_EVERY_MS = 5 * 60 * 1000;
const TRAFFIC_AHEAD_KM = 200;
const TRAFFIC_ANNOUNCE_KM = 60;
const DETOUR_MIN_KM = 4;
const DETOUR_MAX = 4;
// Reicht der Tank bis zum Ziel, blendet die Live-Fahrt Tank-Infos aus. Alle 15 Minuten prüft sie still,
// ob sich günstiges Nachtanken lohnt (siehe topUpOffer). Hinweise zum Tanken verschwinden nach 12 s.
const TOPUP_EVERY_MS = 15 * 60 * 1000;
const TOPUP_SHOW_MS = 45 * 1000;
const NOTE_MS = 12000;

let trip = null; // { route, prices, start, end, fuel, settings }
let s = null; // Zustand der laufenden Fahrt

// E-Auto: Ladestopps statt Tankstopps. Geplant wird auf dem Gerät (ladeplan.js).
const elektro = () => trip?.fuel === 'elektro';

export function setTrip(t) {
  trip = t;
  const card = $('#live-start');
  if (!card) return;
  const enough = Boolean(t.prices.getankt) || t.prices.reachesDestination === true;
  const targets = enough ? [] : targetsFrom(t.prices);
  card.hidden = false;
  card.querySelector('h2 [data-live-titel]').textContent = elektro() ? 'Live-Fahrt mit Ladestopps' : 'Live-Fahrt mit Tank-Alarm';
  card.querySelector('[data-live-ziel]').innerHTML = elektro() ? elektroStartText(enough, targets) : enough
    ? `${t.prices.getankt ? 'Getankt, die' : 'Deine'} Reichweite reicht bis zum Ziel. Die Karte folgt dir und lotst dich direkt hin.
       Tank-Infos blendet sie aus. Lohnt sich unterwegs günstiges Nachtanken, meldet sie sich. Mit dem Knopf „Tanken“ suchst du jederzeit eine günstige Tankstelle.`
    : targets.length
    ? `Die Karte folgt dir, zeigt ${targets.length > 1 ? 'deine beiden Tankstopps' : `${flag(targets[0])} <strong>${esc(targets[0].brand || targets[0].name)}</strong>`}
       und lotst dich mit Abbiegehinweisen und Sprachansage hin und weiter zum Ziel.
       Vor der Tankstelle meldet sie sich 10 km, 3 km und kurz vor der Ausfahrt mit Ton und Vibration.`
    : 'Die Karte folgt dir und lotst dich mit Abbiegehinweisen zum Ziel. Für diese Strecke gibt es gerade keine Tankstelle mit Preis, daher kein Tank-Alarm.';
  renderEinkauf();
}

function elektroStartText(enough, targets) {
  if (enough) return 'Deine Reichweite reicht bis zum Ziel. Die Karte folgt dir und lotst dich direkt hin. Mit dem Knopf „Laden“ suchst du jederzeit einen Schnelllader.';
  if (!targets.length) return 'Die Karte folgt dir und lotst dich mit Abbiegehinweisen zum Ziel. Ein Ladestopp ist noch nicht eingeplant. Mit dem Knopf „Andere Säule“ sucht die App unterwegs neu.';
  return `Die Karte folgt dir und lotst dich ${targets.length > 1 ? `über deine ${targets.length} Ladestopps` : `über den Ladestopp <strong>${esc(targets[0].brand)}</strong>`} zum Ziel.
    Vor der Säule meldet sie sich 10 km, 3 km und kurz vor der Ausfahrt. Ist sie belegt, sagt sie Bescheid, soweit der Betreiber es meldet. Dann tippst du auf „Andere Säule“.`;
}

// ---------- „Unterwegs beim Hof einkaufen“ ----------
// Gefragt wird schon im Planungsformular (einkauf-frage.js), Einzelheiten stehen in der Karte #einkauf-plan.
// Hier auf der Startkarte bleibt der Schalter mit einer kurzen Zusammenfassung.
const produktNamen = (ids) => ids.map((id) => { const p = produkt(id); return p ? `${p.icon} ${p.label}` : id; });

function renderEinkauf() {
  const box = $('#live-einkauf');
  if (!box || !trip) return;
  const an = einkaufAn();
  $('#live-einkauf-an').checked = an;
  const plan = einkaufPlan();
  box.querySelector('[data-einkauf-info]').textContent = !an
    ? 'Plant Hofläden, Imkereien, Manufakturen, Getränke-Erzeuger oder Wochenmärkte an deiner Strecke als Zwischenstopps ein, passend zu deiner Einkaufsliste und nur, wenn sie bei deiner Ankunft nicht geschlossen sind.'
    : hoefeFehler() ? 'Die Hofläden konnten gerade nicht geladen werden. Die Navigation fährt direkt.'
    : !plan ? 'Hofläden an der Strecke werden noch gesucht …'
    : !loadList().size ? 'Tippe oben unter „Dein Einkauf unterwegs“ an, was du brauchst.'
    : !plan.stopps.length ? 'Nichts Passendes hat bei deiner Ankunft offen. Die Navigation fährt direkt.'
    : `Zwischenstopps: ${plan.stopps.map((x) => x.hof.name).join(', ')}.`;
}

// Vor dem Start: geplante Einkaufs-Stopps in die Fahrt übernehmen (oder alte entfernen).
function einkaufVorbereiten() {
  if (!trip) return;
  if (trip.genussArt === 'einkauf') { delete trip.genuss; delete trip.genussArt; }
  if (trip.genuss || !einkaufAn()) return;
  const plan = einkaufPlan();
  if (!plan?.stopps.length) return;
  trip.genuss = plan.stopps.map(({ hof, produkte }) => ({
    id: hof.id, name: hof.name, typ: 'hof', art: hof.art, lat: hof.lat, lng: hof.lng, kaufen: produktNamen(produkte.filter((id) => !istArtWahl(id))), produkte,
    angebot: hof.produkte.map((p) => p.id), zahlung: hof.zahlung, neu: true, // die geplante Route führt noch nicht zum Hof
  }));
  trip.genussArt = 'einkauf';
}

// Genussroute (Ausflug mit Hofläden und Ausflugszielen) als Live-Fahrt: Rundfahrt über alle Stopps.
// `stopps`: [{ id, name, typ: 'hof'|'ziel', lat, lng }] in Fahrtreihenfolge. Kein Tankplan, keine Tank-Infos
// (mit „Tanken“ lässt sich trotzdem jederzeit eine günstige Tankstelle suchen).
// Überraschungstag: `geheim: { name, text }` am Stopp verdeckt den echten Namen bis zur Ankunft.
// `art: 'hoftour'`: Rundfahrt zum Einkaufen, die Stopps bringen `produkte` (Kennungen von der Einkaufsliste) mit.
export function startGenuss({ start: from, label = 'Start', route, stopps, titel = 'Genussroute', art = 'genuss', simulate = false }) {
  if (s) stop();
  const auto = loadAuto();
  trip = {
    start: { label, coord: from }, end: { label, coord: from }, route, fuel: auto.fuel, avoid: [],
    prices: { stations: [], nlStations: [], reachesDestination: true, getankt: false },
    wahl: { preference: 'fastest' },
    settings: { fuel: auto.fuel, consumption: auto.fuel === 'elektro' ? auto.kwh100 : auto.consumption },
    genuss: stopps.map(({ id, name, typ, icon, art: hofArt, lat, lng, geheim, produkte, angebot, zahlung }) => ({
      id, name, typ, ...(icon ? { icon } : {}), art: hofArt, lat, lng, angebot, zahlung, ...(geheim ? { geheim } : {}),
      ...(produkte ? { produkte, kaufen: produktNamen(produkte.filter((p) => !istArtWahl(p))) } : {}),
    })),
    genussArt: art,
    genussTitel: titel,
  };
  start(simulate);
}

export function liveActive() {
  return Boolean(s);
}

// „Losfahren“ im Formular: Live-Fahrt direkt nach der Suche. Soll eingekauft werden, erst auf die Hofläden
// warten (höchstens 15 s), damit sie als Zwischenstopps dabei sind.
export async function losfahren(onWarten) {
  if (einkaufAn() && loadList().size && !einkaufPlan() && !hoefeFehler()) {
    onWarten?.();
    await new Promise((fertig) => {
      const ende = () => { clearTimeout(t); window.removeEventListener('tankplaner:hoflaeden', da); fertig(); };
      const da = () => { if (einkaufPlan() || hoefeFehler()) ende(); };
      const t = setTimeout(ende, 15000);
      window.addEventListener('tankplaner:hoflaeden', da);
    });
  }
  if (s) return;
  einkaufVorbereiten();
  await start(false);
}

export function setupLive() {
  const card = $('#live-start');
  if (!card) return;
  // Reichweite unterwegs ändern: Knopf „Getankt“, Eingabe, „Voll getankt“ oder Sprachbefehl (Ereignis).
  $('#live-getankt').addEventListener('click', toggleTankPanel);
  const panel = $('#live-tank');
  panel.addEventListener('submit', (e) => {
    e.preventDefault();
    const km = Number(panel.elements.km.value);
    if (Number.isFinite(km) && km > 0) { closeTankPanel(); setRange(km); }
  });
  panel.querySelector('[data-tank="voll"]').addEventListener('click', () => { closeTankPanel(); setRange(fullRangeKm(loadAuto())); });
  panel.querySelector('[data-tank="zu"]').addEventListener('click', closeTankPanel);
  // Verbrauch unterwegs ändern: Knopf in der Info-Zeile oder Sprachbefehl „Verbrauch 5,7“ (Ereignis).
  $('#live-verbrauch-knopf').addEventListener('click', toggleVerbrauchPanel);
  const vp = $('#live-verbrauch');
  vp.addEventListener('submit', (e) => {
    e.preventDefault();
    const l = Number(String(vp.elements.l.value).replace(',', '.'));
    if (!verbrauchOk(l)) { vp.elements.l.focus(); return; }
    closeVerbrauchPanel();
    setConsumption(l);
  });
  vp.querySelectorAll('[data-vb-schritt]').forEach((b) => b.addEventListener('click', () => {
    const jetzt = Number(String(vp.elements.l.value).replace(',', '.')) || currentConsumption();
    const neu = verbrauchKlemmen(Math.round((jetzt + Number(b.dataset.vbSchritt)) * 10) / 10);
    vp.elements.l.value = l1(neu);
  }));
  vp.querySelector('[data-vb="zu"]').addEventListener('click', closeVerbrauchPanel);
  window.addEventListener('tankplaner:verbrauch', (e) => {
    const l = Number(e.detail?.l);
    if (s && !e.detail?.ausLive && verbrauchOk(l)) setConsumption(l, true);
  });
  window.addEventListener('tankplaner:reichweite', (e) => {
    if (!s) return;
    const km = e.detail?.voll ? fullRangeKm(loadAuto()) : Number(e.detail?.km);
    if (Number.isFinite(km) && km > 0) setRange(km);
  });
  card.querySelector('[data-live="start"]').addEventListener('click', () => { einkaufVorbereiten(); start(false); });
  card.querySelector('[data-live="probe"]').addEventListener('click', () => { einkaufVorbereiten(); start(true); });
  $('#live-einkauf-an')?.addEventListener('change', (e) => setEinkaufAn(e.target.checked));
  window.addEventListener('tankplaner:einkauf', renderEinkauf);
  window.addEventListener('hofliste', renderEinkauf);
  window.addEventListener('tankplaner:hoflaeden', renderEinkauf);
  $('#live-ende').addEventListener('click', stop);
  $('#live-mitte').addEventListener('click', () => { if (s) { s.follow = true; toggleCenter(); kartenGroesse(); recenter(); } });
  $('#live-kompass').addEventListener('click', toggleNorden);
  window.addEventListener('resize', () => { if (s) { kartenGroesse(); recenter(); } });
  $('#live-ton').addEventListener('click', cycleVoice);
  $('#live-tempo').addEventListener('click', toggleTempo);
  $('#live-fahrt').addEventListener('click', toggleDetails);
  $('#live-preise').addEventListener('click', () => (elektro() ? neueLadestopps(s?.noTank ? 'wunsch' : 'andere') : s?.noTank ? wantTank() : refreshPrices(true)));
  $('#live-nachtanken [data-nt="ja"]').addEventListener('click', () => { const o = s?.topup.offer; hideTopUp(false); if (o) wantTank(o); });
  $('#live-nachtanken [data-nt="nein"]').addEventListener('click', () => hideTopUp(true));
  // „Tanken“ (z. B. per Sprache): neue Preissuche auf der restlichen Strecke, günstigste erreichbare Tankstelle anfahren.
  window.addEventListener('tankplaner:tanken', () => { if (s) { if (elektro()) neueLadestopps('wunsch'); else wantTank(); } });
  // „Hinfahren“ bei einem besonderen Hof aus der Planung: Live-Fahrt mit dem Hof als Zwischenstopp starten.
  window.addEventListener('tankplaner:hof-hinfahren', (e) => {
    const h = e.detail;
    if (!h || !trip) return;
    if (s) hofZiel(h);
    else start(false, null, h);
  });
  window.addEventListener('tankplaner:nicht-bekommen', nichtBekommen);
  window.addEventListener('tankplaner:pause', () => { if (s) pauseJetzt(); });
  setupBerufsfahrer();
  $('#live-stau [data-stau="ja"]')?.addEventListener('click', () => answerDetour(true));
  $('#live-stau [data-stau="nein"]')?.addEventListener('click', () => answerDetour(false));
  document.addEventListener('visibilitychange', onVisibility);
}

// ---------- Start und Ende ----------

async function start(simulate, restore = null, hofVorab = null) {
  if (!trip) return;
  if (!simulate && !navigator.geolocation) {
    alert('Dein Browser kann den Standort nicht bestimmen. Die Probefahrt funktioniert trotzdem.');
    return;
  }
  const { route, prices } = trip;
  const track = buildTrack(route.coords, route.distanceKm);
  s = {
    simulate,
    track,
    targets: targetsFrom(prices),
    allStations: [...(prices.stations || []), ...(prices.nlStations || []), ...(prices.gbStations || [])],
    done: new Set(),
    visited: new Set(), // Tankstellen, an denen man tatsächlich war (getankt)
    fired: new Map(), // Ziel → Set der gemeldeten Stufen
    rangeFired: new Set(),
    startRangeKm: prices.rangeKm ?? null,
    // Vergleichspreis für „Deine Ersparnis“: Tankstellen am Startort der geplanten Fahrt.
    startRef: startReference(prices),
    // Reicht der Tank bis zum Ziel, gibt es keinen Tankstopp und keine Tank-Infos, bis man „Tanken“ wählt.
    noTank: Boolean(prices.getankt) || prices.reachesDestination === true,
    gemieden: new Set(), // Ladesäulen, die ich nicht mehr will („Andere Säule“)
    topup: { at: 0, declined: new Set(), offer: null, timer: null },
    pricesAt: prices.fetchedAt ? Date.parse(prices.fetchedAt) : Date.now(),
    lastRefresh: 0,
    idx: null,
    progressKm: 0,
    baseKm: 0, // auf früheren Routen (vor einer Neuberechnung) gefahrene km
    steps: stepsAufStrecke(route.steps, track),
    // Fahrspuren: Straßenstücke unter der Route (je 20 m), aktuelle Empfehlung, Vorbereitung nach dem Abbiegen.
    wegSpeicher: new Map(), spur: null, einordnen: null, turnIdx: null, vorbereiten: null, angekuendigt: null,
    viaLegs: 0,
    turnFired: new Map(),
    offCount: 0,
    reroutes: 0,
    lastReroute: 0,
    odometerKm: 0,
    lastFix: null,
    speedKmh: 0,
    heading: null,
    follow: true,
    voice: voiceLevelFrom(localStorage.getItem(VOICE_KEY), localStorage.getItem(SOUND_KEY)),
    avgKmh: route.durationMin > 0 ? (route.distanceKm / route.durationMin) * 60 : 80,
    arrived: false,
    // Ankunft und Einkauf: angekündigte Halte, letzter Hof, Höfe, die nicht mehr vorgeschlagen werden, neues Ziel.
    genaehert: new Set(), letzterHof: null, hofWeg: new Set(), zielHof: null, neuesZiel: null, uebersprungen: false, simHalt: 0,
    // Verkehr: gemeldete Staus/Sperrungen, schon angesagte, abgelehnte, und die umfahrenen Stellen.
    avoid: trip.avoid || [],
    // Gewählte Route (günstigste, schnellste, empfohlene): Neuberechnungen bleiben dabei.
    preference: trip.wahl?.preference || 'fastest',
    stuetz: trip.wahl?.stuetz ? { at: trip.wahl.stuetz, routeKm: locate(trip.wahl.stuetz, track).routeKm } : null,
    traffic: { messages: [], at: 0, busy: false, announced: new Set(), handled: new Set(), detours: 0, offer: null },
    // Wetterwarnungen vor mir und schon gemeldete Arten (Art → { stufe, at }).
    wetter: { warnungen: [], naechste: 0, busy: false, gemeldet: new Map() },
    // Tempolimit: geladene Kacheln, Warn-Zustand, Warnung an/aus (Schild bleibt immer sichtbar).
    tempo: {
      tiles: new Map(), loading: new Set(), failedAt: new Map(), watch: createWatch(),
      on: localStorage.getItem(TEMPO_KEY) !== 'aus', limit: null, way: null, zeit: null, matchAt: 0, over: false,
      // Anhänger und Reifen aus „Mein Auto“ (gelten für die ganze Fahrt) und was daraus für diese Straße folgt.
      auto: loadAuto(), laender: null, jetzt: null,
    },
  };
  ladeLaender();
  if (s.noTank) s.targets = [];
  if (restore) applySnapshot(restore);
  // Aus der Planung „Hinfahren“ gewählt: der Hof ist von Anfang an Zwischenstopp (die erste Route führt schon hin).
  // Genussroute: Stopps der Reihe nach einordnen (Rundfahrt: Start und Ziel liegen aufeinander).
  if (trip.genuss) {
    s.genuss = restore?.st?.genuss || stoppsEinordnen(trip.genuss, s.track, locate).map((g) => ({ ...g, erledigt: false }));
    if (s.idx == null) s.idx = 0;
  }
  if (hofVorab) s.hofStop = { ...hofHalt(hofVorab), routeKm: locate([hofVorab.lng, hofVorab.lat], track).routeKm };
  unlockAudio();
  document.body.classList.add('live-on');
  window.dispatchEvent(new CustomEvent('tankplaner:live', { detail: true }));
  $('#live').hidden = false;
  beschrifte();
  renderVoice();
  $('#live-sim').hidden = !simulate;
  banner(restore
    ? `App aktualisiert${restore.version ? ` auf Version ${versionText(restore.version)}` : ''}. Die Navigation läuft weiter.`
    : simulate
    ? 'Probefahrt im Zeitraffer: So sehen Karte und Alarm unterwegs aus.'
    : 'Live-Fahrt läuft. Lass die App offen, dann bleibt der Bildschirm an und der Alarm kommt.', restore ? 'ok' : 'info', 6000);
  setupMap();
  hofStart({ map: liveMap, route, track: s.track, stop: hofAlsStopp, stopId: s.hofStop?.id, eingeplant: s.genuss || [] });
  regionStart();
  if (trip.genuss && !restore) {
    banner(trip.genussArt === 'einkauf'
      ? `🧺 Einkauf unterwegs: ${trip.genuss.length === 1 ? '1 Hofladen' : `${trip.genuss.length} Hofläden`} eingeplant. Erster: ${trip.genuss[0]?.name || ''}, danach weiter zum Ziel.`
      : trip.genuss.some((g) => g.geheim)
        ? `🎁 Lass dich leiten: ${trip.genuss.length === 1 ? 'eine Überraschung wartet' : `${trip.genuss.length} Stopps warten`}. Bei der Ankunft verrate ich dir, wo du bist.`
        : `🧺 ${trip.genussTitel || 'Genussroute'}: ${trip.genuss.length} Stopps. Erster: ${trip.genuss[0]?.name || ''}. Viel Spaß!`, 'ok', 7000);
  }
  if (hofVorab) banner(`${artIcon(hofVorab)} Los geht's zu ${hofVorab.name}, danach weiter zum Ziel.`, 'ok', 6000);
  pauseStart({ map: liveMap, track: s.track, stop: hofAlsStopp, say, simulate, restore: restore?.st?.pause });
  await keepAwake();
  if (restore && s) {
    banner(`App aktualisiert${restore.version ? ` auf Version ${versionText(restore.version)}` : ''}. Die Navigation läuft weiter.${s.wakeLock ? '' : ' Bitte die automatische Bildschirmsperre verlängern.'}`, 'ok', 7000);
  }
  askNotifications();
  history.pushState({ live: true }, '');
  window.addEventListener('popstate', onBack);

  if (simulate) {
    await navigate(s.track.coords[0], false);
    if (s) startSimulation();
  } else {
    s.watch = navigator.geolocation.watchPosition(onFix, onGeoError, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    s.schaetzTimer = setInterval(schaetzTick, 2000);
    renderPanel();
  }
}

// ---------- Weiterfahren nach einem automatischen App-Update ----------
// Vor dem Neuladen hält version.js den Stand der Fahrt in sessionStorage fest (nur dieser Tab, kein Server);
// danach startet die Live-Fahrt mit derselben Route, denselben Stopps und derselben Restreichweite wieder.

export const RESUME_KEY = 'tankplaner-update-fahrt';
const RESUME_MAX_MS = 10 * 60 * 1000;

/** Kann jetzt neu geladen werden, ohne die Fahrt zu stören? (Nicht kurz vor dem Abbiegen oder der Tankstelle.) */
export function liveRuhig() {
  if (!s) return true;
  if (s.simulate || s.navigating || !s.navStarted) return false;
  if (s.turnDistKm != null && s.turnDistKm < 1.5) return false;
  if (s.distKm != null && s.distKm < 4) return false;
  if (s.hofStop && Math.abs((s.hofStop.routeKm ?? 0) - s.progressKm) < 2) return false;
  if (ersatzOffen()) return false;
  if (!$('#live-stau').hidden || !$('#live-tank').hidden || !$('#live-nachtanken').hidden || !$('#live-verbrauch').hidden || pauseSichtbar()) return false;
  return true;
}

/** Laufende Fahrt als JSON-fähiges Objekt (null ohne echte Fahrt). */
export function liveSnapshot(version = null) {
  if (!s || s.simulate || !trip) return null;
  const sets = (x) => [...x];
  return {
    at: Date.now(),
    version,
    trip,
    route: { coords: s.track.coords, distanceKm: s.track.totalKm, steps: s.steps },
    st: {
      targets: s.targets, allStations: s.allStations, done: sets(s.done), visited: sets(s.visited),
      fired: [...s.fired].map(([k, v]) => [k, sets(v)]), rangeFired: sets(s.rangeFired),
      startRangeKm: s.startRangeKm, startRef: s.startRef, noTank: s.noTank, pricesAt: s.pricesAt, lastRefresh: s.lastRefresh,
      idx: s.idx, progressKm: s.progressKm, baseKm: s.baseKm, viaLegs: s.viaLegs,
      turnFired: [...s.turnFired].map(([k, v]) => [k, sets(v)]),
      reroutes: s.reroutes, odometerKm: s.odometerKm, lastFix: s.lastFix, heading: s.heading, avgKmh: s.avgKmh,
      arrived: s.arrived, avoid: s.avoid, preference: s.preference, stuetz: s.stuetz, hofStop: s.hofStop || null, genuss: s.genuss || null,
      letzterHof: s.letzterHof || null, zielHof: s.zielHof || null, hofWeg: sets(s.hofWeg),
      pause: pauseSnapshot(),
      declined: sets(s.topup.declined), topupAt: s.topup.at,
      traffic: { announced: sets(s.traffic.announced), handled: sets(s.traffic.handled), detours: s.traffic.detours },
      wetter: [...s.wetter.gemeldet],
    },
  };
}

function applySnapshot(snap) {
  const st = snap.st;
  s.track = buildTrack(snap.route.coords, snap.route.distanceKm);
  s.steps = snap.route.steps || [];
  Object.assign(s, {
    targets: st.targets, allStations: st.allStations, done: new Set(st.done), visited: new Set(st.visited),
    fired: new Map(st.fired.map(([k, v]) => [k, new Set(v)])), rangeFired: new Set(st.rangeFired),
    startRangeKm: st.startRangeKm, startRef: st.startRef, noTank: st.noTank, pricesAt: st.pricesAt, lastRefresh: st.lastRefresh,
    idx: st.idx, progressKm: st.progressKm, baseKm: st.baseKm, viaLegs: st.viaLegs,
    turnFired: new Map(st.turnFired.map(([k, v]) => [k, new Set(v)])),
    reroutes: st.reroutes, odometerKm: st.odometerKm, lastFix: st.lastFix, heading: st.heading, avgKmh: st.avgKmh,
    arrived: st.arrived, avoid: st.avoid || [], preference: st.preference, stuetz: st.stuetz, hofStop: st.hofStop,
    letzterHof: st.letzterHof || null, zielHof: st.zielHof || null, hofWeg: new Set(st.hofWeg || []),
    // Route steht schon (mit Abbiegehinweisen): nicht neu bei openrouteservice anfragen.
    navStarted: true,
  });
  s.topup.declined = new Set(st.declined);
  s.topup.at = st.topupAt;
  Object.assign(s.traffic, { announced: new Set(st.traffic.announced), handled: new Set(st.traffic.handled), detours: st.traffic.detours });
  s.wetter.gemeldet = new Map(st.wetter || []);
}

/** Nach dem Neuladen: gemerkte Fahrt fortsetzen. Liefert true, wenn eine Fahrt wieder läuft. */
export function resumeLive() {
  let snap = null;
  try {
    snap = JSON.parse(sessionStorage.getItem(RESUME_KEY) || 'null');
    sessionStorage.removeItem(RESUME_KEY);
  } catch { return false; }
  if (!snap?.trip || !snap.route?.coords?.length || Date.now() - snap.at > RESUME_MAX_MS) return false;
  setTrip(snap.trip);
  start(false, snap);
  // iPhone: Ton und Ansage brauchen nach dem Neuladen einen Fingertipp.
  const freigeben = () => { if (s) unlockAudio(); };
  document.addEventListener('pointerdown', freigeben, { once: true, capture: true });
  return true;
}

function stop() {
  if (!s) return;
  closeTankPanel();
  closeVerbrauchPanel();
  hideTopUp(false);
  if (s.watch != null) navigator.geolocation.clearWatch(s.watch);
  clearInterval(s.simTimer);
  clearInterval(s.schaetzTimer);
  naviMitteilungWeg();
  s.wakeLock?.release?.().catch(() => {});
  window.removeEventListener('popstate', onBack);
  speechSynthesis?.cancel?.();
  clearTimeout(s.traffic.offerTimer);
  $('#live-stau').hidden = true;
  $('#live-tempo').hidden = true;
  $('#live-fahrt').hidden = true;
  hofEnde();
  ersatzZu();
  regionEnde();
  pauseEnde();
  s = null;
  $('#live').hidden = true;
  document.body.classList.remove('live-on');
  window.dispatchEvent(new CustomEvent('tankplaner:live', { detail: false }));
  if (history.state?.live) history.back();
}

function onBack() {
  window.removeEventListener('popstate', onBack);
  if (s) { history.replaceState(null, ''); stop(); }
}

async function keepAwake() {
  try {
    if (!('wakeLock' in navigator)) throw new Error();
    s.wakeLock = await navigator.wakeLock.request('screen');
  } catch {
    banner('Dieser Browser kann den Bildschirm nicht wach halten. Bitte die automatische Sperre für die Fahrt verlängern.', 'warn', 8000);
  }
}

function onVisibility() {
  if (!s) return;
  if (document.visibilityState === 'visible') {
    keepAwake();
    naviMitteilungWeg();
    if (s.geschaetzt) banner('Willkommen zurück. Im Hintergrund hat die App die Strecke geschätzt, jetzt zählt wieder das GPS.', 'info', 5000);
    s.geschaetzt = false;
  } else if (!s.simulate) {
    // In den Hintergrund (Telefonat, anderes App): nächstes Manöver als Mitteilung, Ansagen laufen weiter.
    naviMitteilung(s.turn, s.turnDistKm, false);
  }
}

// ---------- Im Hintergrund: Strecke schätzen und weiter ansagen ----------

// Alle 2 s: Kommt kein GPS mehr (App im Hintergrund, Funkloch), Fortschritt aus letztem Tempo schätzen
// und das nächste Abbiegen danach ansagen. Echte Standorte haben immer Vorrang.
function schaetzTick() {
  if (!s || s.simulate || s.arrived || s.offRouteKm > OFF_ROUTE_KM) return;
  const est = schaetzeFortschritt({ progressKm: s.fixProgressKm ?? s.progressKm, fixAt: s.lastFixAt, now: Date.now(), speedKmh: s.speedKmh });
  if (est == null) return;
  s.geschaetzt = true;
  const turn = nextStep(s.steps, est);
  if (!turn || turn.type === 10) { naviMitteilungAlle30s(turn, turn ? turn.km - est : 0); return; }
  const distKm = Math.max(0, turn.km - est);
  if (!s.turnFired.has(turn.index)) s.turnFired.set(turn.index, new Set());
  const fired = s.turnFired.get(turn.index);
  // Geschätztes „Gleich …“ zählt getrennt, damit das echte „Jetzt …“ noch kommt, sobald GPS wieder da ist.
  const f = new Set(fired);
  if (fired.has('jetzt-g')) f.add('jetzt');
  const prev = s.steps.slice(0, turn.index).reverse().find((st) => st.type !== 11 && st.type !== 6);
  const stage = dueTurnCall(distKm, s.speedKmh, f, { type: turn.type, gapKm: prev ? turn.km - prev.km : Infinity, level: s.voice });
  if (stage) {
    if (stage.id !== 'jetzt') fired.add(stage.id);
    else fired.add('jetzt-g');
    const text = spokenTurnGeschaetzt(turn, { stageId: stage.id, distKm, viaLegs: s.viaLegs });
    say(`${text}.`, 'abbiegen', true);
    navigator.vibrate?.(SOUNDS.bald.vibrate);
    naviMitteilung(turn, distKm, true, true);
    return;
  }
  naviMitteilungAlle30s(turn, distKm);
}

function naviMitteilungAlle30s(turn, distKm) {
  if (document.visibilityState !== 'hidden' || Date.now() - (s.naviAt || 0) < 30000) return;
  naviMitteilung(turn, distKm, true);
}

// Mitteilung mit dem nächsten Manöver. Leise, außer `laut` (dann vibriert sie wie eine Ansage).
function naviMitteilung(turn, distKm, geschaetzt, laut = false) {
  if (!s || !('Notification' in window) || Notification.permission !== 'granted') return;
  s.naviAt = Date.now();
  const body = hintergrundText(turn, distKm ?? 0, { geschaetzt, viaLegs: s.viaLegs });
  navigator.serviceWorker?.ready.then((reg) => reg.showNotification('Goldroute Navigation', {
    body: `${body}${geschaetzt ? ' (geschätzt, App öffnen für GPS)' : ''}`,
    tag: 'live-navi', renotify: laut, silent: !laut, icon: '/icons/icon-192.png', data: { live: true },
    ...(laut ? { vibrate: SOUNDS.bald.vibrate } : {}),
  })).catch(() => {});
}

function naviMitteilungWeg() {
  navigator.serviceWorker?.ready.then((reg) => reg.getNotifications({ tag: 'live-navi' }))
    .then((list) => list?.forEach((n) => n.close())).catch(() => {});
}

function askNotifications() {
  // Mitteilungen helfen, wenn der Bildschirm doch kurz ausgeht (Android). Nur fragen, wenn noch offen.
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}

// ---------- Standort ----------

function onFix(pos) {
  if (!s) return;
  const { latitude, longitude, speed, heading, accuracy } = pos.coords;
  const p = [longitude, latitude];
  if (s.lastFix && accuracy < 60) {
    const d = haversineKm(s.lastFix, p);
    if (d > 0.015 && d < 5) s.odometerKm += d;
  }
  if (typeof heading === 'number' && !Number.isNaN(heading) && speed > 1) s.heading = heading;
  else if (s.lastFix && haversineKm(s.lastFix, p) > 0.02) s.heading = bearing(s.lastFix, p);
  // Manche Geräte liefern kein Tempo: dann aus Weg und Zeit seit dem letzten Standort schätzen.
  const dtS = s.lastFixAt ? (Date.now() - s.lastFixAt) / 1000 : 0;
  const geschaetzt = s.lastFix && dtS >= 0.5 && dtS < 30 ? (haversineKm(s.lastFix, p) / dtS) * 3600 : null;
  s.lastFix = p;
  s.lastFixAt = Date.now();
  s.speedKmh = typeof speed === 'number' && speed >= 0 ? speed * 3.6
    : geschaetzt != null && geschaetzt < 250 ? (s.speedKmh ? s.speedKmh * 0.4 + geschaetzt * 0.6 : geschaetzt) : s.speedKmh;
  s.accuracy = accuracy;
  if (!s.navStarted) { s.navStarted = true; navigate(p, false); }
  update(p);
  if (s) { s.fixProgressKm = s.progressKm; s.geschaetzt = s.geschaetzt && document.visibilityState === 'hidden'; }
}

function onGeoError(err) {
  if (!s) return;
  // Kurze Aussetzer (Tunnel, Zeitüberschreitung) nicht melden, solange vor Kurzem noch ein Standort kam.
  if (err.code !== 1 && s.lastFixAt && Date.now() - s.lastFixAt < 30000) return;
  banner(err.code === 1
    ? 'Ohne Standortfreigabe geht die Live-Fahrt nicht. Bitte in den Einstellungen erlauben oder die Probefahrt nutzen.'
    : 'Warte auf GPS-Signal …', err.code === 1 ? 'warn' : 'info', err.code === 1 ? 0 : 4000);
}

function startSimulation() {
  // Start kurz vor dem ersten Stopp, damit alle Alarmstufen in gut einer Minute zu sehen sind.
  const first = s.targets[0];
  s.simKm = first ? Math.max(0, first.routeKm - 13) : 0;
  s.odometerBase = s.simKm;
  s.odometerKm = s.simKm;
  s.simTimer = setInterval(() => {
    if (!s) return;
    // Am Hof stehen bleiben, damit man die Frage nach dem Einkauf ausprobieren kann (ohne Antwort 15 s).
    if (ersatzPhase() === 'suche' || s.navigating) return;
    if (ersatzPhase() === 'frage' && ++s.simHalt < 30) return;
    if (ersatzOffen()) ersatzZu();
    s.simHalt = 0;
    let km = s.simKm;
    // Alle 0,5 s im 20-fachen Zeitraffer: 120 km/h auf freier Strecke, vor Abbiegungen langsamer
    // (kleine Schritte, damit die „Jetzt“-Ansage kurz vor dem Abbiegen nicht übersprungen wird).
    const turn = nextStep(s.steps, km);
    const slow = turn && turn.km - km < 1.2;
    s.speedKmh = slow ? 50 : ANHAENGER[s.tempo.auto.anhaenger] ? 80 : 120;
    km += slow ? 0.07 : 0.33;
    s.odometerBase += slow ? 0.07 : 0.33;
    s.simKm = km;
    const { point } = pointAt(s.track, km);
    const prev = s.lastFix;
    if (prev) s.heading = bearing(prev, point);
    s.odometerKm = s.odometerBase;
    s.lastFix = point;
    update(point);
    if (km >= s.track.totalKm && !ersatzOffen()) clearInterval(s.simTimer);
  }, 500);
}

// ---------- Herzstück: bei jeder Position ----------

function update(point) {
  const pos = locate(point, s.track, s.idx, s.idx == null ? null : s.progressKm);
  const onRoute = pos.offRouteKm <= OFF_ROUTE_KM;
  // Rückwärtssprünge über 1 km nur akzeptieren, wenn man wirklich auf der Route ist (Kreuzungen, GPS-Ausreißer).
  if (onRoute && (pos.routeKm >= s.progressKm - 1 || s.idx == null)) {
    s.idx = pos.idx;
    s.progressKm = Math.max(s.progressKm, pos.routeKm);
  }
  s.offRouteKm = pos.offRouteKm;
  s.routeKm = pos.routeKm;
  s.point = point;
  s.offCount = pos.offRouteKm > REROUTE_OFF_KM ? s.offCount + 1 : 0;
  if (!s.simulate && !s.navigating && !s.arrived && (s.offCount >= 3 || s.needReroute) && s.reroutes < REROUTE_MAX
    && Date.now() - s.lastReroute > REROUTE_EVERY_MS) {
    s.needReroute = false;
    navigate(point, true);
  }

  // An der Tankstelle gewesen? (bis 250 m heran). In der Probefahrt tun wir so, als wäre getankt worden.
  for (const t of s.targets) {
    if (!s.visited.has(key(t)) && haversineKm(point, [t.lng, t.lat]) < 0.25) s.visited.add(key(t));
  }
  // Geplante Stopps abhaken, die hinter mir liegen.
  let passedUnvisited = false;
  for (const t of s.targets) {
    if (s.done.has(key(t)) || t.routeKm + 1 > s.progressKm) continue;
    s.done.add(key(t));
    if (s.visited.has(key(t)) || s.simulate) refueled(t);
    else passedUnvisited = true;
  }
  let target = nextTarget(s.targets, s.progressKm, s.done);
  if (!target && passedUnvisited && !s.arrived && !s.noTank && !elektro()) target = replacementTarget('passiert');
  // Am Ladestopp vorbei, ohne zu laden: Alle weiteren Stopps gehen von mehr Ladung aus, darum ganz neu planen.
  if (passedUnvisited && !s.arrived && elektro()) neueLadestopps('passiert');

  s.target = target;
  s.distKm = target ? Math.max(0, target.routeKm - s.progressKm) : null;
  s.rangeLeftKm = rangeNow(s.startRangeKm, s.baseKm + s.progressKm, s.odometerKm);
  s.turn = nextStep(s.steps, s.progressKm);
  s.turnDistKm = s.turn ? Math.max(0, s.turn.km - s.progressKm) : null;
  spurenUpdate();
  if (s.turn && pos.offRouteKm <= REROUTE_OFF_KM * 1.5) {
    checkTurn(s.turn);
    checkVorbereitung(s.turn);
  }

  if (target && elektro()) pruefeSaeule(target);
  if (target && onRoute) checkStage(target);
  checkRange();
  s.haltNah = false;
  checkHofStop(point);
  checkGenuss(point);
  checkZiel(point);
  // Vom Hof weggefahren, ohne zu antworten: Frage ausblenden. Per Sprache geht „Nicht bekommen“ weiterhin.
  if (ersatzPhase() === 'frage' && s.letzterHof && haversineKm(point, [s.letzterHof.lng, s.letzterHof.lat]) > 1) ersatzZu();
  if (onRoute && !s.arrived && !ersatzOffen() && !s.haltNah) hofUpdate(s.progressKm);
  if (!s.arrived && !ersatzOffen() && !s.haltNah) regionUpdate(point, hofListe());
  if (!s.arrived) pauseUpdate({ progressKm: s.progressKm, kmh: s.speedKmh, odometerKm: s.odometerKm, idx: s.idx ?? 0, avgKmh: s.avgKmh });
  maybeRefresh();
  maybeTopUp();
  maybeTraffic();
  maybeWetter();
  tempoUpdate(point, onRoute);
  renderPanel();
  moveMarker();
}

// ---------- Tempolimit und Warnung bei zu schnellem Fahren ----------
// Limit aus OpenStreetMap, Kachel unter mir und die nächste auf der Route werden geladen.
// Ab 10 % zu schnell (mind. 3 s): kurzer Ton und Ansage „Bitte Geschwindigkeit reduzieren“, je nach Ansagen-Schalter.
// Keine Blitzerwarnung (in Deutschland verboten).
// Kacheln laden, bevor man drin ist: Eine Kachel ist gut 1 km lang, bei Tempo 120 ist man in 30 s durch,
// und eine neue Kachel braucht beim ersten Abruf einige Sekunden (Overpass). Darum 5 km vorausladen.
const TEMPO_RETRY_MS = 30 * 1000;
const TEMPO_AHEAD_KM = 5;
const TEMPO_PARALLEL = 3;
// Kurz ohne Treffer (Kreuzung, GPS-Sprung, Auffahrt ohne Angabe in OpenStreetMap): letztes Limit halten.
const TEMPO_HOLD_MS = 15000;

// Umrisse der Länder nur mit Anhänger laden: Das Höchsttempo hängt vom Land ab. Klappt es nicht, später noch einmal.
async function ladeLaender() {
  const t = s.tempo;
  if (t.laender || !ANHAENGER[t.auto.anhaenger] || Date.now() - (t.laenderAt || 0) < TEMPO_RETRY_MS) return;
  t.laenderAt = Date.now();
  try {
    const res = await fetch('/laender.json');
    if (res.ok) t.laender = { ...await res.json(), GB: [GB_UMRISS] };
  } catch { /* offline: nächster Versuch beim nächsten Standort */ }
}

// Straße gerade nass? Zählt nur in Luxemburg für das Tempo mit Anhänger.
function nassHier() {
  return s.wetter.warnungen.some((w) => ['regen', 'naesse', 'gewitter', 'schnee', 'glaette'].includes(w.art)
    && w.vonKm <= s.progressKm && w.bisKm >= s.progressKm);
}

async function loadTile(id) {
  const t = s.tempo;
  if (t.tiles.has(id) || t.loading.has(id) || t.loading.size >= TEMPO_PARALLEL
    || Date.now() - (t.failedAt.get(id) || 0) < TEMPO_RETRY_MS) return;
  t.loading.add(id);
  try {
    const res = await fetch(`/api/tempo?t=${encodeURIComponent(id)}&v=3`);
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    if (s?.tempo === t) t.tiles.set(id, data.ways || []);
  } catch {
    t.failedAt.set(id, Date.now());
  } finally {
    t.loading.delete(id);
  }
}

// Erst die Kacheln unter mir, dann die auf der Route voraus (der Reihe nach, höchstens 3 gleichzeitig).
function tempoLoad(point, onRoute) {
  const ids = tilesNear(point);
  if (onRoute) {
    for (let km = 0.4; km <= TEMPO_AHEAD_KM; km += 0.4) {
      const ahead = Math.min(s.track.totalKm, s.progressKm + km);
      ids.push(tileOf(pointAt(s.track, ahead).point));
      if (ahead >= s.track.totalKm) break;
    }
    // Die nächsten drei Manöver: Ist es eine Ausfahrt, was steht auf dem Schild, welche Spur?
    let t = s.turn;
    for (let i = 0; t && i < 3; i++, t = nextStep(s.steps, t.km + 0.001)) {
      for (const d of [-0.1, 0.1]) ids.push(...tilesNear(pointAt(s.track, t.km + d).point, 25));
    }
  }
  for (const id of new Set(ids)) loadTile(id);
}

function tempoUpdate(point, onRoute) {
  const t = s.tempo;
  tempoLoad(point, onRoute);
  ladeLaender();
  const ways = tilesNear(point).flatMap((id) => t.tiles.get(id) || []);
  const accuracy = s.simulate ? 5 : s.accuracy;
  const hit = ways.length ? matchWay(ways, point, s.speedKmh > 5 ? s.heading : null, accuracy) : null;
  const limit = hit ? limitOf(hit.way, hit.forward) : null;
  const now = Date.now();
  // Mit Anhänger zählt die Autobahn auch ohne eingetragenes Limit.
  const autobahn = hit && ANHAENGER[t.auto.anhaenger] && /^motorway/.test(hit.way.h);
  if (limit != null || autobahn) {
    t.limit = limit;
    t.way = hit.way;
    t.zeit = zeitSchild(hit.way, hit.forward);
    t.matchAt = now;
  } else if (now - t.matchAt > TEMPO_HOLD_MS) {
    t.limit = null;
    t.way = null;
    t.zeit = null;
  }
  t.gb = inGb(point);
  t.jetzt = fahrzeugLimit(t.limit, t.way, t.auto, laenderNahe(t.laender, point), nassHier());
  // Reifen: Warnung genau ab der eingetragenen Grenze, ohne die üblichen 10 %.
  const warnAb = t.jetzt.grund === 'reifen' ? t.jetzt.warnAb / OVER_FACTOR : t.jetzt.warnAb;
  const r = watchStep(t.watch, { limit: warnAb, speedKmh: s.speedKmh, now });
  t.over = r.over;
  if (r.warn && t.on && !s.arrived) {
    if (speaks(s.voice, 'tempo')) {
      klang('tempo');
      say(gespannWarnText(t.jetzt), 'tempo');
    }
    navigator.vibrate?.([120, 80, 120]);
  }
  renderTempo();
}

function renderTempo() {
  const t = s.tempo;
  const el = $('#live-tempo');
  const { limit = null, grund, hoechstens } = t.jetzt || {};
  const known = typeof limit === 'number' || limit === 'none' || limit === 'signals';
  el.hidden = !known;
  if (!known) return;
  const anzeige = limit === 'signals';
  el.classList.toggle('zu-schnell', t.over && t.on);
  el.classList.toggle('ohne-limit', limit === 'none');
  el.classList.toggle('anzeige', anzeige);
  el.classList.toggle('stumm', !t.on);
  el.classList.toggle('dreistellig', typeof limit === 'number' && limit >= 100);
  el.querySelector('b').textContent = limit === 'none' ? '' : anzeige ? 'LED' : limit;
  // Kurz dazu, wenn Anhänger oder Reifen mitreden: „Anhänger“, „max. 80“ neben der LED-Anzeige, „Reifen 190“.
  el.querySelector('small').textContent = grund === 'anhaenger' ? (anzeige ? `max. ${hoechstens}` : 'Anhänger')
    : anzeige ? 'Anzeige' : grund === 'reifen' ? `Reifen ${hoechstens}`
      : t.gb && typeof limit === 'number' ? `${Math.round(limit / 1.609)} mph` : ''; // auf den Schildern drüben stehen Meilen
  const dazu = grund === 'anhaenger' ? (anzeige ? `, mit Anhänger in der Regel höchstens ${hoechstens}` : ' mit Anhänger')
    : grund === 'reifen' && !anzeige ? `, deine Reifen sind mit ${hoechstens} eingetragen` : '';
  // Zusatzschild: gilt das zeitliche Limit gerade, stehen die Zeiten unter dem Schild. Sonst zeigt ein kleines Schild,
  // was hier zu anderen Zeiten gilt. Bestimmt der Anhänger die Zahl, passt die Uhrzeit nicht dazu.
  const zeit = t.zeit && limit === t.limit ? t.zeit : null;
  const plakette = $('#live-tempo-zeit');
  plakette.hidden = !zeit;
  if (zeit) {
    plakette.classList.toggle('spaeter', !zeit.gilt);
    const mini = plakette.querySelector('b');
    mini.hidden = zeit.gilt;
    mini.textContent = zeit.limit;
    plakette.querySelector('span').textContent = zeit.zeilen.join('\n');
  }
  const zeitLang = !zeit ? '' : zeit.gilt ? `, gilt ${zeit.lang}` : `. Zu anderer Zeit ${zeit.limit}: ${zeit.lang}`;
  el.setAttribute('aria-label', `${limit === 'none' ? 'Kein Tempolimit'
    : anzeige ? 'Tempolimit wechselt, bitte die Anzeigen über der Fahrbahn beachten' : `Tempolimit ${limit}`}${dazu}${zeitLang}. Warnung ${t.on ? 'an' : 'aus'}. Tippen zum Umschalten.`);
}

function toggleTempo() {
  if (!s) return;
  const t = s.tempo;
  t.on = !t.on;
  if (t.on) localStorage.removeItem(TEMPO_KEY); else localStorage.setItem(TEMPO_KEY, 'aus');
  banner(t.on
    ? 'Tempo-Warnung an: ab 10 % über dem Limit kommt ein kurzer Hinweis. Limits aus OpenStreetMap, die Schilder gehen vor.'
    : 'Tempo-Warnung aus. Das Limit siehst du weiter auf dem Schild.', 'info', 5000);
  renderTempo();
}

// ---------- Navigation in der App ----------

// Route vom Standort über die nächste Tankstelle zum Ziel holen (mit Abbiegehinweisen) und übernehmen.
async function navigate(from, isReroute) {
  if (!s || s.navigating) return;
  s.navigating = true;
  s.lastReroute = Date.now();
  if (isReroute) {
    s.reroutes++;
    banner('Neue Route wird berechnet …', 'info', 4000);
  }
  const end = s.neuesZiel || s.track.coords[s.track.coords.length - 1];
  const { via, labels, durch, halte } = viaPoints();
  // Umfahrene Staus weiter meiden, außer ich stehe schon direkt davor oder dahinter.
  const avoid = s.avoid.filter((p) => haversineKm(p, from) > 1.5);
  try {
    const res = await fetch('/api/route', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ start: from, via, end, ...(trip?.genussArt === 'genuss' ? { ausflug: true } : {}), ...routeWahl(durch), ...(avoid.length ? { avoid } : {}) }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || 'Route konnte nicht berechnet werden.');
    if (!s) return;
    useRoute(mitAnhaenger(body, loadAuto()), from, labels, halte);
  } catch (err) {
    if (s && isReroute) banner(`${err.message} Die bisherige Route bleibt.`, 'warn', 6000);
    else if (s && !s.steps.length) banner('Abbiegehinweise sind gerade nicht verfügbar. Karte und Tank-Alarm laufen weiter.', 'warn', 6000);
  } finally {
    if (s) s.navigating = false;
  }
}

// Zwischenziele der Route in Fahrtrichtung: ein angetippter Hofladen und die nächste Tankstelle.
function viaPoints() {
  const next = s.targets.find((t) => !s.done.has(key(t)) && !s.visited.has(key(t)));
  const stops = [];
  if (next) stops.push({ at: [next.lng, next.lat], km: next.routeKm, label: elektro() ? 'Ladesäule' : 'Tankstelle' });
  if (s.hofStop) stops.push({ at: [s.hofStop.lng, s.hofStop.lat], km: s.hofStop.routeKm ?? 0, label: stoppName(s.hofStop), halt: s.hofStop.id });
  // Genussroute: alle noch offenen Stopps (die Route hat höchstens 8 Zwischenziele).
  for (const g of (s.genuss || []).filter((x) => !x.erledigt).slice(0, 8 - stops.length - 1)) {
    stops.push({ at: [g.lng, g.lat], km: g.routeKm ?? 0, label: g.name, halt: g.id });
  }
  // Stützpunkt der gewählten Alternativroute, solange er noch vor mir liegt.
  if (s.stuetz && s.progressKm > s.stuetz.routeKm - 0.5) s.stuetz = null;
  if (s.stuetz) stops.push({ at: s.stuetz.at, km: s.stuetz.routeKm, durch: true });
  stops.sort((a, b) => a.km - b.km);
  return {
    via: stops.map((x) => x.at),
    labels: stops.filter((x) => !x.durch).map((x) => x.label),
    halte: stops.filter((x) => !x.durch).map((x) => x.halt ?? null),
    durch: stops.map((x, i) => (x.durch ? i : -1)).filter((i) => i >= 0),
  };
}

function routeWahl(durch) {
  return { ...(s.preference !== 'fastest' ? { preference: s.preference } : {}), ...(durch.length ? { durch } : {}) };
}

const PAUSE_ARTEN = { cafe: 'Café', hofcafe: 'Hofcafé', baeckerei: 'Bäckerei', rastplatz: 'Rastplatz' };
const istPause = (h) => Boolean(PAUSE_ARTEN[h?.art]);
function stoppName(h) {
  return PAUSE_ARTEN[h.art] || artName(h);
}

// Hof oder Pausenort aus der Navi-Karte oder dem Hinweis als Zwischenstopp einbauen, danach weiter zum Ziel.
function hofAlsStopp(h) {
  if (!s) return;
  s.follow = true;
  toggleCenter();
  s.hofStop = { ...hofHalt(h), routeKm: locate([h.lng, h.lat], s.track).routeKm };
  // Nur ein Zwischenstopp zur Zeit: ein neuer ersetzt den alten.
  if (istPause(h)) hofStopErledigt(); else pauseStopErledigt();
  banner(`${istPause(h) ? '☕' : artIcon(h)} ${h.name} ist als ${istPause(h) ? 'Pause' : 'Zwischenstopp'} eingeplant.${nurBar(h) ? ' Dort geht nur Bargeld.' : ''} Danach geht es weiter zum Ziel.`, 'ok', 6000);
  fahreNeu();
}

// Route ab hier neu berechnen, sobald keine andere Berechnung mehr läuft.
function fahreNeu() {
  if (!s) return;
  if (s.navigating) { setTimeout(fahreNeu, 1000); return; }
  navigate(s.point || pointAt(s.track, s.progressKm).point, false);
}

// Was die Fahrt über einen Hof als Zwischenstopp wissen muss: `produkte` = was davon auf der Einkaufsliste steht.
// `neu`: Die berechnete Strecke führt noch nicht hin.
function hofHalt(h) {
  const produkte = h.produkte ? treffer(h, loadList()) : [];
  return { id: h.id, name: h.name, art: h.art, lng: h.lng, lat: h.lat, produkte, angebot: (h.produkte || []).map((p) => p.id), zahlung: h.zahlung, neu: true };
}

// ---------- Ankunft an Hof, Ausflugsziel und Ziel ----------

// Kurz vorher Bescheid geben (Landstraße 500 m, im Ort 250 m) und melden, ob man da ist.
// `halt`: { key, name, icon, at, routeKm, neu }, ohne Namen das Ziel der Fahrt.
function naehere(point, halt, maxAbseitsKm = 0.5) {
  const restKm = halt.routeKm - s.progressKm;
  const luftKm = haversineKm(point, halt.at);
  const abbiegenKm = s.turn && s.turn.type !== 10 ? s.turn.km - s.progressKm : null;
  const stand = ankunftStand({ restKm, luftKm, speedKmh: s.speedKmh, maxAbseitsKm, aufRoute: !halt.neu && s.offRouteKm < 0.1, abbiegenKm });
  if (!halt.neu && restKm < 1) s.haltNah = true;
  if (stand === 'nah' && !s.genaehert.has(halt.key)) {
    // Der letzte Kilometer gehört diesem Hof: andere Hinweise weg.
    $('#live-hof').hidden = true;
    $('#live-region').hidden = true;
    s.genaehert.add(halt.key);
    const text = `${naeherungText(halt.name, restKm, seiteAn(s.track, halt.routeKm, halt.at))}${nurBar(halt) ? ' Dort geht nur Bargeld.' : ''}`;
    banner(`${halt.icon} ${text}`, 'ok', 15000);
    if (speaks(s.voice, 'ankunft')) klang('ankunft');
    say(text, 'ankunft');
  }
  return { da: stand === 'da', luftKm };
}

// Ziel der Fahrt. Ist es selbst ein Hof (als Ziel gewählt oder als Ersatz angefahren), kommt danach die Einkaufsfrage.
function checkZiel(point) {
  if (s.arrived || s.genuss?.some((g) => !g.erledigt)) return;
  // Bei einer Rundfahrt liegt der Start auf dem Ziel: erst zählen, wenn die Strecke fast gefahren ist.
  if (s.track.totalKm - s.progressKm > 0.8 || s.neuesZiel) return;
  s.zielHof = s.zielHof || zielAlsHof();
  const hof = s.zielHof;
  const { da, luftKm } = naehere(point, {
    key: 'ziel', name: hof?.name || '', zahlung: hof?.zahlung, icon: hof ? artIcon(hof) : '🏁', at: hof ? [hof.lng, hof.lat] : s.track.coords.at(-1), routeKm: s.track.totalKm,
  });
  if (!da && s.progressKm < s.track.totalKm - 0.04) return;
  s.arrived = true;
  banner(hof ? `${artIcon(hof)} Ziel erreicht: ${hof.name}.${abseitsText(luftKm)}` : 'Ziel erreicht. Gute Ankunft!', 'ok', 0);
  say(hof ? `Du bist da: ${hof.name}.` : 'Ziel erreicht.', 'ankunft');
  if (hof && hof.id !== s.letzterHof?.id) frageEinkauf(hof, '');
}

function zielAlsHof() {
  const label = String(trip?.end?.label || '').toLowerCase();
  const ende = s.track.coords.at(-1);
  const h = label && hofListe().find((x) => x.name && label.includes(x.name.toLowerCase()) && haversineKm([x.lng, x.lat], ende) < 0.5);
  return h ? hofHalt(h) : null;
}

// ---------- „Nicht bekommen“: andere Höfe suchen ----------

function merkeHof(g) {
  s.letzterHof = { id: g.id, name: g.name, art: g.art, lat: g.lat, lng: g.lng, wunsch: g.produkte || [], angebot: g.angebot || [] };
  s.hofWeg.add(g.id);
  hofNichtMehr(g.id);
}

function frageEinkauf(g, text) {
  merkeHof(g);
  const zahlen = zahlungText(g);
  ersatzFrage(s.letzterHof, { ...ersatzOptionen(), text: [text, zahlen && `Bezahlen: ${zahlen}.`].filter(Boolean).join(' ') });
}

function ersatzOptionen() {
  return {
    lage: () => {
      const offen = (s.genuss || []).filter((g) => !g.erledigt);
      const next = offen[0] || s.hofStop;
      return {
        point: s.point || pointAt(s.track, s.progressKm).point,
        weiter: next ? [next.lng, next.lat] : s.track.coords.at(-1),
        weg: new Set([...s.hofWeg, ...offen.map((g) => g.id), ...(s.hofStop ? [s.hofStop.id] : [])]),
        geplant: offen.filter((g) => !g.geheim && g.angebot).map((g) => ({ name: g.name, art: g.art, produkte: g.angebot.map((id) => ({ id })) })),
      };
    },
    hin: ersatzAnfahren,
    gefunden: (liste) => {
      const n = liste.length;
      say(n ? `Ich habe ${n === 1 ? 'einen anderen Erzeuger' : `${n} andere Erzeuger`} gefunden. Am besten passt ${liste[0].hof.name}.` : 'Ich habe gerade keinen anderen offenen Hof gefunden.', 'ankunft');
    },
    fertig: (eingekauft) => {
      if (!s) return;
      if (s.letzterHof) s.letzterHof.eingekauft = eingekauft;
      if (s.uebersprungen) { s.uebersprungen = false; fahreNeu(); }
      const next = s.genuss?.find((g) => !g.erledigt);
      if (!s.arrived) banner(`${eingekauft ? 'Schön, dass es geklappt hat.' : 'Alles klar.'} Weiter ${next ? `zu ${next.name}` : 'zum Ziel'}.`, 'ok', 5000);
    },
  };
}

// Sprachbefehl „Nicht bekommen“. Noch nicht am Hof (z. B. unterwegs angerufen): den nächsten Hof auslassen.
function nichtBekommen() {
  if (!s || ersatzPhase() === 'suche') return;
  const point = s.point || pointAt(s.track, s.progressKm).point;
  const nah = s.letzterHof && !s.letzterHof.eingekauft && haversineKm(point, [s.letzterHof.lng, s.letzterHof.lat]) < 3;
  if (!nah && !ersatzOffen()) {
    const g = s.genuss?.find((x) => !x.erledigt);
    if (g?.typ === 'hof' && !g.geheim) {
      g.erledigt = true;
      merkeHof(g);
      s.uebersprungen = true;
    } else if (s.hofStop && !istPause(s.hofStop)) {
      merkeHof(s.hofStop);
      s.hofStop = null;
      hofStopErledigt();
      s.uebersprungen = true;
    }
  }
  if (!s.letzterHof) { banner('Es ist noch kein Hof eingeplant, für den ich Ersatz suchen könnte.', 'info', 6000); return; }
  ersatzSuche(s.letzterHof, ersatzOptionen());
}

function ersatzAnfahren(h, produkte) {
  if (!s) return;
  s.uebersprungen = false;
  const halt = { ...hofHalt(h), produkte, kaufen: produktNamen(produkte.filter((id) => !istArtWahl(id))), typ: 'hof', erledigt: false };
  s.follow = true;
  toggleCenter();
  if (s.arrived) {
    // Schon am Ziel: Der andere Hof wird das neue Ziel.
    s.arrived = false;
    s.neuesZiel = [h.lng, h.lat];
    s.zielHof = halt;
    s.genaehert.delete('ziel');
    trip.end = { label: h.name, coord: [h.lng, h.lat] };
  } else if (s.genuss) {
    const i = s.genuss.findIndex((g) => !g.erledigt);
    s.genuss.splice(i < 0 ? s.genuss.length : i, 0, { ...halt, routeKm: s.progressKm });
  } else {
    s.hofStop = { ...halt, routeKm: s.progressKm };
    pauseStopErledigt();
  }
  banner(`${artIcon(h)} Neues Ziel: ${h.name}. Die Route wird berechnet.`, 'ok', 7000);
  say(`Okay, wir fahren zu ${h.name}.`, 'neues-ziel');
  fahreNeu();
}

// Am Hof angekommen oder daran vorbeigefahren: Zwischenstopp abhaken.
function checkHofStop(point) {
  const h = s.hofStop;
  if (!h) return;
  const { da: there, luftKm } = naehere(point, { key: h.id, name: h.name, icon: istPause(h) ? '☕' : artIcon(h), at: [h.lng, h.lat], routeKm: h.routeKm, neu: h.neu, zahlung: h.zahlung });
  const passed = s.progressKm > h.routeKm + 1;
  if (!there && !passed) return;
  s.hofStop = null;
  if (istPause(h)) {
    pauseStopErledigt();
    if (there) banner(`☕ Du bist da: ${h.name}. Gute Pause! Danach geht es weiter zum Ziel.`, 'ok', 8000);
    if (there) say(`Du bist da: ${h.name}. Gute Pause!`, 'ankunft');
    return;
  }
  hofStopErledigt();
  if (!there) return;
  $('#live-banner').hidden = true;
  say(`Du bist da: ${h.name}.`, 'ankunft');
  frageEinkauf(h, `${artIcon(h)} Du bist ${artAm(h)} ${h.name}.${abseitsText(luftKm)} Danach geht es weiter zum Ziel.`);
}

// Genussroute, Hoftour, Einkauf unterwegs: am Stopp angekommen oder daran vorbeigefahren → abhaken, nächsten ansagen.
function checkGenuss(point) {
  const g = s.genuss?.find((x) => !x.erledigt);
  if (!g) return;
  // Ausflugsziele liegen oft ein Stück neben der Straße: angekommen ist man am nächsten Punkt der Strecke, sonst bliebe
  // eine Überraschung verdeckt.
  const { da: there, luftKm } = naehere(point, {
    key: g.id, name: g.name, icon: g.geheim ? '🎁' : g.typ === 'hof' ? artIcon(g) : g.icon || '📍', at: [g.lng, g.lat], routeKm: g.routeKm ?? Infinity, neu: g.neu, zahlung: g.geheim ? null : g.zahlung,
  }, g.geheim ? 5 : trip?.genussArt === 'genuss' ? 1.6 : 0.5);
  const passed = s.progressKm > (g.routeKm ?? Infinity) + 1;
  if (!there && !passed) return;
  g.erledigt = true;
  const geheim = g.geheim;
  if (geheim) { g.name = geheim.name; delete g.geheim; }
  const next = s.genuss.find((x) => !x.erledigt);
  if (there) {
    const einkauf = trip?.genussArt === 'einkauf';
    const weiter = next ? ` Danach geht es weiter zu ${next.name}.` : einkauf ? ' Danach geht es weiter zum Ziel.' : ' Danach geht es zurück zum Start.';
    const kaufen = g.kaufen?.length ? ` Hier gibt es: ${g.kaufen.join(', ')}.` : g.typ === 'tanken' ? '' : g.typ === 'essen' ? ' Lass es dir schmecken!' : ' Viel Spaß!';
    const hier = abseitsText(luftKm);
    say(`${geheim ? 'Überraschung! ' : ''}Du bist da: ${g.name}.`, 'ankunft');
    if (g.typ === 'hof' && !geheim) {
      $('#live-banner').hidden = true;
      frageEinkauf(g, `${artIcon(g)} Du bist da: ${g.name}.${hier}${g.kaufen?.length ? kaufen : ''}${weiter}`);
      return;
    }
    banner(geheim
      ? `🎁 Überraschung! Du bist da: ${g.name}.${geheim.text ? ` ${geheim.text}` : ' Viel Spaß!'}${hier}${weiter}`
      : `${g.icon || '📍'} Du bist da: ${g.name}.${hier}${kaufen}${weiter}`, 'ok', geheim ? 25000 : 10000);
    if (g.typ === 'hof') frageEinkauf(g, '');
  }
}

function useRoute(route, from, viaLegs, halte = []) {
  // Bisher gefahrene km festhalten, damit die Restreichweite stimmt.
  s.baseKm += s.progressKm;
  s.track = buildTrack(route.coords, route.distanceKm);
  s.steps = stepsAufStrecke(route.steps, s.track);
  s.wegSpeicher = new Map();
  s.spur = null; s.einordnen = null; s.turnIdx = null; s.vorbereiten = null; s.angekuendigt = null;
  s.viaLegs = viaLegs;
  s.neuesZiel = null;
  if (s.hofStop) s.hofStop.neu = false;
  for (const g of s.genuss || []) g.neu = false;
  s.turnFired = new Map();
  s.offCount = 0;
  const here = locate(from, s.track, 0, 0); // ich stehe am Anfang der neuen Strecke, auch wenn sie als Rundfahrt hier endet
  s.idx = here.idx;
  s.progressKm = here.routeKm;
  s.fixProgressKm = s.progressKm;
  s.baseKm -= s.progressKm;
  // Tankstellen auf der neuen Route einordnen (Straßen-km ab Start der neuen Route).
  const place = (x) => ({ ...x, routeKm: locate([x.lng, x.lat], s.track).routeKm });
  s.targets = s.targets.map(place);
  s.allStations = s.allStations.map(place);
  if (s.hofStop) s.hofStop.routeKm = locate([s.hofStop.lng, s.hofStop.lat], s.track).routeKm;
  if (s.genuss) {
    const offen = stoppsEinordnen(s.genuss.filter((g) => !g.erledigt), s.track, locate);
    s.genuss = s.genuss.map((g) => offen.find((o) => o.id === g.id) || g);
  }
  // Wo die Strecke den Halt erreicht, weiß der Routendienst genauer als die Luftlinie.
  halte.forEach((id, leg) => {
    const da = id != null && s.steps.find((st) => st.type === 10 && st.leg === leg);
    if (!da) return;
    if (s.hofStop?.id === id) s.hofStop.routeKm = da.km;
    const g = s.genuss?.find((x) => x.id === id && !x.erledigt);
    if (g) g.routeKm = da.km;
  });
  if (s.stuetz) s.stuetz.routeKm = locate(s.stuetz.at, s.track).routeKm;
  if (s.simulate) s.simKm = s.progressKm;
  hofRoute(s.track);
  pauseRoute(s.track);
  if (route.durationMin > 0) s.avgKmh = (route.distanceKm / route.durationMin) * 60;
  // Meldungen auf die neue Route umrechnen: beim nächsten Durchlauf neu holen.
  s.traffic.messages = [];
  s.traffic.at = 0;
  s.wetter.warnungen = [];
  s.wetter.naechste = 0;
  drawRoute();
  drawStations();
  drawTraffic();
  renderPanel();
}

function checkTurn(turn) {
  if (turn.type === 10) return; // Ankunft an Tankstelle und Ziel melden Tank-Alarm bzw. update() selbst
  if (!s.turnFired.has(turn.index)) s.turnFired.set(turn.index, new Set());
  const fired = s.turnFired.get(turn.index);
  // Abstand zum vorigen echten Manöver: Folgen zwei dicht aufeinander, nur noch „Jetzt …“ ansagen.
  const prev = s.steps.slice(0, turn.index).reverse().find((st) => st.type !== 11 && st.type !== 6);
  const gapKm = prev ? turn.km - prev.km : Infinity;
  const stage = dueTurnCall(s.turnDistKm, s.speedKmh, fired, { type: turn.type, gapKm, level: s.voice });
  if (!stage) return;
  const schonGenannt = fired.has('frueh');
  fired.add(stage.id);
  // Spur dazusagen, wenn sie eingetragen ist. „Rechts einordnen“ genügt einmal.
  const spur = (s.spur && !s.spur.geradeaus ? s.spur.text : null) || (schonGenannt ? null : s.einordnen);
  let text = spokenTurn(turn, { stageId: stage.id, single: stage.single, distKm: s.turnDistKm, viaLegs: s.viaLegs, spur, kurz: schonGenannt });
  // Folgt das nächste Manöver dicht darauf, kurz mit ansagen (ohne Straßennamen).
  const after = nextStep(s.steps, turn.km + 0.001);
  if (stage.id === 'jetzt' && after && after.km - turn.km < 0.35 && after.type !== 10) {
    s.angekuendigt = after.index;
    const m = after.km - turn.km < 0.1 ? '' : `${spokenDistance(after.km - turn.km).replace(/^In/, 'in')} `;
    text += `, danach ${m}${turnText(ohneNamen(after), s.viaLegs).replace(/^./, (ch) => ch.toLowerCase())}`;
  }
  say(`${text}.`, 'abbiegen', stage.id !== 'frueh');
}

// Gerade abgebogen oder abgefahren: gleich die nächste Anweisung zur Vorbereitung ansagen, mit Entfernung.
// Nicht nach einer Neuberechnung (die bleibt still) und nicht bei „Nur Wichtiges“.
function checkVorbereitung(turn) {
  if (turn.index !== s.turnIdx) {
    const vorher = s.turnIdx;
    s.turnIdx = turn.index;
    s.vorbereiten = vorher != null && turn.index > vorher && s.angekuendigt !== turn.index
      ? { index: turn.index, abKm: manoeverEndeKm(s.steps, vorher) } : null;
  }
  if (!s.vorbereiten || s.progressKm < s.vorbereiten.abKm) return;
  s.vorbereiten = null;
  if (s.voice !== 'normal') return;
  // Der Hof oder das Ziel liegt gleich nach dem Abbiegen: Das sagt schon naehere() an, mit Namen und Seite.
  if (turn.type === 10 && s.turnDistKm < 0.5 && turnText(turn, s.viaLegs) !== 'Tankstelle erreicht') return;
  const text = vorbereitungText(turn, s.turnDistKm, s.speedKmh, s.viaLegs);
  if (!text) return;
  // Was gerade gesagt wurde, nicht gleich noch einmal ankündigen.
  if (!s.turnFired.has(turn.index)) s.turnFired.set(turn.index, new Set());
  for (const st of turnStages(s.speedKmh)) {
    if (st.id !== 'jetzt' && s.turnDistKm < st.km * 1.6) s.turnFired.get(turn.index).add(st.id);
  }
  say(`${text}.`, 'abbiegen');
}

// ---------- Fahrspuren und Ausfahrten (OpenStreetMap, gleiche Kacheln wie das Tempolimit) ----------

// Straßen an einem Punkt, oder null, solange dort eine Kachel fehlt.
function wegeBei(punkt) {
  const ids = tilesNear(punkt, 25);
  return ids.every((id) => s.tempo.tiles.has(id)) ? ids.flatMap((id) => s.tempo.tiles.get(id)) : null;
}

function spurenUpdate() {
  s.spur = null;
  s.einordnen = null;
  if (!s.turn || s.arrived || s.offRouteKm > REROUTE_OFF_KM) return;
  // Ausfahrt und Schild einmal je Manöver nachschlagen, auch schon für die beiden danach.
  const naechste = [s.turn];
  while (naechste.length < 3 && naechste.at(-1)) naechste.push(nextStep(s.steps, naechste.at(-1).km + 0.001));
  for (const t of naechste) {
    const st = t && s.steps[t.index];
    if (!st || st.schild) continue;
    const info = abfahrtInfo(s.track, st, wegeBei, s.wegSpeicher);
    if (info) s.steps[t.index] = { ...st, ...info, schild: true };
  }
  for (let i = 0; i < 2; i++) {
    const [a, b] = [naechste[i], naechste[i + 1]].map((t) => t && s.steps[t.index]);
    if (a?.schild && b?.schild && !a.geprueft) s.steps[naechste[i].index] = { ...schildFuerMich(a, b), geprueft: true };
  }
  s.turn = { ...s.steps[s.turn.index], index: s.turn.index };
  const imKreis = s.steps.some((st, i) => st.type === 7 && s.progressKm > st.km - 0.02 && s.progressKm < manoeverEndeKm(s.steps, i));
  s.spur = spurHilfe({ track: s.track, progressKm: s.progressKm, turn: s.turn, wege: wegeBei, speicher: s.wegSpeicher, imKreis });
  if (s.turnDistKm <= (s.speedKmh > 80 ? 1.6 : 0.5)) s.einordnen = einordnen(s.track, s.turn, wegeBei, s.wegSpeicher);
}

// Nach dem Tanken: Reichweite anpassen. Volltanken → Reichweite unbekannt, keine Warnungen mehr.
function refueled(t) {
  if (elektro()) {
    // Ab hier zählt die geplante Ladung, bis man die echte Reichweite einträgt.
    s.startRangeKm = t.reichweiteAb + Math.max(s.baseKm + s.progressKm, s.odometerKm);
    s.rangeFired.clear();
    banner(`${s.simulate ? 'Probefahrt: angenommen, du hast geladen.' : 'Geladen?'} Ich rechne mit ${t.bisProzent} %, etwa ${t.reichweiteAb} km.${s.simulate ? '' : ' Weicht das ab, tippe auf „Geladen“.'}`, 'ok', 9000);
    drawStations();
    return;
  }
  const full = t.step === t.steps;
  if (s.startRangeKm != null) {
    // Reichweite vor dem Tanken merken: Gibt man danach die neue ein, zählt das als Tankvorgang.
    if (full) { s.rangeBeforeRefuel = s.rangeLeftKm; s.startRangeKm = null; }
    else {
      const extra = Math.round((t.liters / Number(trip.settings.consumption || 6.5)) * 100);
      s.startRangeKm += extra;
      s.rangeFired.clear();
    }
  }
  banner(full ? `${s.simulate ? 'Probefahrt: angenommen, du hast getankt.' : 'Getankt?'} Gute Fahrt!`
    : `Stopp 1 erledigt. ${s.simulate ? '' : 'Reichweite um etwa ' + Math.round((t.liters / Number(trip.settings.consumption || 6.5)) * 100) + ' km erhöht. '}Weiter zum zweiten Stopp.`, 'ok', 6000);
  drawStations();
}

// ---------- Getankt: Reichweite unterwegs neu eingeben ----------

function toggleTankPanel() {
  const panel = $('#live-tank');
  if (!panel.hidden) { closeTankPanel(); return; }
  closeVerbrauchPanel();
  panel.elements.km.value = '';
  panel.querySelector('[data-tank="voll"] span').textContent = `Voll ${elektro() ? 'geladen' : 'getankt'} (ca. ${fullRangeKm(loadAuto()).toLocaleString('de-DE')} km)`;
  panel.hidden = false;
  $('#live-getankt').setAttribute('aria-expanded', 'true');
  panel.elements.km.focus();
}

function closeTankPanel() {
  const panel = $('#live-tank');
  if (!panel) return;
  panel.hidden = true;
  $('#live-getankt')?.setAttribute('aria-expanded', 'false');
}

// ---------- Verbrauch unterwegs ändern ----------

const l1 = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function currentConsumption() {
  return Number(trip?.settings?.consumption) || (elektro() ? loadAuto().kwh100 : loadAuto().consumption);
}
const verbrauchGrenzen = () => (elektro() ? AKKU_GRENZEN.kwh100 : [2, 30]);
const verbrauchOk = (l) => l >= verbrauchGrenzen()[0] && l <= verbrauchGrenzen()[1];
const verbrauchKlemmen = (l) => Math.min(verbrauchGrenzen()[1], Math.max(verbrauchGrenzen()[0], l));
const einheit = () => (elektro() ? 'kWh/100 km' : 'l/100 km');

const ZAPFSAEULE = 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8l3 2v7a1.5 1.5 0 0 0 3 0V8l-3-3';
const BLITZ = 'M13 2.5L5 13.5h6l-1 8 8-11h-6z';
// Knöpfe und Eingaben der Live-Fahrt passend zum Auto beschriften.
function beschrifte() {
  const e = elektro();
  const text = (sel, t) => { $(sel).textContent = t; };
  text('#live-getankt span', e ? 'Geladen' : 'Getankt');
  for (const p of document.querySelectorAll('#live-getankt svg path, #live-verbrauch-knopf svg path')) p.setAttribute('d', e ? BLITZ : ZAPFSAEULE);
  text('#live-tank > p', `${e ? 'Geladen' : 'Getankt'}? Neue Restreichweite laut Bordcomputer:`);
  $('#live-tank').elements.km.placeholder = e ? 'z. B. 280' : 'z. B. 650';
  text('#live-verbrauch .live-tank-row span', einheit());
  $('#live-verbrauch').elements.l.placeholder = e ? '18,5' : '5,7';
  $('#live-verbrauch').elements.l.setAttribute('aria-label', `Verbrauch in ${e ? 'Kilowattstunden' : 'Liter'} auf 100 km`);
  text('#live-verbrauch .vb-hinweis', `Gilt auch für Mein Auto. ${e ? 'Reichweite und Ladestopps' : 'Reichweite, Füllmenge und Kosten'} rechnen gleich neu. Per Sprache: „Verbrauch ${e ? '18,5' : '5,7'}“.`);
}

// ---------- E-Auto: Ladestopps unterwegs neu planen ----------

const LADE_TEXT = {
  passiert: 'Ladestopp ausgelassen. ', andere: '', wunsch: '', geladen: 'Geladen erkannt. ', reichweite: '', verbrauch: '',
};

// Neuer Ladeplan ab hier mit der aktuellen Restreichweite. `andere`: den nächsten Stopp nicht noch einmal nehmen,
// `wunsch`: laden, obwohl es nicht nötig wäre (nächster guter Schnelllader voraus).
async function neueLadestopps(grund) {
  if (!s) return;
  if (s.ladeSuche) { s.ladeNochmal = grund; return; }
  const fahrt = s;
  if (grund === 'wunsch' && s.rangeLeftKm > fullRangeKm({ ...loadAuto(), kwh100: currentConsumption() }) * 0.85) {
    banner('Dein Akku ist noch fast voll. Laden lohnt sich später mehr.', 'info', NOTE_MS);
    return;
  }
  s.ladeSuche = true;
  if (grund === 'andere' && s.target) s.gemieden.add(key(s.target));
  if (grund === 'andere' || grund === 'wunsch') banner('Suche Schnelllader auf der restlichen Strecke …', 'info', 0);
  const auto = { ...loadAuto(), kwh100: currentConsumption() };
  const rw = s.rangeLeftKm ?? null;
  try {
    const track = s.track;
    let plan = await holeLadeplan({ track, abKm: s.progressKm, reichweiteKm: rw, auto, ohne: s.gemieden });
    if (plan.reicht && grund === 'wunsch') plan = await wunschStopp({ track, auto, rw });
    if (s !== fahrt) return;
    // Inzwischen gilt eine neue Route: Die Kilometer passen nicht mehr, darum mit ihr noch einmal rechnen.
    if (s.track !== track) { s.ladeNochmal = grund; return; }
    const offenVorher = s.targets.some((t) => !s.done.has(key(t)));
    if (plan.reicht) {
      s.targets = s.targets.filter((t) => s.done.has(key(t)));
      s.noTank = true;
      s.target = null;
      banner(`${LADE_TEXT[grund]}${rw} km reichen bis zum Ziel. Kein Ladestopp nötig.`, 'ok', NOTE_MS);
      if (offenVorher) rerouteNow();
    } else if (!plan.stopps.length) {
      banner(`${LADE_TEXT[grund]}Kein passender Schnelllader in Reichweite bekannt. ${offenVorher ? 'Der bisherige Plan bleibt.' : 'Bitte lade an der nächsten Säule, die du siehst.'}`, 'warn', NOTE_MS);
    } else {
      const neu = plan.stopps.map((t, i) => ({ ...t, liters: t.kwh, step: i + 1, steps: plan.stopps.length, replaced: grund }));
      for (const t of neu) { s.done.delete(key(t)); s.visited.delete(key(t)); s.fired.delete(key(t)); }
      s.targets = [...s.targets.filter((t) => s.done.has(key(t))), ...neu];
      s.noTank = false;
      const t = neu[0];
      const dist = Math.max(0, t.routeKm - s.progressKm);
      banner(`${LADE_TEXT[grund]}Nächster Ladestopp: ${t.brand}, bis ${t.kw} kW, in ${km1(dist)} km. Laden ${stoppText(t)}.`, 'ok', NOTE_MS);
      say(`Nächster Ladestopp ${t.brand}, in ${Math.max(1, Math.round(dist))} Kilometern.`, 'neues-ziel');
      rerouteNow();
    }
    drawStations();
    renderPanel();
  } catch {
    if (s === fahrt) banner('Die Ladesäulen sind gerade nicht erreichbar. Bitte später noch einmal versuchen.', 'warn', NOTE_MS);
  } finally {
    fahrt.ladeSuche = false;
    if (s === fahrt && s.ladeNochmal) {
      const g = s.ladeNochmal;
      s.ladeNochmal = null;
      neueLadestopps(g);
    }
  }
}

// Ab 40 km vor der Säule alle 3 Minuten nachsehen, ob noch etwas frei ist und was der Strom kostet.
const SAEULE_AB_KM = 40;
const SAEULE_ALLE_MS = 3 * 60000;
async function pruefeSaeule(t) {
  if (s.distKm > SAEULE_AB_KM || Date.now() - (t.infoAt || 0) < SAEULE_ALLE_MS) return;
  t.infoAt = Date.now();
  const fahrt = s;
  if (!(await ladeInfos([t])) || s !== fahrt || s.target !== t) return;
  // Nur einmal je Säule melden, und erst wenn sie nah genug ist, dass es zählt.
  if (nichtsFrei(t.info) && s.distKm <= 15 && !t.vollGemeldet) {
    t.vollGemeldet = true;
    banner(`${t.brand}: ${statusText(t.info)}. Mit „Andere Säule“ suche ich eine neue.`, 'warn', NOTE_MS);
    say('An der nächsten Ladesäule ist gerade nichts frei.', 'neues-ziel');
  }
  renderPanel();
}
const saeuleInfo = (t) => [statusText(t.info), preisText(t.info) && `${preisText(t.info)} ohne Vertrag`].filter(Boolean).join(' · ');

// Die Reichweite reicht, trotzdem laden: Gesucht wird, als käme man nur noch gut 40 km weit. Die Ladezeit rechnet mit dem echten Ladestand.
async function wunschStopp({ track, auto, rw }) {
  const voll = fullRangeKm(auto);
  const knapp = Math.min(rw ?? voll, voll * 0.1 + 40);
  const kurz = await holeLadeplan({ track, abKm: s.progressKm, reichweiteKm: knapp, auto, ohne: s.gemieden });
  const t = kurz.stopps[0];
  if (!t) return { reicht: false, stopps: [] };
  const an = Math.max(0, (rw ?? knapp) - (t.routeKm - s.progressKm) - t.detourKm / 2);
  const ab = Math.min(voll, Math.max(an + voll * 0.1, voll * 0.8));
  return {
    reicht: false,
    stopps: [{
      ...t, reichweiteAn: Math.round(an), reichweiteAb: Math.round(ab), vonProzent: Math.round((an / voll) * 100), bisProzent: Math.round((ab / voll) * 100),
      kwh: Math.round(((ab - an) / voll) * auto.akkuKwh), minuten: Math.max(5, Math.round(ladeMinuten(an / voll, ab / voll, t.kw, auto) / 5) * 5),
    }],
  };
}

function toggleVerbrauchPanel() {
  const panel = $('#live-verbrauch');
  if (!panel.hidden) { closeVerbrauchPanel(); return; }
  closeTankPanel();
  panel.elements.l.value = l1(currentConsumption());
  panel.hidden = false;
  $('#live-verbrauch-knopf').setAttribute('aria-expanded', 'true');
}

function closeVerbrauchPanel() {
  const panel = $('#live-verbrauch');
  if (!panel) return;
  panel.hidden = true;
  $('#live-verbrauch-knopf')?.setAttribute('aria-expanded', 'false');
}

// Neuer Verbrauch: in Mein Auto speichern (gilt auch für die nächste Planung) und die Fahrt neu rechnen.
// Der Sprit im Tank bleibt gleich, die Reichweite ändert sich im Verhältnis alt zu neu. Damit ändern sich
// auch Füllmenge, Kosten von Umwegen, Nachtank-Vorschläge und ob der Tank bis zum Ziel reicht.
// `perSprache`: Die Bestätigung wurde schon vorgelesen, hier nur noch Änderungen am Tankplan ansagen.
function setConsumption(l, perSprache = false) {
  if (!s || !trip) return;
  const old = currentConsumption();
  const feld = elektro() ? 'kwh100' : 'consumption';
  const c = saveAuto({ ...loadAuto(), [feld]: l })[feld];
  trip.settings = { ...trip.settings, consumption: c };
  // Formular „Mein Auto“ angleichen (app.js); live.js selbst überspringt Ereignisse mit ausLive.
  if (!perSprache) window.dispatchEvent(new CustomEvent('tankplaner:verbrauch', { detail: { l: c, ausLive: true } }));
  const text = `Verbrauch ${l1(c)} ${einheit()} übernommen.`;
  if (s.rangeLeftKm == null || c === old) {
    banner(`${text}${s.rangeLeftKm == null ? ' Füllmenge und Kosten rechnen jetzt damit.' : ''}`, 'info', 5000);
    renderPanel();
    return;
  }
  const km = rangeForConsumption(s.rangeLeftKm, old, c);
  const driven = Math.max(s.baseKm + s.progressKm, s.odometerKm);
  const remaining = Math.max(0, s.track.totalKm - s.progressKm);
  s.startRangeKm = km + driven;
  s.rangeLeftKm = km;
  s.rangeFired.clear();
  if (elektro()) { banner(`${text} Reichweite jetzt ca. ${km} km.`, 'info', 4000); renderPanel(); neueLadestopps('verbrauch'); return; }
  const open = s.targets.filter((t) => !s.done.has(key(t)));
  const { reaches } = reach(km, remaining);
  const rwText = `${text} Reichweite jetzt ca. ${km} km.`;
  if (reaches && !s.noTank) {
    for (const t of open) s.done.add(key(t));
    s.noTank = true;
    s.target = null;
    s.topup.at = Date.now();
    banner(`${rwText} Das reicht bis zum Ziel.${open.length ? ' Tankstopp gestrichen, es geht direkt zum Ziel.' : ''}`, 'ok', NOTE_MS);
    say('Mit dem neuen Verbrauch reicht die Reichweite bis zum Ziel.', 'reichweite');
    if (open.length) rerouteNow();
  } else if (reaches === false && s.noTank) {
    s.noTank = false;
    const t = replacementTarget('verbrauch');
    banner(`${rwText} Das reicht nicht mehr bis zum Ziel (${km1(remaining)} km).${t ? ` Tankstopp: ${t.brand || t.name}, ${price3(t.price)} €/l, bei km ${Math.round(t.routeKm)}.` : ' Sag „Tanken“, dann suche ich eine günstige Tankstelle.'}`, 'warn', NOTE_MS);
    say(`Mit dem neuen Verbrauch reicht die Reichweite nicht bis zum Ziel.${t ? ` Neues Tankziel: ${t.brand || t.name}.` : ''}`, 'reichweite');
  } else {
    banner(rwText, 'info', 5000);
  }
  drawStations();
  renderPanel();
}

// Neue Restreichweite laut Bordcomputer. Mindestens 40 km mehr als bisher = getankt.
// Reicht sie bis zum Ziel: offene Tankstopps streichen, kein Tank-Alarm mehr, Route ohne Tankstelle.
// Reicht sie nicht: neues Tankziel mit der neuen Reichweite.
function setRange(km) {
  if (!s) return;
  km = Math.round(km);
  const driven = Math.max(s.baseKm + s.progressKm, s.odometerKm);
  const remaining = Math.max(0, s.track.totalKm - s.progressKm);
  const det = detectRefuel({ beforeKm: s.rangeLeftKm ?? s.rangeBeforeRefuel, afterKm: km, remainingKm: remaining });
  s.rangeBeforeRefuel = null;
  s.startRangeKm = km + driven;
  s.rangeLeftKm = km;
  s.rangeFired.clear();
  if (elektro()) {
    // Steht das Auto noch an der Säule, ist dieser Stopp damit erledigt.
    for (const t of s.targets) if (det && s.visited.has(key(t))) s.done.add(key(t));
    renderPanel();
    neueLadestopps(det ? 'geladen' : 'reichweite');
    return;
  }
  if (det) logLiveRefuel(det, km);
  const open = s.targets.filter((t) => !s.done.has(key(t)));
  const { reaches } = reach(km, remaining);
  if (reaches) {
    for (const t of open) s.done.add(key(t));
    s.noTank = true;
    s.target = null;
    s.topup.at = Date.now();
    banner(`${det ? '✅ Getankt erkannt. ' : ''}Reichweite ${km} km reicht bis zum Ziel (noch ${km1(remaining)} km).${open.length ? ' Tankstopp gestrichen, es geht direkt zum Ziel.' : ''}`, 'ok', NOTE_MS);
    say(`${det ? 'Getankt erkannt. ' : ''}Die Reichweite reicht bis zum Ziel.`, 'reichweite');
    if (open.length) rerouteNow();
  } else if (det) {
    s.noTank = false;
    for (const t of open) s.done.add(key(t));
    const t = replacementTarget('getankt');
    banner(`⛽ Getankt erkannt. ${km} km reichen noch nicht bis zum Ziel (${km1(remaining)} km).${t ? ` Nächster Tankstopp: ${t.brand || t.name}, bei km ${Math.round(t.routeKm)}.` : ''}`, 'info', NOTE_MS);
    say('Getankt erkannt. Die Reichweite reicht noch nicht bis zum Ziel.', 'reichweite');
    if (!t && open.length) rerouteNow();
  } else {
    banner(`Reichweite ${km} km übernommen.`, 'info', 4000);
  }
  drawStations();
  renderPanel();
}

// Tankvorgang merken. Tankstelle: die, an der ich gerade bin (bis 1,5 km), sonst der zuletzt besuchte Stopp.
function logLiveRefuel(det, km) {
  const here = s.point;
  let station = here ? nearestStation([...s.targets, ...s.allStations], here) : null;
  if (!station) {
    const visited = s.targets.filter((t) => s.visited.has(key(t)));
    station = visited[visited.length - 1] || null;
  }
  const entry = addEntry(buildEntry({
    beforeKm: km - det.gainedKm, afterKm: km, auto: { ...loadAuto(), consumption: Number(trip.settings.consumption) || loadAuto().consumption },
    station, ref: s.startRef, trip: `${trip.start.label} → ${trip.end.label}`,
  }));
  window.dispatchEvent(new CustomEvent('tankplaner:getankt', { detail: entry }));
}

function rerouteNow() {
  const go = () => {
    if (!s) return;
    if (s.navigating) { setTimeout(go, 1000); return; }
    navigate(s.point || pointAt(s.track, s.progressKm).point, false);
  };
  go();
}

// ---------- Tanken auf Wunsch und günstig Nachtanken ----------

function autoNow() {
  const a = loadAuto();
  return { tankL: a.tankL, consumption: Number(trip.settings.consumption) || a.consumption };
}

// Neue Preissuche auf der restlichen Strecke und die günstigste erreichbare Füllung anfahren
// (oder den angenommenen Nachtank-Vorschlag).
async function wantTank(offer = null) {
  if (!s) return;
  hideTopUp(false);
  const wasNoTank = s.noTank;
  s.noTank = false;
  banner('Suche günstige Tankstellen auf der restlichen Strecke …', 'info', 0);
  if (!offer) say('Ich suche eine günstige Tankstelle.', 'neues-ziel');
  await refreshPrices(false, { force: true });
  if (!s) return;
  const auto = autoNow();
  const free = freeLiters(s.rangeLeftKm, auto);
  const liters = s.rangeLeftKm == null ? Number(trip.prices.liters) || auto.tankL : Math.max(5, free);
  const fresh = offer && s.allStations.find((x) => key(x) === key(offer.station));
  const pick = fresh || offer?.station
    || stationsAhead(s.allStations, { progressKm: s.progressKm, rangeLeftKm: s.rangeLeftKm, liters, consumption: auto.consumption })[0];
  if (!pick) {
    s.noTank = wasNoTank;
    banner('Keine Tankstelle mit Preis in Reichweite gefunden. Versuch es in ein paar Kilometern noch einmal.', 'warn', NOTE_MS);
    renderPanel();
    return;
  }
  s.done.delete(key(pick));
  s.visited.delete(key(pick));
  const t = { ...pick, liters, step: 1, steps: 1, replaced: 'tanken' };
  s.targets = [...s.targets.filter((x) => s.done.has(key(x)) && key(x) !== key(t)), t];
  s.fired.delete(key(t));
  const dist = Math.max(0, t.routeKm - s.progressKm);
  banner(`Tankziel: ${t.brand || t.name}, ${t.estimated ? 'ca. ' : ''}${price3(t.price)} €/l, in ${km1(dist)} km. Es passen etwa ${liters} l rein.`, 'ok', NOTE_MS);
  say(`Tankziel ${t.brand || t.name}, in ${Math.max(1, Math.round(dist))} Kilometern.`, 'neues-ziel');
  drawStations();
  renderPanel();
  rerouteNow();
}

// Still prüfen, ob sich Nachtanken lohnt, obwohl der Tank bis zum Ziel reicht (höchstens alle 15 Minuten).
function maybeTopUp() {
  if (!s || elektro() || !s.noTank || s.arrived || s.refreshing || s.topup.offer) return;
  if (Date.now() - s.topup.at < TOPUP_EVERY_MS) return;
  if (s.idx == null && !s.simulate) return;
  const auto = autoNow();
  if (freeLiters(s.rangeLeftKm, auto) < TOPUP_MIN_L) return;
  if (s.track.totalKm - s.progressKm < 15) return;
  s.topup.at = Date.now();
  refreshPrices(false, { force: true }).finally(() => {
    if (!s || !s.noTank || s.topup.offer) return;
    const o = topUpOffer(s.allStations, { progressKm: s.progressKm, rangeLeftKm: s.rangeLeftKm, ...autoNow(), skip: s.topup.declined });
    if (o) showTopUp(o);
  });
}

function showTopUp(o) {
  s.topup.offer = o;
  const st = o.station;
  const name = st.brand || st.name;
  const cent = Math.round((o.typicalPrice - st.price) * 100);
  const box = $('#live-nachtanken');
  box.querySelector('p').textContent = `Günstig nachtanken? ${name}, ${price3(st.price)} €/l, ${cent} ct unter dem Üblichen auf deiner Strecke, in ${km1(Math.max(0, st.routeKm - s.progressKm))} km. `
    + `Mit ${o.liters} l sparst du etwa ${o.savingEur.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })}.`;
  box.hidden = false;
  klang('nachtanken');
  say(`Günstig nachtanken möglich bei ${name}. Spart etwa ${Math.round(o.savingEur)} Euro.`, 'neues-ziel');
  clearTimeout(s.topup.timer);
  s.topup.timer = setTimeout(() => hideTopUp(true), TOPUP_SHOW_MS);
  drawStations();
}

// Vorschlag schließen. `declined`: diese Tankstelle nicht noch einmal vorschlagen.
function hideTopUp(declined) {
  const box = $('#live-nachtanken');
  if (box) box.hidden = true;
  if (!s) return;
  clearTimeout(s.topup.timer);
  if (declined && s.topup.offer) s.topup.declined.add(key(s.topup.offer.station));
  s.topup.offer = null;
  drawStations();
}

// Am geplanten Stopp vorbei (oder Preise geändert)? Die nächstbeste erreichbare Tankstelle vorne übernehmen.
function replacementTarget(reason) {
  const next = bestAhead(s.allStations, s.progressKm, { rangeLeftKm: s.rangeLeftKm, startRangeKm: s.startRangeKm, skip: s.done });
  if (!next) return null;
  const t = { ...next, liters: trip.prices.liters, step: 1, steps: 1, replaced: reason };
  s.targets = [...s.targets.filter((x) => s.done.has(key(x))), t];
  s.needReroute = true;
  if (reason === 'passiert') {
    banner(`Tankstelle passiert. Neues Ziel: ${t.brand || t.name}, ${price3(t.price)} €/l, bei km ${Math.round(t.routeKm)}.`, 'info', 8000);
    say(`Neues Tankziel: ${t.brand || t.name}.`, 'neues-ziel');
  }
  drawStations();
  return t;
}

function checkStage(target) {
  const k = key(target);
  if (!s.fired.has(k)) s.fired.set(k, new Set());
  const fired = s.fired.get(k);
  const stage = dueStage(s.distKm, fired);
  if (!stage) return;
  // Alle weiteren Stufen gelten mit als gemeldet.
  for (const st of ['vorschau', 'bald', 'jetzt']) { fired.add(st); if (st === stage.id) break; }
  const name = target.brand || target.name;
  const liters = target.steps > 1 && target.step === 1 ? `nur ${target.liters} Liter` : 'volltanken';
  const priceText = elektro() ? '' : `${target.estimated ? 'ca. ' : ''}${price3(target.price)} €/l`;
  const dort = elektro() ? `Laden ${stoppText(target)}` : '';
  const info = elektro() && saeuleInfo(target) ? ` ${saeuleInfo(target)}.` : '';
  const texts = elektro() ? {
    vorschau: [`In ${km1(s.distKm)} km: ${name}, bis ${target.kw} kW. ${dort}.${info}`, `In ${Math.round(s.distKm)} Kilometern laden bei ${name}.`],
    bald: [`In ${km1(s.distKm)} km abfahren: ${name}, bis ${target.kw} kW.${info}`, `In ${Math.max(1, Math.round(s.distKm))} Kilometern abfahren zur Ladesäule ${name}.`],
    jetzt: [`Jetzt abfahren: ${name}. ${dort}.`, `Jetzt abfahren zur Ladesäule ${name}. Etwa ${target.minuten} Minuten laden.`],
  } : {
    vorschau: [`In ${km1(s.distKm)} km: ${name}, ${priceText}. Dort ${liters}.`, `In ${Math.round(s.distKm)} Kilometern tanken bei ${name}.`],
    bald: [`In ${km1(s.distKm)} km abfahren: ${name}, ${priceText}.`, `In ${Math.max(1, Math.round(s.distKm))} Kilometern abfahren zur Tankstelle ${name}.`],
    jetzt: [`Jetzt abfahren: ${name}. ${liters[0].toUpperCase()}${liters.slice(1)}.`, `Jetzt abfahren zur Tankstelle ${name}.`],
  };
  const [text, spoken] = texts[stage.id];
  alarm(stage.id, text, spoken);
}

function checkRange() {
  // Ohne Tankstopp (Reichweite reicht): Puffer bis zum Ziel zählt, nicht bis zur nächsten Tankstelle.
  const kmToTarget = s.target ? s.distKm + (s.target.detourKm || 0) / 2 : s.noTank ? Math.max(0, s.track.totalKm - s.progressKm) : null;
  const status = rangeStatus({ startRangeKm: s.startRangeKm, rangeLeftKm: s.rangeLeftKm, kmToTarget });
  s.rangeStatus = status;
  if (!status || status === 'ok' || s.rangeFired.has(status)) return;
  s.rangeFired.add(status);
  if (status === 'kritisch') {
    alarm('jetzt', `Reichweite kritisch: nur noch etwa ${s.rangeLeftKm} km. ${elektro() ? 'Bitte an der nächsten Säule laden.' : 'Bitte an der nächsten Tankstelle tanken.'}`,
      `Achtung, nur noch etwa ${s.rangeLeftKm} Kilometer Reichweite. Bitte bald ${elektro() ? 'laden' : 'tanken'}.`, 'warn', 'reichweite');
  } else {
    alarm('bald', `Reichweite wird knapp: noch etwa ${s.rangeLeftKm} km${s.target ? `, bis zur ${elektro() ? 'Ladesäule' : 'Tankstelle'} ${km1(s.distKm)} km` : ''}. Lieber früher ${elektro() ? 'laden' : 'tanken'}.`,
      `Die Reichweite wird knapp. Noch etwa ${s.rangeLeftKm} Kilometer.`, 'warn', 'reichweite');
  }
}

// ---------- Preise unterwegs prüfen ----------

async function maybeRefresh() {
  if (!s || elektro() || !s.target || s.target.estimated || s.refreshing) return;
  const old = Date.now() - s.pricesAt > REFRESH_EVERY_MS;
  const due = Date.now() - s.lastRefresh > REFRESH_EVERY_MS;
  if (s.distKm <= REFRESH_WITHIN_KM && old && due) refreshPrices(false);
}

// `force`: auch kurz nach der letzten Prüfung (Tanken gewünscht, Nachtank-Prüfung), ohne eigene Meldungen.
async function refreshPrices(manual, { force = false } = {}) {
  if (!s || elektro() || s.refreshing || s.idx == null && !s.simulate) return;
  if (force && Date.now() - s.lastRefresh < 60 * 1000) return; // Preise sind ohnehin frisch
  if (manual && Date.now() - s.lastRefresh < 60 * 1000) {
    banner('Preise wurden gerade erst geprüft.', 'info', 3000);
    return;
  }
  s.refreshing = true;
  s.lastRefresh = Date.now();
  renderPanel();
  try {
    const offset = s.track.cum[s.idx ?? 0];
    const coords = remainingCoords(s.track, s.idx ?? 0, 45);
    const { settings } = trip;
    const res = await fetch('/api/stations', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        coords,
        fuel: trip.fuel,
        liters: Number(settings.liters),
        consumption: Number(settings.consumption),
        rangeKm: s.rangeLeftKm,
        ...await gbPreiseFuer(coords, trip.fuel),
      }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || 'Preisprüfung fehlgeschlagen');
    if (!s) return;
    const fresh = [...(body.stations || []), ...(body.gbStations || []).filter((x) => !x.estimated)].map((x) => ({ ...x, routeKm: x.routeKm + offset }));
    if (!fresh.length) { if (manual) banner('Gerade keine neuen Preise verfügbar.', 'info', 4000); return; }
    s.pricesAt = body.fetchedAt ? Date.parse(body.fetchedAt) : Date.now();
    const byId = new Map(fresh.map((x) => [x.id, x]));
    s.allStations = s.allStations.map((x) => (byId.has(x.id) ? { ...x, price: byId.get(x.id).price, total: byId.get(x.id).total } : x));
    for (const x of fresh) if (!s.allStations.some((y) => y.id === x.id)) s.allStations.push(x);
    s.targets = s.targets.map((t) => (byId.has(t.id) ? { ...t, price: byId.get(t.id).price, total: byId.get(t.id).total } : t));
    if (!s.target) {
      if (manual) banner(s.noTank ? 'Preise geprüft. Ein Tankstopp ist nicht nötig.' : 'Preise geprüft.', 'ok', 4000);
      drawStations();
      return;
    }
    const current = s.targets.find((t) => key(t) === key(s.target)) || s.target;
    const better = bestAhead(s.allStations, s.progressKm, { rangeLeftKm: s.rangeLeftKm, startRangeKm: s.startRangeKm, skip: s.done });
    // Nur wechseln, wenn es sich wirklich lohnt (mehr als 1,50 € pro Füllung) und nicht kurz vor der Ausfahrt.
    if (better && key(better) !== key(current) && current.total - better.total > 1.5 && s.distKm > 3 && current.steps === 1) {
      s.targets = [...s.targets.filter((t) => s.done.has(key(t))), { ...better, liters: trip.prices.liters, step: 1, steps: 1 }];
      s.needReroute = true;
      banner(`Preise geändert. Neues Ziel: ${better.brand || better.name}, ${price3(better.price)} €/l, spart etwa ${(current.total - better.total).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })}.`, 'ok', 9000);
      say(`Preise geändert. Neues Tankziel: ${better.brand || better.name}.`, 'neues-ziel');
    } else if (manual) {
      banner(`Preise geprüft: ${current.brand || current.name} kostet ${price3(current.price)} €/l.`, 'ok', 4000);
    }
    drawStations();
  } catch (err) {
    if (manual) banner(err.message, 'warn', 5000);
  } finally {
    if (s) { s.refreshing = false; renderPanel(); }
  }
}

// ---------- Verkehr: Staus und Sperrungen vor mir, Ausweichroute ----------

function maybeTraffic() {
  if (!s || s.traffic.busy || s.arrived || (s.idx == null && !s.simulate)) return;
  if (Date.now() - s.traffic.at < TRAFFIC_EVERY_MS) return;
  checkTraffic();
}

async function checkTraffic() {
  const tr = s.traffic;
  tr.busy = true;
  tr.at = Date.now();
  const track = s.track;
  try {
    const idx = s.idx ?? 0;
    const offset = track.cum[idx];
    const coords = remainingCoords(track, idx, TRAFFIC_AHEAD_KM);
    const lastKm = track.cum[Math.min(track.cum.length - 1, idx + coords.length - 1)] - offset;
    const steps = s.steps.filter((st) => st.km >= s.progressKm - 1);
    const data = await fetchTraffic(coords, lastKm, steps);
    if (!s || s.track !== track) return;
    tr.messages = (data.messages || []).map((m) => ({ ...m, km: m.km + offset }));
    drawTraffic();
    renderPanel();
    announceTraffic();
  } catch {
    // Ohne Meldungen geht die Fahrt normal weiter; nächster Versuch in 5 Minuten.
  } finally {
    if (s) s.traffic.busy = false;
  }
}

// ---------- Wetterwarnungen vor mir ----------

async function maybeWetter() {
  if (!s || s.wetter.busy || s.arrived || (s.idx == null && !s.simulate)) return;
  if (Date.now() < s.wetter.naechste) { meldeWetter(); return; }
  const fahrt = s;
  const { track, wetter } = s;
  wetter.busy = true;
  wetter.naechste = Date.now() + WETTER_EVERY_MS;
  try {
    const idx = s.idx ?? 0;
    const coords = remainingCoords(track, idx, WETTER_AHEAD_KM);
    const km = track.cum[Math.min(track.cum.length - 1, idx + coords.length - 1)] - track.cum[idx];
    const data = await fetchWetter(wetterPunkte(coords, km, (km / (s.avgKmh || 80)) * 60, track.cum[idx]));
    if (s !== fahrt || s.track !== track) return;
    if (data.unavailable) throw new Error('Wetter nicht erreichbar');
    wetter.warnungen = data.warnungen;
    drawTraffic();
    meldeWetter();
  } catch {
    // Ohne Wetter geht die Fahrt normal weiter.
    if (s?.track === track) wetter.naechste = Date.now() + WETTER_RETRY_MS;
  } finally {
    wetter.busy = false;
  }
}

function meldeWetter() {
  const { warnungen, gemeldet } = s.wetter;
  // Nicht über einen gerade sichtbaren Hinweis (Tanken, Stau) schreiben: beim nächsten Standort erneut versuchen.
  if (!$('#live-banner').hidden) return;
  // Wegen des Wetters eine andere Route empfohlen: einmal sagen, sonst wundert man sich über den Weg.
  if (trip?.wetterGrund) {
    trip.wetterGrund = false;
    const text = 'Diese Route ist wegen des Wetters empfohlen. Auf ihr ist weniger Gefahr gemeldet.';
    banner(`🛣️ ${text}`, 'info', 9000);
    say(text, 'wetter');
    return;
  }
  const w = faelligeWarnungen(warnungen, s.progressKm, gemeldet, Date.now())[0];
  if (!w) return;
  gemeldet.set(w.art, { stufe: w.stufe, at: Date.now() });
  const art = wetterAnsageArt(w);
  if (speaks(s.voice, art)) { klang('warnung'); navigator.vibrate?.([200, 100, 200]); }
  const text = wetterAnsage(w, s.progressKm);
  banner(`${ARTEN[w.art].icon} ${text}`, 'warn', 12000);
  say(text, art);
}

function announceTraffic() {
  const tr = s.traffic;
  const due = dueMessages(tr.messages, s.progressKm, tr.announced, TRAFFIC_ANNOUNCE_KM);
  if (!due.length) return;
  for (const m of due) tr.announced.add(m.id);
  // Wichtigstes zuerst: Sperrung vor Stau vor Warnung, dann das Nächste.
  const rank = { sperrung: 0, stau: 1, warnung: 2 };
  const top = [...due].sort((a, b) => (significant(b) - significant(a)) || rank[a.kind] - rank[b.kind] || a.km - b.km)[0];
  const dist = Math.max(0, top.km - s.progressKm);
  const more = due.length > 1 ? ` (+${due.length - 1} weitere Meldung${due.length > 2 ? 'en' : ''})` : '';
  // Kleine Meldungen (Baustelle, zähfließend, unter 5 Minuten) nur auf dem Bildschirm, ohne Ton.
  const kind = voiceKind(top);
  const loud = kind && speaks(s.voice, kind);
  if (loud) { klang('warnung'); navigator.vibrate?.([200, 100, 200]); }
  banner(`${top.kind === 'sperrung' ? '⛔' : top.kind === 'stau' ? '🚗' : '⚠️'} ${shortLine(top)} in ${km1(dist)} km${more}`, significant(top) ? 'warn' : 'info', 12000);
  if (loud) say(spokenMessage(top, dist), kind);
  offerDetour();
}

// Spritpreis für die Umweg-Rechnung: Preis des Tankziels, sonst des Tankplans, sonst Richtwert.
function fuelPrice() {
  if (elektro()) return 0; // Beim E-Auto zählt für den Umweg nur die Zeit, der Strom kostet dafür kaum mehr.
  const p = trip?.prices || {};
  return s?.targets?.[0]?.price ?? p.plan?.stops?.[0]?.station?.price ?? p.stations?.[0]?.price ?? p.deAverage?.price ?? 1.75;
}

// Ausweichroute um die nächsten bremsenden Stellen suchen und nur anbieten, wenn sie sich wirklich lohnt:
// mindestens 10 Minuten schneller und der Zeitgewinn mehr wert als der zusätzliche Sprit (siehe compareRoutes).
async function offerDetour() {
  const tr = s.traffic;
  if (tr.offer || tr.searching || tr.detours >= DETOUR_MAX || !s.point) return;
  const ahead = tr.messages.filter((m) => significant(m) && !tr.handled.has(m.id) && m.km - s.progressKm >= DETOUR_MIN_KM);
  if (!ahead.length) return;
  const from = s.point;
  const end = s.track.coords[s.track.coords.length - 1];
  const { via, labels, durch } = viaPoints();
  const points = avoidPoints(ahead, [from, end, ...via]);
  if (!points.length) return;
  const relevant = ahead.filter((m) => points.includes(m.at));
  for (const m of relevant) tr.handled.add(m.id);
  const avoid = [...s.avoid.filter((p) => haversineKm(p, from) > 1.5), ...points].slice(-3);
  tr.detours++;
  tr.searching = true;
  const track = s.track;
  try {
    const res = await fetch('/api/route', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ start: from, via, end, avoid, ...routeWahl(durch) }),
    });
    const alt = mitAnhaenger(await res.json(), loadAuto());
    if (!res.ok) throw new Error(alt.error);
    if (!s || s.track !== track) return;
    const leftKm = Math.max(0, s.track.totalKm - s.progressKm);
    const baseMin = (leftKm / s.avgKmh) * 60;
    const closed = relevant.some((m) => m.kind === 'sperrung');
    const delay = delaySum(relevant);
    const cmp = compareRoutes({
      baseMin, altMin: alt.durationMin, delayMin: delay, closed,
      baseKm: leftKm, altKm: alt.distanceKm, consumption: autoNow().consumption, price: fuelPrice(),
    });
    if (!cmp.worth) {
      // Kleine Gewinne oder teure Umwege: kein Ton, nur ein stiller Hinweis. Ohne bekannte Verzögerung gar nichts.
      if (!cmp.unknown) {
        banner(cmp.reason === 'kosten'
          ? `Ausweichen lohnt sich nicht: ${cmp.saveMin} Minuten schneller, aber ${kostenText(cmp)}. Bleib auf der Route.`
          : `Ausweichen lohnt sich nicht: Die Umfahrung spart ${cmp.saveMin > 0 ? `nur etwa ${cmp.saveMin} Minuten` : 'keine Zeit'}. Bleib auf der Route.`, 'info', 7000);
      }
      return;
    }
    const first = relevant[0];
    const dist = Math.max(0, first.km - s.progressKm);
    const gain = cmp.saveMin > 0 ? `spart etwa ${cmp.saveMin} Minuten` : 'umfährt die Sperrung';
    const kosten = elektro() ? '' : kostenText(cmp);
    const gainText = kosten ? `${gain}, ${kosten}` : gain;
    tr.offer = { alt, from, via, labels, avoid, ids: relevant.map((m) => m.id) };
    const box = $('#live-stau');
    box.querySelector('[data-stau-text]').textContent = `${shortLine(first)} in ${km1(dist)} km. Ausweichroute ${gainText}.`
      + (s.simulate ? ' (Probefahrt: Route bleibt gleich.)' : '');
    box.hidden = false;
    drawDetour(alt);
    say(`Ausweichroute ${gain}.`, 'ausweichen');
    // Ohne Antwort nach 90 Sekunden ausblenden: dann bleibt die Route.
    clearTimeout(tr.offerTimer);
    tr.offerTimer = setTimeout(() => answerDetour(false), 90 * 1000);
  } catch {
    // Keine Ausweichroute gefunden: einfach weiterfahren.
  } finally {
    if (s) s.traffic.searching = false;
  }
}

function answerDetour(take) {
  if (!s?.traffic.offer) return;
  const { alt, labels, avoid } = s.traffic.offer;
  s.traffic.offer = null;
  clearTimeout(s.traffic.offerTimer);
  $('#live-stau').hidden = true;
  drawDetour(null);
  if (!take) return;
  if (s.simulate) {
    banner('In der Probefahrt bleibt die Route gleich. Bei einer echten Fahrt geht es jetzt über die Ausweichroute.', 'info', 7000);
    return;
  }
  s.avoid = avoid;
  useRoute(alt, s.point, labels);
  banner('Ausweichroute übernommen.', 'ok', 5000);
}

// ---------- Alarm: Ton, Vibration, Ansage, Mitteilung ----------

let audioCtx;
export function unlockAudio() {
  // iPhone: Ton und Ansage gehen nur, wenn sie einmal durch einen Fingertipp freigeschaltet wurden.
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    audioCtx.resume();
    if ('speechSynthesis' in window) speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(' '), { volume: 0 }));
  } catch { /* ohne Ton */ }
}

function klang(name) {
  if (!audioCtx || !s || s.voice === 'aus') return;
  spieleKlang(audioCtx, name);
}

const ALARM_STUFEN = {
  vorschau: { vibrate: [200, 100, 200] },
  bald: { vibrate: [300, 120, 300, 120, 300] },
  jetzt: { vibrate: [500, 150, 500, 150, 800] },
};

// Sprechen, wenn der gewählte Ansagen-Umfang diese Art Meldung vorsieht.
// `urgent`: Abbiegen „Jetzt …“ verdrängt ältere Ansagen, die noch in der Warteschlange stehen.
function say(text, kind, urgent = false) {
  if (!s || !speaks(s.voice, kind) || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'de-DE';
  if (urgent) { speechSynthesis.cancel(); speechSynthesis.speak(u); return; }
  setTimeout(() => speechSynthesis.speak(u), 900);
}

// Tank- und Reichweiten-Alarm. Bei „Nur Wichtiges“ kommt die 10-km-Vorschau nur auf den Bildschirm.
function alarm(stageId, text, spoken, kind = 'alarm', voiceKindId = `tank-${stageId}`) {
  const snd = ALARM_STUFEN[stageId];
  if (speaks(s?.voice, voiceKindId)) {
    klang(voiceKindId.startsWith('tank-') ? stageId : 'warnung'); // knappe Reichweite klingt warnend
    navigator.vibrate?.(snd.vibrate);
    say(spoken, voiceKindId);
  }
  banner(text, kind, stageId === 'jetzt' ? 15000 : 9000);
  if (document.visibilityState === 'hidden' && 'Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker?.ready.then((reg) => reg.showNotification('Goldroute', {
      body: text, tag: 'live-fahrt', renotify: true, icon: '/icons/icon-192.png', vibrate: snd.vibrate, data: { live: true },
    })).catch(() => {});
  }
}

const VOICE_HINTS = {
  normal: 'Ansagen: Abbiegen, Tank- und Ladestopps, Wetterwarnungen und Staus ab 5 Minuten.',
  wichtig: 'Nur Wichtiges: Abbiegen einmal kurz vorher, Tank- und Ladestopp ab 3 km, Sperrungen, lange Staus und gefährliches Wetter.',
  aus: 'Ansagen aus: nur Hinweise auf dem Bildschirm.',
};

// Schalter Ansagen-Umfang: Normal → Nur Wichtiges → Aus → Normal.
function cycleVoice() {
  s.voice = nextVoiceLevel(s.voice);
  localStorage.setItem(VOICE_KEY, s.voice);
  localStorage.removeItem(SOUND_KEY);
  if (s.voice === 'aus') speechSynthesis?.cancel?.();
  renderVoice();
  banner(VOICE_HINTS[s.voice], 'info', 4000);
  if (s.voice !== 'aus') { unlockAudio(); klang('an'); }
}

function renderVoice() {
  const btn = $('#live-ton');
  btn.setAttribute('aria-pressed', String(s.voice !== 'aus'));
  btn.dataset.voice = s.voice;
  btn.querySelector('span').textContent = VOICE_LABELS[s.voice];
  btn.title = VOICE_HINTS[s.voice];
}

let bannerTimer;
function banner(text, kind = 'info', ms = 6000) {
  const el = $('#live-banner');
  el.textContent = text;
  el.className = `live-banner ${kind}`;
  el.hidden = false;
  clearTimeout(bannerTimer);
  if (ms) bannerTimer = setTimeout(() => { el.hidden = true; }, ms);
}

// ---------- Anzeige ----------

function turnIcon(t) {
  const ring = t.type === 7 || t.type === 8;
  const goal = t.type === 10;
  const icon = goal
    ? '<path d="M6 21V4h11l-2 4 2 4H6"/>'
    : ring
      ? '<path d="M10 22v-5.5a5 5 0 1 1 5-5h6M18.5 9l2.5 2.5-2.5 2.5"/>'
      : '<path d="M12 21V6M6 11l6-6 6 6"/>';
  const winkel = ring || goal ? 0 : t.abfahrt ? 45 : turnAngle(t.type);
  return `<svg class="turn-icon" aria-hidden="true" viewBox="0 0 24 24" style="transform: rotate(${winkel}deg)">${icon}</svg>`;
}

// Pfeile einer Fahrspur wie auf der Straße. Links ist rechts gespiegelt.
const SPUR_PFEIL = {
  through: '<path d="M12 22V4M7.5 8.5 12 4l4.5 4.5"/>',
  slight_right: '<path d="M10 22v-7l7-8M11 6.5h6.5V13"/>',
  right: '<path d="M9 22v-7a4 4 0 0 1 4-4h7M16 7l4 4-4 4"/>',
  sharp_right: '<path d="M8 22V8l9 8M17 10v6.5h-6.5"/>',
  reverse: '<path d="M17 22V9a4.5 4.5 0 0 0-9 0v7M4.5 12.5 8 16l3.5-3.5"/>',
};
SPUR_PFEIL.merge_to_right = SPUR_PFEIL.slight_right;
const pfeilSvg = (d) => (SPUR_PFEIL[d] || `<g transform="matrix(-1 0 0 1 24 0)">${SPUR_PFEIL[d.replace('left', 'right')] || ''}</g>`);

function spurHtml() {
  const hinweis = s.spur ? s.spur.text : s.einordnen;
  if (!s.spur) return hinweis ? `<div class="spuren"><span class="spur-text">${esc(hinweis)}</span></div>` : '';
  const text = s.spur.geradeaus ? `Geradeaus${hinweis ? `: ${hinweis}` : ''}` : hinweis || '';
  const spuren = s.spur.spuren.map((l) => {
    const andere = l.pfeile.filter((d) => d !== l.aktiv);
    return `<i class="spur${l.gut ? ' gut' : ''}">${l.gesperrt ? '<small>Bus</small>' : `<svg viewBox="0 0 24 24">
      <g class="neben">${andere.map(pfeilSvg).join('')}</g>${l.aktiv ? pfeilSvg(l.aktiv) : l.pfeile.length ? '' : '<path d="M12 19V6"/>'}</svg>`}</i>`;
  }).join('');
  return `<div class="spuren"><span class="spur-reihe" role="img" aria-label="${esc(text || 'Fahrspuren')}">${spuren}</span>${text ? `<span class="spur-text">${esc(text)}</span>` : ''}</div>`;
}

function renderTurn() {
  const el = $('#live-turn');
  const t = s.turn;
  if (!t || s.arrived) { el.hidden = true; return; }
  const danach = nextStep(s.steps, t.km + 0.001);
  el.innerHTML = `
    <div class="turn-haupt">${turnIcon(t)}
    <div class="turn-text"><strong>${formatDistance(s.turnDistKm)}</strong><span>${esc(turnText(t, s.viaLegs))}</span></div></div>
    ${spurHtml()}
    ${danach ? `<div class="turn-danach"><span>Danach</span>${turnIcon(danach)}<span class="danach-text">${formatDistance(danach.km - t.km)} weiter: ${esc(turnText(danach, s.viaLegs))}</span></div>` : ''}`;
  el.hidden = false;
}

function renderPanel() {
  if (!s) return;
  renderTurn();
  const t = s.target;
  const el = $('#live-ziel');
  if (s.arrived) {
    el.innerHTML = '<div class="live-big">🏁 Ziel erreicht</div>';
  } else if (t && elektro()) {
    const eta = ankunftIn(s.distKm);
    el.innerHTML = `
      <div class="live-price"><span class="pump">${t.kw}</span><span class="unit">kW</span></div>
      <div class="live-text">
        <span class="eyebrow">${t.steps > 1 ? `Ladestopp ${t.step} von ${t.steps}` : 'Nächster Ladestopp'}</span>
        <strong>⚡ ${esc(t.brand)}</strong>
        <span class="meta">${esc(saeuleText({ kw: t.kw, punkte: t.punkte }))}</span>
        <span class="meta">Laden ${t.vonProzent} auf ${t.bisProzent} %, ca. ${t.minuten} min</span>
        ${saeuleInfo(t) ? `<span class="meta lade-live">${saeuleInfo(t)}</span>` : ''}
      </div>
      <div class="live-dist"><strong>${km1(s.distKm)}</strong><span>km</span>${eta != null ? `<small>ca. ${eta} min</small>` : ''}</div>`;
  } else if (t) {
    const eta = ankunftIn(s.distKm);
    const action = t.steps > 1 && t.step === 1 ? `nur ${t.liters} l tanken` : 'volltanken';
    el.innerHTML = `
      <div class="live-price"><span class="pump">${t.estimated ? '<small>ca.</small>' : ''}${pump(t.price)}</span><span class="unit">€/l</span></div>
      <div class="live-text">
        <span class="eyebrow">${t.steps > 1 ? `Tankstopp ${t.step} von ${t.steps}` : t.replaced ? 'Neues Tankziel' : 'Nächster Tankstopp'}</span>
        <strong>${flag(t)} ${esc(t.brand || t.name)}</strong>
        <span class="meta">${esc([t.address, t.place].filter(Boolean).join(', '))}</span>
        <span class="meta">${esc(action)}${t.pence ? ` · an der Säule ${penceText(t)}` : ''}${t.estimated ? ' · Preis geschätzt' : ''}</span>
      </div>
      <div class="live-dist"><strong>${km1(s.distKm)}</strong><span>km</span>${eta != null ? `<small>ca. ${eta} min</small>` : ''}</div>`;
  } else if (s.genuss?.some((g) => !g.erledigt)) {
    // Genussroute: nächster Stopp groß, mit Nummer.
    const g = s.genuss.find((x) => !x.erledigt);
    const nr = s.genuss.indexOf(g) + 1;
    const dist = Math.max(0, (g.routeKm ?? s.progressKm) - s.progressKm);
    el.innerHTML = `<div class="live-text">
        <span class="eyebrow">${trip?.genussArt === 'einkauf' ? 'Einkauf unterwegs' : esc(trip?.genussTitel || 'Genussroute')} · Stopp ${nr} von ${s.genuss.length}</span>
        <strong>${g.geheim ? '🎁' : g.typ === 'hof' ? artIcon(g) : '📍'} ${esc(g.name)}</strong>
        ${g.kaufen?.length ? `<span class="meta">${esc(g.kaufen.join(', '))}</span>` : ''}
      </div>
      <div class="live-dist"><strong>${km1(dist)}</strong><span>km</span></div>`;
  } else {
    const tanked = s.noTank || [...s.done].some((k) => s.visited.has(k)) || (s.simulate && s.done.size);
    el.innerHTML = `<div class="live-big">${s.noTank ? '✅ Reichweite reicht bis zum Ziel' : tanked ? `✅ ${elektro() ? 'Geladen' : 'Getankt'}, weiter zum Ziel` : elektro() ? 'Kein Ladestopp eingeplant' : s.targets.length ? 'Keine günstige Tankstelle mehr in Reichweite' : 'Keine Tankstelle mit Preis auf der Strecke'}</div>
      <span class="meta">Noch ${km1(Math.max(0, s.track.totalKm - s.progressKm))} km bis zum Ziel.</span>`;
  }
  // Schlanke Ansicht (Standard): oben nur Abbiegehinweis, die Infokarte erst kurz vor dem Tankstopp.
  // Antippen der Leiste unten (Tempo, Ankunft) zeigt alles.
  const details = liveDetails();
  el.hidden = !zielKarteZeigen({ details, arrived: s.arrived, targetDistKm: t ? s.distKm : null });
  $('#live-info').hidden = !details;
  renderFahrt(details);
  const info = [];
  if (s.rangeLeftKm != null) {
    info.push(`<span class="chip ${s.rangeStatus === 'ok' ? '' : 'bad'}">${elektro() ? '🔋' : '⛽'} Reichweite ca. ${s.rangeLeftKm} km${s.rangeStatus === 'kritisch' ? ' · Reserve!' : ''}</span>`);
  }
  info.push(`<span class="chip">Ziel in ${km1(Math.max(0, s.track.totalKm - s.progressKm))} km</span>`);
  if (s.offRouteKm > OFF_ROUTE_KM && !s.simulate) info.push(`<span class="chip bad">${km1(s.offRouteKm)} km neben der Route</span>`);
  if (!s.simulate && s.lastFix == null) info.push('<span class="chip">Suche GPS …</span>');
  if (t && !t.estimated && !elektro()) {
    const age = Math.round((Date.now() - s.pricesAt) / 60000);
    info.push(`<span class="chip">${s.refreshing ? 'Prüfe Preise …' : `Preis von vor ${age} min`}</span>`);
  }
  // Nur die Hinweise neu zeichnen: Der Verbrauchs-Knopf bleibt stehen, damit kein Antippen verloren geht.
  const chips = info.join('');
  const box = $('#live-chips');
  if (box.dataset.html !== chips) { box.innerHTML = chips; box.dataset.html = chips; }
  const vk = $('#live-verbrauch-knopf');
  vk.querySelector('span').textContent = `${l1(currentConsumption())} ${einheit()}`;
  vk.setAttribute('aria-label', `Verbrauch ${l1(currentConsumption())} ${elektro() ? 'Kilowattstunden' : 'Liter'} auf 100 Kilometer. Antippen zum Ändern.`);
  $('#live-preise span').textContent = elektro() ? (s.noTank || !t ? 'Laden' : 'Andere Säule') : s.noTank ? 'Tanken' : 'Preise prüfen';
  // Navigation zur Tankstelle, danach zum Ziel.
  const nav = $('#live-nav');
  const [lng, lat] = t ? [t.lng, t.lat] : s.track.coords[s.track.coords.length - 1];
  nav.href = isIos
    ? `https://maps.apple.com/?daddr=${lat},${lng}&dirflg=d`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
  nav.querySelector('span').textContent = isIos ? 'Apple Karten' : 'Google Maps';
}

// ---------- Leiste unten: Tempo, Ankunft, Restweg ----------
const DETAILS_KEY = 'tankplaner-live-details';
function liveDetails() {
  try { return localStorage.getItem(DETAILS_KEY) === 'an'; } catch { return false; }
}
function toggleDetails() {
  if (!s) return;
  const an = !liveDetails();
  try { if (an) localStorage.setItem(DETAILS_KEY, 'an'); else localStorage.removeItem(DETAILS_KEY); } catch { /* privater Modus */ }
  renderPanel();
  if (s.follow) recenter();
}
// Gemeldete Verzögerung auf den nächsten `distKm` und Fahrzeit dorthin einschließlich Stau.
function stauVor(distKm) {
  return stauMinuten(s.traffic.messages, s.progressKm, s.progressKm + distKm);
}
function ankunftIn(distKm) {
  return etaMitStau(distKm, s.speedKmh, s.avgKmh, { delayMin: stauVor(distKm), imStau: imStau(s.traffic.messages, s.progressKm) });
}
function renderFahrt(details) {
  const el = $('#live-fahrt');
  if (s.arrived) { el.hidden = true; return; }
  const restKm = Math.max(0, s.track.totalKm - s.progressKm);
  const stau = stauVor(restKm);
  const uhr = ankunftUhr(ankunftIn(restKm));
  const kmh = !s.simulate && s.lastFix == null ? null : Math.round(s.speedKmh || 0);
  el.querySelector('[data-kmh]').textContent = kmh == null ? '–' : kmh;
  el.querySelector('[data-uhr]').textContent = uhr || '–';
  const klein = el.querySelector('[data-stau-min]');
  klein.textContent = stau ? `+${stau} min Stau` : 'Ankunft';
  klein.classList.toggle('stau', stau > 0);
  el.querySelector('[data-rest]').textContent = `${km1(restKm)} km`;
  el.setAttribute('aria-expanded', String(details));
  el.setAttribute('aria-label', `${kmh == null ? 'Kein GPS' : `${kmh} km/h`}, Ankunft ${uhr || 'unbekannt'}${stau ? ` mit ${stau} Minuten Stau` : ''}, noch ${km1(restKm)} km. Antippen für ${details ? 'weniger' : 'mehr'} Infos.`);
  el.hidden = false;
}

let liveMap; let posMarker; let drivenLine; let stationLayer; let routeLayer; let trafficLayer; let detourLayer;

function drawRoute() {
  if (!routeLayer) return;
  routeLayer.clearLayers();
  const latlngs = s.track.coords.map(([lon, lat]) => [lat, lon]);
  L.polyline(latlngs, { color: '#ffffff', weight: 11, opacity: 0.9 }).addTo(routeLayer);
  L.polyline(latlngs, { color: '#1d5a49', weight: 7 }).addTo(routeLayer);
  drivenLine = L.polyline([], { color: '#94a3b8', weight: 7 }).addTo(routeLayer);
  L.circleMarker(latlngs[latlngs.length - 1], { radius: 8, color: '#fff', weight: 3, fillColor: '#c9a45c', fillOpacity: 1 }).addTo(routeLayer);
}
function setupMap() {
  if (!window.L) return;
  const latlngs = s.track.coords.map(([lon, lat]) => [lat, lon]);
  if (!liveMap) {
    liveMap = L.map('live-map', { zoomControl: false, attributionControl: true, touchZoom: 'center', scrollWheelZoom: 'center', doubleClickZoom: 'center' });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18, attribution: '© OpenStreetMap', updateWhenIdle: false, updateWhenZooming: false, keepBuffer: 3,
    }).addTo(liveMap);
    // Wer die Karte verschiebt, will sich umsehen: dann Norden oben, bis „Zentrieren“ gedrückt wird.
    liveMap.on('dragstart', () => { if (s) { s.follow = false; toggleCenter(); dreheKarte(); } });
    // Infofenster (Tankstelle, Stau) aufrecht lesen: solange eins offen ist, steht die Karte nach Norden.
    liveMap.on('popupopen', () => { popupOffen = true; dreheKarte(); });
    liveMap.on('popupclose', () => { popupOffen = false; dreheKarte(); });
  }
  liveMap.eachLayer((l) => { if (!(l instanceof L.TileLayer)) l.remove(); });
  routeLayer = L.layerGroup().addTo(liveMap);
  drawRoute();
  posMarker = L.marker(latlngs[0], {
    icon: L.divIcon({ className: '', html: '<div class="live-pos"><div class="live-arrow"></div></div>', iconSize: [44, 44], iconAnchor: [22, 22] }),
    zIndexOffset: 2000, interactive: false,
  }).addTo(liveMap);
  stationLayer = L.layerGroup().addTo(liveMap);
  trafficLayer = L.layerGroup().addTo(liveMap);
  detourLayer = L.layerGroup().addTo(liveMap);
  drawStations();
  drehWinkel = 0; pfeilWinkel = 0; popupOffen = false; kante = 0;
  kartenGroesse();
  setTimeout(() => { liveMap.invalidateSize(); liveMap.setView(latlngs[0], 15); kartenGroesse(); }, 0);
  toggleCenter();
  renderKompass();
}

function drawStations() {
  if (!stationLayer) return;
  stationLayer.clearLayers();
  if (elektro()) {
    for (const t of s.targets) {
      L.marker([t.lat, t.lng], {
        icon: L.divIcon({ className: '', html: `<span class="pin${s.done.has(key(t)) ? ' off' : ' best'}">⚡ ${t.kw} kW</span>`, iconSize: null, iconAnchor: [0, 0] }),
        zIndexOffset: 1000,
      }).bindPopup(`<strong>${esc(t.brand)}</strong><br>${esc(saeuleText({ kw: t.kw, punkte: t.punkte }))}<br>Laden ${stoppText(t)}`).addTo(stationLayer);
    }
    return;
  }
  // Tank reicht bis zum Ziel: keine Preis-Fähnchen, außer einem Nachtank-Vorschlag.
  if (s.noTank) {
    const o = s.topup.offer?.station;
    if (o) {
      L.marker([o.lat, o.lng], {
        icon: L.divIcon({ className: '', html: `<span class="pin best">${price3(o.price)}</span>`, iconSize: null, iconAnchor: [0, 0] }),
        zIndexOffset: 1000,
      }).addTo(stationLayer);
    }
    return;
  }
  const targetKeys = new Set(s.targets.filter((t) => !s.done.has(key(t))).map(key));
  for (const st of s.allStations) {
    const isTarget = targetKeys.has(key(st));
    const tgt = s.targets.find((t) => key(t) === key(st));
    const p = tgt || st;
    L.marker([st.lat, st.lng], {
      icon: L.divIcon({
        className: '',
        html: `<span class="pin${isTarget ? ' best' : ''}${st.country === 'NL' || st.country === 'GB' ? ' nl' : ''}${s.done.has(key(st)) ? ' off' : ''}">${p.estimated ? 'ca. ' : ''}${price3(p.price)}</span>`,
        iconSize: null, iconAnchor: [0, 0],
      }),
      zIndexOffset: isTarget ? 1000 : 0,
    }).bindPopup(`${flag(st)} <strong>${esc(st.brand || st.name)}</strong><br>${price3(p.price)} €/l<br>${esc(st.place || '')}`).addTo(stationLayer);
  }
}

function drawTraffic() {
  if (!trafficLayer || !s) return;
  trafficLayer.clearLayers();
  for (const l of stauLinien(s.traffic.messages, s.track.coords, s.track.cum, { weight: 8, abKm: s.progressKm })) l.addTo(trafficLayer);
  for (const m of s.traffic.messages) {
    if (m.km + (m.lengthKm || 0) < s.progressKm - 1) continue;
    L.marker([m.at[1], m.at[0]], {
      icon: verkehrPin(m),
      zIndexOffset: 1500,
    }).bindPopup(`<strong>${esc(shortLine(m))}</strong><br>${esc(m.title)}`).addTo(trafficLayer);
  }
  wetterPins(s.wetter.warnungen.filter((w) => w.bisKm > s.progressKm), (km) => punktBei(s.track.coords, km / s.track.totalKm)).addTo(trafficLayer);
}

function drawDetour(alt) {
  if (!detourLayer) return;
  detourLayer.clearLayers();
  if (!alt) return;
  L.polyline(alt.coords.map(([lon, lat]) => [lat, lon]), { color: '#2563eb', weight: 6, dashArray: '10 10' }).addTo(detourLayer);
}

function moveMarker() {
  if (!liveMap || !s.point) return;
  const jetzt = Date.now();
  // Bis zum nächsten Standort (meist 1 s) gleiten Karte und Drehung gleichmäßig weiter, statt zu springen.
  const takt = s.bildAt ? Math.min(1.2, Math.max(0.3, (jetzt - s.bildAt) / 1000)) : 0.3;
  s.bildAt = jetzt;
  const bild = wagenPunkt(s.simulate ? 0 : takt);
  s.bildPunkt = bild.point;
  s.kurs = bild.kurs;
  const ll = [bild.point[1], bild.point[0]];
  posMarker.setLatLng(ll);
  if (bild.idx != null) drivenLine.setLatLngs(s.track.coords.slice(0, bild.idx + 1).map(([lon, lat]) => [lat, lon]).concat([ll]));
  $('#live').style.setProperty('--takt', `${takt}s`);
  kartenGroesse();
  if (s.follow) recenter(takt);
}

// Wo das Auto gezeichnet wird. Nah an der Route liegt es genau auf der Straße (GPS schwankt um einige Meter),
// und zwar dort, wo es am Ende der Bewegung (`takt` Sekunden) sein wird. So hinkt die Karte nicht hinterher.
function wagenPunkt(takt) {
  const aufRoute = s.idx != null && !s.arrived && s.offRouteKm < 0.03 && Math.abs((s.routeKm ?? 0) - s.progressKm) < 0.05;
  if (!aufRoute) return { point: s.point, idx: s.idx, kurs: s.heading };
  const km = s.progressKm;
  const strasse = bearing(pointAt(s.track, km - 0.005).point, pointAt(s.track, km + 0.015).point);
  const kurs = km + 0.01 < s.track.totalKm ? kartenKurs(s.heading, strasse) : s.heading;
  if (kurs !== strasse) return { point: s.point, idx: s.idx, kurs };
  const voraus = Math.min(0.06, (s.speedKmh * takt) / 3600);
  const { point, idx } = pointAt(s.track, Math.min(s.track.totalKm, km + voraus));
  return { point, idx, kurs };
}

function recenter(takt = 0.3) {
  if (!liveMap || !s?.point) return;
  const [lon, lat] = s.bildPunkt || s.point;
  // Schneller unterwegs weiter heraus, vor dem Abbiegen nah heran (siehe liveZoom).
  const zoom = liveZoom(s.speedKmh, s.turn && !s.arrived ? s.turnDistKm : null);
  // Das Auto steht in der Mitte des Kartenelements (siehe kartenGroesse), darum genügt die Kartenmitte.
  if (zoom !== liveMap.getZoom()) liveMap.setView([lat, lon], zoom, { animate: true });
  else liveMap.panTo([lat, lon], { animate: true, duration: takt, easeLinearity: 1, noMoveStart: true });
}

// Wo das Auto auf dem Bildschirm steht: waagerecht genau in der Mitte, senkrecht mitten in der freien Fläche.
function wagenPlatz() {
  const live = $('#live').getBoundingClientRect();
  const unten = $('.live-bar').getBoundingClientRect().top - live.top;
  const oben = $('.live-top').getBoundingClientRect();
  const hinweis = $('#live-turn');
  const kante = (hinweis.hidden ? oben.top : hinweis.getBoundingClientRect().bottom) - live.top;
  return { x: live.width / 2, y: Math.round(punktHoehe(kante, unten, oben.bottom - live.top)), breite: live.width, hoehe: live.height };
}

// ---------- Karte in Fahrtrichtung drehen (Auto fest in der Mitte, zeigt nach oben) ----------
// Leaflet kann selbst nicht drehen. Darum dreht sich das ganze Kartenelement per CSS um seine Mitte, und genau
// dort steht das Auto. Das Element ist ein Quadrat, das vom Auto aus bis in jede Bildschirmecke reicht, damit
// beim Drehen nirgends eine leere Fläche bleibt. Das Auto selbst (#live-wagen) liegt fest über der Karte.
// Preis-Fähnchen und Stau-Zeichen drehen über --gegen zurück und bleiben lesbar.
let drehWinkel = 0; let pfeilWinkel = 0; let popupOffen = false; let kante = 0;
function nordenOben() {
  try { return localStorage.getItem(NORDEN_KEY) === 'an'; } catch { return false; }
}
function kartenGroesse() {
  if (!liveMap) return;
  const el = liveMap.getContainer();
  const p = wagenPlatz();
  if (!p.breite) return;
  const noetig = drehKante(p.breite, p.hoehe, p.y);
  const neu = noetig > kante || noetig < kante - 320;
  if (neu) kante = noetig;
  Object.assign(el.style, { width: `${kante}px`, height: `${kante}px`, left: `${p.x - kante / 2}px`, top: `${p.y - kante / 2}px` });
  Object.assign($('#live-wagen').style, { left: `${p.x}px`, top: `${p.y}px` });
  if (neu) liveMap.invalidateSize({ pan: true, animate: false });
  dreheKarte();
}
function dreheKarte() {
  if (!liveMap) return;
  const kurs = s?.kurs ?? s?.heading ?? null;
  const mitDrehen = !!s && !nordenOben() && s.follow && !popupOffen && kurs != null;
  drehWinkel = naechsterWinkel(drehWinkel, mitDrehen ? kurs : 0);
  if (!mitDrehen && drehWinkel % 360 === 0) drehWinkel = 0;
  const el = liveMap.getContainer();
  el.style.transform = `rotate(${-drehWinkel}deg)`;
  el.style.setProperty('--gegen', `${drehWinkel}deg`);
  $('#live-kompass')?.style.setProperty('--nadel', `${-drehWinkel}deg`);
  // Pfeil: auf der Karte zeigt er den Kurs, über der gedrehten Karte steht er damit gerade nach oben.
  pfeilWinkel = naechsterWinkel(pfeilWinkel, kurs);
  const sichtbar = kurs == null ? '0' : '1';
  const aufKarte = posMarker?.getElement()?.querySelector('.live-arrow');
  if (aufKarte) Object.assign(aufKarte.style, { transform: `rotate(${pfeilWinkel}deg)`, opacity: sichtbar });
  Object.assign($('#live-wagen .live-arrow').style, { transform: `rotate(${pfeilWinkel - drehWinkel}deg)`, opacity: sichtbar });
}
function toggleNorden() {
  try {
    if (nordenOben()) localStorage.removeItem(NORDEN_KEY); else localStorage.setItem(NORDEN_KEY, 'an');
  } catch { /* privater Modus */ }
  if (s) s.follow = true;
  toggleCenter();
  kartenGroesse();
  recenter();
  renderKompass();
  banner(nordenOben() ? 'Karte: Norden oben' : 'Karte: Fahrtrichtung oben', 'info', 2500);
}
function renderKompass() {
  const b = $('#live-kompass');
  if (!b) return;
  const n = nordenOben();
  b.setAttribute('aria-pressed', String(!n));
  b.title = n ? 'Norden oben. Tippen: Karte dreht mit der Fahrtrichtung' : 'Fahrtrichtung oben. Tippen: Norden oben';
  b.setAttribute('aria-label', b.title);
  b.querySelector('small').textContent = n ? 'Nord' : 'Fahrt';
}

function toggleCenter() {
  $('#live-mitte').hidden = !s || s.follow;
  // Folgt die Karte dem Auto, steht es fest in der Mitte. Sonst sitzt es als Punkt auf der Karte.
  $('#live').classList.toggle('folgt', !s || s.follow);
}
