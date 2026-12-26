// Lieblingsziele und Lieblingsstrecken: Orte und Wege, die jemand immer wieder fährt (Arbeit, Eltern, Ferienhaus), mit eigenem Namen.
// Gespeichert wird nur auf dem Gerät und nur, was eingetippt wurde. Der eigene Standort wird nie gespeichert:
// Eine Strecke „ab meinem Standort“ (`hier`) merkt sich nur, dass sie dort beginnt, wo man gerade ist.
// Genau das ist auch ein Lieblingsziel: ein Ort ohne festen Start. Beide liegen deshalb in derselben Liste.
import { zielAus } from './share.js';

export const STRECKEN_KEY = 'tankplaner-strecken';
export const STRECKEN_MAX = 60;
export const NAME_MAX = 40;
const ORT_MAX = 120;

const text = (s, max) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
const klein = (s) => text(s, ORT_MAX).toLowerCase();

/** Macht aus beliebigen Daten eine gültige Strecke oder null. */
export function normalisiereStrecke(roh) {
  if (!roh || typeof roh !== 'object') return null;
  const hier = roh.hier === true;
  const von = hier ? '' : text(roh.von, ORT_MAX);
  const nach = text(roh.nach, ORT_MAX);
  const id = text(roh.id, 40);
  if (!id || !nach || (!hier && !von)) return null;
  // Feste Lage nur beim Ziel, wenn es ein Hof, Markt oder Ausflugsziel ist (öffentliche Lage).
  const lage = Array.isArray(roh.nachCoord) ? zielAus(`${roh.nachCoord[1]},${roh.nachCoord[0]}`) : null;
  return { id, name: text(roh.name, NAME_MAX) || nach.slice(0, NAME_MAX), hier, von, nach, ...(lage ? { nachCoord: lage } : {}) };
}

export function normalisiereListe(roh) {
  const ids = new Set();
  return (Array.isArray(roh) ? roh : []).map(normalisiereStrecke)
    .filter((s) => s && !ids.has(s.id) && ids.add(s.id)).slice(0, STRECKEN_MAX);
}

export function ladeStrecken(storage = globalThis.localStorage) {
  try { return normalisiereListe(JSON.parse(storage.getItem(STRECKEN_KEY) || '[]')); } catch { return []; }
}

/** Speichert die Liste. false, wenn der Browser nichts speichern lässt (privater Modus, voll). */
export function speichereStrecken(liste, storage = globalThis.localStorage) {
  try {
    storage.setItem(STRECKEN_KEY, JSON.stringify(normalisiereListe(liste)));
    return true;
  } catch {
    return false;
  }
}

/** Gibt es genau diese Strecke schon? (Groß- und Kleinschreibung egal) */
export function schonGemerkt(liste, { hier = false, von, nach }) {
  return liste.find((s) => klein(s.nach) === klein(nach) && s.hier === hier && (hier || klein(s.von) === klein(von))) || null;
}

/** Hof, Markt oder Ausflugsziel → Lieblingsziel (ohne id). Der Text ist derselbe wie bei „Als Ziel nehmen“. */
export function zielVon(ort) {
  const nach = text([ort.name, ort.ort].filter(Boolean).join(', '), ORT_MAX);
  return { name: text(ort.name, NAME_MAX), hier: true, von: '', nach, ...(Number.isFinite(ort.lat) && Number.isFinite(ort.lng) ? { nachCoord: [ort.lng, ort.lat] } : {}) };
}

/** Neue Strecke hinten anfügen, vorhandene (gleiche id) an ihrem Platz ersetzen. */
export function setzeStrecke(liste, strecke, { nachVorn = false } = {}) {
  const s = normalisiereStrecke(strecke);
  if (!s) return liste;
  const da = liste.some((x) => x.id === s.id);
  if (!da && liste.length >= STRECKEN_MAX) return liste;
  if (nachVorn) return [s, ...liste.filter((x) => x.id !== s.id)];
  return da ? liste.map((x) => (x.id === s.id ? s : x)) : [...liste, s];
}

/** Dieselbe Strecke andersherum. Ab dem eigenen Standort gibt es keinen festen Rückweg. */
export function rueckweg(s) {
  return s.hier ? null : { ...s, von: s.nach, nach: s.von, nachCoord: undefined, vonCoord: s.nachCoord };
}

const ohneVorwort = (s) => klein(s).replace(/[.,!?„“"]/g, '').replace(/^(meine |mein |die |das )?(standard|lieblings)?(strecke|ziel) /, '').replace(/^zuhause$/, 'zu hause').replace(/^(nach|zur|zum|zu)( der| dem)? /, '').trim();

/**
 * Gesprochenes Ziel → gemerkte Strecke: „Zur Arbeit“, „Nach Hause“, „Strecke Oma“.
 * Lieblingsziele gehen genauso: „Zu Oma“, „Lieblingsziel Oma“.
 * Heißt eine Strecke einfach wie ihr Zielort, gilt der Name nur mit „Strecke …“ davor: „Nach Venlo“ soll weiter
 * jede Route nach Venlo planen, auch von woanders.
 */
export function findeStrecke(liste, gesagt) {
  const ausdruecklich = /^\s*(meine |mein |die |das )?(standard|lieblings)?(strecke|ziel) /i.test(String(gesagt ?? ''));
  const wort = ohneVorwort(gesagt);
  if (!wort) return null;
  return liste.find((s) => ohneVorwort(s.name) === wort && (ausdruecklich || ohneVorwort(s.nach) !== wort)) || null;
}

/** Zwei Listen zusammenführen (Sicherung einspielen): Vorhandenes bleibt, Neues kommt dazu. */
export function fuehreZusammen(da, neu) {
  const liste = normalisiereListe(da);
  for (const s of normalisiereListe(neu)) {
    if (!liste.some((x) => x.id === s.id) && !schonGemerkt(liste, s)) liste.push(s);
  }
  return liste.slice(0, STRECKEN_MAX);
}
