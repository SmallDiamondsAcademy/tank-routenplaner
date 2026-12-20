import { findLaeden } from '../../lib/laeden.js';
import { json, error, handleError } from '../../lib/http.js';
import { isCoord } from '../../lib/validate.js';

// GET /api/laeden?lat=51.37&lon=6.17 → günstige Supermärkte im Umkreis von 5 km.
export async function onRequestGet({ request }) {
  const params = new URL(request.url).searchParams;
  // Auf ~100 m runden: schont Overpass und macht den Cache wirksamer.
  const point = [Number(params.get('lon')), Number(params.get('lat'))].map((n) => Math.round(n * 1000) / 1000);
  if (!params.get('lat') || !params.get('lon') || !isCoord(point)) return error('Koordinaten fehlen.');
  try {
    const laeden = await findLaeden(point);
    return json({ laeden, quelle: 'OpenStreetMap' }, { maxAge: 86400 });
  } catch (err) {
    return handleError(err);
  }
}
