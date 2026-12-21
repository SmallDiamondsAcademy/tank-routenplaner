// „Eintrag melden“: Nutzer weisen auf unpassende oder falsche Hof-Einträge hin. Absolut anonym: Gespeichert wird je Hof
// nur, wie oft welcher Grund gewählt wurde, und der Tag der letzten Meldung. Kein Freitext, keine Angaben zur Person.
// Speicher: KV "hofmeldung:<id>", die Angaben stehen in den Metadaten, damit der Betreiber alle mit einem list() sieht.
import { anschluss, unterGesamtlimit } from './wuensche.js';
import { GRUENDE } from '../public/hof-melden-core.js';

export const MELDUNGEN_PRO_TAG = 5; // pro Anschluss
export const MELDUNGEN_GESAMT = 60; // für alle zusammen, schont den Speicher
// Ab so vielen Meldungen verschwinden Specials und Termine (die ungeprüft erscheinen), bis der Betreiber geschaut hat.
// Ein Hof, den der Betreiber schon einmal bestätigt hat, bleibt sichtbar, damit niemand ihn durch Meldungen
// verschwinden lassen kann. Noch nie bestätigte Höfe werden ab derselben Zahl ganz ausgeblendet.
export const PAUSE_AB = 3;
const ZAEHLT_FUER_PAUSE = ['unpassend', 'werbung', 'special'];
const ZAEHLT_ZUM_AUSBLENDEN = ['unpassend', 'werbung', 'special', 'gibtsnicht'];
const TTL_S = 180 * 24 * 3600;
const key = (id) => `hofmeldung:${id}`;

// Darf dieser Anschluss den Hof melden? 'ok' | 'schon' (heute schon gemeldet) | 'limit'
export async function meldenErlaubt(store, request, id) {
  const { tag, kennung } = await anschluss(request);
  const k = `wlimit:meldung:${tag}:${kennung}`;
  const ids = (await store.get(k, 'json')) || [];
  if (ids.includes(id)) return 'schon';
  if (ids.length >= MELDUNGEN_PRO_TAG || !(await unterGesamtlimit(store, 'meldung', MELDUNGEN_GESAMT))) return 'limit';
  await store.put(k, JSON.stringify([...ids, id]), { expirationTtl: 26 * 3600 });
  return 'ok';
}

export async function meldungZaehlen(store, id, grund, now = new Date()) {
  const alt = (await store.get(key(id), 'json')) || { anzahl: 0, gruende: {} };
  const neu = {
    anzahl: alt.anzahl + 1,
    gruende: { ...alt.gruende, [grund]: (alt.gruende[grund] || 0) + 1 },
    zuletzt: now.toISOString().slice(0, 10),
  };
  await store.put(key(id), JSON.stringify(neu), { metadata: neu, expirationTtl: TTL_S });
  return neu;
}

const summe = (m, gruende) => gruende.reduce((n, g) => n + (m.gruende[g] || 0), 0);
export const genugFuerPause = (m) => summe(m, ZAEHLT_FUER_PAUSE) >= PAUSE_AB;
export const genugZumAusblenden = (m) => summe(m, ZAEHLT_ZUM_AUSBLENDEN) >= PAUSE_AB;
export const istGrund = (g) => typeof g === 'string' && Object.hasOwn(GRUENDE, g);
export const meldungenLoeschen = (store, id) => store.delete(key(id));

export async function listMeldungen(store) {
  const out = new Map();
  let cursor;
  do {
    const page = await store.list({ prefix: 'hofmeldung:', cursor });
    for (const k of page.keys) if (k.metadata) out.set(k.name.slice('hofmeldung:'.length), k.metadata);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}
