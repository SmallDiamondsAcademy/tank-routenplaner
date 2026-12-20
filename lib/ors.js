// OpenRouteService: Ortssuche und Autorouten. https://openrouteservice.org
const ORS = 'https://api.openrouteservice.org';

export async function geocode(text, apiKey, fetchImpl = fetch) {
  const url = new URL(`${ORS}/geocode/search`);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('text', text);
  url.searchParams.set('size', '5');
  url.searchParams.set('boundary.country', 'DE,NL,BE,LU');
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Ortssuche fehlgeschlagen (${res.status})`);
  const data = await res.json();
  return (data.features || []).map((f) => ({
    label: f.properties?.label,
    country: (f.properties?.country_code || '').toUpperCase() || countryFromA3(f.properties?.country_a),
    coord: f.geometry.coordinates,
  }));
}

export async function route(start, end, apiKey, fetchImpl = fetch) {
  const res = await fetchImpl(`${ORS}/v2/directions/driving-car/geojson`, {
    method: 'POST',
    headers: { authorization: apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({ coordinates: [start, end] }),
  });
  if (!res.ok) throw new Error(`Routenberechnung fehlgeschlagen (${res.status})`);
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
