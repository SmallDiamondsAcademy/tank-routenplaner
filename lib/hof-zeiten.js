// „Weißt du, wann hier offen ist?“: Besucher melden anonym Öffnungszeiten von Betrieben, bei denen sie in der Karte fehlen.
// Kein Freitext, keine Angaben zur Person. Je Betrieb und Wochentag merken wir uns nur die letzten Meldungen mit Datum.
// Speicher: KV "hofzeiten:<id>" = { Mo: [["09:00-18:00", "2026-12-25"], …], … } (neueste zuerst);
// "hofzeiten-index" = { "<id>": { plan, fehlt } } mit allem Bestätigten. So braucht die Suche nur einen Lesezugriff.
import { anschluss, unterGesamtlimit } from './wuensche.js';
import { TAGE } from '../public/oeffnung-core.js';
import { planAusTagen } from '../public/hof-zeiten-core.js';

export const SICHTBAR_AB = 2; // so viele gleiche Meldungen, bis ein Tag erscheint
export const MELDUNGEN_PRO_TAG = 10; // Betriebe pro Anschluss
export const MELDUNGEN_GESAMT = 60; // für alle zusammen, schont den Speicher (1.000 Schreibvorgänge am Tag, 4 je Meldung)
const MERKEN = 5; // Meldungen je Wochentag
const GILT_TAGE = 400; // danach muss jemand die Zeiten neu bestätigen
const INDEX = 'hofzeiten-index';
const key = (id) => `hofzeiten:${id}`;

// 'ok' | 'schon' (dieser Anschluss heute schon zu diesem Betrieb) | 'limit'
export async function zeitenErlaubt(store, request, id) {
  const { tag, kennung } = await anschluss(request);
  const k = `wlimit:hofzeiten:${tag}:${kennung}`;
  const ids = (await store.get(k, 'json')) || [];
  if (ids.includes(id)) return 'schon';
  if (ids.length >= MELDUNGEN_PRO_TAG || !(await unterGesamtlimit(store, 'hofzeiten', MELDUNGEN_GESAMT))) return 'limit';
  await store.put(k, JSON.stringify([...ids, id]), { expirationTtl: 26 * 3600 });
  return 'ok';
}

// Es gilt die Angabe, die zuletzt SICHTBAR_AB-mal vorkam. Ändern sich die Zeiten, reichen also zwei neue gleiche
// Meldungen; eine einzelne abweichende ändert nichts.
export function bestaetigt(meldungen = []) {
  const n = {};
  for (const [wert] of meldungen) {
    n[wert] = (n[wert] || 0) + 1;
    if (n[wert] >= SICHTBAR_AB) return wert;
  }
  return null;
}

// `tage` = geprüfte Meldung aus meldungPruefen.
export async function zeitenZaehlen(store, id, tage, now = new Date()) {
  const alt = (await store.get(key(id), 'json')) || {};
  const heute = now.toISOString().slice(0, 10);
  const stand = {};
  for (const t of TAGE) {
    const frisch = (alt[t] || []).filter(([, tag]) => (now - Date.parse(tag)) / 86400000 < GILT_TAGE);
    const neu = tage[t] ? [[tage[t], heute], ...frisch].slice(0, MERKEN) : frisch;
    if (neu.length) stand[t] = neu;
  }
  await store.put(key(id), JSON.stringify(stand), { expirationTtl: GILT_TAGE * 86400 });
  const sicher = Object.fromEntries(TAGE.map((t) => [t, bestaetigt(stand[t])]).filter(([, w]) => w));
  const plan = planAusTagen(sicher);
  const index = (await store.get(INDEX, 'json')) || {};
  if (JSON.stringify(index[id] || null) !== JSON.stringify(plan)) {
    if (plan) index[id] = plan; else delete index[id];
    await store.put(INDEX, JSON.stringify(index));
  }
  return plan;
}

// Für die Suche: { "<id>": { plan, fehlt } }. Ohne Speicher oder bei einem Fehler geht sie ohne Meldungen weiter.
export async function gemeldeteZeiten(env) {
  try {
    return (await env?.ALARME?.get(INDEX, 'json')) || {};
  } catch {
    return {};
  }
}
