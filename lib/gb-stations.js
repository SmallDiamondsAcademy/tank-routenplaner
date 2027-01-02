// Tankstellen in Großbritannien entlang der Route.
// Standorte: eigene Kartendaten (public/tanken/, OpenStreetMap, monatlich). Der Preis ist dann geschätzt: Landesdurchschnitt, an
// Supermärkten etwas darunter, an Autobahn-Raststätten deutlich darüber.
// Wer gerade in Großbritannien ist, bekommt echte Preise: Die App liest dort die amtliche Liste (Fuel Finder, siehe
// functions/api/gb-preise.js) und schickt die Tankstellen nahe der Strecke als `live` mit.
import { inGb } from '../public/gb-core.js';
import { haversineKm } from './geo.js';
import { inEuro } from './gb-price.js';
import { kachelnInBoxen } from './orte-daten.js';
import { naheRoute } from './tk-gebiet.js';

export const RADIUS_KM = 2.5;
// Abstände zum Durchschnitt in Pence, Fuel Finder am 01.01.2027 laut ukmotoring.co.uk. Von Hand nachpflegen.
export const ABSTAND = { stand: '2027-01-01', supermarkt: { diesel: -2.1, e10: -2.3, e5: -2.3 }, autobahn: { diesel: 17.1, e10: 19.3, e5: 19.3 } };
const SUPERMARKT = /\b(tesco|asda|sainsbury|morrisons|costco)/i;

export const gbTeil = (coords) => coords.filter(inGb);

// Ein Rechteck je rund 40 km Strecke reicht, um die 0,5°-Kacheln zu finden.
function boxen(coords) {
  const out = [];
  let letzter = null;
  for (const c of coords) {
    if (letzter && haversineKm(letzter, c) < 15) continue;
    letzter = c;
    out.push([c[1] - 0.17, c[0] - 0.28, c[1] + 0.17, c[0] + 0.28]);
  }
  return out;
}

export function geschaetzt([id, lat, lng, name, place, autobahn], schnitt, fuel) {
  const supermarkt = SUPERMARKT.test(name);
  const pence = Math.round((schnitt.pence[fuel] + (autobahn ? ABSTAND.autobahn[fuel] : supermarkt ? ABSTAND.supermarkt[fuel] : 0)) * 10) / 10;
  return { id: `osm-${id}`, name, brand: name, address: '', place, lat, lng, price: inEuro(pence, schnitt.kurs), pence, country: 'GB', estimated: true, motorway: Boolean(autobahn) };
}

// `roh` kommt vom Gerät des Nutzers und gilt nur für seine eigene Antwort. Trotzdem nur plausible Werte übernehmen.
export function liveAus(roh, schnitt) {
  if (!Array.isArray(roh)) return [];
  return roh.slice(0, 400).flatMap((z) => {
    if (!Array.isArray(z)) return [];
    const [id, lat, lng, name, place, autobahn, pence] = z;
    if (typeof lat !== 'number' || typeof lng !== 'number' || !inGb([lng, lat]) || !(pence > 80 && pence < 350)) return [];
    const n = String(name || 'Tankstelle').slice(0, 70);
    return [{ id: `gb-${String(id).slice(0, 12)}`, name: n, brand: n, address: '', place: String(place || '').slice(0, 20), lat, lng, price: inEuro(pence, schnitt.kurs), pence, country: 'GB', motorway: Boolean(autobahn) }];
  });
}

/** coords = nur der Teil der Strecke in Großbritannien. */
export async function gbStationsAlong(coords, { schnitt, fuel, live, env, request }) {
  if (coords.length < 2) return [];
  const echt = naheRoute(liveAus(live, schnitt), coords, RADIUS_KM);
  if (echt.length) return echt;
  const zeilen = await kachelnInBoxen(boxen(coords), { env, request, ordner: 'tanken' });
  const nah = naheRoute(zeilen.map((z) => geschaetzt(z, schnitt, fuel)), coords, RADIUS_KM);
  // Manche Tankstelle steht doppelt in der Karte, als Punkt und als Fläche.
  return nah.filter((s, i) => !nah.slice(0, i).some((o) => o.name === s.name && haversineKm([o.lng, o.lat], [s.lng, s.lat]) < 0.15));
}
