// Geometrie-Helfer: Entfernungen und Punkte entlang einer Route.
// Koordinaten sind immer [lon, lat] wie in GeoJSON.

const EARTH_RADIUS_KM = 6371;

export function haversineKm([lon1, lat1], [lon2, lat2]) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

// Wählt alle `everyKm` Kilometer einen Punkt auf der Route, inklusive Start und Ziel.
// `maxPoints` begrenzt die Zahl der Preisabfragen pro Route.
export function samplePoints(coords, everyKm = 15, maxPoints = 12) {
  if (!Array.isArray(coords) || coords.length === 0) return [];
  let total = 0;
  for (let i = 1; i < coords.length; i++) total += haversineKm(coords[i - 1], coords[i]);
  const step = Math.max(everyKm, total / Math.max(maxPoints - 1, 1));

  const points = [coords[0]];
  let sinceLast = 0;
  for (let i = 1; i < coords.length; i++) {
    sinceLast += haversineKm(coords[i - 1], coords[i]);
    if (sinceLast >= step) {
      points.push(coords[i]);
      sinceLast = 0;
    }
  }
  const last = coords[coords.length - 1];
  const tail = points[points.length - 1];
  if (tail !== last && haversineKm(tail, last) > step / 3) points.push(last);
  return points.slice(0, maxPoints);
}

// Kleinster Luftlinien-Abstand eines Punktes zu irgendeinem Routenpunkt.
export function distanceToRouteKm(point, coords) {
  let best = Infinity;
  for (const c of coords) {
    const d = haversineKm(point, c);
    if (d < best) best = d;
  }
  return best;
}
