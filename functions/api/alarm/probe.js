import { json, error } from '../../../lib/http.js';
import { berlinClock, cheapestFor, areaKey, buildMessage } from '../../../lib/alarm.js';
import { sendPush, subscriptionId } from '../../../lib/webpush.js';
import { kv, loadAlarm, saveAlarm, deleteAlarm, vapidKeys, vapidSubject, areaStations } from '../../../lib/alarm-store.js';
import { fail } from './index.js';

// POST /api/alarm/probe  Body: { endpoint } → schickt sofort eine Probe-Mitteilung mit der aktuell günstigsten Tankstelle.
const TEST_GAP_MS = 2 * 60 * 1000;

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => null);
    if (typeof body?.endpoint !== 'string') return error('Push-Abo fehlt.');
    const store = kv(env);
    const alarm = await loadAlarm(store, await subscriptionId(body.endpoint));
    if (!alarm) return error('Für dieses Gerät ist kein Alarm gespeichert.', 404);
    if (!env.TANKERKOENIG_API_KEY) return error('Ohne Tankerkönig-Schlüssel gibt es keine Live-Preise für den Alarm.', 503);
    const now = new Date();
    if (alarm.lastTestAt && now - new Date(alarm.lastTestAt) < TEST_GAP_MS) {
      return error('Bitte zwei Minuten bis zur nächsten Probe warten.', 429);
    }
    const { stations } = await areaStations(areaKey(alarm), env.TANKERKOENIG_API_KEY);
    const found = cheapestFor(alarm, stations);
    if (!found) return error(`Im Umkreis von ${alarm.radiusKm} km ist gerade keine Tankstelle geöffnet.`, 404);
    const message = buildMessage(alarm, found, 'test', { ...berlinClock(now), iso: now.toISOString() });
    const status = await sendPush(alarm.subscription, message, { vapid: await vapidKeys(env), subject: vapidSubject(env, request) });
    if (status === 404 || status === 410) {
      await deleteAlarm(store, alarm.id);
      return error('Das Push-Abo dieses Geräts ist abgelaufen. Bitte den Alarm neu einschalten.', 410);
    }
    await saveAlarm(store, { ...alarm, lastTestAt: now.toISOString(), lastMessage: message });
    if (status < 200 || status >= 300) return error(`Der Push-Dienst hat die Mitteilung abgelehnt (Status ${status}).`, 502);
    return json({ sent: true, message });
  } catch (err) {
    return fail(err);
  }
}
