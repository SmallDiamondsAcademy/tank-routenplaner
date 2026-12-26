// Ladestopps auf der Strecke: Welche Schnelllader liegen an der Route, wo lohnt sich ein Stopp, wie lange dauert er ungefähr?
// Rechenteil ohne DOM. Alles in km Reichweite: Ein voller Akku ist `akkuKwh / kwh100 * 100` km.
import { SCHNELL_KW } from './laden-core.js';

export const WEG_KM = 3; // so weit darf ein Schnelllader neben der Strecke liegen (Luftlinie)
export const OHNE_ANGABE = 0.8; // ohne Restreichweite rechnen wir mit 80 % Ladung
const ANHALTEN_MIN = 7; // abfahren, einparken, anstecken
const MIN_JE_UMWEG_KM = 1.2;
const HAENDLER_MIN = 15; // Säulen auf dem Hof von Autohäusern sind nachts und sonntags oft zu
const HAENDLER = /autohaus|automobil|autozentrum|porsche zentrum|sportwagen|kfz/i;
const GEGENUEBER_MIN = 10; // Rastanlage auf der anderen Seite: nur, wenn sonst nichts passt
const JE_ABSCHNITT = 2;
const ABSCHNITT_KM = 5;
const ZELLE = 0.05;
// Säulen auf Parkplätzen von Handelsketten bleiben draußen: Sie laufen oft nur zu Ladenzeiten, und die App schickt niemanden zu Ketten.
const KETTEN = /\b(aldi|lidl|edeka|rewe|kaufland|penny|netto|norma|marktkauf|globus|hornbach|bauhaus|obi|ikea|schwarz)\b/i;

// Erst mit Reserve und bis 80 % planen, weil es darüber langsam lädt. Nur wenn das nicht reicht, voller laden.
const STUFEN = [{ bis: 0.8, reserve: 0.1 }, { bis: 0.95, reserve: 0.1 }, { bis: 1, reserve: 0.05 }];

export const vollKm = (auto) => (auto.akkuKwh / auto.kwh100) * 100;

/**
 * Schnelllader an der Strecke, in Fahrtrichtung einsortiert.
 * `track` = { coords, cum } aus buildTrack, `standorte` = [lat, lon, kW, Ladepunkte, Betreiber].
 */
export function anDerStrecke(standorte, { coords, cum }, { wegKm = WEG_KM } = {}) {
  const zellen = new Map();
  const z = (lon, lat) => `${Math.floor(lon / ZELLE)}_${Math.floor(lat / ZELLE)}`;
  for (let i = 1; i < coords.length; i++) {
    const [a, b] = [coords[i - 1], coords[i]];
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) / (ZELLE / 2)));
    for (let t = 0; t <= n; t++) {
      const k = z(a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n);
      if (!zellen.has(k)) zellen.set(k, new Set());
      zellen.get(k).add(i);
    }
  }
  const out = [];
  for (const [lat, lon, kw, punkte, betreiber] of standorte) {
    if (!(kw >= SCHNELL_KW) || KETTEN.test(betreiber || '')) continue;
    const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
    const ky = 110.57;
    let best = null;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const i of zellen.get(z(lon + dx * ZELLE, lat + dy * ZELLE)) || []) {
        const ax = (coords[i - 1][0] - lon) * kx;
        const ay = (coords[i - 1][1] - lat) * ky;
        const bx = (coords[i][0] - lon) * kx - ax;
        const by = (coords[i][1] - lat) * ky - ay;
        const len = bx * bx + by * by;
        const t = len ? Math.max(0, Math.min(1, -(ax * bx + ay * by) / len)) : 0;
        const d = Math.hypot(ax + t * bx, ay + t * by);
        if (!best || d < best.d) best = { d, km: cum[i - 1] + t * (cum[i] - cum[i - 1]), links: ax * by - ay * bx > 0 };
      }
    }
    if (!best || best.d > wegKm) continue;
    out.push({
      id: `lade-${lat},${lon}`, lat, lng: lon, kw, punkte, brand: betreiber || 'Schnelllader', laden: true,
      routeKm: Math.round(best.km * 10) / 10,
      detourKm: Math.round(Math.max(0.6, best.d * 2.8) * 10) / 10,
      // Links dicht an der Strecke liegt oft die Rastanlage der Gegenrichtung.
      gegenueber: best.links && best.d > 0.02 && best.d < 0.3,
    });
  }
  return out.sort((a, b) => a.routeKm - b.routeKm);
}

/** Mittlere Ladeleistung bis 80 %: Säule oder Auto bremsen, und kein Auto hält seine Spitze durch. */
const mittelKw = (kw, ladeKw) => Math.min(kw * 0.9, ladeKw * 0.65);

/** Geschätzte Ladezeit in Minuten von/bis Anteil des Akkus. Über 80 % lädt es nur noch mit etwa einem Drittel. */
export function ladeMinuten(von, bis, kw, auto) {
  const schnell = Math.max(0, Math.min(bis, 0.8) - Math.min(von, 0.8));
  const langsam = Math.max(0, bis - Math.max(von, 0.8));
  return ((schnell + langsam * 3) * auto.akkuKwh * 60) / mittelKw(kw, auto.ladeKw);
}

const stoppMin = (k) => ANHALTEN_MIN + k.detourKm * MIN_JE_UMWEG_KM + (k.gegenueber ? GEGENUEBER_MIN : 0) + (HAENDLER.test(k.brand) ? HAENDLER_MIN : 0)
  // Viele Ladepunkte heißt: eher einer frei. Unbekannt (0) zählt wie einer.
  + Math.max(0, 4 - (k.punkte || 1));

// Je 5 km die besten zwei behalten, das reicht für einen guten Plan und hält die Suche klein.
function ausgesucht(kandidaten, auto) {
  const wert = (k) => stoppMin(k) + ladeMinuten(0.1, 0.6, k.kw, auto);
  const je = new Map();
  for (const k of kandidaten) {
    const a = Math.floor(k.routeKm / ABSCHNITT_KM);
    if (!je.has(a)) je.set(a, []);
    je.get(a).push(k);
  }
  return [...je.values()].flatMap((l) => l.sort((a, b) => wert(a) - wert(b)).slice(0, JE_ABSCHNITT)).sort((a, b) => a.routeKm - b.routeKm);
}

const prozent = (x) => Math.round(x * 100);

/**
 * Plant die Ladestopps mit der kürzesten Gesamtzeit.
 * → { reicht, stopps, luecke, reichweiteKm, reserveKm, vollKm, minuten, ankunftProzent }
 * `luecke`: Mit den bekannten Schnellladern geht es nicht sicher bis ans Ziel; dann steht höchstens der erste Stopp drin.
 */
export function planeLadestopps({ kandidaten, totalKm, abKm = 0, reichweiteKm = null, auto, ohne = new Set() }) {
  const voll = vollKm(auto);
  const start = Math.min(reichweiteKm ?? voll * OHNE_ANGABE, voll);
  const rest = Math.max(0, totalKm - abKm);
  const basis = { reichweiteKm: Math.round(start), reserveKm: Math.round(voll * STUFEN[0].reserve), vollKm: Math.round(voll) };
  if (start - rest >= voll * STUFEN[0].reserve) {
    return { ...basis, reicht: true, luecke: false, stopps: [], minuten: 0, ankunftProzent: prozent((start - rest) / voll) };
  }
  const vorn = ausgesucht(kandidaten.filter((k) => k.routeKm > abKm + 0.8 && !ohne.has(k.id)), auto);
  for (const stufe of STUFEN) {
    const weg = suche(vorn, { start, abKm, totalKm, voll, auto, ...stufe });
    if (weg) {
      const stopps = ausfuehren(weg, { start, abKm, totalKm, voll, auto, ...stufe });
      const letzter = stopps[stopps.length - 1];
      return {
        ...basis, reicht: false, luecke: false,
        stopps: stopps.map((s) => ({ ...s, ersatz: ersatzFuer(s, vorn, stopps, start, abKm) })),
        minuten: stopps.reduce((n, s) => n + s.minuten, 0),
        ankunftProzent: prozent((letzter.reichweiteAb - (totalKm - letzter.routeKm) - letzter.detourKm / 2) / voll),
      };
    }
  }
  // Kein sicherer Weg bis ans Ziel: wenigstens den besten erreichbaren Schnelllader nennen.
  const bei = (k) => start - (k.routeKm - abKm) - k.detourKm / 2;
  const sicher = vorn.filter((k) => bei(k) >= voll * 0.1);
  const erster = sicher[sicher.length - 1] || vorn.find((k) => bei(k) > 0);
  const stopps = erster ? [stoppAus(erster, bei(erster), voll * 0.95, voll, auto)] : [];
  return { ...basis, reicht: false, luecke: true, stopps, minuten: stopps[0]?.minuten || 0, ankunftProzent: null };
}

// Von hinten nach vorn: günstigste Zeit ab jedem Schnelllader, wenn man dort mit der Reserve ankommt.
function suche(ks, { start, abKm, totalKm, voll, auto, bis, reserve }) {
  const res = voll * reserve;
  const max = voll * bis;
  const zeit = [];
  const naechster = [];
  const laden = (k, vonKm, bisKm) => ladeMinuten(vonKm / voll, Math.max(vonKm, bisKm) / voll, k.kw, auto);
  // Was ab k nötig ist, um j (oder das Ziel) mit Reserve zu erreichen.
  const bedarf = (k, j) => (j ? j.routeKm - k.routeKm + j.detourKm / 2 : totalKm - k.routeKm) + k.detourKm / 2 + res;
  for (let i = ks.length - 1; i >= 0; i--) {
    zeit[i] = Infinity;
    const pruefe = (n, danach, ziel) => {
      if (n > max) return;
      const t = laden(ks[i], res, n) + danach;
      if (t < zeit[i]) { zeit[i] = t; naechster[i] = ziel; }
    };
    pruefe(bedarf(ks[i], null), 0, null);
    for (let j = i + 1; j < ks.length && ks[j].routeKm - ks[i].routeKm <= max; j++) {
      if (zeit[j] < Infinity) pruefe(bedarf(ks[i], ks[j]), zeit[j] + stoppMin(ks[j]), j);
    }
  }
  // Der erste Stopp: Dort kommt man mit dem an, was wirklich noch im Akku ist.
  let best = null;
  for (let i = 0; i < ks.length; i++) {
    const an = start - (ks[i].routeKm - abKm) - ks[i].detourKm / 2;
    if (an < res || zeit[i] === Infinity) continue;
    const ziele = [null, ...ks.keys()].filter((j) => j === null || (j > i && zeit[j] < Infinity));
    for (const j of ziele) {
      const n = bedarf(ks[i], j === null ? null : ks[j]);
      if (n > max) continue;
      const t = stoppMin(ks[i]) + laden(ks[i], an, n) + (j === null ? 0 : zeit[j] + stoppMin(ks[j]));
      if (!best || t < best.t) best = { t, i, j };
    }
  }
  if (!best) return null;
  const weg = [ks[best.i]];
  for (let j = best.j; j != null; j = naechster[j]) weg.push(ks[j]);
  return weg;
}

function ausfuehren(weg, { start, abKm, totalKm, voll, auto, bis, reserve }) {
  let km = abKm;
  let rw = start;
  return weg.map((k, i) => {
    rw -= k.routeKm - km + k.detourKm / 2;
    const n = weg[i + 1];
    const noetig = (n ? n.routeKm - k.routeKm + n.detourKm / 2 : totalKm - k.routeKm) + k.detourKm / 2 + voll * reserve;
    // Mindestens 10 % nachladen, auf volle 5 % aufrunden: Das gibt Luft für Wind, Kälte und Umleitungen.
    const bisKm = Math.max(noetig, Math.min(voll * bis, Math.ceil(Math.max(noetig, rw + voll * 0.1) / voll / 0.05 - 1e-6) * 0.05 * voll));
    const s = stoppAus(k, rw, bisKm, voll, auto);
    rw = bisKm - k.detourKm / 2;
    km = k.routeKm;
    return s;
  });
}

function stoppAus(k, anKm, abKm, voll, auto) {
  const [von, bis] = [Math.max(0, anKm / voll), Math.max(anKm, abKm) / voll];
  return {
    ...k,
    vonProzent: prozent(von), bisProzent: prozent(bis),
    kwh: Math.round((bis - von) * auto.akkuKwh),
    minuten: Math.max(5, Math.round(ladeMinuten(von, bis, k.kw, auto) / 5) * 5),
    reichweiteAn: Math.max(0, Math.round(anKm)), reichweiteAb: Math.round(Math.max(anKm, abKm)),
  };
}

// Falls die Säule belegt oder kaputt ist: die nächsten zwei anderen in der Nähe.
function ersatzFuer(s, ks, stopps, start, abKm) {
  const reichtBis = s === stopps[0] ? abKm + start : s.routeKm + s.reichweiteAn;
  return ks.filter((k) => !stopps.some((x) => x.id === k.id) && Math.abs(k.routeKm - s.routeKm) <= 20 && k.routeKm + k.detourKm / 2 < reichtBis)
    .sort((a, b) => Math.abs(a.routeKm - s.routeKm) - Math.abs(b.routeKm - s.routeKm)).slice(0, 2)
    .map(({ id, brand, kw, punkte, lat, lng, routeKm }) => ({ id, brand, kw, punkte, lat, lng, routeKm }));
}
