import { json, error, handleError } from '../../../lib/http.js';
import { parseAlarmInput, isValidSubscription } from '../../../lib/alarm.js';
import { subscriptionId } from '../../../lib/webpush.js';
import { kv, loadAlarm, saveAlarm, deleteAlarm, AlarmSetupError } from '../../../lib/alarm-store.js';

// GET    /api/alarm?id=…  → Einstellungen eines Alarms (id = Hash des Push-Abos, nur dem Handy bekannt)
// POST   /api/alarm       → Alarm anlegen oder ändern. Body: { subscription, lat, lng, label, radiusKm, fuel, maxPrice, dailyHour }
// DELETE /api/alarm       → Alarm löschen. Body: { endpoint }

export async function onRequestGet({ request, env }) {
  try {
    const id = new URL(request.url).searchParams.get('id') || '';
    if (!/^[\w-]{32}$/.test(id)) return error('Ungültige Kennung.');
    const alarm = await loadAlarm(kv(env), id);
    if (!alarm) return json({ alarm: null });
    return json({ alarm: publicView(alarm) });
  } catch (err) {
    return fail(err);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => null);
    if (!isValidSubscription(body?.subscription)) return error('Push-Abo fehlt oder ist ungültig.');
    const parsed = parseAlarmInput(body);
    if (parsed.error) return error(parsed.error);
    const store = kv(env);
    const { endpoint, keys } = body.subscription;
    const id = await subscriptionId(endpoint);
    const old = await loadAlarm(store, id);
    // Neuer Ort, Kraftstoff oder Wunschpreis: Merker zurücksetzen, damit die nächste Prüfung frisch entscheidet.
    const v = parsed.value;
    const resetState = !old || ['lat', 'lng', 'radiusKm', 'fuel', 'maxPrice'].some((k) => old[k] !== v[k]);
    const alarm = {
      id,
      ...parsed.value,
      subscription: { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } },
      createdAt: old?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      state: resetState ? {} : old.state || {},
      lastMessage: old?.lastMessage || null,
    };
    await saveAlarm(store, alarm);
    return json({ alarm: publicView(alarm) });
  } catch (err) {
    return fail(err);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const body = await request.json().catch(() => null);
    if (typeof body?.endpoint !== 'string') return error('Push-Abo fehlt.');
    await deleteAlarm(kv(env), await subscriptionId(body.endpoint));
    return json({ deleted: true });
  } catch (err) {
    return fail(err);
  }
}

function publicView({ id, lat, lng, label, radiusKm, fuel, maxPrice, dailyHour, createdAt, lastMessage }) {
  return { id, lat, lng, label, radiusKm, fuel, maxPrice, dailyHour, createdAt, lastMessage };
}

export function fail(err) {
  if (err instanceof AlarmSetupError) return error(err.message, 503);
  return handleError(err);
}
