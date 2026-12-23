import { json, error } from '../../../lib/http.js';
import { kv } from '../../../lib/alarm-store.js';
import { cached } from '../../../lib/cache.js';
import { melde } from '../../../lib/betreiber.js';
import { fail } from '../alarm/index.js';
import {
  parseWunsch, listWuensche, oeffentlich, saveWunsch, newId, sha, overLimit, LIMIT_WUENSCHE_PRO_TAG,
} from '../../../lib/wuensche.js';

// GET  /api/wuensche  → alle freigeschalteten Wünsche mit Stimmenzahl, Status und Antwort (öffentlich, 60 s zwischengespeichert)
// POST /api/wuensche  → neuen Wunsch einreichen. Body: { titel, text, kategorie, voter }
//                        Er ist erst öffentlich (und wird erst GitHub-Issue), wenn der Betreiber ihn freischaltet.

export async function onRequestGet({ env }) {
  try {
    const store = kv(env);
    const { value, cachedAt } = await cached('wuensche:v1', 60, async () => oeffentlich(await listWuensche(store)));
    return json({ wuensche: value, stand: cachedAt });
  } catch (err) {
    return fail(err);
  }
}

const MELDUNG = { erzeuger: '🌾 Erzeuger vorgeschlagen', fehler: '🔧 Problem gemeldet' };

export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    const body = await request.json().catch(() => null);
    const parsed = parseWunsch(body);
    if (parsed.error) return error(parsed.error);
    const store = kv(env);
    if (await overLimit(store, request, 'wunsch', LIMIT_WUENSCHE_PRO_TAG)) {
      return error('Danke für deinen Eifer! Für heute ist das Limit an neuen Wünschen erreicht. Morgen geht es weiter.', 429);
    }
    const now = new Date().toISOString();
    const voterHash = await sha(`voter|${body.voter}`);
    const w = {
      id: newId(),
      ...parsed.value,
      status: 'pruefung',
      antwort: '',
      stimmen: [voterHash], // wer einreicht, stimmt automatisch mit
      autor: voterHash,
      createdAt: now,
      updatedAt: now,
      issue: null,
    };
    await saveWunsch(store, w);
    await melde(context, { title: MELDUNG[w.kategorie] || '💡 Neuer Wunsch', body: `${w.titel}. Im „Betrieb“ kannst du ihn freischalten.`, tag: `wunsch-${w.id}` });
    return json({ wunsch: publicWunsch(w) }, { status: 201 });
  } catch (err) {
    return fail(err);
  }
}

export function publicWunsch(w) {
  return {
    id: w.id, titel: w.titel, text: w.text, kategorie: w.kategorie, status: w.status, antwort: w.antwort || '', name: w.name || '',
    stimmen: Array.isArray(w.stimmen) ? w.stimmen.length : w.stimmen, createdAt: w.createdAt, updatedAt: w.updatedAt,
  };
}
