// Hofläden und Hofautomaten (Milch, Eier, Kartoffeln …) direkt an der geplanten Route.
// Quelle: OpenStreetMap über Overpass (ohne Schlüssel), Daten © OpenStreetMap-Mitwirkende, ODbL.
// Overpass bittet um sparsame Nutzung. Deshalb:
//  - Abfrage über wenige Rechtecke entlang der Route (routeBoxes). Ein „around“ um eine lange Linie
//    war auf den öffentlichen Servern zu langsam und lief in Zeitüberschreitungen; Rechtecke sind schnell.
//    Was weiter als 3 km neben der Strecke liegt, filtern wir danach selbst heraus.
//  - das Ergebnis liegt eine Woche im gemeinsamen Zwischenspeicher (Hofläden ändern sich selten).
import { overpass } from './overpass.js';
import { cached } from './cache.js';
import { haversineKm } from './geo.js';
import { telefonAus, emailAus } from '../public/hof-kontakt.js';
import { produkteAus } from '../public/hof-produkte.js';
import { nichtAbgelaufen } from '../public/hof-specials.js';
import { festeNichtVorbei } from '../public/hof-feste.js';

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
  nwr["amenity"="vending_machine"]["vending"~"milk|eggs|potatoes|meat|sausage|cheese|honey|fruit|vegetables|asparagus"](${around});
);`;

// Rechtecke [süd, west, nord, ost] entlang der Route, je etwa `segKm` Strecke, um `padKm` vergrößert,
// höchstens `max` Stück, nach außen auf 0,01° gerundet (gleiche Strecke = gleicher Cache).
export function routeBoxes(coords, { segKm = 20, padKm = HOF_RADIUS_M / 1000, max = 25 } = {}) {
  if (!coords.length) return [];
  let len = 0;
  for (let i = 1; i < coords.length; i++) len += haversineKm(coords[i - 1], coords[i]);
  const seg = Math.max(segKm, len / max);
  const boxes = [];
  let box = null;
  let since = 0;
  const add = ([lon, lat]) => {
    if (!box) box = [lat, lon, lat, lon];
    else box = [Math.min(box[0], lat), Math.min(box[1], lon), Math.max(box[2], lat), Math.max(box[3], lon)];
  };
  for (let i = 0; i < coords.length; i++) {
    add(coords[i]);
    if (i > 0) since += haversineKm(coords[i - 1], coords[i]);
    if (since >= seg && i < coords.length - 1) {
      boxes.push(box);
      box = null;
      since = 0;
      add(coords[i]); // nahtlos weiter
    }
  }
  boxes.push(box);
  return boxes.map(([s, w, n, e]) => {
    const dLat = padKm / 111;
    const dLon = padKm / (111 * Math.cos((((s + n) / 2) * Math.PI) / 180));
    return [Math.floor((s - dLat) * 100) / 100, Math.floor((w - dLon) * 100) / 100,
      Math.ceil((n + dLat) * 100) / 100, Math.ceil((e + dLon) * 100) / 100];
  });
}

export function overpassQuery(boxes) {
  const teile = boxes.map((b) => HOF_FILTER(b.join(',')).slice(2, -3)).join('\n');
  return `[out:json][timeout:25];
(
${teile}
);
out center tags;`;
}

// Für die Hoftour ab zu Hause: alle Höfe und Hofautomaten im Umkreis eines Punktes.
// Handelsketten bleiben bewusst draußen (Entscheidung Carsten, 21.12.2026): nur Erzeuger.
export function umkreisQuery([lon, lat], radiusM) {
  return `[out:json][timeout:25];
${HOF_FILTER(`around:${radiusM},${lat},${lon}`)}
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
  'opening_hours', 'website', 'contact:website', 'phone', 'contact:phone', 'mobile', 'contact:mobile',
  'email', 'contact:email', 'addr:street', 'addr:housenumber', 'addr:city', 'addr:place'];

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

// Hofläden an der Route: jedes Rechteck einzeln abfragen (kleine, schnelle Abfragen, je 4 gleichzeitig)
// und einzeln eine Woche zwischenspeichern. Scheitert ein Teil, kommen die übrigen trotzdem;
// nur wenn alle scheitern, gibt es einen Fehler. → { elements, fehlend }
export async function fetchRouteHoefe(boxes, { fetchImpl = fetch } = {}) {
  const ergebnisse = [];
  for (let i = 0; i < boxes.length; i += 4) {
    ergebnisse.push(...await Promise.allSettled(boxes.slice(i, i + 4).map((b) =>
      cached(`osm-hof-box:v2:${b.join(',')}`, 7 * 86400, () => fetchHofElements([b], { fetchImpl, query: overpassQuery([b]) })))));
  }
  const ok = ergebnisse.filter((r) => r.status === 'fulfilled');
  if (!ok.length) throw ergebnisse[0]?.reason || new Error('Keine Rechtecke');
  const seen = new Set();
  const elements = [];
  for (const r of ok) {
    for (const el of r.value.value) {
      const key = `${el.type}-${el.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      elements.push(el);
    }
  }
  return { elements, fehlend: ergebnisse.length - ok.length };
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

// Nächste Stelle der Route (auf der Linie zwischen zwei Punkten, nicht nur an den Punkten selbst):
// Straßenkilometer ab Start und Umweg hin und zurück.
function lageAnRoute(punkt, coords, cum) {
  const [px, py] = punkt;
  const kx = 111.32 * Math.cos((py * Math.PI) / 180);
  const ky = 110.57;
  let best = Infinity;
  let km = 0;
  for (let i = 0; i < coords.length; i++) {
    const [ax, ay] = coords[i];
    const b = coords[i + 1];
    let t = 0;
    let dx = (px - ax) * kx;
    let dy = (py - ay) * ky;
    if (b) {
      const sx = (b[0] - ax) * kx;
      const sy = (b[1] - ay) * ky;
      const l2 = sx * sx + sy * sy;
      t = l2 > 0 ? Math.max(0, Math.min(1, (dx * sx + dy * sy) / l2)) : 0;
      dx -= t * sx;
      dy -= t * sy;
    }
    const d = Math.hypot(dx, dy);
    if (d < best) {
      best = d;
      km = b ? cum[i] + t * (cum[i + 1] - cum[i]) : cum[i];
    }
  }
  const idxKm = km;
  const detourKm = round(best * 2 * ROAD_FACTOR, 1);
  return {
    routeKm: Math.round(idxKm),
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
    bestaetigt: Boolean(h.bestaetigt),
    bio: Boolean(h.bio),
    produkte: (h.produkte || []).map((id) => ({ id, sicher: true })),
    mehr: h.mehr || '',
    beschreibung: h.beschreibung || '',
    sortiment: h.sortiment || [],
    specials: nichtAbgelaufen(h.specials),
    feste: festeNichtVorbei(h.feste),
    adresse: h.strasse || '',
    ort: [h.plz, h.ort].filter(Boolean).join(' '),
    // Mit Wochenplan weiß die App, ob der Hof offen hat; der Freitext wird dann zum Hinweis.
    oeffnungszeiten: h.oeffnungsplan || h.oeffnungszeiten || null,
    oeffnungFrei: !h.oeffnungsplan,
    oeffnungHinweis: h.oeffnungsplan ? (h.oeffnungszeiten || '') : '',
    rundAngenommen: h.art === 'automat' && !h.oeffnungsplan && !h.oeffnungszeiten,
    website: safeUrl(h.website),
    telefon: h.telefon || null,
    email: h.kontaktmail || null, // nur die freiwillige öffentliche Adresse, nie die für Rückfragen
    lat: h.lat,
    lng: h.lng,
  };
}

// Hofläden mit Lage an der Route: routeKm (Straßenkilometer ab Start), Umweg hin und zurück.
// `cum` sind die kumulierten Straßenkilometer je Routenpunkt (siehe route-pos.js).
export function parseHoflaeden(elements, coords, cum, { max = MAX_HOEFE, maxAbstandKm = Infinity } = {}) {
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
    const lage = lageAnRoute([lng, lat], coords, cum);
    if (lage.entfernungKm / ROAD_FACTOR > maxAbstandKm) continue;
    const t = el.tags || {};
    const automat = t.amenity === 'vending_machine';
    if (t.shop && t.shop !== 'farm') continue; // nur Erzeuger, keine Handelsketten
    const name = t.name || (automat ? `${t.operator ? `${t.operator}: ` : ''}Hofautomat` : t.operator || 'Hofladen');
    const key = `${el.type}-${el.id ?? `${lat},${lng}`}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `osm-${key}`,
      name,
      art: automat ? 'automat' : 'hofladen',
      bio: t.organic === 'only' || t.organic === 'yes',
      produkte: produkteAus(t),
      beschreibung: t.description ? String(t.description).slice(0, 200) : '',
      adresse: [t['addr:street'] && `${t['addr:street']} ${t['addr:housenumber'] || ''}`.trim()].filter(Boolean).join(''),
      ort: t['addr:city'] || t['addr:place'] || '',
      oeffnungszeiten: t.opening_hours || null,
      // Automaten stehen fast immer frei zugänglich: ohne Angabe nehmen wir 24/7 an und schreiben das dazu.
      rundAngenommen: automat && !t.opening_hours,
      website: safeUrl(t.website || t['contact:website']),
      telefon: telefonAus([t.phone, t['contact:phone'], t.mobile, t['contact:mobile']].filter(Boolean).join(';')),
      email: emailAus([t.email, t['contact:email']].filter(Boolean).join(';')),
      lat,
      lng,
      ...lage,
    });
  }
  // Nah an der Strecke zuerst, damit lange Routen nicht nur weit entfernte Höfe liefern; dann in Fahrtrichtung.
  return out
    .sort((a, b) => a.detourKm - b.detourKm)
    .slice(0, max)
    .sort((a, b) => a.routeKm - b.routeKm);
}
