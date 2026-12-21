import { json, error, leseJson } from '../../../lib/http.js';
import { kv } from '../../../lib/alarm-store.js';
import { fail } from '../alarm/index.js';
import { parseSchluessel, geheimHash, loadHof, saveHof, deleteHof, parseHof, fuerBesitzer, gleicheDaten, parseDruckanfrage, naechsteAenderung } from '../../../lib/hoefe.js';
import { zaehlerstand } from '../../../lib/hof-zaehler.js';
import { druckHtml, DRUCK_FORMATE } from '../../../lib/hof-seite.js';

// Für den Hof selbst, mit dem Schlüssel aus dem Bearbeitungslink im Header "x-hof-schluessel" ("<id>.<geheim>").
// GET  /api/hoefe/eintrag → eigener Eintrag mit Status (in Prüfung, freigeschaltet, abgelehnt) und offener Änderung
//   dazu `scans`: wie oft die gedruckten QR-Codes gescannt wurden (anonym gezählt)
// GET  /api/hoefe/eintrag?druck=a4|aufsteller|aufkleber → fertige Druckvorlage (HTML), auch schon vor der Freischaltung
// POST /api/hoefe/eintrag  Body: Formularfelder → Änderung speichern; { loeschen: true } → Eintrag löschen
//   { druckanfrage: { was, anzahl, hinweis } } → Anfrage „drucken lassen“ an den Betreiber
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
    const { antwort, hof, store } = await eigenerHof(request, env);
    if (antwort) return antwort;
    const druck = new URL(request.url).searchParams.get('druck');
    if (druck) {
      if (!DRUCK_FORMATE.includes(druck)) return error('Unbekannte Druckvorlage.');
      const h = { id: hof.id, ...(hof.status === 'aktiv' ? hof.daten : hof.entwurf || hof.daten) };
      return new Response(druckHtml(h, { origin: new URL(request.url).origin, format: druck }), {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    const scans = await zaehlerstand(store, hof.id).catch(() => null);
    return json({ hof: fuerBesitzer(hof), scans });
  } catch (err) {
    return fail(err);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const { antwort, hof, store } = await eigenerHof(request, env);
    if (antwort) return antwort;
    const body = await leseJson(request);
    if (body?.loeschen === true) {
      await deleteHof(store, hof);
      return json({ geloescht: true });
    }
    const aenderungen = naechsteAenderung(hof);
    if (!aenderungen) return error('Für heute hast du deinen Eintrag oft genug geändert. Morgen geht es weiter.', 429);
    if (body?.druckanfrage) {
      const d = parseDruckanfrage(body.druckanfrage);
      if (d.error) return error(d.error);
      const neu = { ...hof, druckanfrage: d.value, aenderungen };
      await saveHof(store, neu);
      return json({ hof: fuerBesitzer(neu) });
    }
    const parsed = parseHof(body);
    if (parsed.error) return error(parsed.error);
    const neu = { ...hof, email: parsed.value.email, specials: parsed.value.specials, feste: parsed.value.feste, aenderungen, updatedAt: new Date().toISOString() };
    // Specials und Hoffeste gelten sofort. Die übrigen Daten eines freigeschalteten Hofs warten als Entwurf auf Freigabe,
    // aber nur, wenn sich daran wirklich etwas geändert hat. Sind sie angehalten (sofortPause), bleiben sie es, bis der Betreiber sie zeigt.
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
