import { haversineKm } from './geo.js';

// Tankstellen in den Niederlanden entlang der Route aus OpenStreetMap (Overpass API, ohne Schlüssel).
// Für NL gibt es keine offene Preis-API pro Tankstelle (die ACM hat eine solche Pflicht am 05.11.2026 nur
// empfohlen). Der Preis wird daher geschätzt: CBS-Tagesdurchschnitt, bei unbemannten Discount-Ketten abzüglich
// des Abstands, den CBS für unbemannte Stationen misst (Tabelle 81567NED, monatlich).
const OVERPASS = 'https://overpass-api.de/api/interpreter';

// Grobe Umrandung der europäischen Niederlande. Nur wenn die Route sie berührt, wird Overpass gefragt.
export const NL_BBOX = { minLon: 3.3, maxLon: 7.25, minLat: 50.74, maxLat: 53.6 };

// CBS 81567NED, November 2026, Diesel: Durchschnitt 2,292 €, unbemannt (nicht Autobahn) 2,251 €,
// bemannt an der Autobahn 2,493 €. Von Hand nachpflegen.
export const UNSTAFFED_GAP = { stand: '2026-11', diesel: 0.04, e10: 0.04, e5: 0.04 };
export const MOTORWAY_SURCHARGE = { stand: '2026-11', diesel: 0.2, e10: 0.2, e5: 0.2 };

// Unbemannte Discount-Ketten. Für sie gilt der CBS-Abschlag für unbemannte Stationen.
export const DISCOUNT_BRANDS = [
  { match: /tango/i, name: 'Tango' },
  { match: /tinq/i, name: 'Tinq' },
  { match: /firezone/i, name: 'Firezone' },
  { match: /avia\s*xpress/i, name: 'AVIA XPress' },
  { match: /esso\s*express/i, name: 'Esso Express' },
  { match: /\bbp\s*express/i, name: 'BP Express' },
];

export function touchesNl(coords) {
  const b = NL_BBOX;
  return coords.some(([lon, lat]) => lon >= b.minLon && lon <= b.maxLon && lat >= b.minLat && lat <= b.maxLat);
}

export function overpassQuery(coords, radiusM = 2500) {
  const line = coords.map(([lon, lat]) => `${lat.toFixed(5)},${lon.toFixed(5)}`).join(',');
  return `[out:json][timeout:25];
area["ISO3166-1"="NL"]["admin_level"="2"]->.nl;
(
  nwr["amenity"="fuel"](around:${radiusM},${line})(area.nl);
  nwr["highway"="services"](around:${radiusM},${line})(area.nl);
);
out center tags;`;
}

export function estimateNlPrice(tags, nlAverage, fuel = 'diesel', { motorway = false } = {}) {
  if (motorway) {
    return { price: round3(nlAverage + (MOTORWAY_SURCHARGE[fuel] ?? 0)), discountBrand: null, unstaffed: false, motorway: true };
  }
  const text = `${tags.brand || ''} ${tags.name || ''} ${tags.operator || ''}`;
  const brand = DISCOUNT_BRANDS.find((b) => b.match.test(text)) ||
    (tags.self_service === 'only' || tags.automated === 'yes' ? { name: null } : null);
  const discount = brand ? UNSTAFFED_GAP[fuel] ?? 0 : 0;
  return { price: round3(nlAverage - discount), discountBrand: brand?.name || null, unstaffed: !!brand, motorway: false };
}

const round3 = (n) => Math.round(n * 1000) / 1000;

export function parseNlStations(elements, nlAverage, fuel) {
  const pos = (el) => [el.lon ?? el.center?.lon, el.lat ?? el.center?.lat];
  // Tankstellen an Autobahn-Raststätten (highway=services) sind in NL rund 20 Cent teurer.
  const services = elements.filter((el) => el.tags?.highway === 'services').map(pos);
  const out = [];
  const seen = new Set();
  for (const el of elements) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    const t = el.tags || {};
    if (t.amenity !== 'fuel') continue;
    // Reine LKW- oder LNG-Stationen ohne Diesel/Benzin für PKW überspringen.
    if (t.hgv === 'only' || (t['fuel:diesel'] === 'no' && fuel === 'diesel')) continue;
    const id = `osm-${el.type}-${el.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const motorway = services.some((p) => haversineKm(p, [lng, lat]) < 0.5);
    const { price, discountBrand, unstaffed } = estimateNlPrice(t, nlAverage, fuel, { motorway });
    out.push({
      id,
      name: t.name || t.brand || 'Tankstelle',
      brand: t.brand || discountBrand || '',
      address: [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' '),
      place: [t['addr:postcode'], t['addr:city']].filter(Boolean).join(' '),
      lat,
      lng,
      price,
      country: 'NL',
      estimated: true,
      discountBrand,
      unstaffed,
      motorway,
    });
  }
  return out;
}

// Maximal ~150 Punkte, damit die Overpass-Anfrage klein bleibt.
export async function nlStationsAlong(coords, { nlAverage, fuel, fetchImpl = fetch } = {}) {
  if (!coords.length || !touchesNl(coords) || typeof nlAverage !== 'number') return [];
  const step = Math.max(1, Math.ceil(coords.length / 150));
  const thinned = coords.filter((_, i) => i % step === 0 || i === coords.length - 1);
  const res = await fetchImpl(OVERPASS, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'tank-routenplaner (Cloudflare Pages)' },
    body: new URLSearchParams({ data: overpassQuery(thinned) }),
  });
  if (!res.ok) throw new Error(`Tankstellensuche NL fehlgeschlagen (${res.status})`);
  const data = await res.json();
  return parseNlStations(data.elements || [], nlAverage, fuel);
}
