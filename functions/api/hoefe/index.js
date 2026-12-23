import { json, error, leseJson } from '../../../lib/http.js';
import { kv } from '../../../lib/alarm-store.js';
import { overLimit, unterGesamtlimit } from '../../../lib/wuensche.js';
import { fail } from '../alarm/index.js';
import { melde } from '../../../lib/betreiber.js';
import { parseHof, neuerHof, saveHof, loadIndex, istDoppelt, LIMIT_PRO_TAG, LIMIT_GESAMT } from '../../../lib/hoefe.js';

// POST /api/hoefe → Hof eintragen (ohne Konto). Body: Formularfelder, siehe parseHof.
// Antwort: { id, schluessel } – der Schlüssel steckt im Bearbeitungslink und wird nur dieses eine Mal gezeigt.
// Der Eintrag ist sofort öffentlich (Ausnahme: gleicher Name am gleichen Ort). Der Betreiber bekommt eine Nachricht.
export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    const body = await leseJson(request);
    const parsed = parseHof(body);
    if (parsed.error) return error(parsed.error);
    const store = kv(env);
    if (await overLimit(store, request, 'hof', LIMIT_PRO_TAG)) {
      return error('Für heute sind von diesem Anschluss genug Erzeuger eingetragen. Morgen geht es weiter.', 429);
    }
    if (!(await unterGesamtlimit(store, 'hof', LIMIT_GESAMT))) {
      return error('Heute haben sich schon sehr viele Erzeuger eingetragen. Bitte versuch es morgen noch einmal.', 429);
    }
    const { hof, schluessel } = await neuerHof(parsed.value, { doppelt: istDoppelt(await loadIndex(store), parsed.value.daten) });
    await saveHof(store, hof);
    const wer = `${hof.daten.name}, ${hof.daten.ort}`;
    await melde(context, hof.status === 'aktiv'
      ? { title: '🌾 Neuer Erzeuger in der Goldroute', body: `${wer}. Er ist schon sichtbar. Wenn du Zeit hast: anrufen und im „Betrieb“ bestätigen.`, tag: `hof-${hof.id}` }
      : { title: '🌾 Neuer Erzeuger, bitte kurz anschauen', body: `${wer}. Er ist dort vielleicht schon eingetragen.`, tag: `hof-${hof.id}` });
    return json({ id: hof.id, status: hof.status, schluessel }, { status: 201 });
  } catch (err) {
    return fail(err);
  }
}
