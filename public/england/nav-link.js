// Links zum Losfahren: öffnen die eigene Navigation. Lässt sie sich nicht laden, führt der Link zu Google Maps.
import { mapsLink } from './core.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Attribute für ein <a>. `stops` = [{ lat, lng, name }] */
export const navAttrs = (stops) => `href="${esc(mapsLink(stops))}" target="_blank" rel="noopener" data-nav="${esc(JSON.stringify(stops.map((s) => [s.lat, s.lng, s.name || ''])))}"`;
export const googleLink = (stops) => `<a class="link" href="${esc(mapsLink(stops))}" target="_blank" rel="noopener">Open in Google Maps instead</a>`;
document.addEventListener('click', async (e) => {
  const a = e.target.closest('a[data-nav]');
  if (!a) return;
  e.preventDefault();
  // iPhone: Die Stimme muss direkt beim Tippen einmal anlaufen, sonst bleibt sie stumm.
  if ('speechSynthesis' in window) speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(' '), { volume: 0 }));
  try {
    const { drive } = await import('./nav.js');
    drive(JSON.parse(a.dataset.nav).map(([lat, lng, name]) => ({ lat, lng, name })), a.href);
  } catch { location.href = a.href; }
});
