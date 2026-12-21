// Sparsame Preisabfrage für die Routensuche: wenige große Kreise (25 km, alle Sorten auf einmal) statt vieler kleiner.
// Tankerkönig wünscht höchstens eine Umkreissuche pro Minute. Jede Antwort wird deshalb für alle Nutzer und alle
// Kraftstoffe geteilt: 5 Minuten lang immer, bis 15 Minuten, wenn gerade erst eine Abfrage lief oder eine scheitert.
// Die App zeigt immer die Uhrzeit der ältesten verwendeten Preise.
import { cumulativeKm } from './route-pos.js';
import { FUELS } from './tankerkoenig.js';
import { peek, remember } from './cache.js';

const TK = 'https://creativecommons.tankerkoenig.de/json/list.php';
export const GEBIET_KM = 25; // Höchstwert bei Tankerkönig
export const FRISCH_S = 300;
export const NOTFALLS_S = 900;
const ABSTAND_S = 60;
const PUNKT_ALLE_KM = 38;
export const MAX_PUNKTE = 3;
export const NAHE_KM = 9; // Tankstellen weiter weg von der Route zählen nicht

// Raster ca. 5 km: Suchen in derselben Gegend treffen denselben Eintrag. Der Kreis deckt den Versatz ab.
export function aufRaster([lng, lat]) {
  const snap = (n, g) => Math.round(Math.round(n / g) * g * 1000) / 1000;
  return [snap(lng, 0.08), snap(lat, 0.05)];
}

// Mittelpunkte der Kreise entlang der Route, gleichmäßig verteilt, höchstens MAX_PUNKTE.
export function mittelpunkte(coords) {
  if (coords.length < 2) return coords.map(aufRaster);
  const cum = cumulativeKm(coords, 0);
  const total = cum[cum.length - 1];
  const n = Math.min(MAX_PUNKTE, Math.max(1, Math.ceil(total / PUNKT_ALLE_KM)));
  const punkte = new Map();
  for (let i = 0; i < n; i++) {
    const ziel = ((i + 0.5) * total) / n;
    let j = cum.findIndex((k) => k >= ziel);
    if (j < 1) j = Math.min(1, coords.length - 1);
    const laenge = cum[j] - cum[j - 1] || 1;
    const t = Math.min(1, Math.max(0, (ziel - cum[j - 1]) / laenge));
    const [a, b] = [coords[j - 1], coords[j]];
    const p = aufRaster([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    punkte.set(p.join(), p);
  }
  return [...punkte.values()];
}

// Nur Tankstellen nahe der Route behalten (schnelle ebene Näherung, Abstand zu den Streckenstücken).
export function naheRoute(stations, coords, km = NAHE_KM) {
  const cos = Math.cos((coords[0][1] * Math.PI) / 180);
  const xy = ([lng, lat]) => [lng * 111.32 * cos, lat * 110.57];
  // Auf Stücke von mindestens 2 km ausdünnen, sonst wird es bei langen Strecken zu viel Rechnerei.
  const line = [xy(coords[0])];
  for (const c of coords) {
    const p = xy(c);
    const l = line[line.length - 1];
    if (Math.hypot(p[0] - l[0], p[1] - l[1]) >= 2) line.push(p);
  }
  line.push(xy(coords[coords.length - 1]));
  return stations.filter((s) => {
    const [x, y] = xy([s.lng, s.lat]);
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1];
      const dx = line[i][0] - ax;
      const dy = line[i][1] - ay;
      const len = dx * dx + dy * dy;
      const t = len ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
      if ((x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= km * km) return true;
    }
    return false;
  });
}

async function abfragen([lng, lat], apiKey, fetchImpl) {
  const url = new URL(TK);
  for (const [k, v] of Object.entries({ lat, lng, rad: GEBIET_KM, sort: 'dist', type: 'all', apikey: apiKey })) url.searchParams.set(k, String(v));
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Tankerkönig antwortet mit ${res.status}`);
  const data = await res.json();
  if (!data.ok) throw new Error(`Tankerkönig: ${data.message || 'unbekannter Fehler'}`);
  return (data.stations || []).filter((s) => s.isOpen !== false).map((s) => ({
    id: s.id,
    name: s.name,
    brand: s.brand,
    address: [s.street, s.houseNumber].filter(Boolean).join(' ').trim(),
    place: [s.postCode, s.place].filter(Boolean).join(' '),
    lat: s.lat,
    lng: s.lng,
    ...Object.fromEntries(FUELS.map((f) => [f, typeof s[f] === 'number' && s[f] > 0 ? s[f] : null])),
  }));
}

// Lief in der letzten Minute schon eine Abfrage? (Gilt je Cloudflare-Rechenzentrum.)
export async function geradeAbgefragt() {
  return Boolean(await peek('tk:zuletzt'));
}
export const merkeAbfrage = () => remember('tk:zuletzt', 1, ABSTAND_S);

export class LimitError extends Error {
  constructor() {
    super('Tageslimit für neue Preisabfragen erreicht');
    this.name = 'LimitError';
  }
}

// Alle offenen Tankstellen im Kreis mit den Preisen aller Sorten: { value, cachedAt }.
// darfNeu() wird erst gefragt, wenn wirklich eine neue Abfrage nötig ist (Tageslimit).
export async function gebiet(punkt, apiKey, fetchImpl = fetch, darfNeu = async () => true) {
  const key = `tk:v2:${punkt[1]}:${punkt[0]}`;
  const alt = await peek(key);
  const alter = alt ? (Date.now() - Date.parse(alt.cachedAt)) / 1000 : Infinity;
  if (alter < FRISCH_S) return alt;
  if (alter < NOTFALLS_S && await geradeAbgefragt()) return alt;
  if (!await darfNeu()) {
    if (alter < NOTFALLS_S) return alt;
    throw new LimitError();
  }
  try {
    await merkeAbfrage();
    return await remember(key, await abfragen(punkt, apiKey, fetchImpl), NOTFALLS_S);
  } catch (err) {
    if (alter < NOTFALLS_S) return alt;
    throw err;
  }
}

export function preiseFuer(stations, fuel) {
  return stations.filter((s) => s[fuel] != null).map(({ diesel, e5, e10, ...s }) => ({ ...s, price: { diesel, e5, e10 }[fuel] }));
}
