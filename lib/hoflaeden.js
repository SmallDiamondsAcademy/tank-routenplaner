// Hofläden und Hofautomaten (Milch, Eier, Kartoffeln …) direkt an der geplanten Route.
// Quelle: OpenStreetMap über Overpass (ohne Schlüssel), Daten © OpenStreetMap-Mitwirkende, ODbL.
// Overpass bittet um sparsame Nutzung. Deshalb:
//  - die Route wird auf höchstens MAX_POINTS Punkte ausgedünnt. Overpass versteht die Punkte bei
//    „around“ als Linie, es entsteht also keine Lücke zwischen zwei Punkten.
//  - das Ergebnis liegt eine Woche im gemeinsamen Zwischenspeicher (Hofläden ändern sich selten).
import { overpass } from './overpass.js';
import { haversineKm } from './geo.js';
import { produkteAus, GRUNDSORTIMENT, DISCOUNTER } from '../public/hof-produkte.js';

export const HOF_RADIUS_M = 3000;
export const MAX_POINTS = 100;
export const MAX_HOEFE = 80;
// Straßen sind länger als die Luftlinie, und abseits der Autobahn fährt man langsamer.
export const ROAD_FACTOR = 1.4;
export const LOCAL_KMH = 35;

const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;

// Routenpunkte etwa alle `stepKm`, höchstens MAX_POINTS, auf ~100 m gerundet (gleiche Strecke = gleicher Cache).
export function routePoints(coords, stepKm = 1) {
  if (!coords.length) return [];
  let len = 0;
  for (let i = 1; i < coords.length; i++) len += haversineKm(coords[i - 1], coords[i]);
  const step = Math.max(stepKm, len / (MAX_POINTS - 1));
  const out = [coords[0]];
  let since = 0;
  for (let i = 1; i < coords.length; i++) {
    since += haversineKm(coords[i - 1], coords[i]);
    if (since >= step) {
      out.push(coords[i]);
      since = 0;
    }
  }
  if (out[out.length - 1] !== coords[coords.length - 1]) out.push(coords[coords.length - 1]);
  return out.slice(0, MAX_POINTS).map(([lon, lat]) => [round(lon, 3), round(lat, 3)]);
}

const HOF_FILTER = (around) => `(
  nwr["shop"="farm"](${around});
  nwr["amenity"="vending_machine"]["vending"~"milk|eggs|potatoes|meat|sausage|cheese|honey|fruit|vegetables|asparagus",i](${around});
);`;

export function overpassQuery(points, radiusM = HOF_RADIUS_M) {
  const line = points.map(([lon, lat]) => `${lat},${lon}`).join(',');
  return `[out:json][timeout:25];
${HOF_FILTER(`around:${radiusM},${line}`)}
out center tags;`;
}

// Für die Einkaufstour ab zu Hause: alle Höfe im Umkreis eines Punktes, dazu Discounter
// (höchstens 5 km weit) für das, was kein Hof anbietet.
export function umkreisQuery([lon, lat], radiusM) {
  return `[out:json][timeout:25];
(
${HOF_FILTER(`around:${radiusM},${lat},${lon}`).slice(2, -3)}
  nwr["shop"="supermarket"]["brand"~"aldi|lidl|netto|penny|norma",i](around:${Math.min(radiusM, 5000)},${lat},${lon});
);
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

const KEEP = ['name', 'brand', 'operator', 'shop', 'amenity', 'vending', 'produce', 'product', 'description', 'organic',
  'opening_hours', 'website', 'contact:website', 'phone', 'contact:phone', 'addr:street', 'addr:housenumber', 'addr:city', 'addr:place'];

// Fragt Overpass und behält nur die Felder, die parseHoflaeden braucht (klein für den Zwischenspeicher).
export async function fetchHofElements(points, { fetchImpl = fetch, query = overpassQuery(points) } = {}) {
  if (!points.length) return [];
  const elements = await overpass(query, { fetchImpl });
  return elements.map((el) => {
    const tags = {};
    for (const k of KEEP) if (el.tags?.[k]) tags[k] = el.tags[k];
    return { type: el.type, id: el.id, lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon, tags };
  });
}

function safeUrl(u) {
  if (!u) return null;
  const s = /^https?:\/\//i.test(u) ? u : `https://${u}`;
  try {
    const url = new URL(s);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

// Nächster Routenpunkt: Straßenkilometer ab Start und Umweg hin und zurück.
function lageAnRoute(punkt, coords, cum) {
  let best = Infinity;
  let idx = 0;
  for (let i = 0; i < coords.length; i++) {
    const d = haversineKm(punkt, coords[i]);
    if (d < best) {
      best = d;
      idx = i;
    }
  }
  const detourKm = round(best * 2 * ROAD_FACTOR, 1);
  return {
    routeKm: Math.round(cum[idx]),
    entfernungKm: round(best * ROAD_FACTOR, 1),
    detourKm,
    detourMin: Math.max(1, Math.round((detourKm / LOCAL_KMH) * 60)),
  };
}

// Ein Hof, der sich selbst in der App eingetragen hat (siehe hoefe.js). Seine Produkte gelten als sicher.
function eingetragen(h) {
  return {
    id: `hof-${h.id}`,
    name: h.name,
    art: h.art === 'automat' ? 'automat' : 'hofladen',
    eingetragen: true,
    bio: Boolean(h.bio),
    produkte: (h.produkte || []).map((id) => ({ id, sicher: true })),
    mehr: h.mehr || '',
    beschreibung: h.beschreibung || '',
    sortiment: h.sortiment || [],
    adresse: h.strasse || '',
    ort: [h.plz, h.ort].filter(Boolean).join(' '),
    oeffnungszeiten: h.oeffnungszeiten || null,
    oeffnungFrei: true,
    website: safeUrl(h.website),
    telefon: h.telefon || null,
    lat: h.lat,
    lng: h.lng,
  };
}

// Hofläden mit Lage an der Route: routeKm (Straßenkilometer ab Start), Umweg hin und zurück.
// `cum` sind die kumulierten Straßenkilometer je Routenpunkt (siehe route-pos.js).
export function parseHoflaeden(elements, coords, cum, { max = MAX_HOEFE } = {}) {
  const out = [];
  const seen = new Set();
  for (const el of elements) {
    const { lat, lon: lng } = el;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    if (el.eigen) {
      const key = `eigen-${el.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...eingetragen(el.eigen), ...lageAnRoute([lng, lat], coords, cum) });
      continue;
    }
    const t = el.tags || {};
    const automat = t.amenity === 'vending_machine';
    const discounter = t.shop === 'supermarket' && DISCOUNTER.test(t.brand || t.name || '');
    if (t.shop === 'supermarket' && !discounter) continue;
    const name = discounter ? t.brand || t.name : t.name || (automat ? `${t.operator ? `${t.operator}: ` : ''}Hofautomat` : t.operator || 'Hofladen');
    const key = `${el.type}-${el.id ?? `${lat},${lng}`}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `osm-${key}`,
      name,
      art: discounter ? 'discounter' : automat ? 'automat' : 'hofladen',
      bio: t.organic === 'only' || t.organic === 'yes',
      produkte: discounter ? GRUNDSORTIMENT.map((id) => ({ id, sicher: true })) : produkteAus(t),
      adresse: [t['addr:street'] && `${t['addr:street']} ${t['addr:housenumber'] || ''}`.trim()].filter(Boolean).join(''),
      ort: t['addr:city'] || t['addr:place'] || '',
      oeffnungszeiten: t.opening_hours || null,
      website: safeUrl(t.website || t['contact:website']),
      telefon: t.phone || t['contact:phone'] || null,
      lat,
      lng,
      ...lageAnRoute([lng, lat], coords, cum),
    });
  }
  // Nah an der Strecke zuerst, damit lange Routen nicht nur weit entfernte Höfe liefern; dann in Fahrtrichtung.
  return out
    .sort((a, b) => a.detourKm - b.detourKm)
    .slice(0, max)
    .sort((a, b) => a.routeKm - b.routeKm);
}
