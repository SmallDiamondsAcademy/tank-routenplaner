// Tageslimit für Suchen mit neuen Tankerkönig-Abfragen, damit der Schlüssel der App nicht gesperrt wird.
// Gespeichert wird nur eine Zahl pro Tag (KV "suchen:<Datum>"), nichts über Nutzer, Orte oder Uhrzeiten.
// KV erlaubt kostenlos nur 1.000 Schreibvorgänge am Tag. Deshalb sammelt jedes Cloudflare-Rechenzentrum
// die Suchen im Zwischenspeicher und schreibt immer mehrere auf einmal. Das Limit ist dadurch nicht aufs
// Stück genau, bei gleichzeitigen Suchen kann es leicht abweichen.
import { berlinClock } from './alarm.js';
import { peek, remember } from './cache.js';

export const SUCHEN_PRO_TAG = 700;
const SAMMELN = 5;
const TAG_S = 24 * 3600;

// Zählt eine Suche und liefert true. Ist das Limit für heute erreicht, wird nicht gezählt: false.
export async function sucheErlaubt(store, now = new Date()) {
  const key = `suchen:${berlinClock(now).date}`;
  const lokal = (await peek(key))?.value || { stand: 0, offen: 0 };
  let stand = lokal.stand;
  try {
    // KV kann kurz veraltet sein, der höhere Stand gilt.
    if (store) stand = Math.max(stand, Number(await store.get(key)) || 0);
  } catch {
    // Speicher gestört: mit dem örtlichen Stand weiterzählen.
  }
  let offen = lokal.offen;
  if (stand + offen >= SUCHEN_PRO_TAG) return false;
  offen++;
  if (store && offen >= SAMMELN) {
    try {
      await store.put(key, String(stand + offen), { expirationTtl: 2 * TAG_S });
      stand += offen;
      offen = 0;
    } catch {
      // Beim nächsten Mal wieder versuchen.
    }
  }
  await remember(key, { stand, offen }, TAG_S);
  return true;
}
