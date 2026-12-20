import { geocode } from '../../lib/ors.js';
import { json, error, requireEnv, handleError } from '../../lib/http.js';

export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams.get('q')?.trim();
  if (!q || q.length < 2) return error('Bitte einen Ort eingeben.');
  if (q.length > 200) return error('Suchbegriff zu lang.');
  try {
    const results = await geocode(q, requireEnv(env, 'ORS_API_KEY'));
    return json({ results }, { maxAge: 86400 });
  } catch (err) {
    return handleError(err);
  }
}
