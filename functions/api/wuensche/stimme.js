import { json, error } from '../../../lib/http.js';
import { kv } from '../../../lib/alarm-store.js';
import { fail } from '../alarm/index.js';
import { publicWunsch } from './index.js';
import {
  isVoter, isWunschId, sha, loadWunsch, saveWunsch, toggleStimme, overLimit, LIMIT_STIMMEN_PRO_TAG,
} from '../../../lib/wuensche.js';

// POST /api/wuensche/stimme  Body: { id, voter } → Stimme für einen Wunsch an/aus.
// Pro Gerät zählt eine Stimme; gespeichert wird nur ein Hash der zufälligen Gerätekennung.
export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => null);
    if (!isWunschId(body?.id)) return error('Unbekannter Wunsch.');
    if (!isVoter(body?.voter)) return error('Gerätekennung fehlt. Bitte Seite neu laden.');
    const store = kv(env);
    const w = await loadWunsch(store, body.id);
    if (!w || w.status === 'pruefung') return error('Diesen Wunsch gibt es nicht (mehr).', 404);
    if (await overLimit(store, request, 'stimme', LIMIT_STIMMEN_PRO_TAG)) {
      return error('Für heute hast du genug abgestimmt. Morgen wieder!', 429);
    }
    const { stimmen, gestimmt } = toggleStimme(w.stimmen || [], await sha(`voter|${body.voter}`));
    const neu = { ...w, stimmen };
    await saveWunsch(store, neu);
    return json({ wunsch: publicWunsch(neu), gestimmt });
  } catch (err) {
    return fail(err);
  }
}
