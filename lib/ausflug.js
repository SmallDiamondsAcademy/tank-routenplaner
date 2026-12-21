// Ausflugsziele für Genussrouten: Aussichtspunkte, Burgen und Schlösser, Museen, Seen, Naturschutzgebiete,
// Wanderparkplätze, Gipfel, Wasserfälle. Quelle: OpenStreetMap über Overpass (siehe overpass.js).
// Bewusst keine Freizeitparks, Zoos, Spaßbäder oder andere kommerzielle Freizeitketten: Wir fragen nur
// Natur und Kultur ab und werfen Einträge mit Markenzeichen (brand) weg.
// Das Ergebnis liegt zwei Wochen im gemeinsamen Zwischenspeicher, Ausflugsziele ändern sich selten.
import { overpass } from './overpass.js';
import { haversineKm } from './geo.js';

// Arten (aussicht, burg, museum, wasser, natur) und ihre Anzeige stehen in public/genuss-core.js.

// Rechteck um einen Punkt [süd, west, nord, ost], nach außen auf 0,05° gerundet (Nachbarn teilen den Cache).
export function umkreisBox([lon, lat], km) {
  const dLat = km / 111;
  const dLon = km / (111 * Math.cos((lat * Math.PI) / 180));
  const r = (n, f) => f(n * 20) / 20;
  return [r(lat - dLat, Math.floor), r(lon - dLon, Math.floor), r(lat + dLat, Math.ceil), r(lon + dLon, Math.ceil)];
}

// Zwei kleine Abfragen statt einer großen: Kultur (Punkte, schnell) und Natur (Flächen, langsamer).
// So kommt die eine auch, wenn die andere auf einem überlasteten Server scheitert.
export const TEILE = {
  kultur: (b) => `
  nwr["tourism"="viewpoint"]["name"](${b});
  nwr["historic"~"^(castle|fort|monastery|city_gate|tower)$"]["name"](${b});
  nwr["historic"="ruins"]["ruins"="castle"]["name"](${b});
  nwr["tourism"="museum"]["name"](${b});`,
  natur: (b) => `
  way["natural"="water"]["water"~"^(lake|reservoir)$"]["name"]["wikidata"](${b});
  relation["natural"="water"]["water"~"^(lake|reservoir)$"]["name"]["wikidata"](${b});
  nwr["waterway"="waterfall"]["name"](${b});
  way["leisure"="nature_reserve"]["name"]["wikidata"](${b});
  relation["leisure"="nature_reserve"]["name"]["wikidata"](${b});
  node["natural"="peak"]["name"]["wikidata"](${b});
  node["highway"="trailhead"]["name"](${b});`,
};

export function ausflugQuery(box, teil = null) {
  const b = box.join(',');
  const teile = teil ? [TEILE[teil]] : Object.values(TEILE);
  return `[out:json][timeout:25];
(${teile.map((f) => f(b)).join('')}
);
out center tags;`;
}

function art(t) {
  if (t.tourism === 'viewpoint' || t.natural === 'peak') return 'aussicht';
  if (t.tourism === 'museum') return 'museum';
  if (t.historic) return 'burg';
  if (t.natural === 'water' || t.waterway === 'waterfall') return 'wasser';
  if (t.leisure === 'nature_reserve' || t.highway === 'trailhead') return 'natur';
  return null;
}

function safeUrl(u) {
  if (!u) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

// Bekanntheit grob schätzen: Wikipedia/Wikidata-Eintrag, Beschreibung, Webseite.
export function bekanntheit(t) {
  let p = 0;
  if (t.wikipedia) p += 3;
  else if (t.wikidata) p += 2;
  if (t.description) p += 0.5;
  if (t.website || t['contact:website']) p += 0.5;
  if (t.historic === 'castle' && t.castle_type && /palace|schloss|stately/.test(t.castle_type)) p += 0.5;
  return p;
}

// Overpass-Elemente → Ausflugsziele im Umkreis, ohne Kommerz, je Name/Art nur eins (Seen bestehen oft aus vielen Teilen).
export function parseZiele(elements, punkt, km, { max = 80 } = {}) {
  const out = [];
  const seen = new Set();
  for (const el of elements || []) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const t = el.tags || {};
    if (typeof lat !== 'number' || typeof lng !== 'number' || !t.name) continue;
    if (t.brand || t['brand:wikidata']) continue; // Ketten raus
    if (t.access === 'private' || t.access === 'no') continue;
    if (t.tourism === 'museum' && /^(no|private)$/.test(t.access || '')) continue;
    const a = art(t);
    if (!a) continue;
    const entfernungKm = haversineKm(punkt, [lng, lat]);
    if (entfernungKm > km) continue;
    const key = `${a}:${t.name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `osm-${el.type}-${el.id}`,
      name: String(t.name).slice(0, 80),
      art: a,
      lat: Math.round(lat * 1e5) / 1e5,
      lng: Math.round(lng * 1e5) / 1e5,
      entfernungKm: Math.round(entfernungKm * 10) / 10,
      bekannt: bekanntheit(t),
      beschreibung: t.description ? String(t.description).slice(0, 160) : '',
      oeffnungszeiten: a === 'museum' || a === 'burg' ? (t.opening_hours || null) : null,
      website: safeUrl(t.website || t['contact:website']),
      wiki: t.wikipedia ? String(t.wikipedia).slice(0, 120) : null,
    });
  }
  // Bekannte zuerst, sonst nahe; so bleibt die Liste klein und gut.
  return out.sort((a, b) => b.bekannt - a.bekannt || a.entfernungKm - b.entfernungKm).slice(0, max);
}

export async function fetchZiele(box, { fetchImpl = fetch, teil = null } = {}) {
  const elements = await overpass(ausflugQuery(box, teil), { fetchImpl });
  const KEEP = ['name', 'tourism', 'historic', 'ruins', 'castle_type', 'natural', 'water', 'waterway', 'leisure', 'highway', 'brand',
    'brand:wikidata', 'access', 'wikidata', 'wikipedia', 'description', 'website', 'contact:website', 'opening_hours'];
  return elements.map((el) => {
    const tags = {};
    for (const k of KEEP) if (el.tags?.[k]) tags[k] = el.tags[k];
    return { type: el.type, id: el.id, lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon, tags };
  });
}
