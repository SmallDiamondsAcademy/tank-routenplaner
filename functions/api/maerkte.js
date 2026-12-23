import { orteImUmkreis, parseMaerkte } from '../../lib/hoflaeden.js';
import { eingetrageneHoefe } from '../../lib/hoefe.js';
import { gemeldeteWaren } from '../../lib/markt-waren.js';
import { json, error, handleError } from '../../lib/http.js';
import { isCoord, clampNumber } from '../../lib/validate.js';

const MAX = 300; // auch im Ruhrgebiet passt so jeder Markt im Umkreis hinein; den Tag wählt der Browser aus

// GET /api/maerkte?lat=51.48&lon=7.22&km=20 → { maerkte } alle Wochenmärkte im Umkreis (höchstens 30 km), die nächsten zuerst.
export async function onRequestGet({ request, env }) {
  const params = new URL(request.url).searchParams;
  // Auf ~1 km runden: Der genaue Standort wird nicht gebraucht.
  const point = [Number(params.get('lon')), Number(params.get('lat'))].map((n) => Math.round(n * 100) / 100);
  if (!params.get('lat') || !params.get('lon') || !isCoord(point)) return error('Der Ort fehlt.');
  const km = Math.round(clampNumber(params.get('km'), 3, 30, 10));
  try {
    const [elemente, index, gemeldet] = await Promise.all([orteImUmkreis(point, km, { env, request }), eingetrageneHoefe(env), gemeldeteWaren(env)]);
    const maerkte = parseMaerkte(elemente, [point], [0], { max: MAX, maxAbstandKm: km, index, gemeldet }).sort((a, b) => a.entfernungKm - b.entfernungKm);
    return json({ maerkte, quelle: 'OpenStreetMap' });
  } catch (err) {
    return handleError(err);
  }
}
