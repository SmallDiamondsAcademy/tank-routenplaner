const $ = (sel) => document.querySelector(sel);
const form = $('#plan');
const statusEl = $('#status');
const FUEL_NAMES = { diesel: 'Diesel', e10: 'Super E10', e5: 'Super E5' };
const SETTINGS_KEY = 'tankplaner-settings';

const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const literPrice = (n) => `${n.toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} €/l`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let map;
let layer;

restoreSettings();

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  saveSettings(data);
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    setStatus('Suche Start und Ziel …');
    const [start, end] = await Promise.all([findPlace(data.start), findPlace(data.end)]);

    setStatus('Berechne Route …');
    const route = await api('/api/route', { start: start.coord, end: end.coord });

    setStatus('Lade aktuelle Spritpreise entlang der Strecke …');
    const prices = await api('/api/stations', {
      coords: route.coords,
      fuel: data.fuel,
      liters: Number(data.liters),
      consumption: Number(data.consumption),
    });

    render({ start, end, route, prices, fuel: data.fuel });
    if (start.country === 'NL' || end.country === 'NL') await renderEinkauf();
    else $('#einkauf').hidden = true;
    setStatus('');
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    button.disabled = false;
  }
});

async function findPlace(text) {
  const res = await fetch(`/api/geocode?q=${encodeURIComponent(text)}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'Ortssuche fehlgeschlagen');
  if (!body.results.length) throw new Error(`„${text}“ wurde nicht gefunden.`);
  return body.results[0];
}

async function api(path, payload) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || `Fehler bei ${path}`);
  return body;
}

function render({ start, end, route, prices, fuel }) {
  $('#result').hidden = false;
  const best = prices.stations[0];
  $('#summary').innerHTML = `
    <strong>${esc(start.label)}</strong> → <strong>${esc(end.label)}</strong><br>
    <span class="meta">${route.distanceKm.toLocaleString('de-DE')} km, etwa ${formatDuration(route.durationMin)}</span>
    ${prices.dePricesUnavailable ? `<p>${prices.deAverage
        ? `${FUEL_NAMES[fuel]} kostet in Deutschland im Schnitt etwa <strong>${literPrice(prices.deAverage.price)}</strong>
          <span class="meta">(Durchschnitt laut ${esc(prices.deAverage.source)}, Stand ${esc(prices.deAverage.date)}).</span>`
        : `Für ${FUEL_NAMES[fuel]} liegt kein Durchschnittspreis für Deutschland vor.`}
      Live-Preise einzelner Tankstellen sind noch nicht freigeschaltet. Bis dahin findest du sie bei
      <a href="https://www.clever-tanken.de" target="_blank" rel="noopener">clever-tanken.de</a> oder
      <a href="https://www.adac.de/verkehr/tanken-kraftstoff-antrieb/kraftstoffpreise/" target="_blank" rel="noopener">ADAC Spritpreise</a>.</p>`
      : best ? `<p>Beste Wahl: <strong>${esc(best.brand || best.name)}</strong>, ${esc(best.place)} für <span class="good">${literPrice(best.price)}</span>.
      Eine Füllung (${prices.liters} l) kostet dort inklusive Umweg ${eur(best.total)}.</p>`
      : '<p>Auf dieser Strecke wurden keine geöffneten Tankstellen in Deutschland gefunden.</p>'}`;

  renderNl(prices, fuel);
  renderStations(prices);
  renderMap(route, prices.stations);
}

function renderNl({ nl, nlComparison, liters, dePricesUnavailable, deAverage }, fuel) {
  const el = $('#nl');
  if (dePricesUnavailable && !nlComparison && nl?.price) {
    el.innerHTML = `<strong>Niederlande:</strong> ${FUEL_NAMES[fuel]} kostet dort im Schnitt ${literPrice(nl.price)}
      <span class="meta">(${esc(nl.source)}, Stand ${esc(nl.date)}). Vergleiche das mit dem Preis bei dir vor Ort.</span>`;
    return;
  }
  if (!nlComparison) {
    el.innerHTML = `<strong>Niederlande:</strong> Für ${FUEL_NAMES[fuel]} liegt gerade kein Vergleichspreis vor.`;
    return;
  }
  const { savingsInNl, nlPrice, bestDePrice } = nlComparison;
  const verdict = savingsInNl > 0
    ? `<span class="good">In den Niederlanden sparst du etwa ${eur(savingsInNl)}</span> pro Füllung (${liters} l), ohne die Anfahrt.`
    : `<span class="bad">In Deutschland tanken ist günstiger</span>, um etwa ${eur(-savingsInNl)} pro Füllung (${liters} l).`;
  el.innerHTML = `<strong>Lohnt sich Tanken in den Niederlanden?</strong><br>${verdict}<br>
    <span class="meta">${dePricesUnavailable
      ? `Durchschnitt DE: ${literPrice(bestDePrice)} (${esc(deAverage.source)}, Stand ${esc(deAverage.date)})`
      : `Bester Preis auf deiner Strecke in DE: ${literPrice(bestDePrice)}`}, Durchschnitt NL: ${literPrice(nlPrice)}
    (${esc(nl.source)}, Stand ${esc(nl.date)}). Einzelne Automaten-Tankstellen in NL können günstiger sein als der Durchschnitt.</span>`;
}

function renderStations({ stations, referencePrice }) {
  $('#stations').innerHTML = stations.map((s) => `
    <li>
      <span class="price">${literPrice(s.price)}</span> · <strong>${esc(s.brand || s.name)}</strong><br>
      <span class="meta">${esc(s.address)}, ${esc(s.place)} · Umweg ca. ${s.detourKm.toLocaleString('de-DE')} km (${eur(s.detourCost)})</span><br>
      Füllung inkl. Umweg: <strong>${eur(s.total)}</strong>
      ${s.savings > 0 ? ` · <span class="good">${eur(s.savings)} günstiger</span> als der Mittelwert der Strecke (${literPrice(referencePrice)})` : ''}
      · <a href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}" target="_blank" rel="noopener">Navigation</a>
    </li>`).join('');
}

function renderMap(route, stations) {
  if (!window.L) return;
  if (!map) {
    map = L.map('map');
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap',
    }).addTo(map);
  }
  if (layer) layer.remove();
  const line = L.polyline(route.coords.map(([lon, lat]) => [lat, lon]), { color: '#0b6e4f', weight: 5 });
  const markers = stations.map((s, i) =>
    L.marker([s.lat, s.lng], { title: s.name }).bindPopup(
      `<strong>${i + 1}. ${esc(s.brand || s.name)}</strong><br>${literPrice(s.price)}<br>${esc(s.place)}`,
    ),
  );
  layer = L.featureGroup([line, ...markers]).addTo(map);
  map.fitBounds(layer.getBounds(), { padding: [20, 20] });
}

async function renderEinkauf() {
  const res = await fetch('/api/einkauf');
  if (!res.ok) return;
  const d = await res.json();
  const list = (items) => items.map((i) => `<li><strong>${esc(i.was)}</strong>: ${esc(i.hinweis)}</li>`).join('');
  const el = $('#einkauf');
  el.innerHTML = `<h2>Einkaufen in den Niederlanden</h2>
    <div class="cols">
      <div><h3 class="good">Lohnt sich</h3><ul>${list(d.guenstiger)}</ul></div>
      <div><h3 class="bad">Lieber in Deutschland kaufen</h3><ul>${list(d.teurer)}</ul></div>
    </div>
    <p class="meta">Stand ${esc(d.stand)}. Durchschnittswerte, einzelne Angebote können abweichen.</p>`;
  el.hidden = false;
}

function formatDuration(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', isError);
}

function saveSettings({ fuel, liters, consumption }) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ fuel, liters, consumption }));
  } catch { /* privater Modus */ }
}

function restoreSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (!s) return;
    for (const [k, v] of Object.entries(s)) if (form.elements[k] && v) form.elements[k].value = v;
  } catch { /* ignorieren */ }
}
