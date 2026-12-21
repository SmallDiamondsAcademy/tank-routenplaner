import { nlRoutePoints, pointsKey, fetchShopElements, parseShops, limitPerKette } from '../../lib/einkauf-route.js';
import { cumulativeKm } from '../../lib/route-pos.js';
import { cached } from '../../lib/cache.js';
import { json, error, handleError } from '../../lib/http.js';
import { isCoord, clampNumber } from '../../lib/validate.js';

// POST /api/einkauf-route  Body: { coords: [[lon,lat],...], distanceKm }
// → { nl: false } wenn die Route nicht durch die Niederlande führt (dann keine Overpass-Anfrage),
//   sonst { nl: true, laeden: [...] } mit Supermärkten bis 1,5 km neben der Strecke.
// Die Ersparnis rechnet die App selbst, weil Einkaufsliste und Budget nur auf dem Gerät liegen.
export async function onRequestPost({ request }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return error('Ungültige Anfrage.');
  }
  const coords = Array.isArray(body?.coords) ? body.coords.filter(isCoord).slice(0, 4000) : [];
  if (coords.length < 2) return error('Keine Route übergeben.');
  const points = nlRoutePoints(coords);
  if (!points.length) return json({ nl: false, laeden: [] });
  const cum = cumulativeKm(coords, clampNumber(body.distanceKm, 0, 5000, 0));
  try {
    // Supermärkte ändern sich selten: eine Woche für alle Nutzer zwischenspeichern.
    const { value } = await cached(`osm-shops:v1:${pointsKey(points)}`, 7 * 86400, () => fetchShopElements(points));
    return json({ nl: true, laeden: limitPerKette(parseShops(value, coords, cum)), quelle: 'OpenStreetMap' });
  } catch (err) {
    return handleError(err);
  }
}
