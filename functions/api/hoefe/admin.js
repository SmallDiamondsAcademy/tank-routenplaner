import { json, error } from '../../../lib/http.js';
import { kv } from '../../../lib/alarm-store.js';
import { fail } from '../alarm/index.js';
import { isAdmin } from '../../../lib/wuensche.js';
import { isHofId, loadHof, saveHof, deleteHof, listHoefe, fuerAdmin } from '../../../lib/hoefe.js';

// Nur für den Betreiber (Header "x-admin-key" = Secret WUENSCHE_ADMIN_KEY, wie bei der Wunschbox).
// GET  /api/hoefe/admin → alle Einträge, zu prüfende (neu oder geändert) mit allen Daten
// POST /api/hoefe/admin  Body: { id, aktion, grund? }
//   aktion: freischalten | ablehnen | aenderung-uebernehmen | aenderung-verwerfen | sperren | loeschen
//         | special-entfernen (mit specialId: nimmt ein unpassendes Special heraus)
//         | druck-erledigt (Anfrage „drucken lassen“ ist beantwortet)

const AKTIONEN = ['freischalten', 'ablehnen', 'aenderung-uebernehmen', 'aenderung-verwerfen', 'sperren', 'loeschen', 'special-entfernen', 'druck-erledigt', 'fest-entfernen'];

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
    const liste = await listHoefe(store);
    // Volle Daten nur für die, die gerade eine Entscheidung brauchen; der Rest kommt aus den Metadaten.
    // Höfe mit laufenden Specials ebenfalls, damit der Betreiber Unpassendes herausnehmen kann.
    const offen = await Promise.all(liste.filter((h) => h.status === 'pruefung' || h.entwurf || h.specials || h.druck || h.feste).map((h) => loadHof(store, h.id)));
    const voll = new Map(offen.filter(Boolean).map((h) => [h.id, fuerAdmin(h)]));
    return json({ hoefe: liste.map((h) => voll.get(h.id) || h) });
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
    const neu = { ...hof, ...(body.aktion === 'druck-erledigt' ? {} : { updatedAt: new Date().toISOString() }) };
    if (body.aktion === 'freischalten') Object.assign(neu, { status: 'aktiv', grund: '' });
    if (body.aktion === 'ablehnen' || body.aktion === 'sperren') Object.assign(neu, { status: 'abgelehnt', grund, entwurf: null });
    if (body.aktion === 'aenderung-uebernehmen' && hof.entwurf) Object.assign(neu, { daten: hof.entwurf, entwurf: null, grund: '' });
    if (body.aktion === 'aenderung-verwerfen') Object.assign(neu, { entwurf: null, grund });
    if (body.aktion === 'druck-erledigt' && hof.druckanfrage) neu.druckanfrage = { ...hof.druckanfrage, offen: false };
    if (body.aktion === 'special-entfernen') neu.specials = (hof.specials || []).filter((s) => s.id !== body.specialId);
    if (body.aktion === 'fest-entfernen') neu.feste = (hof.feste || []).filter((f) => f.id !== body.festId);
    await saveHof(store, neu);
    return json({ hof: fuerAdmin(neu) });
  } catch (err) {
    return fail(err);
  }
}
