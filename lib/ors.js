// OpenRouteService: Ortssuche und Autorouten. https://openrouteservice.org
// api.openrouteservice.org ist seit 24.11.2026 abgeschaltet (HTTP 410). Neuer Host: api.heigit.org,
// derselbe API-Schlüssel gilt weiter.
// Ortssuche über Photon (Nachfolger von Pelias, das am 31.03.2027 abgeschaltet wird), gleicher Schlüssel.
// https://ask.openrouteservice.org/t/deprecating-geocoding-service-pelias-in-favour-of-photon/8276
const ORS = 'https://api.heigit.org/openrouteservice';
const GEOCODER = 'https://api.heigit.org/photon/v1';

// Photon lehnt jeden unbekannten Parameter mit HTTP 400 ab („Unknown query parameter“). Deshalb geht der
// Schlüssel hier nur im Authorization-Header mit, nie als api_key in der Adresse.
// Länderfilter: countrycode darf mehrfach vorkommen (Zweibuchstaben-Codes).
const COUNTRIES = ['DE', 'NL', 'BE', 'LU'];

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
  url.searchParams.set('q', text);
  url.searchParams.set('limit', '10');
  url.searchParams.set('lang', 'de');
  for (const c of COUNTRIES) url.searchParams.append('countrycode', c);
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

// Autoroute, optional über Zwischenziele (`via`, z. B. die Tankstelle). Liefert auch Abbiegehinweise
// (`steps`) für die Navigation in der App: km = Position des Manövers ab Start.
// `avoid`: Stellen, die umfahren werden sollen (z. B. ein Stau), als [lon, lat].
export async function route(start, end, apiKey, fetchImpl = fetch, { via = [], avoid = [] } = {}) {
  const request = { coordinates: [start, ...via, end], language: 'de', instructions: true, units: 'm' };
  if (avoid.length) request.options = { avoid_polygons: avoidPolygons(avoid) };
  const res = await fetchImpl(`${ORS}/v2/directions/driving-car/geojson`, {
    method: 'POST',
    headers: { authorization: apiKey, 'content-type': 'application/json' },
    body: JSON.stringify(request),
  });
  check(res, 'Routenberechnung');
  const data = await res.json();
  const feature = data.features?.[0];
  if (!feature) throw new Error('Keine Route gefunden');
  return {
    coords: thin(feature.geometry.coordinates, 1500),
    distanceKm: Math.round(feature.properties.summary.distance / 100) / 10,
    durationMin: Math.round(feature.properties.summary.duration / 60),
    steps: compactSteps(feature.properties.segments, feature.geometry.coordinates),
  };
}

// Um jede Stelle ein kleines Quadrat (ca. 1 × 1 km), das die Route nicht befahren darf. Klein genug,
// dass nur die Autobahn an der Stelle gesperrt wird und nicht die ganze Gegend.
export function avoidPolygons(points, halfKm = 0.5) {
  return {
    type: 'MultiPolygon',
    coordinates: points.map(([lon, lat]) => {
      const dLat = halfKm / 110.57;
      const dLon = halfKm / (111.32 * Math.cos((lat * Math.PI) / 180));
      const r = (n) => Math.round(n * 1e5) / 1e5;
      return [[
        [r(lon - dLon), r(lat - dLat)], [r(lon + dLon), r(lat - dLat)], [r(lon + dLon), r(lat + dLat)],
        [r(lon - dLon), r(lat + dLat)], [r(lon - dLon), r(lat - dLat)],
      ]];
    }),
  };
}

// Abbiegehinweise schlank machen. ORS-Typen: 0 links, 1 rechts, 2/3 scharf, 4/5 leicht, 6 geradeaus,
// 7 Kreisverkehr, 8 Kreisverkehr verlassen, 9 wenden, 10 Ziel, 11 Start, 12/13 links/rechts halten.
// `leg` zählt die Abschnitte (0 = bis zum ersten Zwischenziel).
export function compactSteps(segments = [], fullCoords = []) {
  const out = [];
  let m = 0;
  segments.forEach((seg, leg) => {
    for (const st of seg.steps || []) {
      const at = fullCoords[st.way_points?.[0]];
      out.push({
        km: Math.round(m) / 1000,
        type: st.type,
        name: st.name && st.name !== '-' ? st.name : '',
        ...(st.exit_number ? { exit: st.exit_number } : {}),
        leg,
        ...(at ? { at: [Math.round(at[0] * 1e5) / 1e5, Math.round(at[1] * 1e5) / 1e5] } : {}),
      });
      m += st.distance || 0;
    }
  });
  return out.slice(0, 600);
}

// Reduziert die Punktzahl, damit Antworten klein bleiben. Start und Ziel bleiben erhalten.
export function thin(coords, max) {
  if (coords.length <= max) return coords;
  const step = (coords.length - 1) / (max - 1);
  const out = [];
  for (let i = 0; i < max; i++) out.push(coords[Math.round(i * step)]);
  return out;
}
