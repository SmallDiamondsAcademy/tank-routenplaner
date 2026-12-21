// Bester Einkaufsort an der geplanten Route: Supermärkte in den Niederlanden bis 1,5 km neben der Strecke,
// bewertet nach geschätzter Ersparnis (Einkaufsliste, Kette) minus Umweg. Steht auch im Tankplan
// und als Einkaufswagen auf der Karte.
import { basketSavingsPct, scoreShops, nlStops, fuelPriceFor, DEFAULT_BUDGET } from './einkauf-core.js';

const LIST_KEY = 'tankplaner-einkaufsliste';
const BUDGET_KEY = 'tankplaner-einkauf-budget';

const $ = (sel) => document.querySelector(sel);
const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let state = null; // { shops, prices, consumption, guenstiger, map }
let shopLayer = null;
let request = 0;

// Nach jeder Routenplanung aufrufen. getMap liefert die Leaflet-Karte (oder nichts).
export async function showEinkaufRoute({ route, prices, consumption, guenstiger, getMap }) {
  const el = $('#einkauf-route');
  const my = ++request;
  state = null;
  el.hidden = true;
  clearMarkers();
  try {
    const res = await fetch('/api/einkauf-route', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ coords: route.coords, distanceKm: route.distanceKm }),
    });
    const body = await res.json();
    if (my !== request) return; // inzwischen neue Route geplant
    if (!res.ok) throw new Error(body.error || 'Ladensuche fehlgeschlagen');
    if (!body.nl) return; // Route führt nicht durch NL: der Hinweis auf den nächsten Grenzort bleibt.
    state = { shops: body.laeden, prices, consumption, guenstiger: guenstiger || [], getMap };
    render();
  } catch (err) {
    if (my !== request) return;
    el.innerHTML = `<h2><span class="h-icon" aria-hidden="true">🛒</span> Einkaufen unterwegs</h2>
      <p class="meta">Die Supermärkte an deiner Strecke konnten gerade nicht geladen werden (${esc(err.message)}).
      Im Reiter „Einkaufen in NL“ kannst du direkt nach einem Ort suchen.</p>`;
    el.hidden = false;
  }
}

// Nach Änderung der Einkaufsliste oder des Budgets neu rechnen (ohne neue Abfrage).
export function refreshEinkaufRoute() {
  if (state) render();
}

function render() {
  const el = $('#einkauf-route');
  const { shops, prices, consumption, guenstiger } = state;
  if (!shops.length) {
    el.innerHTML = `<h2><span class="h-icon" aria-hidden="true">🛒</span> Einkaufen unterwegs</h2>
      <p>Direkt an deiner Strecke durch die Niederlande liegt kein Supermarkt (bis 1,5 km Umkreis).</p>`;
    el.hidden = false;
    return;
  }
  const budget = loadBudget();
  const basket = basketSavingsPct(guenstiger, loadList());
  const stops = nlStops(prices);
  const ranked = scoreShops(shops, { budget, pct: basket.pct, consumption, fuelPrice: fuelPriceFor(prices), stops });
  const best = ranked[0];
  const others = ranked.slice(1).filter((s) => s.kette !== best.kette || s.ort !== best.ort).slice(0, 3);

  $('#einkauf-teaser').hidden = true;
  el.innerHTML = `
    <h2><span class="h-icon" aria-hidden="true">🛒</span> Bester Einkaufsort auf deiner Route</h2>
    ${shopCard(best, true)}
    ${best.netto <= 0 ? '<p class="meta">Bei diesem Einkauf gleicht der Umweg die Ersparnis etwa aus. Wenn du ohnehin anhältst, lohnt es sich trotzdem.</p>' : ''}
    ${others.length ? `<h3>Weitere Möglichkeiten</h3><ul class="laeden route-laeden">${others.map((s) => `<li>${shopCard(s, false)}</li>`).join('')}</ul>` : ''}
    <div class="einkauf-budget">
      <label>Einkauf für etwa <input id="einkauf-budget-input" type="number" inputmode="numeric" min="10" max="1000" step="10" value="${budget}"> €</label>
    </div>
    <p class="meta">Geschätzt: ${basket.fromList
      ? `Deine Liste (${basket.items.map(esc).join(', ')})`
      : 'Ein typischer Einkauf aus Lebensmitteln, die in NL günstiger sind,'} ist dort im Schnitt etwa ${basket.pct.toLocaleString('de-DE')} % billiger,
      dazu das Preisniveau der Kette. Drogerie, Softdrinks und Alkohol kaufst du besser in DE.
      Umweg mit Spritkosten, Supermärkte aus OpenStreetMap. Öffnungszeiten vor Ort prüfen, sonntags haben nicht alle offen.
      <a href="#einkauf" data-go-einkauf-liste>Einkaufsliste anpassen</a></p>`;
  el.hidden = false;

  el.querySelector('#einkauf-budget-input').addEventListener('change', (e) => {
    const v = Math.min(1000, Math.max(10, Math.round(Number(e.target.value) || DEFAULT_BUDGET)));
    saveBudget(v);
    render();
  });
  el.querySelector('[data-go-einkauf-liste]').addEventListener('click', (e) => {
    e.preventDefault();
    document.querySelector('.tab[data-tab="einkauf"]')?.click();
  });
  addToPlan(best);
  addMarkers(best, others);
}

function shopCard(s, main) {
  const where = [s.adresse, s.ort].filter(Boolean).map(esc).join(', ');
  return `<div class="shop${main ? ' shop-best' : ''}">
      <div class="shop-head"><strong>${esc(s.name)}</strong>
        ${s.preisniveau != null && s.preisniveau < 0 ? `<span class="badge good">${s.preisniveau} % günstiger als der NL-Schnitt</span>` : ''}
        ${s.beimTankstopp ? `<span class="badge gold">neben deinem Tankstopp${s.stopM != null ? `, ${s.stopM} m` : ''}</span>` : ''}</div>
      ${where ? `<div class="meta">${where}</div>` : ''}
      <div class="chips">
        <span class="chip">km ${s.routeKm}</span>
        <span class="chip">Umweg ca. ${s.detourMin} Min · ${s.detourKm.toLocaleString('de-DE')} km</span>
        <span class="chip ${s.netto > 0 ? 'good' : ''}">${s.netto > 0 ? `spart ca. ${eur(s.netto)}` : 'kaum Ersparnis'}</span>
      </div>
      ${main ? `<p class="meta">Einkauf ca. ${eur(s.ersparnisEinkauf)} günstiger als in DE, Umweg kostet ca. ${eur(s.umwegKosten)} Sprit.
        ${s.oeffnungszeiten ? `<br>Geöffnet laut OpenStreetMap: ${esc(s.oeffnungszeiten)}` : ''}</p>` : ''}
      <a class="nav" href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}" target="_blank" rel="noopener">Navigation</a>
    </div>`;
}

// Im Tankplan: Einkauf direkt am Tankstopp oder als eigener Halt.
function addToPlan(best) {
  const plan = $('#tankplan');
  if (!plan || plan.hidden) return;
  plan.querySelector('.plan-shop')?.remove();
  const p = document.createElement('p');
  p.className = 'plan-shop';
  p.innerHTML = best.beimTankstopp
    ? `🛒 <strong>Gleich mit einkaufen:</strong> ${esc(best.name)}${best.ort ? ` in ${esc(best.ort)}` : ''} liegt ${best.stopM} m neben deinem Tankstopp${best.netto > 0 ? `, spart ca. ${eur(best.netto)}` : ''}.`
    : `🛒 <strong>Einkaufen:</strong> bei km ${best.routeKm} ${esc(best.name)}${best.ort ? ` in ${esc(best.ort)}` : ''}, ca. ${best.detourMin} Min Umweg${best.netto > 0 ? `, spart ca. ${eur(best.netto)}` : ''}.`;
  plan.appendChild(p);
}

function clearMarkers() {
  shopLayer?.remove();
  shopLayer = null;
}

function addMarkers(best, others) {
  const map = state.getMap?.();
  if (!map || !window.L) return;
  clearMarkers();
  const pin = (s, isBest) => L.marker([s.lat, s.lng], {
    title: s.name,
    icon: L.divIcon({ className: '', html: `<span class="pin shop-pin${isBest ? ' best' : ''}">🛒${isBest ? ` ${esc(s.name)}` : ''}</span>`, iconSize: null, iconAnchor: [0, 0] }),
    zIndexOffset: isBest ? 900 : 0,
  }).bindPopup(`🛒 <strong>${esc(s.name)}</strong><br>${esc([s.adresse, s.ort].filter(Boolean).join(', '))}
    <br>Umweg ca. ${s.detourMin} Min${s.netto > 0 ? `, spart ca. ${eur(s.netto)}` : ''}`);
  shopLayer = L.layerGroup([pin(best, true), ...others.map((s) => pin(s, false))]).addTo(map);
}

function loadList() {
  try { return new Set(JSON.parse(localStorage.getItem(LIST_KEY) || '[]')); } catch { return new Set(); }
}

function loadBudget() {
  const v = Number(localStorage.getItem(BUDGET_KEY));
  return Number.isFinite(v) && v >= 10 ? v : DEFAULT_BUDGET;
}

function saveBudget(v) {
  try { localStorage.setItem(BUDGET_KEY, String(v)); } catch { /* privater Modus */ }
}
