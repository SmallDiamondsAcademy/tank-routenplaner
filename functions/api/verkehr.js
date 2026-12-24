import { fetchRoad, matchRoute, prepareRoute, roadsFromNames, isRoad } from '../../lib/verkehr.js';
import { autobahnenAnRoute } from '../../lib/autobahn-lage.js';
import { AUTOBAHNEN } from '../../lib/autobahn-daten.js';
import { geocode } from '../../lib/ors.js';
import { json, error } from '../../lib/http.js';
import { cached } from '../../lib/cache.js';
import { isCoord, clampNumber } from '../../lib/validate.js';

// Meldungen ändern sich schnell: 3 Minuten gemeinsamer Zwischenspeicher je Autobahn.
const ROAD_TTL = 180;
// Zielorte („Richtung Dortmund“) ändern sich nie: 30 Tage.
const PLACE_TTL = 30 * 86400;
// Cloudflare erlaubt kostenlos 50 Unteranfragen pro Aufruf. Pro Autobahn sind es bis zu 4
// (Speicher lesen, 2 Abrufe, Speicher schreiben), pro Zielort bis zu 3.
const MAX_ROADS = 8;
const MAX_PLACES = 5;

// Body: { coords: [[lon,lat],...], distanceKm?, roads?: ['A1', …], names?: ['A 40, E 34', …] }
// Antwort: { messages: [...], roads: [...], partial, fetchedAt }
export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return error('Ungültige Anfrage.');
  }
  const coords = Array.isArray(body?.coords) ? body.coords.filter(isCoord).slice(0, 2000) : [];
  if (coords.length < 2) return error('Keine Route übergeben.');
  const given = Array.isArray(body.roads) ? body.roads.filter(isRoad) : [];
  const names = Array.isArray(body.names) ? body.names.slice(0, 600).map((n) => String(n).slice(0, 120)) : [];
  const roads = [...new Set([...given, ...autobahnenAnRoute(coords, AUTOBAHNEN), ...roadsFromNames(names)])].slice(0, MAX_ROADS);
  const fetchedAt = new Date().toISOString();
  if (!roads.length) return json({ messages: [], roads, partial: false, fetchedAt });

  const route = prepareRoute(coords, clampNumber(body.distanceKm, 0, 5000, 0));
  let partial = false;
  const results = await Promise.all(roads.map((road) =>
    cached(`autobahn:v1:${road}`, ROAD_TTL, () => fetchRoad(road))
      .then((r) => r.value)
      .catch(() => { partial = true; return null; })));
  if (!results.some(Boolean)) return json({ messages: [], roads, partial: true, unavailable: true, fetchedAt });
  const items = results.filter(Boolean).flatMap((r) => [...r.closure, ...r.warning]);

  // Erst ohne Fahrtrichtung zuordnen, dann nur für die Treffer die Zielorte nachschlagen.
  const rough = matchRoute(items, route);
  const places = await lookupPlaces(rough.map((m) => m.direction).filter(Boolean), env);
  const hit = new Set(rough.map((m) => m.id));
  const messages = Object.keys(places).length ? matchRoute(items.filter((i) => hit.has(i.id)), route, places) : rough;
  return json({ messages, roads, partial, fetchedAt });
}

async function lookupPlaces(names, env) {
  const apiKey = env?.ORS_API_KEY;
  if (!apiKey) return {};
  const unique = [...new Set(names)].slice(0, MAX_PLACES);
  const found = await Promise.all(unique.map((name) =>
    cached(`ort:v1:${name.toLowerCase()}`, PLACE_TTL, async () => {
      const hits = await geocode(name, apiKey);
      return hits[0]?.coord || null;
    }).then((r) => [name, r.value]).catch(() => [name, null])));
  const out = {};
  for (const [name, coord] of found) if (coord) out[name] = coord;
  return out;
}
