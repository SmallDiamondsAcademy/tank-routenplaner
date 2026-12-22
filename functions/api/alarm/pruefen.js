import { json, error } from '../../../lib/http.js';
import { areaKey, berlinClock, cheapestFor, decide, buildMessage } from '../../../lib/alarm.js';
import { sendPush } from '../../../lib/webpush.js';
import { kv, listAlarmIds, loadAlarm, saveAlarm, deleteAlarm, vapidKeys, vapidSubject, areaStations } from '../../../lib/alarm-store.js';
import { tagesbericht } from '../../../lib/betreiber.js';
import { fail } from './index.js';

// POST /api/alarm/pruefen → prüft alle Alarme und verschickt fällige Mitteilungen.
// Wird von einem zeitgesteuerten GitHub-Workflow aufgerufen (.github/workflows/preis-alarm.yml).
// Braucht keinen geheimen Schlüssel: Läufe sind auf einen alle 10 Minuten begrenzt, und pro Lauf
// gehen höchstens MAX_AREAS Abfragen an Tankerkönig.
export const MIN_GAP_MS = 10 * 60 * 1000;
export const MAX_AREAS = 1; // Tankerkönig erlaubt höchstens eine Umkreissuche pro Minute

export async function onRequestPost({ request, env }) {
  try {
    const store = kv(env);
    await tagesbericht(env, request).catch(() => false); // morgendliche Zusammenfassung an den Betreiber
    if (!env.TANKERKOENIG_API_KEY) return error('Ohne Tankerkönig-Schlüssel gibt es keine Live-Preise für den Alarm.', 503);
    const now = new Date();
    const lauf = (await store.get('meta:lauf', 'json')) || { count: 0 };
    if (lauf.at && now - new Date(lauf.at) < MIN_GAP_MS) return json({ skipped: true, lastRun: lauf.at });
    await store.put('meta:lauf', JSON.stringify({ at: now.toISOString(), count: lauf.count + 1 }));

    const clock = { ...berlinClock(now), iso: now.toISOString() };
    const alarms = (await Promise.all((await listAlarmIds(store)).map((id) => loadAlarm(store, id)))).filter(Boolean);
    const byArea = new Map();
    for (const a of alarms) {
      const key = areaKey(a);
      if (!byArea.has(key)) byArea.set(key, []);
      byArea.get(key).push(a);
    }
    // Mehr Gebiete als erlaubt: reihum, jeder Lauf nimmt die nächsten.
    const areas = [...byArea.keys()].sort();
    const start = areas.length > MAX_AREAS ? (lauf.count * MAX_AREAS) % areas.length : 0;
    const picked = areas.length > MAX_AREAS
      ? Array.from({ length: MAX_AREAS }, (_, i) => areas[(start + i) % areas.length])
      : areas;

    const vapid = await vapidKeys(env);
    const subject = vapidSubject(env, request);
    const result = { alarms: alarms.length, areas: areas.length, checked: 0, sent: 0, removed: 0, errors: 0 };
    for (const area of picked) {
      let stations;
      try {
        ({ stations } = await areaStations(area, env.TANKERKOENIG_API_KEY));
      } catch {
        result.errors++;
        continue;
      }
      for (const alarm of byArea.get(area)) {
        result.checked++;
        const found = cheapestFor(alarm, stations);
        const { notify, kind, state } = decide(alarm, found?.best, clock);
        let next = { ...alarm, state };
        if (notify) {
          const message = buildMessage(alarm, found, kind, clock);
          const status = await sendPush(alarm.subscription, message, { vapid, subject }).catch(() => 0);
          if (status === 404 || status === 410) {
            await deleteAlarm(store, alarm.id);
            result.removed++;
            continue;
          }
          if (status >= 200 && status < 300) {
            result.sent++;
            next = { ...next, lastMessage: message };
          } else {
            result.errors++;
            next = { ...alarm }; // Beim nächsten Lauf erneut versuchen.
          }
        }
        if (JSON.stringify(next) !== JSON.stringify(alarm)) await saveAlarm(store, next);
      }
    }
    return json(result);
  } catch (err) {
    return fail(err);
  }
}
