// Speicher für Preis-Alarme in Cloudflare KV (Binding "ALARME") und VAPID-Schlüssel für Web Push.
import { generateVapidKeys } from './webpush.js';
import { stationsNear } from './tankerkoenig.js';
import { cached } from './cache.js';
import { QUERY_RADIUS_KM, areaCenter } from './alarm.js';

export class AlarmSetupError extends Error {
  constructor() {
    super('Der Preis-Alarm ist noch nicht eingerichtet: In Cloudflare Pages fehlt der KV-Speicher mit dem Namen ALARME.');
    this.name = 'AlarmSetupError';
  }
}

export function kv(env) {
  if (!env?.ALARME) throw new AlarmSetupError();
  return env.ALARME;
}

const ALARM_TTL_S = 180 * 24 * 3600; // Alarme ohne Lebenszeichen werden nach 180 Tagen automatisch gelöscht.

export async function loadAlarm(store, id) {
  return store.get(`alarm:${id}`, 'json');
}

export async function saveAlarm(store, alarm) {
  await store.put(`alarm:${alarm.id}`, JSON.stringify(alarm), { expirationTtl: ALARM_TTL_S });
}

export async function deleteAlarm(store, id) {
  await store.delete(`alarm:${id}`);
}

export async function listAlarmIds(store) {
  const ids = [];
  let cursor;
  do {
    const page = await store.list({ prefix: 'alarm:', cursor });
    ids.push(...page.keys.map((k) => k.name.slice('alarm:'.length)));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return ids;
}

// VAPID-Schlüssel: aus den Secrets VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY, sonst einmalig erzeugt und in KV abgelegt.
export async function vapidKeys(env) {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
  const store = kv(env);
  const saved = await store.get('meta:vapid', 'json');
  if (saved?.publicKey && saved?.privateKey) return saved;
  const keys = await generateVapidKeys();
  await store.put('meta:vapid', JSON.stringify(keys));
  return keys;
}

export function vapidSubject(env, request) {
  return env.VAPID_SUBJECT || new URL(request.url).origin;
}

// Tankstellen eines Gebiets. Über den gemeinsamen Cache, damit der geteilte Tankerkönig-Schlüssel geschont wird.
export async function areaStations(area, apiKey, ttlSeconds = 600) {
  const { fuel, lat, lng } = areaCenter(area);
  const { value, cachedAt } = await cached(`tk:v1:list:${fuel}:${lat}:${lng}:${QUERY_RADIUS_KM}`, ttlSeconds,
    () => stationsNear([lng, lat], { fuel, radiusKm: QUERY_RADIUS_KM, apiKey }));
  return { stations: value, cachedAt };
}
