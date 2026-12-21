// Sprachbedienung der Routenplanung: Mikrofon-Knopf, Spracherkennung des Browsers (Web Speech API),
// dann Befehl ausführen („Von Bochum nach Venlo“, „Fahrt starten“ …). Logik in sprache-core.js.
import { verstehe, bestaetigung, sprachFehlerText } from './sprache-core.js';
import { geraet } from './geo-hilfe.js';
import { leere } from './loeschen.js';

const HINWEIS_KEY = 'tankplaner-sprache-hinweis';
const $ = (sel) => document.querySelector(sel);

let erkennung = null;
let hoertZu = false;

const Erkennung = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
const alsApp = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

export function setupSprache() {
  const box = $('#sprache');
  if (!box) return;
  const knopf = box.querySelector('[data-sprache="mikro"]');
  knopf.addEventListener('click', () => {
    if (hoertZu) { erkennung?.stop(); return; }
    if (!Erkennung) { zeige(sprachFehlerText('nicht-da'), true); return; }
    if (!localStorage.getItem(HINWEIS_KEY)) { $('#sprache-hinweis').hidden = false; return; }
    hoere();
  });
  box.querySelector('[data-sprache="ok"]').addEventListener('click', () => {
    try { localStorage.setItem(HINWEIS_KEY, '1'); } catch { /* privat */ }
    $('#sprache-hinweis').hidden = true;
    hoere();
  });
  box.querySelector('[data-sprache="hilfe"]').addEventListener('click', () => {
    const b = $('#sprache-beispiele');
    b.hidden = !b.hidden;
  });
}

function zeige(text, fehler = false) {
  const el = $('#sprache-text');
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
  erkennung.onstart = () => { setHoert(true); zeige('Sag z. B. „Von Bochum nach Venlo“ oder „Fahrt starten“.'); };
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

async function plane(form) {
  const knopf = form.querySelector('button[type=submit]');
  if (!form.elements.start.value || !form.elements.end.value) return false;
  // Gleiche Route schon fertig? Dann nicht neu rechnen.
  form.requestSubmit();
  await warte(300);
  await bis(() => !knopf.disabled, 60000);
  return !$('#result').hidden && !$('#status').classList.contains('error');
}

async function starteFahrt(form, probe = false) {
  const karte = $('#live-start');
  if (karte.hidden) {
    if (!form.elements.end.value) throw new Error('Wohin soll es gehen? Sag z. B. „Route nach Venlo“.');
    if (!form.elements.start.value) await standortAlsStart(form);
    if (!(await plane(form))) return;
    await bis(() => !karte.hidden, 3000);
  }
  karte.querySelector(`[data-live="${probe ? 'probe' : 'start'}"]`)?.click();
}

export async function fuehreAus(text) {
  const form = $('#plan');
  const b = verstehe(text);
  const f = form.elements;
  if (b.typ === 'unbekannt' || b.typ === 'hilfe') {
    $('#sprache-beispiele').hidden = false;
    zeige(b.typ === 'hilfe' ? 'Das kannst du sagen:' : `„${text.trim()}“ habe ich nicht verstanden. Beispiele:`, b.typ !== 'hilfe');
    if (b.typ === 'unbekannt') sage('Das habe ich nicht verstanden.');
    return;
  }
  const msg = bestaetigung(b);
  zeige(msg);
  sage(msg);
  switch (b.typ) {
    case 'leeren':
      if (b.feld) leere(f[b.feld]);
      else ['start', 'end', 'rangeKm'].forEach((n) => leere(f[n]));
      return;
    case 'tauschen': $('#swap').click(); return;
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
      if (b.planen) await plane(form);
      return;
    default:
  }
}
