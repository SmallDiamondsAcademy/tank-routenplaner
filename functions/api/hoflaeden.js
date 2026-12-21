import { routePoints, pointsKey, fetchHofElements, parseHoflaeden } from '../../lib/hoflaeden.js';
import { cumulativeKm } from '../../lib/route-pos.js';
import { cached } from '../../lib/cache.js';
import { json, error, handleError } from '../../lib/http.js';
import { isCoord, clampNumber } from '../../lib/validate.js';

// POST /api/hoflaeden  Body: { coords: [[lon,lat],...], distanceKm }
// → { hoflaeden: [...] } Hofläden und Hofautomaten bis 3 km neben der Strecke, mit Produkten.
// Welche Produkte auf der Einkaufsliste stehen, weiß nur das Gerät; die Zuordnung macht die App selbst.
export async function onRequestPost({ request }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return error('Ungültige Anfrage.');
  }
  const coords = Array.isArray(body?.coords) ? body.coords.filter(isCoord).slice(0, 4000) : [];
  if (coords.length < 2) return error('Keine Route übergeben.');
  const points = routePoints(coords);
  const cum = cumulativeKm(coords, clampNumber(body.distanceKm, 0, 5000, 0));
  try {
    const { value } = await cached(`osm-hof:v1:${pointsKey(points)}`, 7 * 86400, () => fetchHofElements(points));
    return json({ hoflaeden: parseHoflaeden(value, coords, cum), quelle: 'OpenStreetMap' });
  } catch (err) {
    return handleError(err);
  }
}
