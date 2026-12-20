// Supermärkte in der Nähe eines Punktes aus OpenStreetMap (Overpass API, ohne Schlüssel).
// Daten © OpenStreetMap-Mitwirkende, ODbL. Overpass bittet um sparsame Nutzung, deshalb
// wird das Ergebnis pro gerundetem Punkt einen Tag lang gecacht (siehe functions/api/laeden.js).
import { haversineKm } from './geo.js';
import { matchKette } from './einkauf-nl.js';

const OVERPASS = 'https://overpass-api.de/api/interpreter';

export function overpassQuery([lon, lat], radiusM) {
  const around = `around:${radiusM},${lat},${lon}`;
  return `[out:json][timeout:20];
(
  nwr["shop"="supermarket"](${around});
  nwr["shop"="variety_store"]["brand"="Action"](${around});
);
out center tags;`;
}

export async function findLaeden(point, { radiusM = 5000, limit = 8, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(OVERPASS, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'tank-routenplaner (Cloudflare Pages)' },
    body: new URLSearchParams({ data: overpassQuery(point, radiusM) }),
  });
  if (!res.ok) throw new Error(`Ladensuche fehlgeschlagen (${res.status})`);
  const data = await res.json();
  return rankLaeden(data.elements || [], point).slice(0, limit);
}

// Bekannte günstige Ketten zuerst, dann nach Entfernung.
export function rankLaeden(elements, point) {
  const seen = new Set();
  const out = [];
  for (const el of elements) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    const t = el.tags || {};
    const name = t.name || t.brand;
    if (!name) continue;
    const key = `${name}|${lat.toFixed(4)}|${lng.toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const kette = matchKette(t.brand, t.name);
    const isAction = /^action$/i.test(t.brand || '');
    out.push({
      name,
      kette: kette?.name || (isAction ? 'Action' : null),
      preisniveau: kette ? kette.abweichung : null,
      art: isAction ? 'Non-Food-Discounter' : 'Supermarkt',
      adresse: [t['addr:street'] && `${t['addr:street']} ${t['addr:housenumber'] || ''}`.trim(), t['addr:city']]
        .filter(Boolean).join(', '),
      oeffnungszeiten: t.opening_hours || null,
      lat,
      lng,
      entfernungKm: Math.round(haversineKm(point, [lng, lat]) * 10) / 10,
    });
  }
  const rank = (l) => (l.preisniveau ?? (l.kette === 'Action' ? 0 : 5));
  return out.sort((a, b) => rank(a) - rank(b) || a.entfernungKm - b.entfernungKm);
}
