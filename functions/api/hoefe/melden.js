import { json, error, leseJson } from '../../../lib/http.js';
import { kv } from '../../../lib/alarm-store.js';
import { melde } from '../../../lib/betreiber.js';
import { GRUENDE } from '../../../public/hof-melden-core.js';
import { fail } from '../alarm/index.js';
import { isHofId, loadHof, saveHof, sofortStand, GRUND_GEMELDET } from '../../../lib/hoefe.js';
import { istGrund, meldenErlaubt, meldungZaehlen, genugFuerPause, genugZumAusblenden } from '../../../lib/hof-meldungen.js';

// POST /api/hoefe/melden  Body: { id, grund } → anonyme Meldung zu einem freigeschalteten Hof (Gründe: hof-melden-core.js).
export async function onRequestPost(context) {
  const { request, env } = context;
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
      const wer = `${hof.daten.name}, ${hof.daten.ort}`;
      if (hof.ungeprueft && genugZumAusblenden(m)) {
        // Diesen Hof hat noch niemand bestätigt: ganz ausblenden, bis der Betreiber geschaut hat.
        await saveHof(store, { ...hof, status: 'pruefung', grund: GRUND_GEMELDET });
        await melde(context, { title: '🚩 Hof ausgeblendet, bitte anschauen', body: `${wer} wurde mehrfach gemeldet und ist bis dahin nicht zu sehen.`, tag: `meldung-${hof.id}` });
      } else if (m.anzahl === 1) {
        await melde(context, { title: '🚩 Ein Hof wurde gemeldet', body: `${wer}: ${GRUENDE[body.grund]}.`, tag: `meldung-${hof.id}` });
      }
      if (!hof.ungeprueft && genugFuerPause(m) && !hof.sofortPause && (hof.specials?.length || hof.feste?.length) && hof.sofortGeprueft !== stand) {
        await saveHof(store, { ...hof, sofortPause: true });
      }
    }
    return json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}
