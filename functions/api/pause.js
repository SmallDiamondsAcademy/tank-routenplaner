import { pauseBoxes, fetchRoutePause, parsePauseOrte } from '../../lib/pause.js';
import { cumulativeKm } from '../../lib/route-pos.js';
import { json, error, handleError } from '../../lib/http.js';
import { isCoord, clampNumber } from '../../lib/validate.js';

// POST /api/pause  Body: { coords: [[lon,lat],...] (nur der Abschnitt voraus, ca. 50 km), distanceKm }
// → { orte: [...] } Rastplätze, kleine Cafés, Bäckereien und Hofcafés an der Strecke, ohne Ketten.
// routeKm zählt ab dem Anfang des übergebenen Abschnitts. Gespeichert wird nichts.
export async function onRequestPost({ request }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return error('Ungültige Anfrage.');
  }
  const coords = Array.isArray(body?.coords) ? body.coords.filter(isCoord).slice(0, 3000) : [];
  if (coords.length < 2) return error('Keine Strecke übergeben.');
  const cum = cumulativeKm(coords, clampNumber(body.distanceKm, 0, 200, 0));
  try {
    const { elements, fehlend } = await fetchRoutePause(pauseBoxes(coords));
    return json({ orte: parsePauseOrte(elements, coords, cum), quelle: 'OpenStreetMap', unvollstaendig: fehlend > 0 });
  } catch (err) {
    return handleError(err);
  }
}
