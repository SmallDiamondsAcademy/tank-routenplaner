import { json, error, leseJson } from '../../lib/http.js';
import { kv } from '../../lib/alarm-store.js';
import { fail } from './alarm/index.js';
import { isCoord } from '../../lib/validate.js';
import { artAus } from '../../lib/orte.js';
import { orteInBoxen } from '../../lib/orte-daten.js';
import { warenErlaubt, warenZaehlen } from '../../lib/markt-waren.js';
import { istWare, MARKT_ID } from '../../public/markt-waren-core.js';

const RAND = 0.001; // etwa 100 m um die Lage des Marktes

// POST /api/markt-waren  Body: { id, lat, lng, waren: ["gemuese", …] } → anonyme Meldung, was es auf dem Markt gibt.
export async function onRequestPost({ request, env }) {
  try {
    const body = await leseJson(request, 2000);
    const { id, lat, lng } = body || {};
    const waren = Array.isArray(body?.waren) ? [...new Set(body.waren)].filter(istWare) : [];
    if (typeof id !== 'string' || !MARKT_ID.test(id) || !isCoord([lng, lat])) return error('Diesen Markt kennen wir nicht.');
    if (!waren.length) return error('Bitte tippe an, was es dort gibt.');
    // Nur Märkte aus unseren Kartendaten, sonst könnte jemand den Speicher mit Unsinn füllen.
    const { elements } = await orteInBoxen([[lat - RAND, lng - RAND, lat + RAND, lng + RAND]], { env, request });
    if (!elements.some((el) => `osm-${el.type}-${el.id}` === id && artAus(el.tags) === 'markt')) return error('Diesen Markt kennen wir nicht.', 404);
    const store = kv(env);
    const erlaubt = await warenErlaubt(store, request, id);
    if (erlaubt === 'limit') return error('Für heute sind genug Meldungen eingegangen. Bitte versuch es morgen wieder.', 429);
    if (erlaubt === 'ok') await warenZaehlen(store, id, waren);
    return json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}
