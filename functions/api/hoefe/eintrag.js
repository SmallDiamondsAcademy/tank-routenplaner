import { json, error, leseJson } from '../../../lib/http.js';
import { kv } from '../../../lib/alarm-store.js';
import { fail } from '../alarm/index.js';
import { parseSchluessel, geheimHash, loadHof, saveHof, deleteHof, parseHof, fuerBesitzer, datenUebernehmen, loadIndex, parseDruckanfrage, naechsteAenderung, DRUCK_ARTEN } from '../../../lib/hoefe.js';
import { melde } from '../../../lib/betreiber.js';
import { zaehlerstand } from '../../../lib/hof-zaehler.js';
import { druckHtml, DRUCK_FORMATE } from '../../../lib/hof-seite.js';

// Für den Hof selbst, mit dem Schlüssel aus dem Bearbeitungslink im Header "x-hof-schluessel" ("<id>.<geheim>").
// GET  /api/hoefe/eintrag → eigener Eintrag mit Status (sichtbar, wird angeschaut, ausgeblendet)
//   dazu `scans`: wie oft die gedruckten QR-Codes gescannt wurden (anonym gezählt)
// GET  /api/hoefe/eintrag?druck=a4|aufsteller|aufkleber → fertige Druckvorlage (HTML)
// POST /api/hoefe/eintrag  Body: Formularfelder → Änderung speichern; { loeschen: true } → Eintrag löschen
//   { druckanfrage: { was, anzahl, hinweis } } → Anfrage „drucken lassen“ an den Betreiber
//   Änderungen sind sofort sichtbar (Ausnahmen: siehe datenUebernehmen in lib/hoefe.js).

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

export async function onRequestPost(context) {
  const { request, env } = context;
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
      if (!hof.druckanfrage?.offen) {
        await melde(context, { title: '🖨 Neue Druck-Anfrage', body: `${hof.daten.name}, ${hof.daten.ort}: ${d.value.anzahl} × ${DRUCK_ARTEN[d.value.was]}.`, tag: `druck-${hof.id}` });
      }
      return json({ hof: fuerBesitzer(neu) });
    }
    const parsed = parseHof(body);
    if (parsed.error) return error(parsed.error);
    const neu = {
      ...hof, email: parsed.value.email, specials: parsed.value.specials, feste: parsed.value.feste, aenderungen, updatedAt: new Date().toISOString(),
      ...datenUebernehmen(hof, parsed.value.daten, await loadIndex(store)),
    };
    await saveHof(store, neu);
    // Nur Sonderfälle melden, normale Änderungen stehen in der täglichen Zusammenfassung.
    if ((neu.entwurf && !hof.entwurf) || (neu.status === 'pruefung' && hof.status === 'abgelehnt')) {
      await melde(context, { title: '🌾 Bitte kurz anschauen', body: `${hof.daten.name}, ${hof.daten.ort}: ${neu.entwurf ? 'Name oder Karteneintrag gehören dort schon einem anderen Hof.' : 'Der ausgeblendete Hof hat seinen Eintrag überarbeitet.'}`, tag: `hof-${hof.id}` });
    }
    return json({ hof: fuerBesitzer(neu) });
  } catch (err) {
    return fail(err);
  }
}
