// Welche fertig aufgenommenen Ansagen gehören zu einer Anweisung? Die Aufnahmen liegen in /england/voice/ (scripts/england-stimme.mjs).
// Straßennamen kann eine Aufnahme nicht kennen, sie stehen auf dem Bildschirm. Autobahnen und A1 bis A99 werden genannt.
const YARD = 0.0009144;
const MILE = 1.609344;
export const DISTANCES = { y50: 'fifty yards', y100: 'a hundred yards', y150: 'a hundred and fifty yards', y200: 'two hundred yards', y300: 'three hundred yards', y400: 'four hundred yards', y500: 'five hundred yards', y600: 'six hundred yards', m2: 'half a mile', m3: 'three quarters of a mile', m4: 'one mile' };
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
export const TURNS = {
  0: 'turn left', 1: 'turn right', 2: 'turn sharp left', 3: 'turn sharp right', 4: 'bear left', 5: 'bear right', 9: 'turn around when it’s safe', 10: 'you will arrive', 12: 'keep left', 13: 'keep right', '7-0': 'go round the roundabout',
  ...Object.fromEntries(ORD.slice(1).map((o, i) => [`7-${i + 1}`, `at the roundabout, take the ${o} exit`])),
};
/** Meilen für „Carry on for …“, in Viertelmeilen. Dazwischen gilt die nächste. */
export const CARRY = [5, 6, 7, 8, 9, 10, 11, ...Array.from({ length: 28 }, (_, i) => (i + 3) * 4), ...[35, 40, 45, 50, 60, 70, 80, 90, 100].map((m) => m * 4)];

export const packOf = (s) => (s.type === 7 ? `7-${s.exit >= 1 && s.exit <= 10 ? s.exit : 0}` : String(s.type));
export function distKey(km) {
  const yd = km / YARD;
  if (yd < 650) return `y${Math.max(50, yd < 225 ? Math.round(yd / 50) * 50 : Math.round(yd / 100) * 100)}`;
  return `m${Math.min(4, Math.max(2, Math.round((km / MILE) * 4)))}`;
}
/** „Portway, A38“ → „A38“; längere Nummern wie A4146 und Namen gibt es nicht als Aufnahme → ''. */
export function roadOf(name) {
  const [, b, n, m] = /\b([AM])([1-9]\d?)(?!\d)(\(M\))?/.exec(name || '') || [];
  return b ? `${b}${n}${m ? 'M' : ''}` : '';
}
/** → [[Paket, Aufnahme], …]; Straßen als ['road', 'A38']. „+“ = Satz geht weiter. */
export function turnClips(s, { stage = 'jetzt', distKm = 0, single = false } = {}) {
  const p = packOf(s);
  const road = s.type === 10 || s.type === 9 ? '' : roadOf(s.name);
  if (stage === 'jetzt') return single && road ? [[p, 'now+'], ['road', road]] : [[p, 'now']];
  const d = distKey(distKm);
  return road ? [[p, `${d}+`], ['road', road]] : [[p, d]];
}
export function carryClip(km) {
  const v = (km / MILE) * 4;
  return [['talk', `c${CARRY.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a))}`]];
}
/** Alles, was für eine Strecke gebraucht wird: Pakete und Straßen. */
export function needed(steps) {
  const s = steps.filter((x) => ![6, 8, 11].includes(x.type));
  return { packs: [...new Set(['talk', ...s.map(packOf)])], roads: [...new Set(s.map((x) => roadOf(x.name)).filter(Boolean))] };
}
