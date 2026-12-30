import { geocode, reverse } from '../../lib/ors.js';
import { json, error, requireEnv, handleError } from '../../lib/http.js';
import { isCoord } from '../../lib/validate.js';
import { cached } from '../../lib/cache.js';

// Ortsnamen ändern sich nicht: eine Woche gemeinsamer Zwischenspeicher schont das Kontingent von openrouteservice.
const WEEK = 7 * 86400;

// GET /api/geocode?q=Bochum         → Ortssuche
// GET /api/geocode?lat=51.4&lon=7.2 → Ortsname zu einem Standort
export async function onRequestGet({ request, env }) {
  const params = new URL(request.url).searchParams;
  if (params.has('lat') || params.has('lon')) {
    const point = [Number(params.get('lon')), Number(params.get('lat'))].map((n) => Math.round(n * 10000) / 10000);
    if (!params.get('lat') || !params.get('lon') || !isCoord(point)) return error('Ungültiger Standort.');
    try {
      // Standorte werden bewusst nicht zwischengespeichert (Datenschutz).
      const results = await reverse(point, requireEnv(env, 'ORS_API_KEY'));
      return json({ results });
    } catch (err) {
      return handleError(err);
    }
  }
  const q = params.get('q')?.trim();
  if (!q || q.length < 2) return error('Bitte einen Ort eingeben.');
  if (q.length > 200) return error('Suchbegriff zu lang.');
  try {
    const apiKey = requireEnv(env, 'ORS_API_KEY');
    const land = params.get('land') === 'gb' ? 'gb' : '';
    const { value: results } = await cached(`ors-geo:v2:${land ? 'gb:' : ''}${q.toLowerCase()}`, WEEK, () => geocode(q, apiKey, fetch, { land }));
    return json({ results }, { maxAge: 86400 });
  } catch (err) {
    return handleError(err);
  }
}
