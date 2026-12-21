import { json, error } from '../../../lib/http.js';
import { kv, listAlarmIds } from '../../../lib/alarm-store.js';
import { fail } from '../alarm/index.js';
import { publicWunsch } from './index.js';
import {
  isAdmin, isWunschId, loadWunsch, saveWunsch, deleteWunsch, listWuensche, createIssue, STATUS, ANTWORT_MAX,
} from '../../../lib/wuensche.js';

// Nur für den Betreiber. Header "x-admin-key" muss dem Secret WUENSCHE_ADMIN_KEY entsprechen.
// GET  /api/wuensche/admin  → alle Wünsche (ungecacht, mit GitHub-Issue-Nummer) und Kennzahlen zum Betrieb
// POST /api/wuensche/admin  Body: { id, freischalten?, status?, antwort?, loeschen? }
//   freischalten: macht den Wunsch öffentlich und legt (falls eingerichtet) das GitHub-Issue an.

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
    const [list, alarme] = await Promise.all([listWuensche(store), listAlarmIds(store).catch(() => [])]);
    return json({
      wuensche: list,
      betrieb: {
        alarme: alarme.length,
        tankerkoenig: Boolean(env.TANKERKOENIG_API_KEY),
        ors: Boolean(env.ORS_API_KEY),
      },
      github: Boolean(env.GITHUB_TOKEN && env.GITHUB_REPO),
      repo: env.GITHUB_REPO || null,
    });
  } catch (err) {
    return fail(err);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const denied = guard(request, env);
    if (denied) return denied;
    const body = await request.json().catch(() => null);
    if (!isWunschId(body?.id)) return error('Unbekannter Wunsch.');
    const store = kv(env);
    const w = await loadWunsch(store, body.id);
    if (!w) return error('Diesen Wunsch gibt es nicht mehr.', 404);
    if (body.loeschen === true) {
      await deleteWunsch(store, w.id);
      return json({ geloescht: true });
    }
    const neu = { ...w, updatedAt: new Date().toISOString() };
    if (body.status !== undefined) {
      if (!STATUS.includes(body.status)) return error('Unbekannter Status.');
      neu.status = body.status;
    }
    if (body.freischalten === true && neu.status === 'pruefung') neu.status = 'neu';
    if (body.antwort !== undefined) neu.antwort = String(body.antwort).trim().slice(0, ANTWORT_MAX);
    // GitHub-Issue erst, wenn der Wunsch freigeschaltet ist, und nur einmal.
    if (neu.status !== 'pruefung' && !neu.issue) neu.issue = await createIssue(env, neu).catch(() => null);
    await saveWunsch(store, neu);
    return json({ wunsch: { ...publicWunsch(neu), issue: neu.issue || null } });
  } catch (err) {
    return fail(err);
  }
}
