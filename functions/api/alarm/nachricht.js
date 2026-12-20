import { json, error } from '../../../lib/http.js';
import { kv, loadAlarm } from '../../../lib/alarm-store.js';
import { fail } from './index.js';

// GET /api/alarm/nachricht?id=… → letzte Mitteilung. Reserve für den Service Worker,
// falls eine Push-Nachricht ohne Inhalt ankommt.
export async function onRequestGet({ request, env }) {
  try {
    const id = new URL(request.url).searchParams.get('id') || '';
    if (!/^[\w-]{32}$/.test(id)) return error('Ungültige Kennung.');
    const alarm = await loadAlarm(kv(env), id);
    return json({ message: alarm?.lastMessage || null });
  } catch (err) {
    return fail(err);
  }
}
