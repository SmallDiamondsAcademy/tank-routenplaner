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

// ---------- Routenplanung ----------

// Wie viele Minuten Umweg ein gefährlicher Kilometer „wert“ ist. Eigene Abwägung der Goldroute, keine amtlichen Werte.
const GEWICHT = {
  glaette: { gefahr: 0.4, warnung: 0.12 }, schnee: { gefahr: 0.3, warnung: 0.1 }, nebel: { gefahr: 0.2, warnung: 0.06 },
  regen: { gefahr: 0.15, warnung: 0.05 }, sturm: { gefahr: 0.15, warnung: 0.05 }, hagel: { gefahr: 0.1, warnung: 0.05 },
};

/** Gefahr einer Route in „Minuten“. Bei Eis und Schnee zählen kleine Straßen mehr, weil große meist zuerst geräumt werden. */
export function gefahrWert(warnungen, route) {
  const tempo = route.durationMin > 0 ? route.distanceKm / (route.durationMin / 60) : 80;
  const klein = 1 + 0.5 * Math.min(1, Math.max(0, (85 - tempo) / 30));
  return nurGefahren(warnungen).reduce((sum, w) => {
    const km = Math.max(5, w.bisKm - w.vonKm);
    return sum + km * GEWICHT[w.art][w.stufe] * (w.art === 'glaette' || w.art === 'schnee' ? klein : 1);
  }, 0);
}

/** Kilometer mit irgendeiner Gefahr, Überlappendes nur einmal. */
export function gefahrKm(warnungen) {
  let ende = -Infinity;
  let summe = 0;
  for (const w of nurGefahren(warnungen).sort((a, b) => a.vonKm - b.vonKm)) {
    summe += Math.max(0, w.bisKm - Math.max(ende, w.vonKm));
    ende = Math.max(ende, w.bisKm);
  }
  return Math.round(summe);
}

/** Ist `neu` deutlich ungefährlicher als `alt`? Kleine Unterschiede sind bei einer Vorhersage nur Zufall. */
export const deutlichSicherer = (neu, alt) => neu <= alt * 0.7 && alt - neu >= 3;

/** Früheste spätere Abfahrt zwischen 5 und 22 Uhr, bei der die Gefahr höchstens 40 % beträgt. Sonst null. */
export function bessereAbfahrt(warnungen, spaeter, route) {
  const jetzt = gefahrWert(warnungen, route);
  if (jetzt < 2) return null;
  return (spaeter || []).find((a) => {
    const h = new Date(a.abfahrt).getHours();
    return h >= 5 && h < 22 && gefahrWert(a.warnungen, route) <= jetzt * 0.4;
  }) || null;
}

/** „Gefahr auf etwa 20 statt 90 km“, für Routen mit ähnlicher Länge der Gefahr der Grund mit den großen Straßen. */
export function sichererGrund(neuKm, altKm) {
  if (neuKm === 0) return 'dort ist nichts Gefährliches gemeldet';
  return neuKm <= altKm * 0.85 ? `Gefahr auf etwa ${neuKm} statt ${altKm} km` : 'mehr große Straßen, die meist zuerst geräumt werden';
}
