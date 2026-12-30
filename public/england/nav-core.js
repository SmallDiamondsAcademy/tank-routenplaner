// Navigation auf Englisch: Texte, Meilen und Yards. Rechnen auf der Strecke wie in der Live-Fahrt (live-core.js). Ohne Browser prüfbar.
import { manoeverEndeKm } from '../live-core.js';

const YARD = 0.0009144;
const MILE = 1.609344;
const ORD = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const TURN = { 0: 'Turn left', 1: 'Turn right', 2: 'Turn sharp left', 3: 'Turn sharp right', 4: 'Bear left', 5: 'Bear right', 6: 'Go straight on', 8: 'Leave the roundabout', 9: 'Turn around when it’s safe', 12: 'Keep left', 13: 'Keep right' };

/** Anweisung zum Lesen. In Großbritannien geht es im Kreisverkehr links herum, gezählt werden die Ausfahrten in Fahrtrichtung. */
export function turnText(s, ziel = '') {
  if (s.type === 10) return ziel ? `Arrive at ${ziel}` : 'Arrive';
  const auf = s.name ? ` onto ${s.name}` : '';
  if (s.type === 7) return s.exit ? `At the roundabout, take the ${ORD(s.exit)} exit${auf}` : `Go round the roundabout${auf}`;
  if (s.type === 12 || s.type === 13) return `${TURN[s.type]}${s.name ? ` for ${s.name}` : ''}`;
  return `${TURN[s.type] || 'Carry on'}${auf}`;
}
/** Kurz unter einer halben Meile Yards, darüber Meilen: so stehen Entfernungen auch auf den Schildern. */
export function distText(km) {
  const yd = km / YARD;
  if (yd < 650) return `${Math.max(0, yd < 100 ? Math.round(yd / 10) * 10 : Math.round(yd / 50) * 50)} yds`;
  const m = km / MILE;
  return `${m < 10 ? (Math.round(m * 10) / 10).toFixed(1) : Math.round(m)} mi`;
}
export function sayDist(km) {
  const yd = km / YARD;
  if (yd < 650) return `${Math.max(50, yd < 250 ? Math.round(yd / 50) * 50 : Math.round(yd / 100) * 100)} yards`;
  const v = Math.max(2, Math.round((km / MILE) * 4)); // Viertelmeilen
  if (v < 4) return v === 2 ? 'half a mile' : 'three quarters of a mile';
  if (v >= 12) return `${Math.round(v / 4)} miles`;
  const rest = ['', ' and a quarter', ' and a half', ' and three quarter'][v % 4];
  return v === 4 ? '1 mile' : `${Math.floor(v / 4)}${rest} miles`;
}
/** Straßennummern einzeln sprechen: „A4146“ wird „A 4 1 4 6“, „A38(M)“ wird „A38 M“. */
export const sayName = (t) => t.replace(/\((M)\)/g, ' $1').replace(/\b([ABM])(\d{3,4})\b/g, (_, b, z) => `${b} ${[...z].join(' ')}`).replace(/, (?=[ABM][ \d])/g, ', the ');
export function sayTurn(s, { stage = 'jetzt', distKm = 0, ziel = '', single = false } = {}) {
  const jetzt = stage === 'jetzt';
  const text = sayName(turnText(jetzt && !single ? { ...s, name: '' } : s, ziel));
  if (jetzt) return s.type === 10 ? `You’re almost there${ziel ? `. ${sayName(ziel)} is just ahead` : ''}.` : `${text}${s.type === 7 || s.type === 9 ? '' : ' now'}.`;
  return `In ${sayDist(distKm)}, ${text.replace(/^./, (c) => c.toLowerCase())}.`;
}
/** Nächstes Manöver. Ein Kreisverkehr bleibt stehen, bis man wieder hinaus ist. */
export function nextTurn(steps, km) {
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.type === 11 || s.type === 6 || s.type === 8) continue;
    if (s.type === 10 || manoeverEndeKm(steps, i) > km) return { ...s, index: i, gapKm: s.km - (vorher(steps, i)?.km ?? -9) };
  }
  return null;
}
const vorher = (steps, i) => steps.slice(0, i).reverse().find((s) => ![6, 8, 11].includes(s.type));
/** Restzeit anteilig aus der geplanten Fahrzeit. Verkehr ist nicht dabei. */
export const restMin = (route, km) => Math.max(0, route.durationMin * (1 - km / Math.max(0.01, route.distanceKm)));
/** Neu planen erst nach drei Standorten in Folge neben der Strecke, höchstens alle 20 Sekunden. */
export const offRoute = (offKm, accuracyM) => accuracyM <= 60 && offKm * 1000 > Math.max(70, accuracyM * 1.6);
/** Pfeil: Winkel, im Kreisverkehr eigenes Zeichen. */
export const kindOfTurn = (s) => (s.type === 7 ? 'round' : s.type === 10 ? 'flag' : s.type === 9 ? 'back' : 'arrow');
