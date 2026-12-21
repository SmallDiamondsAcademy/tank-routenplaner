import { json, error, leseJson } from '../../../lib/http.js';
import { kv } from '../../../lib/alarm-store.js';
import { fail } from '../alarm/index.js';
import { isHofId, loadHof, saveHof, sofortStand } from '../../../lib/hoefe.js';
import { istGrund, meldenErlaubt, meldungZaehlen, genugFuerPause } from '../../../lib/hof-meldungen.js';

// POST /api/hoefe/melden  Body: { id, grund } → anonyme Meldung zu einem freigeschalteten Hof (Gründe: hof-melden-core.js).
export async function onRequestPost({ request, env }) {
  try {
    const body = await leseJson(request, 2000);
    if (!isHofId(body?.id) || !istGrund(body?.grund)) return error('Bitte wähle einen Grund aus.');
    const store = kv(env);
    const hof = await loadHof(store, body.id);
    if (hof?.status !== 'aktiv') return error('Diesen Eintrag gibt es nicht mehr.', 404);
    const erlaubt = await meldenErlaubt(store, request, hof.id);
    if (erlaubt === 'limit') return error('Für heute sind genug Meldungen eingegangen. Bitte versuch es morgen wieder.', 429);
    if (erlaubt === 'ok') {
      const m = await meldungZaehlen(store, hof.id, body.grund);
      // Was der Betreiber schon geprüft und für gut befunden hat, können Meldungen nicht noch einmal ausblenden.
      const stand = sofortStand(hof);
      if (genugFuerPause(m) && !hof.sofortPause && (hof.specials?.length || hof.feste?.length) && hof.sofortGeprueft !== stand) {
        await saveHof(store, { ...hof, sofortPause: true });
      }
    }
    return json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}
