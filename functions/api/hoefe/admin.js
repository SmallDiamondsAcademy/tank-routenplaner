import { json, error } from '../../../lib/http.js';
import { kv } from '../../../lib/alarm-store.js';
import { fail } from '../alarm/index.js';
import { adminSperre } from '../../../lib/betreiber.js';
import { listZaehler } from '../../../lib/hof-zaehler.js';
import { isHofId, loadHof, saveHof, deleteHof, listHoefe, fuerAdmin, sofortStand, mitDaten } from '../../../lib/hoefe.js';
import { bestaetigen } from '../../../lib/hof-bestaetigung.js';
import { listMeldungen, meldungenLoeschen } from '../../../lib/hof-meldungen.js';

// Nur für den Betreiber (Header "x-admin-key" = Secret WUENSCHE_ADMIN_KEY, wie bei der Wunschbox).
// GET  /api/hoefe/admin → alle Einträge mit QR-Scans; wo der Betreiber etwas entscheiden soll, mit allen Daten
// GET  /api/hoefe/admin?id=… → ein Eintrag mit allen Daten
// POST /api/hoefe/admin  Body: { id, aktion, grund? }
//   aktion: freischalten | ablehnen | aenderung-uebernehmen | aenderung-verwerfen | sperren | loeschen
//         | special-entfernen (mit specialId: nimmt ein unpassendes Special heraus)
//         | sofort-pause (Specials und Termine ausblenden, neue erst nach Prüfung) | sofort-zeigen (wieder zeigen)
//         | meldung-erledigt (Meldungen geprüft, alles in Ordnung)
//         | bestaetigen (Betreiber hat den Hof angerufen oder seine Webseite verglichen) | bestaetigung-weg
//         | druck-erledigt (Anfrage „drucken lassen“ ist beantwortet)

const AKTIONEN = ['freischalten', 'ablehnen', 'aenderung-uebernehmen', 'aenderung-verwerfen', 'sperren', 'loeschen', 'special-entfernen', 'druck-erledigt', 'fest-entfernen', 'sofort-pause', 'sofort-zeigen', 'meldung-erledigt', 'bestaetigen', 'bestaetigung-weg'];

export async function onRequestGet({ request, env }) {
  try {
    const denied = adminSperre(request, env);
    if (denied) return denied;
    const store = kv(env);
    const id = new URL(request.url).searchParams.get('id');
    if (id) {
      const hof = isHofId(id) ? await loadHof(store, id) : null;
      return hof ? json({ hof: fuerAdmin(hof) }) : error('Diesen Eintrag gibt es nicht mehr.', 404);
    }
    const [liste, meldungen, scans] = await Promise.all([listHoefe(store), listMeldungen(store), listZaehler(store)]);
    // Volle Daten nur für die, die gerade eine Entscheidung brauchen; der Rest kommt aus den Metadaten.
    const offen = await Promise.all(liste.filter((h) => h.status === 'pruefung' || h.entwurf || h.druck || h.sofortPause || h.webFund || meldungen.has(h.id)).map((h) => loadHof(store, h.id)));
    const voll = new Map(offen.filter(Boolean).map((h) => [h.id, fuerAdmin(h)]));
    return json({ hoefe: liste.map((h) => ({ ...h, ...voll.get(h.id), scans: scans.get(h.id) || { gesamt: 0, monat: 0 }, ...(meldungen.has(h.id) ? { meldung: meldungen.get(h.id) } : {}) })) });
  } catch (err) {
    return fail(err);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const denied = adminSperre(request, env);
    if (denied) return denied;
    const body = await request.json().catch(() => null);
    if (!isHofId(body?.id) || !AKTIONEN.includes(body?.aktion)) return error('Unbekannter Eintrag oder unbekannte Aktion.');
    const store = kv(env);
    const hof = await loadHof(store, body.id);
    if (!hof) return error('Diesen Eintrag gibt es nicht mehr.', 404);
    if (body.aktion === 'loeschen') {
      await deleteHof(store, hof);
      return json({ geloescht: true });
    }
    const grund = String(body.grund ?? '').trim().slice(0, 300);
    let neu = { ...hof, ...(['druck-erledigt', 'sofort-pause', 'sofort-zeigen', 'meldung-erledigt', 'bestaetigen', 'bestaetigung-weg'].includes(body.aktion) ? {} : { updatedAt: new Date().toISOString() }) };
    if (body.aktion === 'freischalten') Object.assign(neu, { status: 'aktiv', grund: '', ungeprueft: false });
    // „Alles in Ordnung“: Ein durch Meldungen ausgeblendeter Hof ist wieder da und kann so nicht noch einmal verschwinden.
    if (body.aktion === 'meldung-erledigt') Object.assign(neu, { ungeprueft: false, ...(hof.status === 'pruefung' ? { status: 'aktiv', grund: '' } : {}) });
    if (body.aktion === 'ablehnen' || body.aktion === 'sperren') Object.assign(neu, { status: 'abgelehnt', grund, entwurf: null });
    if (body.aktion === 'aenderung-uebernehmen' && hof.entwurf) neu = mitDaten(neu, { daten: hof.entwurf, entwurf: null, grund: '' });
    if (body.aktion === 'aenderung-verwerfen') Object.assign(neu, { entwurf: null, grund });
    // Wer bestätigt ist, darf auch zu sehen sein. Nur bewusst ausgeblendete Höfe bleiben ausgeblendet.
    if (body.aktion === 'bestaetigen') neu = { ...bestaetigen(neu, hof.webFund ? 'webseite' : 'anruf'), ...(hof.status === 'pruefung' ? { status: 'aktiv', grund: '' } : {}) };
    if (body.aktion === 'bestaetigung-weg') Object.assign(neu, { bestaetigt: null, webFund: null, ungeprueft: true });
    if (body.aktion === 'druck-erledigt' && hof.druckanfrage) neu.druckanfrage = { ...hof.druckanfrage, offen: false };
    if (body.aktion === 'special-entfernen') neu.specials = (hof.specials || []).filter((s) => s.id !== body.specialId);
    if (body.aktion === 'fest-entfernen') neu.feste = (hof.feste || []).filter((f) => f.id !== body.festId);
    if (body.aktion === 'sofort-pause') neu.sofortPause = true;
    if (body.aktion === 'sofort-zeigen' || body.aktion === 'meldung-erledigt') Object.assign(neu, { sofortPause: false, sofortGeprueft: sofortStand(hof) });
    if (['freischalten', 'sofort-pause', 'sofort-zeigen', 'meldung-erledigt', 'sperren'].includes(body.aktion)) await meldungenLoeschen(store, hof.id);
    await saveHof(store, neu);
    return json({ hof: fuerAdmin(neu) });
  } catch (err) {
    return fail(err);
  }
}
