import { json, error, leseJson } from '../../../lib/http.js';
import { kv, listAlarmIds } from '../../../lib/alarm-store.js';
import { isValidSubscription, berlinClock } from '../../../lib/alarm.js';
import { subscriptionId } from '../../../lib/webpush.js';
import { loadSeries } from '../../../lib/ampel-store.js';
import { REGIONS } from '../../../lib/ampel.js';
import { SUCHEN_PRO_TAG } from '../../../lib/tageslimit.js';
import { adminSperre, ladeGeraete, geraetAnmelden, geraetAbmelden, anBetreiber } from '../../../lib/betreiber.js';
import { fail } from '../alarm/index.js';

// Nur für den Betreiber (Header "x-admin-key").
// GET  /api/betrieb → Kennzahlen zur Technik (nur Summen, nichts über einzelne Nutzer)
// POST /api/betrieb  Body: { aktion: 'push-an', subscription } | { aktion: 'push-aus' | 'push-probe', endpoint }
//   meldet das eigene Handy für Nachrichten an oder ab oder schickt ihm eine Probe

export async function onRequestGet({ request, env }) {
  try {
    const gesperrt = adminSperre(request, env);
    if (gesperrt) return gesperrt;
    const store = kv(env);
    const [alarme, suchen, reihen, alarmLauf, ampelLauf, geraete] = await Promise.all([
      listAlarmIds(store), store.get(`suchen:${berlinClock().date}`), loadSeries(store),
      store.get('meta:lauf', 'json'), store.get('meta:ampel-lauf', 'json'), ladeGeraete(store),
    ]);
    const gemessen = REGIONS.map((r) => reihen[r.id]).filter((s) => s?.length);
    return json({
      alarme: alarme.length,
      suchen: { heute: Number(suchen) || 0, limit: SUCHEN_PRO_TAG },
      ampel: {
        regionen: gemessen.length,
        alle: REGIONS.length,
        messungen: gemessen.reduce((n, s) => n + s.length, 0),
        zuletzt: gemessen.length ? new Date(Math.max(...gemessen.map((s) => s.at(-1).t))).toISOString() : null,
      },
      zeitplan: { alarm: alarmLauf?.at || null, ampel: ampelLauf?.at ? new Date(ampelLauf.at).toISOString() : null },
      schluessel: { tankerkoenig: Boolean(env.TANKERKOENIG_API_KEY), ors: Boolean(env.ORS_API_KEY) },
      geraete: geraete.length,
    });
  } catch (err) {
    return fail(err);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const gesperrt = adminSperre(request, env);
    if (gesperrt) return gesperrt;
    const body = await leseJson(request, 4000);
    const store = kv(env);
    if (body?.aktion === 'push-an') {
      if (!isValidSubscription(body.subscription)) return error('Das Push-Abo dieses Geräts ist unvollständig.');
      return json({ geraete: (await geraetAnmelden(store, body.subscription)).length });
    }
    if (typeof body?.endpoint !== 'string') return error('Unbekannte Aktion.');
    if (body.aktion === 'push-aus') return json({ geraete: (await geraetAbmelden(store, body.endpoint)).length });
    if (body.aktion === 'push-probe') {
      const n = await anBetreiber(env, request, { title: '🔔 Goldroute Betrieb', body: 'So sieht eine Nachricht aus, wenn sich ein Hof einträgt.', tag: 'betrieb-probe' }, { nur: await subscriptionId(body.endpoint) });
      return n ? json({ ok: true }) : error('Die Probe kam nicht an. Bitte die Nachrichten einmal aus- und wieder einschalten.', 502);
    }
    return error('Unbekannte Aktion.');
  } catch (err) {
    return fail(err);
  }
}
