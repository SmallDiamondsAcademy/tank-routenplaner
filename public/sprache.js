// Sprachbedienung der Routenplanung: Mikrofon-Knopf, Spracherkennung des Browsers (Web Speech API),
// dann Befehl ausführen („Von Bochum nach Venlo“, „Fahrt starten“ …). Logik in sprache-core.js.
import { verstehe, bestaetigung as bestaetigungsText, sprachFehlerText } from './sprache-core.js';
import { geraet } from './geo-hilfe.js';
import { leere } from './loeschen.js';
import { loadAuto, istElektro } from './auto.js';
import { naechsteUhrzeit, lokalWert } from './zeitplan-core.js';
import { ladeStrecken, findeStrecke } from './strecken-core.js';

const bestaetigung = (b) => bestaetigungsText(b, { elektro: istElektro(loadAuto()) });

const HINWEIS_KEY = 'tankplaner-sprache-hinweis';
const $ = (sel) => document.querySelector(sel);

let erkennung = null;
let hoertZu = false;

const Erkennung = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
const alsApp = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

const imLive = () => document.body.classList.contains('live-on');
const sichtbar = (sel) => { const el = $(sel); return !!el && !el.hidden; };

function hinweisGesehen() {
  try { return !!localStorage.getItem(HINWEIS_KEY); } catch { return true; }
}
function hinweisMerken() {
  try { localStorage.setItem(HINWEIS_KEY, '1'); } catch { /* privat */ }
}

function mikroTipp(ort) {
  if (hoertZu) { erkennung?.stop(); return; }
  if (!Erkennung) { zeige(sprachFehlerText('nicht-da'), true); return; }
  if (!hinweisGesehen()) {
    if (ort === 'live') { $('#live-sprache-ok').hidden = false; zeige($('#sprache-hinweis p').textContent); return; }
    $('#sprache-hinweis').hidden = false;
    return;
  }
  hoere();
}

export function setupSprache() {
  const box = $('#sprache');
  if (!box) return;
  box.querySelector('[data-sprache="mikro"]').addEventListener('click', () => mikroTipp('plan'));
  box.querySelector('[data-sprache="ok"]').addEventListener('click', () => {
    hinweisMerken();
    $('#sprache-hinweis').hidden = true;
    hoere();
  });
  box.querySelector('[data-sprache="hilfe"]').addEventListener('click', () => {
    const b = $('#sprache-beispiele');
    b.hidden = !b.hidden;
  });
  // Mikrofon in der Live-Fahrt: großer Knopf unten links, gut mit dem Daumen zu treffen.
  $('#live-sprechen')?.addEventListener('click', () => mikroTipp('live'));
  $('#live-sprache-ok')?.addEventListener('click', () => {
    hinweisMerken();
    $('#live-sprache-ok').hidden = true;
    hoere();
  });
  window.addEventListener('tankplaner:live', (e) => {
    if (!e.detail) { erkennung?.abort?.(); $('#live-sprache').hidden = true; }
  });
}

let zeigeTimer;
function zeige(text, fehler = false) {
  const el = imLive() ? $('#live-sprache-text') : $('#sprache-text');
  if (imLive()) {
    const box = $('#live-sprache');
    box.hidden = !text;
    box.classList.toggle('error', fehler);
    clearTimeout(zeigeTimer);
    // In der Fahrt nicht ewig die Karte verdecken.
    if (text && !hoertZu && $('#live-sprache-ok').hidden) zeigeTimer = setTimeout(() => { box.hidden = true; }, fehler ? 9000 : 4500);
  }
  el.textContent = text;
  el.classList.toggle('error', fehler);
  el.hidden = !text;
}

function setHoert(an) {
  hoertZu = an;
  const knopf = $('#sprache [data-sprache="mikro"]');
  knopf.classList.toggle('hoert', an);
  knopf.setAttribute('aria-pressed', an ? 'true' : 'false');
  knopf.querySelector('span').textContent = an ? 'Ich höre zu …' : 'Sprechen';
  const live = $('#live-sprechen');
  if (live) {
    live.classList.toggle('hoert', an);
    live.setAttribute('aria-pressed', an ? 'true' : 'false');
  }
}

function hoere() {
  try {
    erkennung = new Erkennung();
  } catch {
    zeige(sprachFehlerText('nicht-da'), true);
    return;
  }
  erkennung.lang = 'de-DE';
  erkennung.interimResults = true;
  erkennung.continuous = false;
  erkennung.maxAlternatives = 1;
  let endText = '';
  let fehler = null;
  erkennung.onstart = () => {
    setHoert(true);
    zeige(imLive() ? 'Sag z. B. „Tanken“, „Getankt, Reichweite 600“, „Verbrauch 5,7“, „Nur Wichtiges“ oder „Fahrt beenden“.' : 'Sag z. B. „Von Bochum nach Venlo“ oder „Fahrt starten“.');
  };
  erkennung.onresult = (e) => {
    let t = '';
    for (const r of e.results) t += r[0].transcript;
    if (e.results[e.results.length - 1].isFinal) endText = t;
    zeige(`„${t.trim()}“`);
  };
  erkennung.onerror = (e) => { fehler = e.error; };
  erkennung.onend = () => {
    setHoert(false);
    if (fehler && fehler !== 'aborted') { zeige(sprachFehlerText(fehler, geraet(), alsApp()), true); return; }
    if (!endText.trim()) { if (!fehler) zeige(sprachFehlerText('no-speech'), true); return; }
    fuehreAus(endText).catch((err) => zeige(err.message || String(err), true));
  };
  try {
    erkennung.start();
  } catch (err) {
    zeige(sprachFehlerText(err?.name === 'NotAllowedError' ? 'not-allowed' : 'x', geraet(), alsApp()), true);
  }
}

/** Kurz vorlesen, was verstanden wurde – beim Fahren schaut man nicht aufs Handy. */
function sage(text) {
  if (!('speechSynthesis' in window)) return;
  // In der Live-Fahrt mit „Stumm“ auch keine Bestätigungen vorlesen.
  if (imLive() && $('#live-ton')?.dataset.voice === 'aus') return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'de-DE';
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function bis(pruefe, ms) {
  const ende = Date.now() + ms;
  while (Date.now() < ende) {
    if (pruefe()) return true;
    await warte(200);
  }
  return false;
}

async function standortAlsStart(form) {
  leere(form.elements.start);
  $('#locate').click();
  const ok = await bis(() => form.elements.start.value !== '', 25000);
  if (!ok) throw new Error('Dein Standort kam nicht. Sag „Start Bochum“ oder tippe den Start ein.');
}

// `los`: nach der Suche gleich die Live-Fahrt starten (wie der Knopf „Losfahren“).
// Per Sprache nach Ankunftszeit geplant: das Ergebnis auch vorlesen, „Fahr spätestens heute um 14:10 Uhr los.“
let abfahrtHoeren = null;
function sageAbfahrt() {
  abfahrtHoeren?.abort();
  abfahrtHoeren = new AbortController();
  window.addEventListener('tankplaner:zeitplan', (e) => sage(e.detail), { once: true, signal: abfahrtHoeren.signal });
}

async function plane(form, los = false) {
  const knopf = form.querySelector('button[type=submit]');
  if (!form.elements.start.value || !form.elements.end.value) return false;
  // Gleiche Route schon fertig? Dann nicht neu rechnen.
  form.requestSubmit(form.querySelector(los ? '[data-losfahren]' : '.nur-planen'));
  await warte(300);
  await bis(() => !knopf.disabled, 80000);
  return !$('#result').hidden && !$('#status').classList.contains('error');
}

async function starteFahrt(form, probe = false) {
  const karte = $('#live-start');
  if (karte.hidden) {
    if (!form.elements.end.value) throw new Error('Wohin soll es gehen? Sag z. B. „Route nach Venlo“.');
    if (!form.elements.start.value) await standortAlsStart(form);
    if (!probe) { await plane(form, true); return; }
    if (!(await plane(form))) return;
    await bis(() => !karte.hidden, 3000);
  }
  karte.querySelector(`[data-live="${probe ? 'probe' : 'start'}"]`)?.click();
}

export async function fuehreAus(text) {
  const form = $('#plan');
  const b = verstehe(text);
  const f = form.elements;
  if (imLive()) return fuehreLiveAus(b, text);
  if (b.typ === 'unbekannt' || b.typ === 'hilfe') {
    $('#sprache-beispiele').hidden = false;
    zeige(b.typ === 'hilfe' ? 'Das kannst du sagen:' : `„${text.trim()}“ habe ich nicht verstanden. Beispiele:`, b.typ !== 'hilfe');
    if (b.typ === 'unbekannt') sage('Das habe ich nicht verstanden.');
    return;
  }
  if (b.typ === 'nicht-bekommen') throw new Error('Andere Höfe suche ich während der Live-Fahrt. Starte die Fahrt, dann sag „Nicht bekommen“.');
  if (b.typ === 'pause') throw new Error('Pausenvorschläge gibt es während der Live-Fahrt. Starte die Fahrt, dann sag „Pause“.');
  // „Zur Arbeit“, „Nach Hause“, „Lieblingsziel Oma“: ein Lieblingsziel oder eine gemerkte Strecke mit diesem Namen.
  const strecke = b.typ === 'route' && b.ziel && !b.start && !b.startHier ? findeStrecke(ladeStrecken(), b.ziel) : null;
  if (strecke) {
    const ansage = `${strecke.hier ? 'Lieblingsziel' : 'Strecke'} „${strecke.name}“. Ich hole frische Preise.`;
    zeige(ansage);
    sage(ansage);
    if (b.reichweite != null) { f.rangeKm.value = String(b.reichweite); f.rangeKm.dispatchEvent(new Event('input', { bubbles: true })); }
    window.dispatchEvent(new CustomEvent('tankplaner:strecke', { detail: { strecke, los: b.planen, ankunft: b.ankunft ? lokalWert(naechsteUhrzeit(b.ankunft)) : '' } }));
    if (b.ankunft) sageAbfahrt();
    return;
  }
  const msg = bestaetigung(b);
  zeige(msg);
  sage(msg);
  switch (b.typ) {
    case 'leeren':
      if (b.feld) leere(f[b.feld]);
      else ['start', 'end', 'rangeKm', 'ankunft'].forEach((n) => leere(f[n]));
      return;
    case 'tauschen': $('#swap').click(); return;
    case 'verbrauch': verbrauch(b, true); return;
    // Reichweite über das gemeinsame Ereignis: Formular (app.js) oder laufende Live-Fahrt (live.js) übernehmen sie
    // und erkennen dabei, ob getankt wurde.
    case 'reichweite': window.dispatchEvent(new CustomEvent('tankplaner:reichweite', { detail: { km: b.km } })); return;
    case 'getankt': window.dispatchEvent(new CustomEvent('tankplaner:reichweite', { detail: { voll: true } })); return;
    case 'tanken':
      // Läuft die Live-Fahrt, sucht live.js eine Tankstelle. Sonst Route mit Tankplan planen.
      if (document.body.classList.contains('live-on')) window.dispatchEvent(new CustomEvent('tankplaner:tanken'));
      else if (f.end.value) await plane(form);
      else throw new Error('Sag erst, wohin es geht, z. B. „Route nach Venlo“. Dann zeige ich dir die günstigste Tankstelle.');
      return;
    case 'planen':
      if (!f.end.value) throw new Error('Es fehlt noch das Ziel. Sag z. B. „Route nach Venlo“.');
      if (!f.start.value) await standortAlsStart(form);
      await plane(form);
      return;
    case 'fahrt': await starteFahrt(form); return;
    case 'probe': await starteFahrt(form, true); return;
    case 'route':
      if (b.reichweite != null) { f.rangeKm.value = String(b.reichweite); f.rangeKm.dispatchEvent(new Event('input', { bubbles: true })); }
      if (b.ziel) { f.end.value = b.ziel; f.end.dispatchEvent(new Event('input', { bubbles: true })); }
      if (b.start) { f.start.value = b.start; f.start.dispatchEvent(new Event('input', { bubbles: true })); }
      if (b.startHier || (b.planen && !f.start.value)) await standortAlsStart(form);
      if (b.ankunft) { f.ankunft.value = lokalWert(naechsteUhrzeit(b.ankunft)); if (b.planen) sageAbfahrt(); }
      if (b.planen) await plane(form, true);
      return;
    default:
  }
}

// ---------- Befehle während der Live-Fahrt ----------

const LIVE_BEISPIELE = '„Tanken“, „Getankt, Reichweite 600“, „Voll getankt“, „Pause“, „Nicht bekommen“, „Verbrauch 5,7“, „Hinfahren“, „Preise prüfen“, „Nur Wichtiges“, „Stumm“, „Fahrt beenden“';

async function fuehreLiveAus(b, text) {
  const nurPlanung = ['route', 'planen', 'fahrt', 'probe', 'tauschen', 'leeren'];
  if (b.typ === 'unbekannt' || b.typ === 'hilfe') {
    zeige(`${b.typ === 'hilfe' ? 'Du kannst sagen' : `„${text.trim()}“ habe ich nicht verstanden. Sag z. B.`}: ${LIVE_BEISPIELE}.`, b.typ !== 'hilfe');
    if (b.typ === 'unbekannt') sage('Das habe ich nicht verstanden.');
    return;
  }
  if (nurPlanung.includes(b.typ)) {
    const msg = b.typ === 'fahrt' ? 'Die Fahrt läuft schon.' : 'Das geht während der Fahrt nicht. Für eine neue Route erst „Fahrt beenden“ sagen.';
    zeige(msg, b.typ !== 'fahrt');
    sage(msg);
    return;
  }
  if (b.typ === 'ja' || b.typ === 'nein') {
    const ja = b.typ === 'ja';
    // Was steht gerade zur Wahl? Angebot zum Nachtanken oder Stau-Ausweichroute.
    const tank = sichtbar('#live-nachtanken');
    const stau = sichtbar('#live-stau');
    const pause = sichtbar('#live-pause');
    // Pausenvorschlag: „Ja/Hinfahren“ nimmt den ersten Ort, „Nein“ heißt später.
    const pauseKnopf = pause && !tank && b.was !== 'stau'
      ? $(ja ? '#live-pause [data-pause-hin="0"]' : '#live-pause [data-pause="spaeter"]') : null;
    // Am Hof: „Ja“ heißt eingekauft, „Nein“ nicht bekommen. In der Liste nimmt „Hinfahren“ den ersten Hof.
    const hofKnopf = b.was !== 'stau' && sichtbar('#live-ersatz')
      ? $(`#live-ersatz ${ja ? '[data-ersatz="ja"], #live-ersatz [data-ersatz-hin="0"]' : '[data-ersatz="nein"], #live-ersatz [data-ersatz="weiter"]'}`) : null;
    const knopf = hofKnopf || pauseKnopf || ((b.was === 'stau' || (!tank && stau))
      ? (stau ? $(`#live-stau [data-stau="${ja ? 'ja' : 'nein'}"]`) : null)
      : (tank ? $(`#live-nachtanken [data-nt="${ja ? 'ja' : 'nein'}"]`) : null));
    if (!knopf) {
      if (ja && !b.was) { zeige(bestaetigung({ typ: 'tanken' })); sage(bestaetigung({ typ: 'tanken' })); window.dispatchEvent(new CustomEvent('tankplaner:tanken')); return; }
      const msg = 'Gerade gibt es nichts zu bestätigen.';
      zeige(msg); sage(msg); return;
    }
    const msg = bestaetigung(b);
    zeige(msg); sage(msg);
    knopf.click();
    return;
  }
  const msg = bestaetigung(b);
  zeige(msg);
  switch (b.typ) {
    case 'beenden': sage(msg); $('#live-ende').click(); return;
    case 'ansagen': {
      // Den Ansagen-Knopf so oft weiterschalten, bis die gewünschte Stufe erreicht ist (höchstens 3 Stufen).
      const ton = $('#live-ton');
      for (let i = 0; i < 3 && ton.dataset.voice !== b.stufe; i += 1) ton.click();
      if (b.stufe !== 'aus') sage(msg);
      return;
    }
    case 'preise': sage(msg); $('#live-preise').click(); return;
    case 'nicht-bekommen': sage(msg); window.dispatchEvent(new CustomEvent('tankplaner:nicht-bekommen')); return;
    case 'pause': sage(msg); window.dispatchEvent(new CustomEvent('tankplaner:pause')); return;
    case 'tanken': sage(msg); window.dispatchEvent(new CustomEvent('tankplaner:tanken')); return;
    case 'reichweite': sage(msg); window.dispatchEvent(new CustomEvent('tankplaner:reichweite', { detail: { km: b.km } })); return;
    case 'getankt': sage(msg); window.dispatchEvent(new CustomEvent('tankplaner:reichweite', { detail: { voll: true } })); return;
    case 'verbrauch': verbrauch(b, false); return;
    default:
  }
}

// Verbrauch setzen: Mein Auto (app.js) und die laufende Live-Fahrt (live.js) übernehmen ihn über das Ereignis
// und rechnen Füllmenge, Reichweite, Tankplan und Kosten neu. Ohne Zahl: aktuellen Wert nennen.
function verbrauch(b, schonGesagt) {
  if (b.l == null) {
    const auto = loadAuto();
    const e = istElektro(auto);
    const jetzt = String(e ? auto.kwh100 : auto.consumption).replace('.', ',');
    const msg = `Dein Verbrauch steht auf ${jetzt} ${e ? 'Kilowattstunden' : 'Liter'} auf 100 Kilometer. Zum Ändern sag z. B. „Verbrauch ${e ? '18,5' : '5,7'}“.`;
    zeige(msg); sage(msg);
    return;
  }
  if (!schonGesagt) sage(bestaetigung(b));
  window.dispatchEvent(new CustomEvent('tankplaner:verbrauch', { detail: { l: b.l } }));
}
