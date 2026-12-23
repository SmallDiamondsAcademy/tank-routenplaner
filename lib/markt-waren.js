// „Was gibt es hier?“: Besucher melden anonym, welche Waren es auf einem Wochenmarkt gibt. Gespeichert wird je Markt nur,
// wie oft jede Ware gemeldet wurde und der Tag der letzten Meldung. Kein Freitext, keine Angaben zur Person.
// Speicher: KV "marktwaren:<id>" = { gemuese: [3, "2026-12-23"], … } ; "marktwaren-index" = { "<id>": ["gemuese", …] } mit
// allem, was genug Besucher gemeldet haben. So braucht die Suche nur einen Lesezugriff.
import { anschluss, unterGesamtlimit } from './wuensche.js';
import { istWare } from '../public/markt-waren-core.js';

export const SICHTBAR_AB = 2; // so viele Meldungen, bis eine Ware erscheint
export const MELDUNGEN_PRO_TAG = 10; // Märkte pro Anschluss
export const MELDUNGEN_GESAMT = 150; // für alle zusammen, schont den Speicher (1.000 Schreibvorgänge am Tag)
const GILT_TAGE = 400; // danach muss jemand die Ware neu bestätigen
const INDEX = 'marktwaren-index';
const key = (id) => `marktwaren:${id}`;
const alterTage = (tag, now) => (now - Date.parse(tag)) / 86400000;

// 'ok' | 'schon' (dieser Anschluss heute schon zu diesem Markt) | 'limit'
export async function warenErlaubt(store, request, id) {
  const { tag, kennung } = await anschluss(request);
  const k = `wlimit:marktwaren:${tag}:${kennung}`;
  const ids = (await store.get(k, 'json')) || [];
  if (ids.includes(id)) return 'schon';
  if (ids.length >= MELDUNGEN_PRO_TAG || !(await unterGesamtlimit(store, 'marktwaren', MELDUNGEN_GESAMT))) return 'limit';
  await store.put(k, JSON.stringify([...ids, id]), { expirationTtl: 26 * 3600 });
  return 'ok';
}

export async function warenZaehlen(store, id, waren, now = new Date()) {
  const alt = (await store.get(key(id), 'json')) || {};
  const stand = Object.fromEntries(Object.entries(alt).filter(([w, [, tag]]) => istWare(w) && alterTage(tag, now) < GILT_TAGE));
  for (const w of new Set(waren.filter(istWare))) stand[w] = [(stand[w]?.[0] || 0) + 1, now.toISOString().slice(0, 10)];
  await store.put(key(id), JSON.stringify(stand), { expirationTtl: GILT_TAGE * 86400 });
  const sichtbar = Object.keys(stand).filter((w) => stand[w][0] >= SICHTBAR_AB).sort();
  const index = (await store.get(INDEX, 'json')) || {};
  if (JSON.stringify(index[id] || []) !== JSON.stringify(sichtbar)) {
    if (sichtbar.length) index[id] = sichtbar; else delete index[id];
    await store.put(INDEX, JSON.stringify(index));
  }
  return sichtbar;
}

// Für die Suche: { "<id>": [Waren] }. Ohne Speicher oder bei einem Fehler geht sie ohne Meldungen weiter.
export async function gemeldeteWaren(env) {
  try {
    return (await env?.ALARME?.get(INDEX, 'json')) || {};
  } catch {
    return {};
  }
}
