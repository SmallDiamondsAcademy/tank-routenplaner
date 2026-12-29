// Hof-Seite, Aushang und Einbau-Ansicht: Karte, Teilen, Drucken und (eingebettet) die eigene Höhe an die Webseite melden.
// Kein Zähler, keine Cookies, nichts wird gespeichert.

import { statusMitAusnahmen } from './ausnahmen.js';
import './hof-melden.js';

// „Jetzt offen · bis 18:00 Uhr“ nach der Uhr des Besuchers.
document.querySelectorAll('.hs-status[data-plan]').forEach((el) => {
  const t = statusMitAusnahmen(el.dataset.plan, JSON.parse(el.dataset.ausnahmen || '[]'));
  if (!t) return;
  el.textContent = t;
  el.classList.add(t.startsWith('Jetzt offen') ? 'offen' : 'zu');
});

const karte = document.getElementById('hs-karte');
if (karte && window.L) {
  const ll = [Number(karte.dataset.lat), Number(karte.dataset.lng)];
  const map = L.map(karte, { scrollWheelZoom: false, dragging: !L.Browser.mobile, tap: false }).setView(ll, 14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  L.marker(ll, { title: karte.dataset.name, alt: karte.dataset.name }).addTo(map);
}

document.querySelector('[data-teilen]')?.addEventListener('click', async (e) => {
  const b = e.currentTarget;
  const { url, titel } = b.dataset;
  try {
    if (navigator.share) { await navigator.share({ title: titel, url }); return; }
    await navigator.clipboard.writeText(url);
    b.textContent = 'Link kopiert ✓';
  } catch { /* abgebrochen */ }
});

document.querySelector('[data-drucken]')?.addEventListener('click', () => window.print());

// Eingebettet: der Webseite des Hofs sagen, wie hoch der Rahmen sein muss.
if (document.body.classList.contains('hs-einbau') && window.parent !== window) {
  let zuletzt = 0;
  const melden = () => {
    const h = Math.ceil(document.documentElement.scrollHeight);
    if (Math.abs(h - zuletzt) < 2) return;
    zuletzt = h;
    window.parent.postMessage({ tankplanerHoehe: h }, '*');
  };
  new ResizeObserver(melden).observe(document.body);
  window.addEventListener('load', melden);
  melden();
}
