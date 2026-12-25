import { json, error, leseJson } from '../../lib/http.js';
import { kv } from '../../lib/alarm-store.js';
import { fail } from './alarm/index.js';
import { isCoord } from '../../lib/validate.js';
import { parseHoflaeden } from '../../lib/hoflaeden.js';
import { orteInBoxen } from '../../lib/orte-daten.js';
import { zeitenErlaubt, zeitenZaehlen } from '../../lib/hof-zeiten.js';
import { HOF_ID, meldungPruefen, zeitenMeldbar } from '../../public/hof-zeiten-core.js';

const RAND = 0.001; // etwa 100 m um die Lage des Betriebs

// POST /api/hof-zeiten  Body: { id, lat, lng, tage: { Mo: [["09:00","18:00"]], Su: [] } } → anonyme Meldung der Öffnungszeiten.
// [] = an dem Tag zu, nicht genannte Tage = weiß ich nicht.
export async function onRequestPost({ request, env }) {
  try {
    const { id, lat, lng, tage } = (await leseJson(request, 2000)) || {};
    if (typeof id !== 'string' || !HOF_ID.test(id) || !isCoord([lng, lat])) return error('Diesen Betrieb kennen wir nicht.');
    const meldung = meldungPruefen(tage);
    if (!meldung) return error('Diese Zeiten können wir nicht lesen. Bitte prüf sie noch einmal.');
    // Nur Betriebe aus unseren Kartendaten, sonst könnte jemand den Speicher mit Unsinn füllen.
    const { elements } = await orteInBoxen([[lat - RAND, lng - RAND, lat + RAND, lng + RAND]], { env, request });
    const hof = parseHoflaeden(elements, [[lng, lat]], [0]).find((h) => h.id === id);
    if (!hof) return error('Diesen Betrieb kennen wir nicht.', 404);
    if (!zeitenMeldbar(hof)) return error('Zu diesem Betrieb nehmen wir keine Zeiten an.', 409);
    const store = kv(env);
    const erlaubt = await zeitenErlaubt(store, request, id);
    if (erlaubt === 'limit') return error('Für heute sind genug Meldungen eingegangen. Bitte versuch es morgen wieder.', 429);
    if (erlaubt === 'ok') await zeitenZaehlen(store, id, meldung);
    return json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}
