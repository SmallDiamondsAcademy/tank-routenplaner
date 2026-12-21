import { isTile, fetchTile } from '../../lib/tempo.js';
import { cached } from '../../lib/cache.js';
import { json, error, handleError } from '../../lib/http.js';

// GET /api/tempo?t=3432_362 → { tile, ways: [...] }  (Kachel-Nummern siehe lib/tempo.js)
// Straßen und Limits ändern sich selten: 7 Tage gemeinsam zwischenspeichern, im Browser 1 Tag.
const TTL = 7 * 86400;

export async function onRequestGet({ request }) {
  const id = new URL(request.url).searchParams.get('t');
  if (!isTile(id)) return error('Ungültige Kachel.');
  try {
    const { value } = await cached(`tempo:v1:${id}`, TTL, () => fetchTile(id));
    return json({ tile: id, ways: value }, { maxAge: 86400 });
  } catch (err) {
    return handleError(err);
  }
}
