// Knopf „Merken“ an Höfen, Märkten und Ausflugszielen. Das Antippen verarbeitet strecken.js.
import { ladeStrecken, schonGemerkt, zielVon } from './strecken-core.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const HERZ = '<svg class="herz" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 20.3S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.5 2.8c0 6.2-8.5 11.1-8.5 11.1z"/></svg>';

/** `ort` = { name, ort?, lat, lng }. Ohne Lage kein Knopf, sonst fände die App das Ziel später vielleicht nicht. */
export function merkKnopf(ort) {
  if (!ort?.name || !Number.isFinite(ort.lat) || !Number.isFinite(ort.lng)) return '';
  const ziel = zielVon(ort);
  const da = !!schonGemerkt(ladeStrecken(), ziel);
  return `<button type="button" class="liebling" data-liebling="${esc(JSON.stringify(ziel))}" aria-pressed="${da}" aria-label="${esc(ziel.name)} als Lieblingsziel merken">${HERZ}<span>${da ? 'Gemerkt' : 'Merken'}</span></button>`;
}
