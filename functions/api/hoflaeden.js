import { routePoints, routeBoxes, orteAnRoute, parseHoflaeden, parseMaerkte, HOF_RADIUS_M } from '../../lib/hoflaeden.js';
import { eingetrageneHoefe, hoefeNahe, zusammenfuehren } from '../../lib/hoefe.js';
import { cumulativeKm } from '../../lib/route-pos.js';
import { gemeldeteWaren } from '../../lib/markt-waren.js';
import { gemeldeteZeiten } from '../../lib/hof-zeiten.js';
import { json, error, handleError } from '../../lib/http.js';
import { isCoord, clampNumber } from '../../lib/validate.js';

// POST /api/hoflaeden  Body: { coords: [[lon,lat],...], distanceKm }
// → { hoflaeden: [...], maerkte: [...] } Hofläden, Hofautomaten, Imkereien und Manufakturen bis 3 km neben der Strecke,
//   mit Produkten, dazu die Wochenmärkte mit Markttagen.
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
    const [{ elements, fehlend, fehler }, index, gemeldet, zeiten] = await Promise.all([
      orteAnRoute(boxes, { env, request }),
      eingetrageneHoefe(env),
      gemeldeteWaren(env),
      gemeldeteZeiten(env),
    ]);
    const eigene = hoefeNahe(index, points, HOF_RADIUS_M / 1000);
    // OpenStreetMap ganz ausgefallen und kein selbst eingetragener Hof in der Nähe: dann ehrlich einen Fehler melden.
    if (fehler && !eigene.length) throw fehler;
    const maxAbstandKm = HOF_RADIUS_M / 1000;
    return json({ maerkte: parseMaerkte(elements, coords, cum, { maxAbstandKm, index, gemeldet }), hoflaeden: parseHoflaeden(zusammenfuehren(elements, eigene, index), coords, cum, { maxAbstandKm, zeiten }), quelle: 'OpenStreetMap', eingetragen: eigene.length, unvollstaendig: fehlend > 0 });
  } catch (err) {
    return handleError(err);
  }
}
