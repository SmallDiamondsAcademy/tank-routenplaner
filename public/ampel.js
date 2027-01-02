// Preis-Ampel: Preisverlauf der letzten 7 Tage und die Ansage „jetzt tanken“ oder „lieber warten“.
import { REGIONS, TEILE, nearestRegion, regionById } from './ampel-regionen.js';
import { holeStandort, standortFehlerText } from './geo-hilfe.js';

const $ = (sel) => document.querySelector(sel);
const card = $('#ampel');
const regionSel = $('#ampel-region');
const fuelSel = $('#ampel-fuel');
const chartEl = $('#ampel-chart');
const FUEL_NAMES = { diesel: 'Diesel', e10: 'Super E10', e5: 'Super E5' };
const REGION_KEY = 'tankplaner-ampel-region';
const STANDORT = 'standort'; // gespeichert wird nur diese Wahl, nie der Standort oder die gefundene Region
let gezeigt = 'ruhr'; // zuletzt geladene Region
const euro = (n, d = 3) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const timeFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', hour: '2-digit', minute: '2-digit' });
const hourFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short' });
const clockFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const clockOf = (t) => Object.fromEntries(clockFmt.formatToParts(t).map((p) => [p.type, Number(p.value)]));
const hourOf = (t) => clockOf(t).hour;

let loading = 0;
let lastDraw = null;
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (lastDraw && !chartEl.hidden) drawChart(...lastDraw); }, 150);
});
// Verborgen gezeichnet kennt das Diagramm seine Breite nicht: beim Öffnen des Reiters neu zeichnen.
window.addEventListener('tankplaner:tab', (e) => { if (e.detail === 'route' && lastDraw && !chartEl.hidden) drawChart(...lastDraw); });

init();

function init() {
  try {
    const fuel = JSON.parse(localStorage.getItem('tankplaner-settings') || '{}').fuel;
    if (fuel && FUEL_NAMES[fuel]) fuelSel.value = fuel;
  } catch { /* egal */ }
  regionSel.replaceChildren(new Option('📍 Aktueller Standort', STANDORT), ...TEILE.map((teil) => {
    const group = document.createElement('optgroup');
    group.label = teil;
    group.append(...REGIONS.filter((r) => r.teil === teil)
      .sort((a, b) => a.name.localeCompare(b.name, 'de')).map((r) => new Option(r.name, r.id)));
    return group;
  }));
  regionSel.addEventListener('change', () => {
    if (regionSel.value === STANDORT) { loadStandort(); return; }
    saveRegion(regionSel.value);
    load(regionSel.value);
  });
  fuelSel.addEventListener('change', () => load(gezeigt, { standort: regionSel.value === STANDORT }));

  // Gewählte Region bleibt gespeichert (nur auf dem Gerät). Ohne Wahl: Ruhrgebiet.
  const saved = localStorage.getItem(REGION_KEY);
  if (saved === STANDORT) loadStandort();
  else load(regionById(saved)?.id || 'ruhr');
}

function saveRegion(value) {
  try { localStorage.setItem(REGION_KEY, value); } catch { /* privater Modus */ }
}

// Standort einmal abfragen und auf dem Gerät die nächste Region suchen. An den Server geht nur die Region.
async function loadStandort() {
  const run = ++loading;
  regionSel.value = STANDORT;
  card.setAttribute('aria-busy', 'true');
  $('#ampel-text').textContent = 'Bestimme deinen Standort …';
  try {
    const { coords } = await holeStandort();
    if (run !== loading) return;
    saveRegion(STANDORT);
    await load(nearestRegion(coords.latitude, coords.longitude).id, { standort: true });
  } catch (err) {
    if (run !== loading) return;
    await load(gezeigt, { hinweis: standortFehlerText(err) });
  }
}

async function load(region, { standort = false, hinweis = '' } = {}) {
  const run = ++loading;
  gezeigt = region;
  regionSel.value = standort ? STANDORT : region;
  card.setAttribute('aria-busy', 'true');
  const q = new URLSearchParams({ region, fuel: fuelSel.value });
  try {
    const res = await fetch(`/api/ampel?${q}`);
    const body = await res.json().catch(() => ({ error: 'Versuch es in ein paar Minuten noch einmal.' }));
    if (!res.ok || body.error) throw new Error(body.error || 'Preisverlauf nicht verfügbar.');
    if (run !== loading) return;
    render(body, hinweis);
  } catch (err) {
    if (run !== loading) return;
    card.dataset.level = '';
    $('#ampel-title').textContent = 'Preis-Ampel gerade nicht verfügbar';
    $('#ampel-text').textContent = err.message;
  } finally {
    if (run === loading) card.removeAttribute('aria-busy');
  }
}

function render({ region, fuel, series, verdict: v, collecting }, hinweis) {
  fuelSel.value = fuel;
  card.dataset.level = v.level;
  $('#ampel-fuel-name').textContent = `${FUEL_NAMES[fuel]} · ${region.name}`;
  $('#ampel-title').textContent = v.title;
  $('#ampel-text').textContent = v.text;

  const notes = hinweis ? [hinweis] : [];
  if (v.current) notes.push(`Mittlerer Preis in der Region: ${euro(v.current.price)} € (Stand ${hourFmt.format(v.current.t)} Uhr)`);
  if (v.week) {
    const t = Math.round(v.week.trend * 100);
    notes.push(t === 0 ? 'Im Wochenvergleich etwa gleich' : `Seit einer Woche um ${Math.abs(t)} Cent ${t > 0 ? 'gestiegen' : 'gefallen'}`);
  }
  if (v.profileSource === 'faustregel') {
    const verlauf = v.mittagsregel ? 'ab 12 Uhr teuer, kurz vor 12 Uhr am günstigsten' : 'morgens teuer, abends zwischen 19 und 22 Uhr am günstigsten';
    notes.push(collecting
      ? `Der Verlauf wird noch gesammelt. Bis dahin gilt der typische Tagesverlauf: ${verlauf}.`
      : `Noch keine eigenen Messungen. Die Ansage folgt dem typischen Tagesverlauf: ${verlauf}.`);
  }
  $('#ampel-note').textContent = notes.map((n) => `${n.replace(/\.$/, '')}.`).join(' ');
  drawChart(series, v);
}

// Liniengrafik: Median der Region über 7 Tage, Hover/Tippen zeigt den Wert.
function drawChart(series, v) {
  lastDraw = [series, v];
  chartEl.replaceChildren();
  if (series.length < 2) {
    chartEl.hidden = true;
    return;
  }
  chartEl.hidden = false;
  const W = Math.max(300, Math.round(chartEl.clientWidth || 360));
  const H = W < 480 ? 180 : 210;
  const pad = { l: 40, r: 10, t: 10, b: 24 };
  const t1 = Date.now();
  const t0 = t1 - 7 * 24 * 3600e3;
  const prices = series.map((p) => p.price);
  let lo = Math.min(...prices);
  let hi = Math.max(...prices);
  if (hi - lo < 0.04) { const m = (hi + lo) / 2; lo = m - 0.02; hi = m + 0.02; }
  lo = Math.floor(lo * 100 - 1) / 100;
  hi = Math.ceil(hi * 100 + 1) / 100;
  const x = (t) => pad.l + ((t - t0) / (t1 - t0)) * (W - pad.l - pad.r);
  const y = (p) => pad.t + (1 - (p - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const ns = 'http://www.w3.org/2000/svg';
  const el = (name, attrs, text) => {
    const n = document.createElementNS(ns, name);
    for (const [k, val] of Object.entries(attrs)) n.setAttribute(k, val);
    if (text != null) n.textContent = text;
    return n;
  };
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': chartLabel(series, v) });

  // Abende 19–22 Uhr dezent hinterlegen: die übliche günstige Zeit.
  for (let d = new Date(t0); d.getTime() < t1 + 24 * 3600e3; d = new Date(d.getTime() + 24 * 3600e3)) {
    const day = startOfBerlinDay(d.getTime());
    const a = Math.max(t0, day + 19 * 3600e3);
    const b = Math.min(t1, day + 22 * 3600e3);
    if (b > a) svg.append(el('rect', { class: 'evening', x: x(a), y: pad.t, width: x(b) - x(a), height: H - pad.t - pad.b }));
  }
  // Raster und Achsen
  const steps = niceSteps(lo, hi);
  for (const p of steps) {
    svg.append(el('line', { class: 'grid', x1: pad.l, x2: W - pad.r, y1: y(p), y2: y(p) }));
    svg.append(el('text', { class: 'axis', x: pad.l - 6, y: y(p) + 4, 'text-anchor': 'end' }, euro(p, 2)));
  }
  for (let i = 0; i <= 7; i++) {
    const day = startOfBerlinDay(t0 + i * 24 * 3600e3) + 12 * 3600e3;
    if (day < t0 || day > t1) continue;
    svg.append(el('text', { class: 'axis', x: x(day), y: H - 8, 'text-anchor': 'middle' }, dayFmt.format(day)));
  }
  // Linie mit Lücken, wenn länger als 3 Stunden keine Messung kam
  let d = '';
  let prev = null;
  for (const p of series) {
    d += `${!prev || p.t - prev.t > 3 * 3600e3 ? 'M' : 'L'}${x(p.t).toFixed(1)},${y(p.price).toFixed(1)}`;
    prev = p;
  }
  svg.append(el('path', { class: 'line', d }));
  const last = series.at(-1);
  svg.append(el('circle', { class: 'now', cx: x(last.t), cy: y(last.price), r: 5 }));

  // Hover-Ebene
  const cross = el('line', { class: 'cross', y1: pad.t, y2: H - pad.b, visibility: 'hidden' });
  const dot = el('circle', { class: 'hover', r: 5, visibility: 'hidden' });
  const hit = el('rect', { x: pad.l, y: 0, width: W - pad.l - pad.r, height: H, fill: 'transparent' });
  svg.append(cross, dot, hit);
  const tip = document.createElement('div');
  tip.className = 'ampel-tip';
  tip.hidden = true;
  const move = (ev) => {
    const box = svg.getBoundingClientRect();
    const t = t0 + ((ev.clientX - box.left) / box.width * W - pad.l) / (W - pad.l - pad.r) * (t1 - t0);
    let best = series[0];
    for (const p of series) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
    const px = x(best.t);
    cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', px); dot.setAttribute('cy', y(best.price)); dot.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.innerHTML = `<strong>${euro(best.price)} €</strong> <span>${timeFmt.format(best.t)} Uhr</span>`
      + (best.min ? `<span>günstigste: ${euro(best.min)} €</span>` : '');
    const left = (px / W) * box.width;
    tip.style.left = `${Math.min(Math.max(left, 70), box.width - 70)}px`;
  };
  const leave = () => {
    cross.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
    tip.hidden = true;
  };
  hit.addEventListener('pointermove', move);
  hit.addEventListener('pointerdown', move);
  hit.addEventListener('pointerleave', leave);

  const legend = document.createElement('p');
  legend.className = 'ampel-legend';
  legend.innerHTML = '<span class="key-line"></span> Mittlerer Preis der Region <span class="key-evening"></span> 19–22 Uhr';
  chartEl.append(svg, tip, legend, tableView(series));
}

function chartLabel(series, v) {
  const prices = series.map((p) => p.price);
  return `Preisverlauf der letzten 7 Tage: zwischen ${euro(Math.min(...prices))} und ${euro(Math.max(...prices))} Euro pro Liter. ${v.title}.`;
}

// Tabelle als Alternative zur Grafik: Tagesmittel, Tagestief und die günstigste Stunde.
function tableView(series) {
  const days = new Map();
  for (const p of series) {
    const key = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' }).format(p.t);
    if (!days.has(key)) days.set(key, []);
    days.get(key).push(p);
  }
  const details = document.createElement('details');
  details.className = 'ampel-table';
  const rows = [...days].map(([day, list]) => {
    const avg = list.reduce((a, b) => a + b.price, 0) / list.length;
    const low = list.reduce((a, b) => (b.price < a.price ? b : a));
    return `<tr><td>${day}</td><td>${euro(avg)} €</td><td>${euro(low.price)} € um ${hourOf(low.t)} Uhr</td></tr>`;
  });
  details.innerHTML = `<summary>Werte als Tabelle</summary><table><thead><tr><th>Tag</th><th>Mittel</th><th>Tiefster Wert</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
  return details;
}

function niceSteps(lo, hi) {
  const span = hi - lo;
  const step = span > 0.2 ? 0.05 : span > 0.08 ? 0.02 : 0.01;
  const out = [];
  for (let p = Math.ceil(lo / step) * step; p <= hi + 1e-9; p += step) out.push(Math.round(p * 100) / 100);
  return out;
}

// Mitternacht (deutsche Zeit) des Tages, in dem t liegt.
function startOfBerlinDay(t) {
  const { hour, minute } = clockOf(t);
  return t - (hour * 60 + minute) * 60e3 - (t % 60e3);
}
