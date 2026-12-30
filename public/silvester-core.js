// Silvester: reine Rechenregeln, ohne Browser testbar.

/** Das Jahr, um das es geht: im Dezember das kommende, im Januar das neue. */
export function neuesJahr(d) {
  return d.getFullYear() + (d.getMonth() === 11 ? 1 : 0);
}

/** Zeit bis Mitternacht des 1. Januar (Uhr des Geräts), null sobald das neue Jahr da ist. */
export function countdown(d) {
  if (d.getMonth() !== 11) return null;
  const s = Math.max(0, Math.ceil((new Date(d.getFullYear() + 1, 0, 1) - d) / 1000));
  return { tage: Math.floor(s / 86400), std: Math.floor(s / 3600) % 24, min: Math.floor(s / 60) % 60, sek: s % 60 };
}

/** „Guten Abend, Kim. Komm gut ins neue Jahr.“, ab Mitternacht „Frohes neues Jahr, Kim!“ */
export function silvesterGruss(d, name, gruss) {
  return d.getMonth() === 11
    ? `${gruss}${name ? `, ${name}` : ''}. Komm gut ins neue Jahr.`
    : `Frohes neues Jahr${name ? `, ${name}` : ''}!`;
}

/** Bildmaße 1700 × 1550. Mittellinie der goldenen Straße im Startbild, zwei Stücke: vor und hinter dem Hof. Dritter Wert: halbe Breite. */
export const BILD = { w: 1700, h: 1550 };
export const STRASSE = [
  [[1110, 1568, 62], [1040, 1525, 55], [940, 1465, 49], [880, 1425, 45], [828, 1380, 42], [800, 1335, 40], [790, 1300, 38], [797, 1265, 33], [820, 1235, 28], [860, 1215, 24], [910, 1205, 21], [960, 1193, 18], [1000, 1183, 16], [1060, 1158, 14], [1088, 1146, 13]],
  [[1256, 1068, 9], [1250, 1048, 9], [1215, 1033, 8], [1180, 1024, 7], [1145, 1019, 7], [1040, 1009, 6], [1000, 1001, 6], [960, 990, 6], [925, 977, 5], [918, 968, 5], [935, 955, 5], [965, 930, 5], [1000, 898, 4], [1030, 875, 4], [1050, 860, 4]],
];

/** Lage auf einem Straßenstück: anteil 0 = vorne, 1 = hinten. Ferne Abschnitte zählen länger, so wirkt die Fahrt gleichmäßig. */
export function aufStrasse(stueck, anteil) {
  const laengen = stueck.slice(1).map((p, i) => Math.hypot(p[0] - stueck[i][0], p[1] - stueck[i][1]) / ((p[2] + stueck[i][2]) / 2));
  let rest = Math.min(1, Math.max(0, anteil)) * laengen.reduce((a, b) => a + b, 0);
  let i = 0;
  while (i < laengen.length - 1 && rest > laengen[i]) { rest -= laengen[i]; i += 1; }
  const [a, b] = [stueck[i], stueck[i + 1]];
  const t = Math.min(1, rest / laengen[i]);
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, r: a[2] + (b[2] - a[2]) * t };
}

/** Wie `background-size: cover`: Bildpunkt → Lage im Kopfbereich. px/py = background-position (0 bis 1). */
export function deckend(breite, hoehe, px, py) {
  const s = Math.max(breite / BILD.w, hoehe / BILD.h);
  return { s, x: (breite - BILD.w * s) * px, y: (hoehe - BILD.h * s) * py };
}
