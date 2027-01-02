// „Straßen gerade“ auf der Startseite: erscheint nur, wenn Glätte, Schnee, Nebel, Starkregen oder Sturm gemeldet ist.
// Ohne Standort ein Überblick der amtlichen Warnungen. Wer „Bei mir prüfen“ antippt, sieht auch die Lage am eigenen Ort;
// gemerkt wird auf dem Gerät nur, dass man das möchte, nie der Ort.
import { ARTEN } from './wetter-core.js';
import { ortPunkte, nurGefahren, artNamen, laenderText, abWann } from './strassen-core.js';
import { fetchWetter } from './wetter.js';
import { holeStandort, standortFehlerText } from './geo-hilfe.js';
import { hilfeKnopf } from './hilfe-inhalt.js';

const HIER_KEY = 'tankplaner-strassen-hier';
const FRISCH_MS = 10 * 60000;
const el = document.querySelector('#strassen');

let arten = null; // Überblick, null = nicht erreichbar
let stand = null;
let hier = null; // { gefahren } oder { fehler }
let geholt = 0;
let sucht = false;

const will = () => { try { return localStorage.getItem(HIER_KEY) === 'an'; } catch { return false; } };
const merke = (an) => { try { if (an) localStorage.setItem(HIER_KEY, 'an'); else localStorage.removeItem(HIER_KEY); } catch { /* privater Modus */ } };

function mach(tag, klasse, text) {
  const k = document.createElement(tag);
  if (klasse) k.className = klasse;
  if (text) k.textContent = text;
  return k;
}

function knopf(text, los) {
  const b = mach('button', 'ghost compact', text);
  b.type = 'button';
  b.addEventListener('click', los);
  return b;
}

function liste() {
  const ul = mach('ul', 'strassen-liste');
  for (const a of arten) {
    const li = mach('li');
    const icon = mach('span', '', ARTEN[a.art].icon);
    icon.setAttribute('aria-hidden', 'true');
    const text = mach('span');
    text.append(mach('strong', '', `${a.stufe === 'gefahr' ? 'Gefahr: ' : ''}${ARTEN[a.art].name}`), ` ${laenderText(a.laender)}`);
    li.append(icon, text);
    ul.append(li);
  }
  return ul;
}

function zeige() {
  const gefahren = hier?.gefahren || [];
  el.hidden = !arten?.length && !gefahren.length;
  if (el.hidden) return;
  el.classList.toggle('gefahr', gefahren.length ? gefahren[0].stufe === 'gefahr' : !hier?.gefahren && arten.some((a) => a.stufe === 'gefahr'));

  const kopf = mach('p', 'wichtig-kopf');
  kopf.append(mach('span', '', 'Straßen gerade'));
  kopf.append(mach('span', 'wichtig-frist', `Stand ${new Date(stand || Date.now()).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`));
  const teile = [kopf];

  if (gefahren.length) {
    teile.push(mach('h3', '', `Bei dir: ${artNamen(gefahren)} möglich`));
    for (const w of gefahren.slice(0, 2)) {
      const wann = abWann(w.von);
      teile.push(mach('p', '', `${wann[0].toUpperCase()}${wann.slice(1)}: ${w.text || `${ARTEN[w.art].name} möglich.`}`));
    }
    teile.push(mach('p', 'strassen-tipp', `Empfehlung: ${ARTEN[gefahren[0].art].tipp}`));
  } else {
    teile.push(mach('h3', '', hier?.gefahren ? 'Bei dir ist nichts gemeldet' : `${artNamen(arten)} auf deutschen Straßen`));
    if (hier?.gefahren) teile.push(mach('p', '', 'In den nächsten sechs Stunden erwartet der Wetterdienst an deinem Ort keine gefährlichen Straßen. Anderswo schon.'));
    else teile.push(liste());
  }
  if (hier?.fehler) teile.push(mach('p', 'strassen-tipp', hier.fehler));

  const knoepfe = mach('div', 'strassen-knoepfe');
  const fahrt = knopf('Fahrt prüfen', () => {
    document.querySelector('.tab[data-tab="route"]')?.click();
    document.querySelector('#plan')?.elements.end.focus();
  });
  knoepfe.append(fahrt);
  if (sucht) {
    const b = knopf('Standort wird gesucht …', () => {});
    b.disabled = true;
    knoepfe.prepend(b);
  } else if (hier?.gefahren) {
    knoepfe.append(knopf('Nicht mehr prüfen', () => { merke(false); hier = null; zeige(); }));
  } else knoepfe.prepend(knopf('Bei mir prüfen', () => pruefeHier(true)));
  teile.push(knoepfe);

  if (hier?.gefahren && arten?.length) {
    const mehr = mach('details', 'wichtig-mehr');
    mehr.append(mach('summary', '', 'Ganz Deutschland im Überblick'), liste());
    teile.push(mehr);
  }
  const fuss = mach('div', 'wichtig-fuss');
  fuss.innerHTML = `<a class="wichtig-quelle" href="https://www.dwd.de" target="_blank" rel="noopener">Quelle: Deutscher Wetterdienst</a>${hilfeKnopf('verkehr')}`;
  teile.push(fuss, mach('p', 'strassen-klein', 'Unverbindlich, Warnungen können fehlen. Es gilt, was du auf der Straße siehst.'));
  el.replaceChildren(...teile);
}

async function pruefeHier(getippt = false) {
  if (sucht) return;
  sucht = getippt;
  if (getippt) zeige();
  try {
    const { coords } = await holeStandort();
    const data = await fetchWetter(ortPunkte(coords.latitude, coords.longitude));
    const gefahren = nurGefahren(data.warnungen);
    // Mit Lücken nie „nichts gemeldet“ behaupten.
    if (data.unavailable || (data.partial && !gefahren.length)) throw new Error('Für deinen Ort fehlen gerade Wetterdaten. Bitte später noch einmal versuchen.');
    hier = { gefahren };
    merke(true);
  } catch (err) {
    if (err?.code === 1) merke(false);
    hier = getippt ? { fehler: err?.code ? standortFehlerText(err) : err.message } : null;
  }
  sucht = false;
  zeige();
}

async function lade() {
  if (Date.now() - geholt < FRISCH_MS) return;
  geholt = Date.now();
  try {
    const res = await fetch('/api/strassen');
    if (!res.ok) throw new Error();
    ({ arten, stand } = await res.json());
  } catch {
    arten = null; // Lieber keine Karte als eine veraltete.
    geholt = Date.now() - FRISCH_MS + 60000;
  }
  zeige();
  // Nach einmal „Bei mir prüfen“ von selbst, aber nie mit einer neuen Erlaubnis-Frage.
  if (will() && await erlaubt()) pruefeHier();
}

async function erlaubt() {
  try { return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; } catch { return false; }
}

if (el) {
  const aufStart = () => document.body.dataset.ansicht === 'start' && !document.hidden;
  const los = () => { if (aufStart()) lade(); };
  los();
  window.addEventListener('tankplaner:tab', (e) => { if (e.detail === 'start') lade(); });
  document.addEventListener('visibilitychange', los);
}
