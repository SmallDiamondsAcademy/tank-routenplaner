// Regionale Spezialitäten in der Live-Fahrt: Kommt man in eine Region (siehe regionen.js), blendet die Karte
// für 25 Sekunden ein, was es dort gerade Besonderes direkt beim Erzeuger gibt. Still, ohne Ansage.
// Jede Region höchstens einmal pro Fahrt und nicht erneut innerhalb von 12 Stunden (z. B. auf der Rückfahrt).
import { regionBei, jetztDort, hoefeInRegion } from './regionen.js';

const SHOW_MS = 25000;
const MERK_KEY = 'tankplaner-regionen';
const MERK_MS = 12 * 60 * 60 * 1000;

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let gezeigt = new Set();
let timer;
let lastCheck = 0;

export function regionStart() {
  gezeigt = new Set(kuerzlich());
  lastCheck = 0;
  hide();
}

export function regionEnde() {
  hide();
}

// Bei jeder Position (höchstens alle 5 s geprüft). `hoefe` = Hofläden der Route, für den Hinweis „N Hofläden“.
export function regionUpdate(punkt, hoefe = [], now = new Date()) {
  if (Date.now() - lastCheck < 5000) return;
  lastCheck = Date.now();
  const el = $('#live-region');
  if (!el || !el.hidden) return;
  const r = regionBei(punkt, { gezeigt, now });
  if (!r) return;
  gezeigt.add(r.id);
  merken(r.id);
  el.innerHTML = regionHtml(r, hoefeInRegion(r, hoefe).length, now);
  el.querySelector('[data-region-zu]')?.addEventListener('click', hide);
  el.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(hide, SHOW_MS);
}

export function regionHtml(r, anzahlHoefe = 0, now = new Date()) {
  const dinge = jetztDort(r, now);
  return `<div class="live-region-kopf"><span aria-hidden="true">🗺️</span> <span>Du kommst in die Region <strong>${esc(r.name)}</strong></span>
      <button type="button" class="live-region-zu" data-region-zu aria-label="Schließen">×</button></div>
    <p class="meta">Das gibt es hier direkt beim Erzeuger:</p>
    <ul>${dinge.map((d) => `<li><span aria-hidden="true">${d.icon}</span> ${esc(d.text)}${d.saison ? ' <span class="live-region-saison">jetzt Saison</span>' : ''}</li>`).join('')}</ul>
    ${anzahlHoefe ? `<p class="meta">${anzahlHoefe} ${anzahlHoefe === 1 ? 'Hofladen' : 'Hofläden'} an deiner Route in dieser Gegend, 🧺 auf der Karte antippen.</p>` : ''}`;
}

function hide() {
  clearTimeout(timer);
  const el = $('#live-region');
  if (el) el.hidden = true;
}

function kuerzlich() {
  try {
    const m = JSON.parse(localStorage.getItem(MERK_KEY) || '{}');
    return Object.keys(m).filter((id) => Date.now() - m[id] < MERK_MS);
  } catch {
    return [];
  }
}

function merken(id) {
  try {
    const m = JSON.parse(localStorage.getItem(MERK_KEY) || '{}');
    for (const k of Object.keys(m)) if (Date.now() - m[k] >= MERK_MS) delete m[k];
    m[id] = Date.now();
    localStorage.setItem(MERK_KEY, JSON.stringify(m));
  } catch { /* privater Modus */ }
}
