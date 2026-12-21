import { json, error, leseJson } from '../../../lib/http.js';
import { kv } from '../../../lib/alarm-store.js';
import { overLimit, unterGesamtlimit } from '../../../lib/wuensche.js';
import { fail } from '../alarm/index.js';
import { parseHof, neuerHof, saveHof, LIMIT_PRO_TAG, LIMIT_GESAMT } from '../../../lib/hoefe.js';

// POST /api/hoefe → Hof eintragen (ohne Konto). Body: Formularfelder, siehe parseHof.
// Antwort: { id, schluessel } – der Schlüssel steckt im Bearbeitungslink und wird nur dieses eine Mal gezeigt.
// Der Eintrag ist erst öffentlich, wenn der Betreiber ihn im Reiter „Betrieb“ freischaltet.
export async function onRequestPost({ request, env }) {
  try {
    const body = await leseJson(request);
    const parsed = parseHof(body);
    if (parsed.error) return error(parsed.error);
    const store = kv(env);
    if (await overLimit(store, request, 'hof', LIMIT_PRO_TAG)) {
      return error('Für heute sind von diesem Anschluss genug Höfe eingetragen. Morgen geht es weiter.', 429);
    }
    if (!(await unterGesamtlimit(store, 'hof', LIMIT_GESAMT))) {
      return error('Heute haben sich schon sehr viele Höfe eingetragen. Bitte versuch es morgen noch einmal.', 429);
    }
    const { hof, schluessel } = await neuerHof(parsed.value);
    await saveHof(store, hof);
    return json({ id: hof.id, status: hof.status, schluessel }, { status: 201 });
  } catch (err) {
    return fail(err);
  }
}
