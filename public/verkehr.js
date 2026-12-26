// Verkehrsmeldungen im Planer: Staus, Sperrungen und Warnungen entlang der Route (deutsche Autobahnen),
// Markierungen auf der Karte und, wenn es sich lohnt, eine Ausweichroute zum Übernehmen.
import { roadNames, significant, avoidPoints, delaySum, compareRoutes, shortLine,
  STAU_FARBE, stauAbschnitte, stauMinuten, kmListe } from './verkehr-core.js';
import { hilfeKnopf } from './hilfe-inhalt.js';
import { loadAuto } from './auto.js';
import { mitAnhaenger } from './gespann-core.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = { sperrung: '⛔', stau: '🚗', warnung: '⚠️' };

let token = 0;
let layer;

async function post(path, payload) {
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || `Fehler bei ${path}`);
  return body;
}

// Meldungen für eine Route holen (auch von der Live-Fahrt genutzt).
export function fetchTraffic(coords, distanceKm, steps) {
  return post('/api/verkehr', { coords, distanceKm, names: roadNames(steps) });
}

// { start, end, route, map, avoid, onUse(avoidPoints), onDelay(minuten) }
export async function showTraffic({ start, end, route, map, avoid = [], onUse, onDelay }) {
  const el = $('#verkehr');
  if (!el) return;
  const my = ++token;
  if (layer) { layer.remove(); layer = null; }
  el.hidden = false;
  el.innerHTML = `${head()}<p class="meta">Prüfe Staus und Sperrungen auf der Strecke …</p>`;
  let data;
  try {
    data = await fetchTraffic(route.coords, route.distanceKm, route.steps);
  } catch {
    if (my === token) el.innerHTML = `${head()}<p class="meta">Verkehrsmeldungen sind gerade nicht erreichbar.</p>`;
    return;
  }
  if (my !== token) return;
  const messages = data.messages || [];
  const parts = [head(data.fetchedAt)];
  const stau = stauMinuten(messages);
  if (!data.unavailable) onDelay?.(stau);
  if (stau) {
    parts.push(`<p class="verkehr-summe"><strong>+${fmtMin(stau)}</strong> durch Stau, insgesamt etwa ${fmtMin(route.durationMin + stau)}.</p>`);
  }
  if (avoid.length) {
    parts.push(`<p class="verkehr-aktiv">↪️ Du fährst die Ausweichroute um ${avoid.length > 1 ? `${avoid.length} Stellen` : 'die gemeldete Stelle'}.
      <button type="button" class="ghost compact" data-verkehr="normal">Normale Route</button></p>`);
  }
  if (data.unavailable) {
    parts.push('<p class="meta">Die Autobahn-Meldungen sind gerade nicht erreichbar. Bitte später noch einmal planen.</p>');
  } else if (!data.roads?.length) {
    parts.push('<p>Die Strecke führt über keine Autobahn. Für Bundes- und Landstraßen gibt es hier noch keine Meldungen.</p>');
  } else if (!messages.length) {
    parts.push(`<p class="verkehr-frei">✅ Kein Stau und keine Sperrung auf den Autobahnen deiner Strecke gemeldet.</p>`);
  } else {
    parts.push(`<ul class="verkehr-liste">${messages.map(item).join('')}</ul>`);
  }
  if (data.partial && !data.unavailable) parts.push('<p class="meta">Für einen Teil der Autobahnen kamen gerade keine Meldungen.</p>');
  parts.push('<div class="verkehr-alt" hidden></div>');
  parts.push(`<p class="meta">Nur deutsche Autobahnen. Quelle: <a href="https://verkehr.autobahn.de" target="_blank" rel="noopener">Autobahn GmbH des Bundes</a>.
    Auf anderen Straßen kann es zusätzlich dauern.</p>`);
  el.innerHTML = parts.join('');
  el.querySelector('[data-verkehr="normal"]')?.addEventListener('click', () => onUse?.([]));
  drawMarkers(map, messages, route);

  // Ausweichroute nur suchen, wenn ein Stau oder eine Sperrung wirklich bremst.
  const points = avoidPoints(messages, [start.coord, end.coord]);
  if (!points.length) return;
  const box = el.querySelector('.verkehr-alt');
  box.hidden = false;
  box.innerHTML = '<p class="meta">Suche eine Ausweichroute …</p>';
  try {
    const alt = mitAnhaenger(await post('/api/route', { start: start.coord, end: end.coord, avoid: [...avoid, ...points].slice(0, 3) }), loadAuto());
    if (my !== token) return;
    const relevant = messages.filter((m) => significant(m) && points.includes(m.at));
    const closed = relevant.some((m) => m.kind === 'sperrung');
    const delay = delaySum(relevant);
    const cmp = compareRoutes({ baseMin: route.durationMin, altMin: alt.durationMin, delayMin: delay, closed });
    const extraKm = Math.round((alt.distanceKm - route.distanceKm) * 10) / 10;
    const diff = `${extraKm >= 0 ? '+' : '−'}${Math.abs(extraKm).toLocaleString('de-DE')} km`;
    const verdict = cmp.unknown
      ? `Wie lange der Stau aufhält, ist nicht gemeldet. Die Ausweichroute dauert ohne Stau ${fmtMin(alt.durationMin)} (${diff}).`
      : cmp.worth
        ? `Die Ausweichroute spart voraussichtlich <strong>${cmp.saveMin} min</strong> (${fmtMin(alt.durationMin)}, ${diff}).`
        : `Die Ausweichroute bringt nichts: ${fmtMin(alt.durationMin)} (${diff}) gegen ${fmtMin(route.durationMin)} plus ${delay} min Stau.`;
    box.innerHTML = `
      <p><span class="eyebrow">Ausweichroute${closed ? ' wegen Sperrung' : ''}</span><br>${verdict}</p>
      ${cmp.worth || cmp.unknown ? '<button type="button" class="primary compact" data-verkehr="alt">Ausweichroute übernehmen</button>' : ''}`;
    box.querySelector('[data-verkehr="alt"]')?.addEventListener('click', () => onUse?.([...avoid, ...points].slice(0, 3)));
    drawAlternative(map, alt);
  } catch (err) {
    if (my === token) box.innerHTML = `<p class="meta">Keine Ausweichroute gefunden (${esc(err.message)}).</p>`;
  }
}

function head(fetchedAt) {
  const time = fetchedAt ? new Date(fetchedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '';
  return `<h2><span class="h-icon" aria-hidden="true">🚦</span> Verkehr${time ? ` <small class="meta">Stand ${time} Uhr</small>` : ''} ${hilfeKnopf('verkehr')}</h2>`;
}

function item(m) {
  const where = m.km < 1 ? 'am Start' : `nach ${Math.round(m.km)} km`;
  return `<li class="verkehr-item ${m.kind}">
    <span class="verkehr-icon" aria-hidden="true">${ICON[m.kind] || '⚠️'}</span>
    <div><strong>${esc(shortLine(m))}</strong>
      <span class="meta">${esc(where)}${m.title ? ` · ${esc(m.title)}` : ''}${m.direction ? ` · Richtung ${esc(m.direction)}` : ''}</span>
      ${m.text ? `<span class="verkehr-text">${esc(m.text)}</span>` : ''}
      ${m.recommendation ? `<span class="verkehr-text">Empfehlung: ${esc(m.recommendation)}</span>` : ''}</div>
  </li>`;
}

function fmtMin(min) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
}

// Zeichen auf der Karte. Bei bekannter Verzögerung stehen die Minuten daneben.
export function verkehrPin(m) {
  const min = m.delayMin > 0 ? `<b>+${m.delayMin} min</b>` : '';
  return L.divIcon({
    className: '', iconSize: [30, 30], iconAnchor: [15, 15],
    html: `<span class="verkehr-pin ${m.kind}${min ? ' mit-min' : ''}"><i>${ICON[m.kind] || '⚠️'}</i>${min}</span>`,
  });
}

// Stau-Abschnitte farbig über die Routenlinie legen.
export function stauLinien(messages, coords, cum, { weight, abKm = 0 }) {
  return stauAbschnitte(messages, coords, cum, abKm).map((a) =>
    L.polyline(a.coords.map(([lon, lat]) => [lat, lon]), { color: STAU_FARBE[a.stufe], weight, className: `stau-linie ${a.stufe}` })
      .bindPopup(`<strong>${esc(shortLine(a.m))}</strong>`));
}

function drawMarkers(map, messages, route) {
  if (!map || !window.L) return;
  layer = L.featureGroup().addTo(map);
  for (const l of stauLinien(messages, route.coords, kmListe(route.coords, route.distanceKm), { weight: 6 })) l.addTo(layer);
  for (const m of messages) {
    L.marker([m.at[1], m.at[0]], {
      icon: verkehrPin(m),
      zIndexOffset: 1500,
      title: shortLine(m),
    }).bindPopup(`<strong>${esc(shortLine(m))}</strong><br>${esc(m.title)}${m.direction ? `<br>Richtung ${esc(m.direction)}` : ''}`).addTo(layer);
  }
}

function drawAlternative(map, alt) {
  if (!map || !window.L || !layer) return;
  const latlngs = alt.coords.map(([lon, lat]) => [lat, lon]);
  L.polyline(latlngs, { color: '#ffffff', weight: 8, opacity: 0.8 }).addTo(layer).bringToBack();
  L.polyline(latlngs, { color: '#2563eb', weight: 4, dashArray: '8 8' }).addTo(layer)
    .bindPopup('Ausweichroute');
  layer.eachLayer((l) => { if (l.options.className?.startsWith('stau-linie')) l.bringToFront(); });
}
