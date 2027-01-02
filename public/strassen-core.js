// „Straßen gerade“ auf der Startseite: reine Rechenlogik, ohne Browser testbar.
import { ARTEN, stufeRang } from './wetter-core.js';

// Was Straßen gefährlich macht. Hitze, Kälte oder einfache Nässe gehören nicht auf die Startseite.
export const GEFAHREN = ['glaette', 'schnee', 'nebel', 'regen', 'sturm', 'hagel'];
const STUNDEN = [0, 2, 4, 6];

/** Der eigene Ort jetzt und in den nächsten Stunden, auf etwa 10 km gerundet. Passt zu /api/wetter. */
export const ortPunkte = (lat, lon) => STUNDEN.map((h, i) => ({
  lon: Math.round(lon * 10) / 10, lat: Math.round(lat * 10) / 10, km: i, min: h * 60,
}));

/** Gefährliches zuerst, bloße Hinweise fallen weg. */
export const nurGefahren = (warnungen) => warnungen
  .filter((w) => GEFAHREN.includes(w.art) && w.stufe !== 'info')
  .sort((a, b) => stufeRang(b.stufe) - stufeRang(a.stufe) || GEFAHREN.indexOf(a.art) - GEFAHREN.indexOf(b.art));

export const undListe = (x) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} und ${x[x.length - 1]}`);
export const artNamen = (liste) => undListe([...new Set(liste.map((w) => ARTEN[w.art].name))]);

/** „Nordrhein-Westfalen und Hessen, örtlich auch Bayern“ */
export function laenderText(laender) {
  const weit = laender.filter((l) => !l.oertlich).map((l) => l.name);
  const ort = laender.filter((l) => l.oertlich).map((l) => l.name);
  if (weit.length >= 12) return 'fast überall in Deutschland';
  if (!weit.length) return `örtlich in ${undListe(ort)}`;
  return undListe(weit) + (ort.length ? `, örtlich auch ${undListe(ort)}` : '');
}

/** „jetzt“, „ab etwa 20 Uhr“ oder „morgen ab etwa 1 Uhr“, in Ortszeit des Geräts. */
export function abWann(vonIso, jetzt = Date.now()) {
  const von = new Date(vonIso);
  if (von - jetzt < 45 * 60000) return 'jetzt';
  const tag = von.getDate() === new Date(jetzt).getDate() ? '' : 'morgen ';
  return `${tag}ab etwa ${von.getHours()} Uhr`;
}
