import { einkehrImUmkreis } from '../../lib/einkehr.js';
import { json, error, handleError } from '../../lib/http.js';
import { isCoord, clampNumber } from '../../lib/validate.js';

// GET /api/einkehr?lat=51.48&lon=7.22&km=30 → { orte } Gasthäuser, Cafés, Biergärten, dazu Theater, Kinos, Thermen und Bowling
// für den Reiseplan. Aus eigenen Kartendaten (lib/einkehr.js), außerhalb der abgedeckten Länder leer.
export async function onRequestGet({ request, env }) {
  const params = new URL(request.url).searchParams;
  // Auf ~1 km runden: Der genaue Standort wird nicht gebraucht.
  const punkt = [Number(params.get('lon')), Number(params.get('lat'))].map((n) => Math.round(n * 100) / 100);
  if (!params.get('lat') || !params.get('lon') || !isCoord(punkt)) return error('Der Ort fehlt.');
  try {
    return json({ orte: await einkehrImUmkreis(punkt, Math.round(clampNumber(params.get('km'), 3, 40, 12)), { env, request }), quelle: 'OpenStreetMap' });
  } catch (err) {
    return handleError(err);
  }
}
