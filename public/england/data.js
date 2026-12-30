// Daten für den englischen Bereich holen: Kacheln aus /uk/, Ortssuche und Route über die eigene API. Läuft im Browser.
import { outcode, tilesAround } from './core.js';
import { stationsFrom } from './fuel-csv.js';

export class Oops extends Error {}
const kachel = new Map();
const json = (url) => {
  if (!kachel.has(url)) {
    kachel.set(url, fetch(url).then((r) => { if (!r.ok) throw new Oops('I couldn’t load the data. Please check your connection and try again.'); return r.json(); }).catch((e) => { kachel.delete(url); throw e instanceof Oops ? e : new Oops('You seem to be offline. Please try again in a moment.'); }));
  }
  return kachel.get(url);
};
/** `was`: tanken, orte oder ziele → { items, stand } */
export async function near(was, coords, km) {
  const { kacheln, stand } = await json(`/uk/${was}/index.json`);
  const teile = await Promise.all(tilesAround(coords, km).filter((k) => kacheln[k]).map((k) => json(`/uk/${was}/${k}.json`)));
  return { items: teile.flat(), stand };
}

let preise;
/** Alle Tankstellen mit amtlichem Preis; null, wenn die Quelle gerade nicht (oder nicht von hier) antwortet. */
export const fuelPrices = () => (preise ||= fetch('/england/fuel', { signal: AbortSignal.timeout(20000) })
  .then(async (r) => { if (!r.ok) throw new Error('keine Preise'); const l = stationsFrom(await r.text()); if (l.length < 1000) throw new Error('zu wenige'); return l; })
  .catch(() => { preise = null; return null; }));

export async function findPlaces(q) {
  const o = outcode(q);
  if (o) {
    // Postleitzahlen kennt die Ortssuche nur teilweise. Die Gegend aus den eigenen Daten geht immer.
    const p = (await json('/uk/orte/outcodes.json').catch(() => ({})))[o];
    if (p) return [{ label: q.toUpperCase().trim(), coord: [p[1], p[0]] }];
  }
  let res;
  try { res = await fetch(`/api/geocode?land=gb&q=${encodeURIComponent(q)}`); } catch { throw new Oops('You seem to be offline. Please try again in a moment.'); }
  if (!res.ok) throw new Oops('The place search is taking a break. Please try again in a moment.');
  return (await res.json()).results;
}
export async function placeFor(q) {
  const [p] = await findPlaces(q);
  if (!p) throw new Oops(`I couldn’t find “${q}”. Try a town or a postcode.`);
  return p;
}
export const here = () => new Promise((ok, no) => {
  if (!navigator.geolocation) { no(new Oops('Your browser can’t share your location. Please type a place instead.')); return; }
  navigator.geolocation.getCurrentPosition((p) => ok({ label: 'Where you are', coord: [p.coords.longitude, p.coords.latitude], here: true }),
    () => no(new Oops('I can’t see your location. Allow it for this page, or type a place instead.')), { enableHighAccuracy: false, timeout: 12000, maximumAge: 120000 });
});
export async function routeFor(a, b) {
  let res;
  try { res = await fetch('/api/route', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ start: a.coord, end: b.coord }) }); } catch { throw new Oops('You seem to be offline. Please try again in a moment.'); }
  if (!res.ok) throw new Oops(res.status === 422 ? 'I can’t find a road to that place. Try a town nearby.' : 'The route service is taking a break. Please try again in a moment.');
  return res.json();
}
export const inBritain = ([lng, lat]) => lat > 49.8 && lat < 61 && lng > -8.7 && lng < 1.9;
