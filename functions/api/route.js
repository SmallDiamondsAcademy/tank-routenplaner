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
  try {
    const apiKey = requireEnv(env, 'ORS_API_KEY');
    const { value } = await cached(`ors-route:v1:${start}:${end}`, 86400, () => route(start, end, apiKey));
    return json(value);
  } catch (err) {
    return handleError(err);
  }
}
