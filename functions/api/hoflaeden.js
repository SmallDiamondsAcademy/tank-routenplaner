import { routePoints, routeBoxes, overpassQuery, pointsKey, fetchHofElements, parseHoflaeden, HOF_RADIUS_M } from '../../lib/hoflaeden.js';
import { eingetrageneHoefe, hoefeNahe, zusammenfuehren } from '../../lib/hoefe.js';
import { cumulativeKm } from '../../lib/route-pos.js';
import { cached } from '../../lib/cache.js';
import { json, error, handleError } from '../../lib/http.js';
import { isCoord, clampNumber } from '../../lib/validate.js';

// POST /api/hoflaeden  Body: { coords: [[lon,lat],...], distanceKm }
// → { hoflaeden: [...] } Hofläden und Hofautomaten bis 3 km neben der Strecke, mit Produkten.
// Welche Produkte auf der Einkaufsliste stehen, weiß nur das Gerät; die Zuordnung macht die App selbst.
export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return error('Ungültige Anfrage.');
  }
  const coords = Array.isArray(body?.coords) ? body.coords.filter(isCoord).slice(0, 4000) : [];
  if (coords.length < 2) return error('Keine Route übergeben.');
  const points = routePoints(coords);
  const boxes = routeBoxes(coords);
  const cum = cumulativeKm(coords, clampNumber(body.distanceKm, 0, 5000, 0));
  try {
    // Selbst eingetragene Höfe kommen frisch dazu (nicht im Wochen-Zwischenspeicher), damit Freischaltungen gleich wirken.
    const [{ value }, index] = await Promise.all([
      cached(`osm-hof:v2:${pointsKey(boxes)}`, 7 * 86400, () => fetchHofElements(boxes, { query: overpassQuery(boxes) })),
      eingetrageneHoefe(env),
    ]);
    const eigene = hoefeNahe(index, points, HOF_RADIUS_M / 1000);
    return json({ hoflaeden: parseHoflaeden(zusammenfuehren(value, eigene), coords, cum, { maxAbstandKm: HOF_RADIUS_M / 1000 }), quelle: 'OpenStreetMap', eingetragen: eigene.length });
  } catch (err) {
    return handleError(err);
  }
}
