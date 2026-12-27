// „Laden und genießen“: zeigt Ladesäulen bei Höfen, Märkten und Ausflugszielen. Ein Schalter gilt für die ganze App und bleibt auf dem Gerät.
// Die Säulen kommen als kleine Dateien von unserem eigenen Server; dieses Gerät sucht selbst, welche passt. Keine Preise, keine Belegung:
// Dafür gibt es keine verlässliche freie Quelle.
import { loadAuto, istElektro } from './auto.js';
import { fussMin, kachelnUm, ladenBei, raster, saeuleText } from './laden-core.js';

const KEY = 'tankplaner-laden';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dateien = new Map(); // Kachel → Promise(Standorte)
let index = null;

export const ladenAn = () => {
  try {
    const wahl = localStorage.getItem(KEY);
    return wahl ? wahl === 'an' : istElektro(loadAuto());
  } catch { return false; }
};

/** „Elektro“ in „Mein Auto“ und das Häkchen gehören zusammen: gemerkt wird es für die ganze App. */
export function setLadenAn(an) {
  try { localStorage.setItem(KEY, an ? 'an' : 'aus'); } catch { /* privater Modus */ }
  document.querySelectorAll('[data-laden-schalter]').forEach((x) => { x.checked = an; });
  window.dispatchEvent(new CustomEvent('tankplaner:laden'));
}

export const schalterHtml = () => `<label class="hof-check laden-schalter"><input type="checkbox" data-laden-schalter ${ladenAn() ? 'checked' : ''}>
  <span>⚡ Ich fahre elektrisch: Ladesäulen zeigen</span></label>`;

// Alle Schalter in der App sind derselbe.
if (typeof document !== 'undefined') {
  document.addEventListener('change', (e) => {
    if (!e.target.matches?.('[data-laden-schalter]')) return;
    setLadenAn(e.target.checked);
  });
}

async function hole(datei) {
  const res = await fetch(`/laden/${datei}.json`);
  if (!res.ok) throw new Error(`laden/${datei}: ${res.status}`);
  return res.json();
}

/** Alle Standorte in den Kacheln rund um diese Orte. Wirft einen Fehler, wenn das Netz fehlt. */
export async function standorteUm(orte, km) {
  index ||= hole('index').catch((e) => { index = null; throw e; });
  const { kacheln } = await index;
  const teile = await Promise.all(kachelnUm(orte, km).filter((k) => kacheln[k]).map((k) => {
    if (!dateien.has(k)) dateien.set(k, hole(k).catch((e) => { dateien.delete(k); throw e; }));
    return dateien.get(k);
  }));
  return teile.flat();
}

/** Schreibt an jeden Ort `laden: { fuss, nah }`, wenn der Schalter an ist. Klappt es nicht, fehlt nur diese Angabe. */
export async function ergaenzeLaden(...listen) {
  const orte = listen.flat().filter((o) => o && Number.isFinite(o.lat) && Number.isFinite(o.lng));
  if (!ladenAn() || !orte.length) return;
  try {
    const g = raster(await standorteUm(orte));
    for (const o of orte) o.laden = ladenBei(o, g);
  } catch { /* ohne Ladesäulen weiter */ }
}

const karte = (s) => `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;

/** Zeile an einem Hof, Markt oder Ausflugsziel. */
export function ladenHtml(o) {
  if (!ladenAn() || !o.laden) return '';
  const { fuss, nah } = o.laden;
  const kmText = (m) => `${((m * 1.4) / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} km`;
  const schnell = nah ? `<a href="${karte(nah)}" target="_blank" rel="noopener">Schnelllader</a> ca. ${kmText(nah.m)} entfernt: ${esc(saeuleText(nah))}` : '';
  if (fuss) {
    return `<div class="laden-zeile"><strong>⚡ Laden, ${fussMin(fuss.m)} Min. zu Fuß:</strong> ${esc(saeuleText(fuss))}
      · <a href="${karte(fuss)}" target="_blank" rel="noopener">Zur Säule</a>${schnell ? `<br><span class="meta small">${schnell}</span>` : ''}</div>`;
  }
  return `<div class="meta small">⚡ Keine Ladesäule in Laufweite bekannt.${schnell ? ` ${schnell}` : ''}</div>`;
}

export const LADEN_HINWEIS = 'Ladesäulen: Bundesnetzagentur.de (<a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>, zusammengefasst), außerhalb Deutschlands OpenStreetMap.';
export const ladenHinweisHtml = () => (ladenAn() ? `<p class="meta small">⚡ ${LADEN_HINWEIS} Ob eine Säule frei ist und was der Strom kostet, zeigt die App des Anbieters.</p>` : '');
