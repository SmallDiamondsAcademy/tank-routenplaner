// Laden und genießen: Welche Ladesäule ist zu Fuß vom Hof, Markt oder Ausflugsziel erreichbar, welcher Schnelllader liegt in der Nähe?
// Rechenteil ohne DOM. Standorte kommen aus public/laden/ als [lat, lon, kW je Ladepunkt, Ladepunkte, Betreiber] (0 = unbekannt).
export const FUSS_M = 700; // Luftlinie, das sind gut 10 Minuten zu Fuß
export const NAH_KM = 5;
export const SCHNELL_KW = 50;
export const KACHEL = 0.5; // wie lib/orte.js

const ecke = (x) => Math.floor(x / KACHEL) * KACHEL;
const meter = (lat, lng, s) => Math.hypot((s[0] - lat) * 111000, (s[1] - lng) * 111000 * Math.cos((lat * Math.PI) / 180));

/** Dateinamen aller Kacheln, die man für diese Orte braucht. */
export function kachelnUm(orte, km = NAH_KM) {
  const out = new Set();
  for (const { lat, lng } of orte) {
    const dLat = km / 111;
    const dLon = km / (111 * Math.cos((lat * Math.PI) / 180));
    for (const la of [ecke(lat - dLat), ecke(lat + dLat)]) for (const lo of [ecke(lng - dLon), ecke(lng + dLon)]) out.add(`${lo}_${la}`);
  }
  return [...out];
}

const alsObjekt = (s, m) => ({ lat: s[0], lng: s[1], kw: s[2], punkte: s[3], betreiber: s[4], m: Math.round(m) });

/** Standorte in ein Raster legen, damit die Suche auch bei vielen tausend Säulen schnell ist. */
export function raster(standorte) {
  const g = new Map();
  for (const s of standorte) {
    const k = `${Math.floor(s[1] * 10)}_${Math.floor(s[0] * 10)}`;
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(s);
  }
  return g;
}

/**
 * → { fuss, nah }: `fuss` = beste Säule zu Fuß (ein Schnelllader geht vor, sonst die nächste), `nah` = nächster Schnelllader
 * bis 5 km, falls zu Fuß keiner da ist. Beides kann null sein.
 */
export function ladenBei({ lat, lng }, g) {
  let langsam = null;
  let schnell = null;
  let nah = null;
  const [x, y] = [Math.floor(lng * 10), Math.floor(lat * 10)];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    for (const s of g.get(`${x + i}_${y + j}`) || []) {
      const m = meter(lat, lng, s);
      if (m > NAH_KM * 1000) continue;
      const flott = s[2] >= SCHNELL_KW;
      if (flott && (!nah || m < nah.m)) nah = { s, m };
      if (m > FUSS_M) continue;
      if (flott) { if (!schnell || m < schnell.m) schnell = { s, m }; } else if (!langsam || m < langsam.m) langsam = { s, m };
    }
  }
  const fuss = schnell || langsam;
  return { fuss: fuss && alsObjekt(fuss.s, fuss.m), nah: !schnell && nah ? alsObjekt(nah.s, nah.m) : null };
}

/** Pluspunkte bei der Ausflugsplanung: Ein Stopp, an dem das Auto lädt, ist etwa 15 bis 20 km Fahrt wert. */
export const ladenBonus = (x) => (x.laden?.fuss ? (x.laden.fuss.kw >= SCHNELL_KW ? 2.5 : 1.8) : 0);

/** Fußweg in Minuten: Wege sind länger als die Luftlinie, 75 m je Minute. */
export const fussMin = (m) => Math.max(1, Math.round((m * 1.3) / 75));

export function saeuleText({ kw, punkte, betreiber }) {
  return [kw ? `bis ${kw} kW` : 'Leistung nicht bekannt', punkte ? `${punkte} ${punkte === 1 ? 'Ladepunkt' : 'Ladepunkte'}` : '', betreiber].filter(Boolean).join(' · ');
}
