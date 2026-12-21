// Anonymer Zähler für die gedruckten QR-Codes eines Hofs: Wie oft wurde der Code gescannt?
// Gezählt wird nur eine Zahl pro Monat und Drucksache. Keine IP, keine Uhrzeit, keine Geräteangaben, keine Cookies.
// Speicher: KV "qrzahl:<id>" = { gesamt, monate: { "2026-12": 5 }, arten: { a: 3, t: 2 } }.

export const QR_ARTEN = { a: 'Aushang', t: 'Tischaufsteller', k: 'Aufkleber', f: 'eigene Drucksachen' };
const MONATE_MAX = 13;
const key = (id) => `qrzahl:${id}`;
export const monat = (now = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit' }).format(now);

export async function zaehlen(store, id, art, now = new Date()) {
  if (!QR_ARTEN[art]) return null;
  const d = (await store.get(key(id), 'json')) || { gesamt: 0, monate: {}, arten: {} };
  const m = monat(now);
  d.gesamt = (d.gesamt || 0) + 1;
  d.monate = { ...d.monate, [m]: (d.monate?.[m] || 0) + 1 };
  d.arten = { ...d.arten, [art]: (d.arten?.[art] || 0) + 1 };
  const alle = Object.keys(d.monate).sort();
  for (const alt of alle.slice(0, Math.max(0, alle.length - MONATE_MAX))) delete d.monate[alt];
  await store.put(key(id), JSON.stringify(d));
  return d;
}

// Für den Hof selbst: gesamt, dieser und letzter Monat, je Drucksache.
export async function zaehlerstand(store, id, now = new Date()) {
  const d = (await store.get(key(id), 'json')) || { gesamt: 0, monate: {}, arten: {} };
  const vor = new Date(now);
  vor.setUTCDate(1);
  vor.setUTCMonth(vor.getUTCMonth() - 1);
  return { gesamt: d.gesamt || 0, dieserMonat: d.monate?.[monat(now)] || 0, letzterMonat: d.monate?.[monat(vor)] || 0, arten: d.arten || {} };
}

export const zaehlerLoeschen = (store, id) => store.delete(key(id));
