// OpenRouteService: Ortssuche und Autorouten. https://openrouteservice.org
// api.openrouteservice.org ist seit 24.11.2026 abgeschaltet (HTTP 410). Neuer Host: api.heigit.org,
// derselbe API-Schlüssel gilt weiter.
// Achtung: Die Pelias-Ortssuche wird am 31.03.2027 abgeschaltet und durch Photon (/photon/v1) ersetzt.
const ORS = 'https://api.heigit.org/openrouteservice';
const GEOCODER = 'https://api.heigit.org/pelias/v1';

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
  const url = new URL(`${GEOCODER}/search`);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('text', text);
  url.searchParams.set('size', '5');
  url.searchParams.set('boundary.country', 'DE,NL,BE,LU');
  const res = await fetchImpl(url);
  check(res, 'Ortssuche');
  const data = await res.json();
  return (data.features || []).map((f) => toPlace(f));
}

function toPlace(f, coord = f.geometry.coordinates) {
  return {
    label: f.properties?.label,
    country: (f.properties?.country_code || '').toUpperCase() || countryFromA3(f.properties?.country_a),
    coord,
  };
}

// Umkehrsuche: Koordinate → Ortsname (für „Mein Standort“).
export async function reverse([lon, lat], apiKey, fetchImpl = fetch) {
  const url = new URL(`${GEOCODER}/reverse`);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('point.lon', String(lon));
  url.searchParams.set('point.lat', String(lat));
  url.searchParams.set('size', '1');
  const res = await fetchImpl(url);
  check(res, 'Standortsuche');
  const data = await res.json();
  return (data.features || []).map((f) => toPlace(f, [lon, lat]));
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

function countryFromA3(a3) {
  return { DEU: 'DE', NLD: 'NL', BEL: 'BE', LUX: 'LU' }[a3] || '';
}
