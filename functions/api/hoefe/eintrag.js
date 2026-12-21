import { json, error } from '../../../lib/http.js';
import { kv } from '../../../lib/alarm-store.js';
import { fail } from '../alarm/index.js';
import { parseSchluessel, geheimHash, loadHof, saveHof, deleteHof, parseHof, fuerBesitzer, gleicheDaten } from '../../../lib/hoefe.js';

// Für den Hof selbst, mit dem Schlüssel aus dem Bearbeitungslink im Header "x-hof-schluessel" ("<id>.<geheim>").
// GET  /api/hoefe/eintrag → eigener Eintrag mit Status (in Prüfung, freigeschaltet, abgelehnt) und offener Änderung
// POST /api/hoefe/eintrag  Body: Formularfelder → Änderung speichern; { loeschen: true } → Eintrag löschen
//   Noch nicht freigeschaltet: die Änderung ersetzt den Eintrag direkt.
//   Schon freigeschaltet: die Änderung wartet als Entwurf, bis der Betreiber sie übernimmt.

async function eigenerHof(request, env) {
  const s = parseSchluessel(request.headers.get('x-hof-schluessel'));
  if (!s) return { antwort: error('Der Bearbeitungslink ist unvollständig.', 401) };
  const store = kv(env);
  const hof = await loadHof(store, s.id);
  if (!hof || hof.schluessel !== await geheimHash(s.geheim)) {
    return { antwort: error('Diesen Eintrag gibt es nicht (mehr), oder der Link stimmt nicht.', 404) };
  }
  return { store, hof };
}

export async function onRequestGet({ request, env }) {
  try {
    const { antwort, hof } = await eigenerHof(request, env);
    return antwort || json({ hof: fuerBesitzer(hof) });
  } catch (err) {
    return fail(err);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const { antwort, hof, store } = await eigenerHof(request, env);
    if (antwort) return antwort;
    const body = await request.json().catch(() => null);
    if (body?.loeschen === true) {
      await deleteHof(store, hof);
      return json({ geloescht: true });
    }
    const parsed = parseHof(body);
    if (parsed.error) return error(parsed.error);
    const neu = { ...hof, email: parsed.value.email, specials: parsed.value.specials, feste: parsed.value.feste, updatedAt: new Date().toISOString() };
    // Specials und Hoffeste gelten sofort. Die übrigen Daten eines freigeschalteten Hofs warten als Entwurf auf Freigabe,
    // aber nur, wenn sich daran wirklich etwas geändert hat.
    if (hof.status === 'aktiv') {
      if (gleicheDaten(parsed.value.daten, hof.daten)) neu.entwurf = null;
      else if (!gleicheDaten(parsed.value.daten, hof.entwurf)) neu.entwurf = parsed.value.daten;
    }
    else Object.assign(neu, { daten: parsed.value.daten, entwurf: null, status: 'pruefung', grund: '' });
    await saveHof(store, neu);
    return json({ hof: fuerBesitzer(neu) });
  } catch (err) {
    return fail(err);
  }
}
