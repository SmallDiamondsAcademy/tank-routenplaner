import { route } from '../../lib/ors.js';
import { json, error, requireEnv, handleError } from '../../lib/http.js';
import { isCoord } from '../../lib/validate.js';
import { cached } from '../../lib/cache.js';

// openrouteservice erlaubt kostenlos etwa 2.000 Routen pro Tag. Gleiche Strecken (Start und Ziel auf
// ca. 100 m gerundet) werden deshalb einen Tag lang für alle Nutzer zwischengespeichert.
export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return error('Ungültige Anfrage.');
  }
  if (!isCoord(body?.start) || !isCoord(body?.end)) return error('Start und Ziel fehlen.');
  const round = ([lon, lat]) => [Math.round(lon * 1000) / 1000, Math.round(lat * 1000) / 1000];
  const start = round(body.start);
  const end = round(body.end);
  // Zwischenziele, z. B. die Tankstelle für die Navigation oder die Höfe einer Einkaufstour (höchstens 4).
  const via = Array.isArray(body.via) ? body.via.filter(isCoord).slice(0, 4).map(round) : [];
  // Stellen zum Umfahren, z. B. ein Stau für die Ausweichroute (höchstens 3).
  const avoid = Array.isArray(body.avoid) ? body.avoid.filter(isCoord).slice(0, 3).map(round) : [];
  try {
    const apiKey = requireEnv(env, 'ORS_API_KEY');
    const key = `ors-route:v2:${start}:${via.join(';')}:${end}${avoid.length ? `:ohne:${avoid.join(';')}` : ''}`;
    // Umfahrungen nur 15 Minuten speichern: Staus lösen sich auf.
    const ttl = avoid.length ? 900 : 86400;
    const { value } = await cached(key, ttl, () => route(start, end, apiKey, fetch, { via, avoid }));
    return json(value);
  } catch (err) {
    return handleError(err);
  }
}
