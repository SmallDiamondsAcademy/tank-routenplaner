// Supermärkte in den Niederlanden direkt an der geplanten Route (OpenStreetMap über Overpass, ohne Schlüssel).
// Overpass bittet um sparsame Nutzung. Deshalb:
//  - Abfrage nur, wenn die Route wirklich durch die Niederlande führt (grobe Landesgrenze unten),
//  - nur der niederländische Teil der Route, ausgedünnt auf höchstens 80 Punkte,
//  - Ergebnis eine Woche im gemeinsamen Zwischenspeicher (Supermärkte ändern sich selten).
// Daten © OpenStreetMap-Mitwirkende, ODbL.
import { haversineKm } from './geo.js';
import { matchKette } from './einkauf-nl.js';

const OVERPASS = 'https://overpass-api.de/api/interpreter';
export const SHOP_RADIUS_M = 1500;
export const MAX_POINTS = 80;
// Straßen sind länger als die Luftlinie, und abseits der Autobahn fährt man langsamer.
export const ROAD_FACTOR = 1.4;
export const LOCAL_KMH = 30;

// Grobe Landesgrenze der europäischen Niederlande, [lon, lat]. An der Küste großzügig,
// an der Grenze zu DE und BE auf wenige Kilometer genau. Sie entscheidet nur, ob und wo Overpass
// gefragt wird; welcher Laden wirklich in NL liegt, filtert Overpass selbst (area NL).
export const NL_GRENZE = [
  [3.36, 51.37], [3.55, 51.29], [3.8, 51.21], [3.95, 51.21], [4.25, 51.37], [4.42, 51.36], [4.52, 51.48],
  [4.75, 51.42], [5.05, 51.47], [5.22, 51.27], [5.48, 51.29], [5.65, 51.18], [5.8, 51.1], [5.76, 50.95],
  [5.64, 50.85], [5.69, 50.75], [6.02, 50.75], [6.07, 50.85], [6.1, 50.92], [5.95, 50.98], [5.92, 51.0],
  [5.86, 51.06], [6.15, 51.15], [6.08, 51.25], [6.21, 51.36], [6.23, 51.45], [6.1, 51.6], [6.02, 51.72],
  [5.98, 51.8], [6.05, 51.87], [6.2, 51.9], [6.4, 51.86], [6.47, 51.86], [6.65, 51.9], [6.8, 51.98],
  [6.76, 52.08], [6.88, 52.13], [6.99, 52.21], [7.05, 52.35], [7.02, 52.45], [6.75, 52.47], [6.7, 52.55],
  [6.75, 52.65], [7.05, 52.63], [7.08, 52.85], [7.2, 53.0], [7.21, 53.24], [7.2, 53.33], [6.9, 53.5],
  [5.9, 53.5], [4.7, 53.25], [4.5, 52.9], [4.35, 52.3], [3.9, 51.95], [3.35, 51.6],
];

export function inNl([lon, lat]) {
  let inside = false;
  const g = NL_GRENZE;
  for (let i = 0, j = g.length - 1; i < g.length; j = i++) {
    const [xi, yi] = g[i];
    const [xj, yj] = g[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Punkte der Route in NL, etwa alle `stepKm` einer, höchstens MAX_POINTS (gleichmäßig verteilt).
export function nlRoutePoints(coords, stepKm = 1.5) {
  const nl = coords.filter(inNl);
  if (!nl.length) return [];
  let len = 0;
  for (let i = 1; i < nl.length; i++) len += haversineKm(nl[i - 1], nl[i]);
  const step = Math.max(stepKm, len / (MAX_POINTS - 1));
  const out = [nl[0]];
  let since = 0;
  for (let i = 1; i < nl.length; i++) {
    since += haversineKm(nl[i - 1], nl[i]);
    if (since >= step) {
      out.push(nl[i]);
      since = 0;
    }
  }
  if (out[out.length - 1] !== nl[nl.length - 1]) out.push(nl[nl.length - 1]);
  // Auf ~100 m runden: gleiche Strecken ergeben denselben Cache-Schlüssel.
  return out.slice(0, MAX_POINTS).map(([lon, lat]) => [round(lon, 3), round(lat, 3)]);
}

export function overpassQuery(points, radiusM = SHOP_RADIUS_M) {
  const line = points.map(([lon, lat]) => `${lat},${lon}`).join(',');
  return `[out:json][timeout:25];
area["ISO3166-1"="NL"]["admin_level"="2"]->.nl;
nwr["shop"="supermarket"](around:${radiusM},${line})(area.nl);
out center tags;`;
}

// Kurzer, stabiler Schlüssel für den Zwischenspeicher.
export function pointsKey(points) {
  let h = 2166136261;
  for (const ch of points.map((p) => p.join(',')).join(';')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return `${points.length}-${(h >>> 0).toString(36)}`;
}

// Läden mit Lage an der Route: routeKm (Straßenkilometer ab Start), Umweg hin und zurück in km und Minuten.
// `cum` sind die kumulierten Straßenkilometer je Routenpunkt (siehe route-pos.js).
export function parseShops(elements, coords, cum) {
  const out = [];
  const seen = new Set();
  for (const el of elements) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    const t = el.tags || {};
    const name = t.brand || t.name;
    if (!name) continue;
    const key = `${el.type}-${el.id ?? `${lat},${lng}`}`;
    if (seen.has(key)) continue;
    seen.add(key);
    let best = Infinity;
    let idx = 0;
    for (let i = 0; i < coords.length; i++) {
      const d = haversineKm([lng, lat], coords[i]);
      if (d < best) {
        best = d;
        idx = i;
      }
    }
    const kette = matchKette(t.brand, t.name);
    const detourKm = round(best * 2 * ROAD_FACTOR, 1);
    out.push({
      id: `osm-${key}`,
      name: kette?.name || name,
      kette: kette?.name || null,
      preisniveau: kette ? kette.abweichung : null,
      adresse: [t['addr:street'] && `${t['addr:street']} ${t['addr:housenumber'] || ''}`.trim()].filter(Boolean).join(''),
      ort: t['addr:city'] || '',
      oeffnungszeiten: t.opening_hours || null,
      lat,
      lng,
      routeKm: Math.round(cum[idx]),
      detourKm,
      detourMin: Math.max(1, Math.round((detourKm / LOCAL_KMH) * 60)),
    });
  }
  // Bekannte Ketten vor kleinen Läden, innerhalb davon nach Umweg.
  return out.sort((a, b) => (a.kette ? 0 : 1) - (b.kette ? 0 : 1) || a.detourKm - b.detourKm);
}

// Je Kette nur die `perKette` Filialen mit dem kleinsten Umweg, damit lange Strecken mit vielen
// Albert-Heijn-Filialen die günstigeren Ketten nicht aus der Liste drängen.
export function limitPerKette(shops, perKette = 4) {
  const count = new Map();
  return shops.filter((s) => {
    const k = s.kette || '';
    const n = count.get(k) || 0;
    count.set(k, n + 1);
    return n < perKette;
  });
}

// Fragt Overpass und gibt nur die Felder zurück, die parseShops braucht (klein für den Zwischenspeicher).
export async function fetchShopElements(points, { fetchImpl = fetch } = {}) {
  if (!points.length) return [];
  const res = await fetchImpl(OVERPASS, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'tank-routenplaner (Cloudflare Pages)' },
    body: new URLSearchParams({ data: overpassQuery(points) }),
  });
  if (!res.ok) throw new Error(`Ladensuche an der Route fehlgeschlagen (${res.status})`);
  const data = await res.json();
  const keep = ['name', 'brand', 'addr:street', 'addr:housenumber', 'addr:city', 'opening_hours'];
  return (data.elements || []).map((el) => ({
    type: el.type,
    id: el.id,
    lat: el.lat ?? el.center?.lat,
    lon: el.lon ?? el.center?.lon,
    tags: Object.fromEntries(keep.filter((k) => el.tags?.[k]).map((k) => [k, el.tags[k]])),
  }));
}

function round(n, d = 0) {
  return Math.round(n * 10 ** d) / 10 ** d;
}
