// Großbritannien (England, Schottland, Wales): Umriss und die Anzeige der Preise. Gemeinsam für Server und App, ohne DOM.

// Grober Umriss [lon, lat]. Er läuft durchs Wasser: Frankreich, Belgien, die Niederlande und Irland liegen außerhalb.
export const GB_UMRISS = [
  [-6.7, 49.8], [-2, 50.1], [0.3, 50.5], [1.2, 50.8], [1.5, 51.05], [2.1, 52], [2.1, 53], [0.6, 54.5], [-1, 56], [-1.2, 58.5],
  [-0.4, 61], [-3, 61], [-8.9, 58.5], [-8, 56.5], [-6.9, 55.55], [-5.95, 55.25], [-5.35, 55], [-5.25, 54.6], [-5.5, 53], [-5.7, 51.5], [-6.7, 50.1], [-6.7, 49.8],
];

export function inGb([x, y]) {
  if (!(x > -9 && x < 2.2 && y > 49.7 && y < 61.1)) return false;
  let drin = false;
  for (let i = 0, j = GB_UMRISS.length - 1; i < GB_UMRISS.length; j = i++) {
    const [xi, yi] = GB_UMRISS[i];
    const [xj, yj] = GB_UMRISS[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) drin = !drin;
  }
  return drin;
}

export const flagge = (land) => ({ NL: '🇳🇱', GB: '🇬🇧' }[land] || '🇩🇪');
/** So steht der Preis drüben an der Zapfsäule: Pence je Liter. */
export const penceText = (s) => (s?.pence ? `${s.pence.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} p` : '');
