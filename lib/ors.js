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

// `land: 'gb'` sucht nur in Großbritannien und antwortet auf Englisch (geschützter englischer Bereich).
export async function geocode(text, apiKey, fetchImpl = fetch, { land = '' } = {}) {
  const laender = land === 'gb' ? ['GB'] : COUNTRIES;
  const url = new URL(`${GEOCODER}/api`);
  url.searchParams.set('q', text);
  url.searchParams.set('limit', '10');
  url.searchParams.set('lang', land === 'gb' ? 'en' : 'de');
  for (const c of laender) url.searchParams.append('countrycode', c);
  const res = await fetchImpl(url, { headers: { authorization: apiKey } });
  check(res, 'Ortssuche');
  const data = await res.json();
  return (data.features || [])
    .map((f) => toPlace(f))
    .filter((p) => p.label && laender.includes(p.country))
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
// `durch`: Nummern (in `via`) von Punkten, durch die die Route nur hindurchführen soll (Stützpunkte, damit
// eine gewählte Ausweichstrecke erhalten bleibt). Dort gibt es keine Ansage „erreicht“.
// `preference`: fastest (Standard), shortest oder recommended.
export async function route(start, end, apiKey, fetchImpl = fetch, { via = [], avoid = [], durch = [], preference, umkreisM = 0 } = {}) {
  const coordinates = [start, ...via, end];
  // Seen, Schutzgebiete und die Mitte einer Gegend liegen oft abseits der Straße: weiter nach der nächsten suchen.
  // Start und Ende dürfen noch weiter weg liegen: Die Mitte einer Berg-Gegend ist oft ein Gipfel.
  const radiuses = umkreisM ? { radiuses: coordinates.map((_, i) => (i === 0 || i === coordinates.length - 1 ? Math.max(umkreisM, 6000) : umkreisM)) } : {};
  const data = await directions({ coordinates, ...radiuses, ...(preference && preference !== 'fastest' ? { preference } : {}) }, apiKey, fetchImpl, avoid);
  const feature = data.features?.[0];
  if (!feature) throw new Error('Keine Route gefunden');
  return toRoute(feature, durch);
}

// Ab dieser Luftlinie gibt openrouteservice keine Alternativrouten mehr heraus (öffentliche API: Strecken
// bis etwa 100 km). Darüber holen wir nur „schnellste“, „kürzeste“ und „empfohlene“.
export const ALT_MAX_AIR_KM = 75;

// Mehrere Routen für die Auswahl günstigste / schnellste / optimale. Jede mit `preference`
// (für Neuberechnungen unterwegs). Fast gleiche Routen werden zusammengefasst.
export async function routeVariants(start, end, apiKey, fetchImpl = fetch, { avoid = [] } = {}) {
  const base = { coordinates: [start, end] };
  const fastest = async () => {
    if (airKm(start, end) <= ALT_MAX_AIR_KM) {
      try {
        const data = await directions({ ...base, alternative_routes: { target_count: 3, share_factor: 0.6, weight_factor: 1.5 } }, apiKey, fetchImpl, avoid);
        if (data.features?.length) return data.features.map((f, i) => ({ preference: 'fastest', alt: i, ...toRoute(f) }));
      } catch (err) {
        if (err instanceof QuotaError) throw err;
        // Alternativen abgelehnt (z. B. Strecke zu lang): dann eben ohne.
      }
    }
    const data = await directions(base, apiKey, fetchImpl, avoid);
    if (!data.features?.[0]) throw new Error('Keine Route gefunden');
    return [{ preference: 'fastest', alt: 0, ...toRoute(data.features[0]) }];
  };
  const other = async (preference) => {
    try {
      const data = await directions({ ...base, preference }, apiKey, fetchImpl, avoid);
      return data.features?.[0] ? [{ preference, alt: 0, ...toRoute(data.features[0]) }] : [];
    } catch (err) {
      if (err instanceof QuotaError) throw err;
      return []; // Die schnellste Route reicht notfalls allein.
    }
  };
  const lists = await Promise.all([fastest(), other('shortest'), other('recommended')]);
  return dedupeRoutes(lists.flat());
}

// Gleich lange und gleich schnelle Routen sind praktisch dieselbe Strecke.
export function dedupeRoutes(routes) {
  const out = [];
  for (const r of routes) {
    const same = out.find((o) => Math.abs(o.distanceKm - r.distanceKm) <= Math.max(0.3, o.distanceKm * 0.003)
      && Math.abs(o.durationMin - r.durationMin) <= 1);
    if (!same) out.push(r);
  }
  return out.slice(0, 5);
}

// Ein Punkt liegt zu weit von jeder Straße weg. `punkt` = Nummer in coordinates (0 = Start).
export class NichtErreichbarError extends Error {
  constructor(punkt) {
    super('Zu einem der Stopps führt keine Straße.');
    this.name = 'NichtErreichbarError';
    this.punkt = punkt;
  }
}

async function directions(request, apiKey, fetchImpl, avoid = []) {
  const body = { ...request, language: 'de', instructions: true, units: 'm' };
  if (avoid.length) body.options = { avoid_polygons: avoidPolygons(avoid) };
  const res = await fetchImpl(`${ORS}/v2/directions/driving-car/geojson`, {
    method: 'POST',
    headers: { authorization: apiKey, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 404) {
    const text = (await res.json().catch(() => null))?.error?.message;
    // Keine Straße in der Nähe, oder die Straße dort hängt nicht am übrigen Netz (dann ist der zweite Punkt der abgeschnittene).
    const m = /routable point.*?coordinate (\d+)/i.exec(text || '') || /between points \d+ ?(?:\([^)]*\))? and (\d+)/i.exec(text || '');
    if (m) throw new NichtErreichbarError(Number(m[1]));
  }
  check(res, 'Routenberechnung');
  return res.json();
}

function toRoute(feature, durch = []) {
  return {
    coords: thinGenau(feature.geometry.coordinates, 1400, 600, manoeverPunkte(feature.properties.segments)),
    distanceKm: Math.round(feature.properties.summary.distance / 100) / 10,
    durationMin: Math.round(feature.properties.summary.duration / 60),
    // Fahrzeit mit Anhänger: höchstens 80 bzw. 100 km/h (die App wählt nach „Mein Auto“).
    min80: minutenMitHoechsttempo(feature.properties.segments, 80),
    min100: minutenMitHoechsttempo(feature.properties.segments, 100),
    steps: compactSteps(feature.properties.segments, feature.geometry.coordinates, durch),
  };
}

// Fahrzeit in Minuten, wenn kein Abschnitt schneller als `kmh` gefahren wird. Im Schnitt erreicht man
// das Höchsttempo nicht ganz, darum 95 %. Ohne Abschnitte 0 (dann gilt die normale Fahrzeit).
export function minutenMitHoechsttempo(segments = [], kmh = 80) {
  const max = (kmh * 0.95) / 3.6;
  let sek = 0;
  for (const seg of segments) {
    for (const st of seg.steps || []) sek += Math.max(st.duration || 0, (st.distance || 0) / max);
  }
  return Math.round(sek / 60);
}

function airKm([lon1, lat1], [lon2, lat2]) {
  const r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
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
export function compactSteps(segments = [], fullCoords = [], durch = []) {
  const out = [];
  let m = 0;
  const pass = new Set(durch);
  let leg = 0;
  segments.forEach((seg, i) => {
    // Abschnitt i endet am Zwischenziel via[i]. Bei einem Stützpunkt keine Ankunft und kein neuer Start.
    const endsAtPass = pass.has(i);
    const startsAtPass = pass.has(i - 1);
    for (const st of seg.steps || []) {
      if ((endsAtPass && st.type === 10) || (startsAtPass && st.type === 11)) { m += st.distance || 0; continue; }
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
    if (!endsAtPass) leg++;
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

const manoeverPunkte = (segments = []) => segments.flatMap((s) => (s.steps || []).map((st) => st.way_points?.[0])).filter(Number.isInteger);

// Wie `thin`, aber um jedes Abbiegen herum (600 m davor, 200 m danach) bleibt die Straße genau, soweit der
// Platz reicht (zusammen höchstens max + extra Punkte; /api/stations und /api/verkehr nehmen 2.000). Lange Strecken würden sonst an Ausfahrten eckig, und Entfernung und Fahrspur wären ungenau.
export function thinGenau(coords, max, extra, stellen = []) {
  if (coords.length <= max + extra) return coords;
  const step = (coords.length - 1) / (max - 1);
  const behalten = new Set();
  for (let i = 0; i < max; i++) behalten.add(Math.round(i * step));
  for (const p of stellen) {
    for (const [dir, km] of [[-1, 0.6], [1, 0.2]]) {
      let m = 0;
      for (let i = p; i >= 0 && i < coords.length && m <= km && behalten.size < max + extra; i += dir) {
        behalten.add(i);
        if (coords[i + dir]) m += airKm(coords[i], coords[i + dir]);
      }
    }
  }
  return [...behalten].sort((a, b) => a - b).map((i) => coords[i]);
}
