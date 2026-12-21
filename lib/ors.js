// OpenRouteService: Ortssuche und Autorouten. https://openrouteservice.org
// api.openrouteservice.org ist seit 24.11.2026 abgeschaltet (HTTP 410). Neuer Host: api.heigit.org,
// derselbe API-Schlüssel gilt weiter.
// Ortssuche über Photon (Nachfolger von Pelias, das am 31.03.2027 abgeschaltet wird), gleicher Schlüssel.
// https://ask.openrouteservice.org/t/deprecating-geocoding-service-pelias-in-favour-of-photon/8276
const ORS = 'https://api.heigit.org/openrouteservice';
const GEOCODER = 'https://api.heigit.org/photon/v1';

// Photon kennt nur einen Länderfilter mit Zweibuchstaben-Codes. Wir suchen im Rechteck um DE, NL, BE und LU
// und filtern die Länder danach selbst, damit Treffer aus Frankreich, Polen usw. herausfallen.
const COUNTRIES = ['DE', 'NL', 'BE', 'LU'];
const BBOX = '2.5,49.4,15.1,55.1';

// Kontingent aufgebraucht (Tages- oder Minutenlimit von openrouteservice).
export class QuotaError extends Error {
  constructor() {
    super('Der Routendienst ist gerade ausgelastet (Tageskontingent erreicht). Bitte später noch einmal versuchen.');
    this.name = 'QuotaError';
  }
}

function check(res, what) {
  if (res.status === 429 || res.status === 403) throw new QuotaError();
  if (!res.ok) throw new Error(`${what} fehlgeschlagen (${res.status})`);
}

export async function geocode(text, apiKey, fetchImpl = fetch) {
  const url = new URL(`${GEOCODER}/api`);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('q', text);
  url.searchParams.set('limit', '15');
  url.searchParams.set('lang', 'de');
  url.searchParams.set('bbox', BBOX);
  const res = await fetchImpl(url, { headers: { authorization: apiKey } });
  check(res, 'Ortssuche');
  const data = await res.json();
  return (data.features || [])
    .map((f) => toPlace(f))
    .filter((p) => p.label && COUNTRIES.includes(p.country))
    .slice(0, 5);
}

// Umkehrsuche: Koordinate → Ortsname (für „Mein Standort“).
export async function reverse([lon, lat], apiKey, fetchImpl = fetch) {
  const url = new URL(`${GEOCODER}/reverse`);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('lon', String(lon));
  url.searchParams.set('lat', String(lat));
  url.searchParams.set('limit', '1');
  url.searchParams.set('lang', 'de');
  const res = await fetchImpl(url, { headers: { authorization: apiKey } });
  check(res, 'Standortsuche');
  const data = await res.json();
  return (data.features || []).map((f) => toPlace(f, [lon, lat])).filter((p) => p.label);
}

function toPlace(f, coord = f.geometry.coordinates) {
  const p = f.properties || {};
  return { label: photonLabel(p), country: (p.countrycode || '').toUpperCase(), coord };
}

// Photon liefert keine fertige Bezeichnung wie Pelias. Wir bauen sie aus den Teilen,
// z. B. „Bochum, Nordrhein-Westfalen, Deutschland“ oder „Kortumstraße 1, 44787 Bochum, Deutschland“.
export function photonLabel(p) {
  const street = p.street ? [p.street, p.housenumber].filter(Boolean).join(' ') : '';
  const town = p.city || p.town || p.village || p.locality || p.district || '';
  const place = [p.postcode, town].filter(Boolean).join(' ');
  const parts = [];
  if (p.name) parts.push(p.name);
  if (street && street !== p.name) parts.push(street);
  if (place && town !== p.name) parts.push(place);
  if (!town && p.state && p.state !== p.name) parts.push(p.state);
  else if (town === p.name && p.state) parts.push(p.state);
  if (p.country && p.country !== p.name) parts.push(p.country);
  return parts.join(', ');
}

export async function route(start, end, apiKey, fetchImpl = fetch) {
  const res = await fetchImpl(`${ORS}/v2/directions/driving-car/geojson`, {
    method: 'POST',
    headers: { authorization: apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({ coordinates: [start, end] }),
  });
  check(res, 'Routenberechnung');
  const data = await res.json();
  const feature = data.features?.[0];
  if (!feature) throw new Error('Keine Route gefunden');
  return {
    coords: thin(feature.geometry.coordinates, 1500),
    distanceKm: Math.round(feature.properties.summary.distance / 100) / 10,
    durationMin: Math.round(feature.properties.summary.duration / 60),
  };
}

// Reduziert die Punktzahl, damit Antworten klein bleiben. Start und Ziel bleiben erhalten.
export function thin(coords, max) {
  if (coords.length <= max) return coords;
  const step = (coords.length - 1) / (max - 1);
  const out = [];
  for (let i = 0; i < max; i++) out.push(coords[Math.round(i * step)]);
  return out;
}
