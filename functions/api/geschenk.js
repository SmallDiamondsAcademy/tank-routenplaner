import { json, error, leseJson } from '../../lib/http.js';
import { kv } from '../../lib/alarm-store.js';
import { overLimit, unterGesamtlimit } from '../../lib/wuensche.js';
import { fail } from './alarm/index.js';

// Ablage für kurze Geschenk-Links. Der Server bekommt nur verschlüsselte Daten; der Schlüssel steht im Link hinter dem #
// und kommt hier nie an (public/geschenk-kurz.js). Speicher: KV "geschenk:<Kennung>", verfällt von selbst.
const ID = /^[\w-]{22}$/;
const DATEN = /^[\w-]{40,8500}$/;
export const GILT_TAGE = 92; // drei Monate, danach schickt man einfach ein neues
const PRO_ANSCHLUSS = 30;
const GESAMT = 150; // drei Schreibvorgänge je Geschenk, KV erlaubt 1.000 am Tag. Darüber verschickt die App den langen Link.
const key = (id) => `geschenk:${id}`;

export async function onRequestPost({ request, env }) {
  try {
    const { id, daten } = (await leseJson(request, 9000)) || {};
    if (typeof id !== 'string' || !ID.test(id) || typeof daten !== 'string' || !DATEN.test(daten)) return error('Das Geschenk ist nicht lesbar.');
    const store = kv(env);
    if (await overLimit(store, request, 'geschenk', PRO_ANSCHLUSS) || !(await unterGesamtlimit(store, 'geschenk', GESAMT))) return error('Für heute sind genug Geschenke unterwegs.', 429);
    // Nicht vorher nachsehen, ob es die Kennung schon gibt: KV merkt sich ein „gibt es nicht“ bis zu einer Minute,
    // und das Geschenk ließe sich so lange nicht öffnen. Dieselbe Kennung kann nur nutzen, wer den Link kennt.
    await store.put(key(id), daten, { expirationTtl: GILT_TAGE * 86400 });
    return json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}

export async function onRequestGet({ request, env }) {
  try {
    const id = new URL(request.url).searchParams.get('id') || '';
    const daten = ID.test(id) ? await kv(env).get(key(id)) : null;
    return daten ? json({ daten }) : error('Dieses Geschenk ist abgelaufen oder existiert nicht mehr.', 404);
  } catch (err) {
    return fail(err);
  }
}
