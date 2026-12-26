// Zwei Sätze aus Wikipedia zu einem Ausflugsziel: Was ist hier besonders? Für den Überraschungstag.
// Unser Server fragt nach, damit die Geräte der Nutzer Wikipedia nicht selbst aufrufen. Nur öffentliche Artikelnamen, nichts über den Nutzer.
// Text: Wikipedia-Autoren, CC BY-SA 4.0; der Link zum Artikel steht in der App dabei.
import { cached } from './cache.js';

export const MAX_ARTIKEL = 6;
const TIMEOUT_MS = 5000;

/** „de:Burg Blankenstein“ → „Burg Blankenstein“; nur deutsche Artikel, sonst null. */
export function artikel(wiki) {
  const m = /^de:([^|#<>[\]{}\u0000-\u001f]{1,120})/.exec(String(wiki ?? ''));
  return m ? m[1].trim() || null : null;
}

/** Kürzt auf ganze Sätze, höchstens `max` Zeichen. Klammern am Anfang (Aussprache, Fremdnamen) fallen weg. */
export function kurz(text, max = 260) {
  const t = String(text ?? '').replace(/\s*\([^()]*\)/g, '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  // Satzende: Punkt nach einem Wort mit mindestens vier Buchstaben. So trennt „12. Jahrhundert“, „z. B.“ oder „St. Peter“ nicht.
  const enden = [...t.slice(0, max).matchAll(/\p{L}{4,}\. (?=\p{Lu})/gu)].map((m) => m.index + m[0].length - 1);
  if (enden.length) return t.slice(0, enden.at(-1));
  return `${t.slice(0, max).replace(/\s+\S*$/, '')} …`;
}

export async function holeArtikel(titel, { fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`https://de.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(titel.replace(/ /g, '_'))}`, {
    headers: { accept: 'application/json', 'user-agent': 'ausflug-app/1.0' }, signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 404) return '';
  if (!res.ok) throw new Error(`Wikipedia ${res.status}`);
  const j = await res.json();
  return j.type === 'standard' ? kurz(j.extract) : '';
}

/** ["de:Burg X", …] → { "de:Burg X": "Zwei Sätze" }. Was nicht klappt, fehlt einfach. */
export async function wissen(wikis, opt) {
  const liste = [...new Set(wikis)].filter(artikel).slice(0, MAX_ARTIKEL);
  const erg = await Promise.allSettled(liste.map((w) => cached(`wissen:v1:${w}`, 30 * 86400, () => holeArtikel(artikel(w), opt))));
  const texte = {};
  liste.forEach((w, i) => { if (erg[i].status === 'fulfilled' && erg[i].value.value) texte[w] = erg[i].value.value; });
  return { texte, fehler: erg.filter((r) => r.status === 'rejected').map((r) => String(r.reason?.message || r.reason).slice(0, 120)) };
}
