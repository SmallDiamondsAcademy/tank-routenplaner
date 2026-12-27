// Verkehrsmeldungen entlang der Route: Staus, Sperrungen und Warnungen auf deutschen Autobahnen.
// Quelle: Autobahn GmbH des Bundes (verkehr.autobahn.de, dieselben Daten wie in der App „Autobahn“),
// kostenlos und ohne Schlüssel. Dokumentiert unter https://autobahn.api.bund.dev
// Bundesstraßen und Niederlande sind nicht enthalten.
// Koordinaten sind [lon, lat] wie in GeoJSON.

export const AUTOBAHN = 'https://verkehr.autobahn.de/o/autobahn';
// Meldungen gelten als „auf der Route“, wenn sie höchstens so weit neben der Strecke liegen.
export const NEAR_KM = 0.3;

const toRad = (d) => (d * Math.PI) / 180;

// Liefert die Meldungen einer Autobahn (Warnungen inkl. Staus und Sperrungen).
export async function fetchRoad(road, fetchImpl = fetch) {
  const get = async (service) => {
    const res = await fetchImpl(`${AUTOBAHN}/${encodeURIComponent(road)}/services/${service}`, {
      headers: { accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`Autobahn-Meldungen ${road} (${res.status})`);
    return res.json();
  };
  const [w, c] = await Promise.all([get('warning'), get('closure')]);
  return {
    warning: (w.warning || []).map(slim).filter(Boolean),
    closure: (c.closure || []).filter(isCurrentClosure).map(slim).filter(Boolean),
  };
}

// Nur Vollsperrungen von Fahrbahnen, die gerade gelten. Gewichtsgrenzen für LKW, gesperrte Auffahrten
// und angekündigte Sperrungen sind für die Routenwahl im Auto nicht wichtig genug.
function isCurrentClosure(c) {
  return c && c.display_type === 'CLOSURE' && c.future !== true;
}

// Nur die Felder behalten, die wir brauchen (der Zwischenspeicher bleibt klein).
export function slim(item) {
  const point = pointOf(item);
  if (!point) return null;
  const geometry = lineOf(item);
  const delay = Number(item.delayTimeValue);
  const speed = Number(item.averageSpeed);
  return {
    id: String(item.identifier || `${item.title}|${point}`),
    type: item.display_type || 'WARNING',
    traffic: item.abnormalTrafficType || null,
    title: String(item.title || '').trim(),
    subtitle: String(item.subtitle || '').trim(),
    description: (Array.isArray(item.description) ? item.description : [])
      .map((d) => String(d).trim()).filter(Boolean).slice(0, 8),
    recommendation: recommendation(item.routeRecommendation),
    blocked: item.isBlocked === true || item.isBlocked === 'true' || allLanesClosed(item.impact?.symbols),
    delayMin: Number.isFinite(delay) && delay > 0 ? Math.round(delay) : null,
    speedKmh: Number.isFinite(speed) && speed > 0 ? Math.round(speed) : null,
    since: item.startTimestamp || null,
    point,
    ...(geometry ? { line: geometry } : {}),
    // Bei diesen Quellen läuft die Linie in Fahrtrichtung (geprüft am 27.12.2026), bei Baustellen nicht immer.
    ...(geometry && ['inrix', 'eva'].includes(item.source) ? { gerichtet: true } : {}),
  };
}

function pointOf(item) {
  const lon = Number(item.coordinate?.long);
  const lat = Number(item.coordinate?.lat);
  if (Number.isFinite(lon) && Number.isFinite(lat) && (lon || lat)) return [lon, lat];
  const [plon, plat] = String(item.point || '').split(',').map(Number);
  if (Number.isFinite(plon) && Number.isFinite(plat) && (plon || plat)) return [plon, plat];
  return null;
}

// Linie der Meldung (z. B. Länge des Staus), auf höchstens 20 Punkte gekürzt.
function lineOf(item) {
  const g = item.geometry;
  let coords = null;
  if (g?.type === 'LineString') coords = g.coordinates;
  else if (g?.type === 'MultiLineString') coords = (g.coordinates || []).flat();
  if (!Array.isArray(coords)) return null;
  const ok = coords.filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]));
  if (ok.length < 2) return null;
  if (ok.length <= 20) return ok.map(round5);
  const step = (ok.length - 1) / 19;
  return Array.from({ length: 20 }, (_, i) => round5(ok[Math.round(i * step)]));
}

const round5 = ([lon, lat]) => [Math.round(lon * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5];

function recommendation(raw) {
  if (typeof raw === 'string') return raw.trim() || null;
  if (Array.isArray(raw)) {
    const parts = raw.map((r) => (typeof r === 'string' ? r : r?.text || r?.description || '')).map((r) => String(r).trim()).filter(Boolean);
    return parts.length ? parts.join(' ') : null;
  }
  return null;
}

function allLanesClosed(symbols) {
  if (!Array.isArray(symbols)) return false;
  const lanes = symbols.filter((x) => ['CLOSED', 'ARROW_UP', 'ARROW_DOWN'].includes(x));
  return lanes.length > 0 && lanes.every((x) => x === 'CLOSED');
}

// ---------- Welche Autobahnen fährt die Route? ----------

// Ergänzung zur Lage der Strecke (lib/autobahn-lage.js): aus den Straßennamen der Abbiegehinweise, z. B. „A 40, E 34“ oder „A1“ → ['A40', 'A1'].
export function roadsFromNames(names = []) {
  const out = [];
  for (const n of names) {
    for (const m of String(n || '').matchAll(/(?:^|[^A-Za-z0-9])A\s?(\d{1,3})(?![0-9])/g)) {
      const road = `A${Number(m[1])}`;
      if (!out.includes(road)) out.push(road);
    }
  }
  return out;
}

export function isRoad(r) {
  return typeof r === 'string' && /^A[1-9]\d{0,2}$/.test(r);
}

// ---------- Fahrtrichtung ----------

// Zielort der Meldung aus dem Untertitel: „Braunschweig -> Dortmund“, „Bremen Richtung Osnabrück“.
// null bei „beide Richtungen“ oder unbekanntem Format.
export function directionTarget(subtitle) {
  const s = String(subtitle || '').trim();
  if (!s || /beide|beiden|beidseit/i.test(s)) return null;
  const m = /(?:->|→|\bRichtung\b)\s*(.+)$/i.exec(s);
  if (!m) return null;
  const t = m[1].replace(/\s*\(.*\)\s*$/, '').trim();
  return t.length >= 2 && t.length <= 60 ? t : null;
}

// Liegt die Meldung in meiner Fahrtrichtung? `heading` = Richtung der Route an der Stelle (Grad),
// `toward` = Koordinate des Zielorts der Meldung. Nur klar entgegengesetzte Meldungen fallen weg,
// weil Autobahnen Bögen machen. Ohne Zielort: true (lieber einmal zu viel melden).
export function sameDirection(heading, at, toward) {
  if (heading == null || !toward) return true;
  const b = bearing(at, toward);
  const diff = Math.abs(((b - heading + 540) % 360) - 180);
  return diff < 110;
}

function bearing([lon1, lat1], [lon2, lat2]) {
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

// ---------- Meldungen auf die Route legen ----------

// Route vorbereiten: höchstens `max` Punkte, Straßenkilometer je Punkt, Rahmen für den Schnelltest.
export function prepareRoute(coords, roadKm, max = 600) {
  let pts = coords;
  if (pts.length > max) {
    const step = (pts.length - 1) / (max - 1);
    pts = Array.from({ length: max }, (_, i) => coords[Math.round(i * step)]);
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + flatKm(pts[i - 1], pts[i]));
  const total = cum[cum.length - 1];
  const scale = roadKm > 0 && total > 0 ? roadKm / total : 1;
  let minLon = Infinity; let minLat = Infinity; let maxLon = -Infinity; let maxLat = -Infinity;
  for (const [lon, lat] of pts) {
    minLon = Math.min(minLon, lon); maxLon = Math.max(maxLon, lon);
    minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
  }
  const pad = 0.01;
  // Raster (ca. 1 km) mit den Segmenten je Zelle: die Suche prüft nur die Nachbarschaft eines Punktes.
  // Wichtig für die Rechenzeit auf Cloudflare (Hunderte Meldungen × Hunderte Routenpunkte).
  const grid = new Map();
  const add = (p, i) => {
    const k = cellKey(p);
    if (!grid.has(k)) grid.set(k, []);
    const list = grid.get(k);
    if (list[list.length - 1] !== i) list.push(i);
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]; const b = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / (CELL / 2)));
    for (let j = 0; j <= n; j++) add([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n], i);
  }
  return {
    coords: pts,
    cum: cum.map((k) => k * scale),
    totalKm: total * scale,
    box: [minLon - pad * 1.6, minLat - pad, maxLon + pad * 1.6, maxLat + pad],
    grid,
  };
}

const CELL = 0.01;
// Zahl statt Text als Schlüssel: spart Rechenzeit. Breiten-Index bleibt unter 10.000.
const key2 = (cx, cy) => cx * 100000 + cy;
const cellKey = ([lon, lat]) => key2(Math.floor(lon / CELL), Math.floor(lat / CELL));

// Segmente in der Zelle des Punktes und den 8 Nachbarzellen (Listen, Doppelte sind egal).
function nearSegments(point, route) {
  const cx = Math.floor(point[0] / CELL);
  const cy = Math.floor(point[1] / CELL);
  const out = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const list = route.grid.get(key2(cx + dx, cy + dy));
      if (list) out.push(list);
    }
  }
  return out;
}

function flatKm(a, b) {
  const kx = Math.cos(toRad((a[1] + b[1]) / 2)) * 111.32;
  return Math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * 110.57);
}

// Nächster Punkt der Route: { km, offKm, heading }.
export function snap(point, route) {
  const { coords, cum } = route;
  const kx = Math.cos(toRad(point[1])) * 111.32;
  const ky = 110.57;
  let best = { offKm: Infinity, i: 0, t: 0 };
  const lists = route.grid ? nearSegments(point, route) : [[...coords.keys()]];
  for (const list of lists) {
    for (const i of list) {
      if (i >= coords.length - 1) continue;
      const a = coords[i]; const b = coords[i + 1];
      const ax = (a[0] - point[0]) * kx; const ay = (a[1] - point[1]) * ky;
      const bx = (b[0] - point[0]) * kx; const by = (b[1] - point[1]) * ky;
      const dx = bx - ax; const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0;
      const d = Math.sqrt((ax + t * dx) ** 2 + (ay + t * dy) ** 2);
      if (d < best.offKm) best = { offKm: d, i, t };
    }
  }
  if (!Number.isFinite(best.offKm)) return { km: 0, offKm: Infinity, heading: null };
  const { i, t } = best;
  const km = cum[i] + (cum[i + 1] - cum[i]) * t;
  return { km, offKm: best.offKm, heading: coords[i + 1] ? bearing(coords[i], coords[i + 1]) : null };
}

const inBox = ([lon, lat], [w, s, e, n]) => lon >= w && lon <= e && lat >= s && lat <= n;

// Meldungen einer oder mehrerer Autobahnen auf die Route legen. `places` = Koordinaten der
// Zielorte („Richtung Dortmund“), soweit bekannt. Ergebnis nach Straßenkilometer sortiert.
export function matchRoute(items, route, places = {}) {
  const out = [];
  for (const item of items) {
    const pts = item.line || [item.point];
    if (!pts.some((p) => inBox(p, route.box))) continue;
    const hits = [];
    for (const p of pts) {
      const s = snap(p, route);
      if (s.offKm <= NEAR_KM) hits.push({ ...s, p });
    }
    if (!item.line) {
      // Nur ein Punkt: etwas großzügiger, die Punkte liegen oft auf der Mittellinie.
      const s = snap(item.point, route);
      if (!hits.length && s.offKm <= NEAR_KM * 1.5) hits.push({ ...s, p: item.point });
    }
    if (!hits.length) continue;
    // Läuft die Linie meiner Route entgegen, steht der Stau auf der anderen Fahrbahn. Das ist genauer als der Zielort:
    // Kurz vor „Richtung Bremen“ liegt Bremen selbst für die Gegenrichtung noch halb voraus.
    const lauf = item.gerichtet && !/beide|beidseit/i.test(item.subtitle) ? hits[hits.length - 1].km - hits[0].km : 0;
    if (lauf < -0.2) continue;
    hits.sort((a, b) => a.km - b.km);
    const first = hits[0];
    const last = hits[hits.length - 1];
    const toward = places[directionTarget(item.subtitle)] || null;
    if (lauf <= 0.2 && !sameDirection(first.heading, first.p, toward)) continue;
    const mid = hits[Math.floor(hits.length / 2)];
    out.push(toMessage(item, {
      km: Math.round(first.km * 10) / 10,
      lengthKm: Math.round((last.km - first.km) * 10) / 10,
      at: round5(mid.p),
    }));
  }
  // Doppelte Meldungen (gleiche Stelle, gleicher Typ) zusammenfassen.
  const seen = new Set();
  return out
    .sort((a, b) => a.km - b.km || rank(a) - rank(b))
    .filter((m) => {
      const k = `${m.kind}|${Math.round(m.km)}`;
      if (seen.has(k) || seen.has(m.id)) return false;
      seen.add(k); seen.add(m.id);
      return true;
    })
    .slice(0, 30);
}

const rank = (m) => ({ sperrung: 0, stau: 1, warnung: 2 }[m.kind] ?? 3);

const TRAFFIC = {
  STATIONARY_TRAFFIC: 'Stehender Verkehr',
  QUEUING_TRAFFIC: 'Stau',
  SLOW_TRAFFIC: 'Stockender Verkehr',
  HEAVY_TRAFFIC: 'Dichter Verkehr',
};

export function kindOf(item) {
  if (item.type === 'CLOSURE' || item.blocked) return 'sperrung';
  if (item.traffic || item.delayMin != null) return 'stau';
  return 'warnung';
}

function toMessage(item, pos) {
  const kind = kindOf(item);
  const road = /^\s*(A\s?\d+)/.exec(item.title)?.[1].replace(/\s/g, '') || null;
  const what = kind === 'sperrung' ? 'Sperrung' : TRAFFIC[item.traffic]
    || (item.traffic === 'UNSPECIFIED_ABNORMAL_TRAFFIC' ? (item.description.some((d) => /unfall/i.test(d)) ? 'Unfall' : 'Langsamer Verkehr') : null) || (kind === 'stau' ? 'Stau' : headline(item));
  // Text ohne Datumszeilen und ohne Wiederholung des Titels.
  const text = item.description
    .filter((d) => !/^(Beginn|Ende):/i.test(d) && !/^A\s?\d+\b/.test(d))
    .join(' ')
    .replace(/\s+/g, ' ')
    .slice(0, 400);
  return {
    id: item.id,
    kind,
    road,
    what,
    title: item.title.replace(/^\s*A\s?\d+\s*\|\s*/, ''),
    direction: directionTarget(item.subtitle),
    text,
    delayMin: item.delayMin,
    speedKmh: item.speedKmh,
    recommendation: item.recommendation,
    since: item.since,
    ...pos,
  };
}

// Kurzer Titel für allgemeine Warnungen aus der Beschreibung („Gefahr durch …“, „Fahrbahnverengung“).
function headline(item) {
  const line = item.description.find((d) => /gefahr|verengung|gesperrt|unfall|baustelle|glätte|nebel|gegenst|fahrzeug|panne|arbeiten/i.test(d));
  if (!line) return 'Verkehrsmeldung';
  const short = line.split(/[,.;]/)[0].trim();
  return short.length > 60 ? `${short.slice(0, 57)}…` : short;
}
