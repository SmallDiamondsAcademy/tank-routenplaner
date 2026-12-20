import { route } from '../../lib/ors.js';
import { json, error, requireEnv, handleError } from '../../lib/http.js';
import { isCoord } from '../../lib/validate.js';

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return error('Ungültige Anfrage.');
  }
  if (!isCoord(body?.start) || !isCoord(body?.end)) return error('Start und Ziel fehlen.');
  try {
    const result = await route(body.start, body.end, requireEnv(env, 'ORS_API_KEY'));
    return json(result);
  } catch (err) {
    return handleError(err);
  }
}
