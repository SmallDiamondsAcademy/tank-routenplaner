// Hofläden in der Live-Fahrt: ohne extra Suche erscheinen Höfe an der Route als 🧺 auf der Navi-Karte.
// Antippen zeigt Produkte und Öffnungszeiten; „Hinfahren“ baut den Hof als Zwischenstopp in die Route ein.
// Kommt ein Hof mit etwas von der Einkaufsliste in Sicht (bis 4 km voraus), erscheint ein stiller Hinweis
// (keine Ansage, damit die Navigation ruhig bleibt).
import { produkt } from './hof-produkte.js';
import { treffer, offenJetzt, oeffnungDeutsch, hofVoraus } from './hof-core.js';
import { hoefeDerRoute, loadList } from './hoflaeden.js';
import { locate } from './live-core.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HINT_MS = 25000;

let hoefe = []; // mit routeKm auf der aktuellen Route
let layer = null;
let map = null;
let track = null;
let onStop = null;
let stopId = null;
let gezeigt = new Set();
let run = 0;
let hintTimer;

// Beim Start der Live-Fahrt. `route` = geplante Route, `stop(hof)` baut den Hof als Zwischenstopp ein.
export async function hofStart({ map: m, route, track: t, stop }) {
  map = m;
  const my = ++run;
  hoefe = [];
  gezeigt = new Set();
  stopId = null;
  onStop = stop;
  track = t;
  hideHint();
  layer = window.L && map ? L.layerGroup().addTo(map) : null;
  let list = hoefeDerRoute();
  if (!list) {
    try {
      const res = await fetch('/api/hoflaeden', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ coords: route.coords, distanceKm: route.distanceKm }),
      });
      list = res.ok ? (await res.json()).hoflaeden : [];
    } catch {
      list = []; // ohne Hofläden fährt die Navigation ganz normal
    }
  }
  if (my !== run) return;
  hoefe = (list || []).map((h) => ({ ...h }));
  place();
}

// Neue Route (Neuberechnung, Zwischenstopp): Höfe neu einordnen und zeichnen.
export function hofRoute(t) {
  track = t;
  place();
}

export function hofEnde() {
  run++;
  hideHint();
  layer?.remove();
  layer = null;
  hoefe = [];
}

// Bei jeder Position: stillen Hinweis zeigen, wenn ein passender Hof näher kommt.
export function hofUpdate(progressKm) {
  if (!hoefe.length) return;
  const liste = loadList();
  const h = hofVoraus(hoefe.filter((x) => x.id !== stopId), progressKm, liste, { gezeigt });
  if (!h) return;
  gezeigt.add(h.id);
  showHint(h, liste, Math.max(0, h.routeKm - progressKm));
}

// Am Hof angekommen oder vorbei: Zwischenstopp ist erledigt.
export function hofStopErledigt() {
  stopId = null;
  draw();
}

function place() {
  if (!track) return;
  for (const h of hoefe) h.routeKm = locate([h.lng, h.lat], track).routeKm;
  draw();
}

function draw() {
  if (!layer) return;
  layer.clearLayers();
  const liste = loadList();
  for (const h of hoefe) {
    const match = treffer(h, liste).length > 0;
    const marker = L.marker([h.lat, h.lng], {
      icon: L.divIcon({
        className: '',
        html: `<span class="hof-pin${match ? ' match' : ''}${h.id === stopId ? ' stopp' : ''}" title="${esc(h.name)}">🧺</span>`,
        iconSize: [32, 32], iconAnchor: [16, 16],
      }),
      zIndexOffset: h.id === stopId ? 1200 : match ? 600 : 300,
      keyboard: true,
    }).addTo(layer);
    marker.bindPopup(() => popupHtml(h), { className: 'hof-popup', maxWidth: 280 });
    marker.on('popupopen', (e) => {
      // Karte anhalten (wie beim Verschieben von Hand), damit die Infos stehen bleiben, und unter die Infokarte oben rücken.
      hideHint();
      map?.fire('dragstart');
      const box = e.popup.getElement();
      const top = $('.live-top')?.getBoundingClientRect().bottom ?? 0;
      const r = box?.getBoundingClientRect();
      if (r) {
        const dx = r.left < 8 ? r.left - 8 : r.right > innerWidth - 8 ? r.right - innerWidth + 8 : 0;
        const dy = r.top < top + 8 ? r.top - top - 8 : 0;
        if (dx || dy) map?.panBy([dx, dy], { animate: false });
      }
      box?.querySelector('[data-hof-stopp]')?.addEventListener('click', () => {
        marker.closePopup();
        goTo(h);
      });
    });
  }
}

export function popupHtml(h, liste = loadList(), now = new Date()) {
  const hits = new Set(treffer(h, liste));
  const offen = offenJetzt(h.oeffnungszeiten, now);
  const produkte = h.produkte.length
    ? h.produkte.map((p) => { const info = produkt(p.id); return `<span class="chip${hits.has(p.id) ? ' good' : ''}">${info.icon} ${esc(info.label)}${p.sicher ? '' : ' ?'}</span>`; }).join('')
    : '<span class="chip">Angebot nicht eingetragen</span>';
  const zeiten = h.oeffnungszeiten ? (h.oeffnungFrei ? h.oeffnungszeiten : oeffnungDeutsch(h.oeffnungszeiten)) : '';
  return `<div class="hof-pop">
      <strong>${esc(h.name)}</strong>
      <div class="meta">${h.art === 'automat' ? 'Hofautomat' : 'Hofladen'}${h.bio ? ' · Bio' : ''}${offen === true ? ' · <b class="ok">jetzt offen</b>' : offen === false ? ' · <b class="zu">jetzt zu</b>' : ''}</div>
      <div class="chips">${produkte}</div>
      ${zeiten ? `<p class="meta">Geöffnet: ${esc(zeiten)}</p>` : '<p class="meta">Öffnungszeiten nicht eingetragen</p>'}
      <p class="meta">Umweg ca. ${h.detourMin} Min · ${String(h.detourKm).replace('.', ',')} km</p>
      ${h.id === stopId
        ? '<p class="meta"><b>Ist als Zwischenstopp eingeplant.</b></p>'
        : '<button type="button" class="primary compact" data-hof-stopp>Hinfahren</button>'}
    </div>`;
}

function goTo(h) {
  stopId = h.id;
  hideHint();
  draw();
  onStop?.(h);
}

function showHint(h, liste, distKm) {
  const el = $('#live-hof');
  if (!el) return;
  const was = treffer(h, liste).map((id) => produkt(id)).filter(Boolean).map((p) => `${p.icon} ${p.label}`).join(', ');
  el.innerHTML = `<p><span aria-hidden="true">🧺</span> In ${distKm < 1 ? `${Math.round(distKm * 10) * 100} m` : `${Math.round(distKm)} km`}: <strong>${esc(h.name)}</strong><br>
      <span class="meta">hat ${esc(was)} · Umweg ca. ${h.detourMin} Min</span></p>
    <div class="live-stau-btns">
      <button type="button" class="primary compact" data-hof="ja">Hinfahren</button>
      <button type="button" class="ghost compact" data-hof="nein">Weiter</button>
    </div>`;
  el.querySelector('[data-hof="ja"]').addEventListener('click', () => goTo(h));
  el.querySelector('[data-hof="nein"]').addEventListener('click', hideHint);
  el.hidden = false;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(hideHint, HINT_MS);
}

function hideHint() {
  clearTimeout(hintTimer);
  const el = $('#live-hof');
  if (el) el.hidden = true;
}
