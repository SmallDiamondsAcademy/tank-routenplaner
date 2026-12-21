import { json, error } from '../../../lib/http.js';
import { kv } from '../../../lib/alarm-store.js';
import { fail } from '../alarm/index.js';
import { isAdmin } from '../../../lib/wuensche.js';
import { isHofId, loadHof, saveHof, deleteHof, listHoefe, fuerAdmin, sofortStand } from '../../../lib/hoefe.js';
import { listMeldungen, meldungenLoeschen } from '../../../lib/hof-meldungen.js';

// Nur für den Betreiber (Header "x-admin-key" = Secret WUENSCHE_ADMIN_KEY, wie bei der Wunschbox).
// GET  /api/hoefe/admin → alle Einträge, zu prüfende (neu oder geändert) mit allen Daten
// POST /api/hoefe/admin  Body: { id, aktion, grund? }
//   aktion: freischalten | ablehnen | aenderung-uebernehmen | aenderung-verwerfen | sperren | loeschen
//         | special-entfernen (mit specialId: nimmt ein unpassendes Special heraus)
//         | sofort-pause (Specials und Termine ausblenden, neue erst nach Prüfung) | sofort-zeigen (wieder zeigen)
//         | meldung-erledigt (Meldungen geprüft, alles in Ordnung)
//         | druck-erledigt (Anfrage „drucken lassen“ ist beantwortet)

const AKTIONEN = ['freischalten', 'ablehnen', 'aenderung-uebernehmen', 'aenderung-verwerfen', 'sperren', 'loeschen', 'special-entfernen', 'druck-erledigt', 'fest-entfernen', 'sofort-pause', 'sofort-zeigen', 'meldung-erledigt'];

function guard(request, env) {
  if (!env?.WUENSCHE_ADMIN_KEY) return error('Der Admin-Zugang ist noch nicht eingerichtet: In Cloudflare fehlt das Secret WUENSCHE_ADMIN_KEY.', 503);
  if (!isAdmin(request, env)) return error('Falscher Admin-Schlüssel.', 401);
  return null;
}

export async function onRequestGet({ request, env }) {
  try {
    const denied = guard(request, env);
    if (denied) return denied;
    const store = kv(env);
    const [liste, meldungen] = await Promise.all([listHoefe(store), listMeldungen(store)]);
    // Volle Daten nur für die, die gerade eine Entscheidung brauchen; der Rest kommt aus den Metadaten.
    // Höfe mit laufenden Specials ebenfalls, damit der Betreiber Unpassendes herausnehmen kann.
    const offen = await Promise.all(liste.filter((h) => h.status === 'pruefung' || h.entwurf || h.specials || h.druck || h.feste || h.sofortPause || meldungen.has(h.id)).map((h) => loadHof(store, h.id)));
    const voll = new Map(offen.filter(Boolean).map((h) => [h.id, fuerAdmin(h)]));
    return json({ hoefe: liste.map((h) => ({ ...(voll.get(h.id) || h), ...(meldungen.has(h.id) ? { meldung: meldungen.get(h.id) } : {}) })) });
  } catch (err) {
    return fail(err);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const denied = guard(request, env);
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
    const neu = { ...hof, ...(['druck-erledigt', 'sofort-pause', 'sofort-zeigen', 'meldung-erledigt'].includes(body.aktion) ? {} : { updatedAt: new Date().toISOString() }) };
    if (body.aktion === 'freischalten') Object.assign(neu, { status: 'aktiv', grund: '' });
    if (body.aktion === 'ablehnen' || body.aktion === 'sperren') Object.assign(neu, { status: 'abgelehnt', grund, entwurf: null });
    if (body.aktion === 'aenderung-uebernehmen' && hof.entwurf) Object.assign(neu, { daten: hof.entwurf, entwurf: null, grund: '' });
    if (body.aktion === 'aenderung-verwerfen') Object.assign(neu, { entwurf: null, grund });
    if (body.aktion === 'druck-erledigt' && hof.druckanfrage) neu.druckanfrage = { ...hof.druckanfrage, offen: false };
    if (body.aktion === 'special-entfernen') neu.specials = (hof.specials || []).filter((s) => s.id !== body.specialId);
    if (body.aktion === 'fest-entfernen') neu.feste = (hof.feste || []).filter((f) => f.id !== body.festId);
    if (body.aktion === 'sofort-pause') neu.sofortPause = true;
    if (body.aktion === 'sofort-zeigen' || body.aktion === 'meldung-erledigt') Object.assign(neu, { sofortPause: false, sofortGeprueft: sofortStand(hof) });
    if (['sofort-pause', 'sofort-zeigen', 'meldung-erledigt', 'sperren'].includes(body.aktion)) await meldungenLoeschen(store, hof.id);
    await saveHof(store, neu);
    return json({ hof: fuerAdmin(neu) });
  } catch (err) {
    return fail(err);
  }
}
