// Position von Punkten entlang einer Route: bei welchem Straßenkilometer liegt eine Tankstelle,
// und wie weit liegt sie neben der Strecke? Koordinaten sind [lon, lat].
import { haversineKm } from './geo.js';

// Kumulierte Luftlinien-Kilometer je Routenpunkt. Mit `roadKm` (Länge laut Routenplaner)
// werden sie auf Straßenkilometer hochgerechnet.
export function cumulativeKm(coords, roadKm) {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + haversineKm(coords[i - 1], coords[i]));
  const total = cum[cum.length - 1];
  const scale = roadKm > 0 && total > 0 ? roadKm / total : 1;
  return cum.map((k) => k * scale);
}

// Liefert { routeKm, offRouteKm } für einen Punkt: nächstgelegener Routenpunkt.
export function locateOnRoute(point, coords, cum) {
  let best = Infinity;
  let idx = 0;
  for (let i = 0; i < coords.length; i++) {
    const d = haversineKm(point, coords[i]);
    if (d < best) {
      best = d;
      idx = i;
    }
  }
  return { routeKm: cum[idx], offRouteKm: best };
}

// Schneidet die Route nach `maxKm` Straßenkilometern ab (für die erreichbare Strecke).
export function sliceRoute(coords, cum, maxKm) {
  if (!(maxKm > 0) || maxKm >= cum[cum.length - 1]) return coords;
  const out = [];
  for (let i = 0; i < coords.length && cum[i] <= maxKm; i++) out.push(coords[i]);
  return out.length >= 2 ? out : coords.slice(0, 2);
}
