// Schneefall: reine Rechenregeln, ohne Browser testbar.

export const SCHNEE_KEY = 'tankplaner-schnee';

/** Winterzeit: 1. Dezember bis 31. Januar, jedes Jahr wieder. Ab 2. Januar glitzert es nur noch im Kopfbereich (schnee.js). */
export function istSchneezeit(d = new Date()) {
  return d.getMonth() === 11 || d.getMonth() === 0;
}

/** Die eigene Wahl gilt immer. Ohne Wahl schneit es, außer das Gerät wünscht weniger Bewegung. */
export function schneitEs(wahl, wenigerBewegung) {
  if (wahl === 'an') return true;
  if (wahl === 'aus') return false;
  return !wenigerBewegung;
}

/** Wenige Flocken, damit alles lesbar bleibt: am Handy rund 45, am großen Bildschirm höchstens 110. */
export function flockenZahl(breite, hoehe) {
  return Math.round(Math.min(110, Math.max(30, (breite * hoehe) / 7500)));
}
