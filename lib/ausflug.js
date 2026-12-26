// Ausflugsziele für Genussrouten: Aussichtspunkte, Burgen und Schlösser, Museen, Seen, Naturschutzgebiete,
// Wanderparkplätze, Gipfel, Wasserfälle, Parks und Gärten, Mühlen, Leuchttürme, Höhlen, Tierparks und Action. Quelle: eigene Kartendaten aus OpenStreetMap (public/ziele/, siehe orte-daten.js),
// nur außerhalb der abgedeckten Länder Overpass (siehe overpass.js).
// Bewusst keine Freizeitparks, Spaßbäder oder Freizeitketten: Einträge mit Markenzeichen (brand) fallen weg.
// Action (Kletterwald, Kartbahn, Eisbahn …) und Tierparks kommen nur vor, wenn jemand sie sich ausdrücklich wünscht.
// Das Ergebnis liegt zwei Wochen im gemeinsamen Zwischenspeicher, Ausflugsziele ändern sich selten.
import { overpass } from './overpass.js';
import { haversineKm } from './geo.js';
import { orteInBoxen } from './orte-daten.js';
import { cached } from './cache.js';

// Arten (aussicht, burg, museum, wasser, natur, park, kurios, tiere, action) und ihre Anzeige stehen in public/genuss-core.js.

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
  erlebnis: (b) => `
  nwr["man_made"="lighthouse"]["name"](${b});
  nwr["man_made"~"^(windmill|watermill)$"]["name"]["wikidata"](${b});
  nwr["man_made"="tower"]["tower:type"="observation"]["name"](${b});
  nwr["natural"="cave_entrance"]["name"]["opening_hours"](${b});
  nwr["tourism"="attraction"]["name"]["wikipedia"](${b});
  nwr["leisure"~"^(park|garden)$"]["name"]["wikipedia"](${b});
  nwr["garden:type"="botanical"]["name"](${b});
  nwr["tourism"="zoo"]["name"](${b});
  nwr["sport"~"climbing_adventure|karting|canoe"]["name"](${b});
  nwr["leisure"~"^(ice_rink|miniature_golf|escape_game|trampoline_park)$"]["name"](${b});
  nwr["attraction"="summer_toboggan"]["name"](${b});
  nwr["aerialway"="zip_line"]["name"](${b});`,
};

export function ausflugQuery(box, teil = null) {
  const b = box.join(',');
  const teile = teil ? [TEILE[teil]] : Object.values(TEILE);
  return `[out:json][timeout:25];
(${teile.map((f) => f(b)).join('')}
);
out center tags;`;
}

// Dieselbe Auswahl wie in TEILE, für den monatlichen Kartendaten-Lauf (scripts/orte-bauen.mjs).
export function istZiel(t = {}, istPunkt = false) {
  if (!t.name || t.brand || t['brand:wikidata'] || t.access === 'private' || t.access === 'no') return false;
  if (t.tourism === 'viewpoint' || t.tourism === 'museum' || t.waterway === 'waterfall') return true;
  if (/^(castle|fort|monastery|city_gate|tower)$/.test(t.historic || '') || (t.historic === 'ruins' && t.ruins === 'castle')) return true;
  if (istPunkt && t.highway === 'trailhead') return true;
  if (erlebnis(t)) return true;
  if (!t.wikidata) return false;
  if (istPunkt) return t.natural === 'peak';
  return t.leisure === 'nature_reserve' || (t.natural === 'water' && /^(lake|reservoir)$/.test(t.water || ''));
}

// Besonderes jenseits von Burg, Museum und See → { art, was } oder null. `was` = genaue Bezeichnung für die Anzeige.
export function erlebnis(t) {
  if (t.shop || /^(restaurant|cafe|fast_food|bar|pub)$/.test(t.amenity || '') || TEILSTUECK.test(t.name || '')) return null;
  const sport = String(t.sport || '').split(';').map((x) => x.trim());
  const action = t.attraction === 'summer_toboggan' ? 'Sommerrodelbahn'
    : sport.includes('climbing_adventure') ? 'Kletterwald'
      : sport.includes('karting') ? 'Kartbahn'
        : t.leisure === 'ice_rink' ? 'Eisbahn'
          : t.leisure === 'escape_game' ? 'Escape Room'
            : t.leisure === 'trampoline_park' ? 'Trampolinhalle'
              : t.leisure === 'miniature_golf' ? 'Minigolf'
                : t.aerialway === 'zip_line' ? 'Seilrutsche'
                  : sport.includes('canoe') && t.leisure !== 'sports_centre' && t.club == null ? 'Kanufahren' : null;
  if (action) return { art: 'action', was: action };
  if (t.attraction) return null; // einzelne Fahrgeschäfte in Freizeitparks
  if (t.tourism === 'zoo') return FREIZEITPARK.test(t.name || '') ? null : { art: 'tiere', was: /wild/i.test(t.name || '') ? 'Wildpark' : 'Tierpark' };
  if (t.man_made === 'tower') return t['tower:type'] === 'observation' ? { art: 'aussicht', was: 'Aussichtsturm' } : null;
  if (t.man_made === 'lighthouse') return { art: 'kurios', was: 'Leuchtturm' };
  if (/^(windmill|watermill)$/.test(t.man_made || '') && (t.wikidata || t.wikipedia)) return { art: 'kurios', was: t.man_made === 'windmill' ? 'Windmühle' : 'Wassermühle' };
  if (t.natural === 'cave_entrance') return t.opening_hours ? { art: 'kurios', was: 'Höhle' } : null;
  if (t['garden:type'] === 'botanical') return { art: 'park', was: 'Botanischer Garten' };
  if (/^(park|garden)$/.test(t.leisure || '') && t.wikipedia) return { art: 'park', was: t.leisure === 'park' ? 'Park' : 'Garten' };
  if (t.tourism === 'attraction' && t.wikipedia && !t.historic && !/^(water|peak)$/.test(t.natural || '') && !FREIZEITPARK.test(t.name || '')) return { art: 'kurios', was: 'Sehenswürdigkeit' };
  return null;
}
// Einzelne Bahnen, Hallen, Vereinsheime und Volksfeste (nur an wenigen Tagen da) sind kein Ausflugsziel.
const TEILSTUECK = /^(bahn|halle|platz|feld|spielfeld|parcours)\s*\d|futterküche|kirmes|volksfest|(kanu|ruder|paddel|kajak)\S*(club|klub|verein)/i;
const FREIZEITPARK = /freizeitpark|erlebnispark|vergnügungspark|attractiepark|phantasialand|legoland/i;
// Draußen und meist nur in der warmen Zeit offen: ohne Öffnungszeiten von November bis März nicht vorschlagen.
const SAISON = new Set(['Sommerrodelbahn', 'Kletterwald', 'Minigolf', 'Seilrutsche', 'Kanufahren']);

function art(t) {
  // Gipfel (natural=peak) bleiben draußen: Dorthin führt meist nur eine Wanderung, keine Straße.
  if (t.tourism === 'viewpoint') return 'aussicht';
  if (t.tourism === 'museum') return 'museum';
  if (t.historic) return 'burg';
  if (t.natural === 'water' || t.waterway === 'waterfall') return 'wasser';
  if (t.leisure === 'nature_reserve' || t.highway === 'trailhead') return 'natur';
  return erlebnis(t)?.art || null;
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
  if (t.leisure === 'nature_reserve' && !t.wikipedia) p -= 1.5; // fast jedes Schutzgebiet hat einen Wikidata-Eintrag
  if (t.historic === 'castle' && t.castle_type === 'manor' && !t.wikipedia) p -= 1; // oft bewohnte Gutshäuser
  if (t.historic === 'castle' && t.castle_type && /palace|schloss|stately/.test(t.castle_type)) p += 0.5;
  return p;
}

// „closed“, „Mo-Su off“, „vorübergehend geschlossen“; nicht „Mo off; Tu-Su 10:00-17:00“ oder „Nov-Apr closed“.
const DAUERHAFT_ZU = /^\s*(?:(?:24\/7|Mo-Su)\s+)?(?:closed|off)\b(?!.*\d:)|^\s*(?:tempor|vorübergehen|dauerhaft)[^;]*(?:geschlossen|closed)/i;

// Kein Ausflugsziel, auch wenn die Karte es als See, Naturschutzgebiet oder Burg führt.
const KEIN_ZIEL = /entnahme|(?:sand|kies|ton|lehm|bagger)grube|klärteich|klärbecken|absetz|rückhalte|regenbecken|deponie|kläranlage|burgstall(?!schrofen)|turmhügel|\bmotte\b|abgegangen|\bLSG\b/i;

// Steht oft nur in der Beschreibung: „Dauerhaft geschlossen“, „Wegen Sanierung geschlossen“; nicht „Montags geschlossen“.
const TEXT_ZU = /(dauerhaft|weiteres|umbau|sanierung|renovierung|instandsetzung|zur ?zeit|z\. ?z\.|seit der)\b[^.]*\bgeschlossen\b|permanently closed/i;

// Overpass-Elemente → Ausflugsziele im Umkreis, ohne Kommerz, je Name/Art nur eins (Seen bestehen oft aus vielen Teilen).
// Hier fällt vieles nach Jahreszeit und Öffnungszeit weg, deshalb mehr zur Auswahl.
const MEHR = { action: 80, tiere: 40 };

// Höchstens `max` Einträge je Art, damit viele Burgen nicht die Aussichtspunkte verdrängen.
export function parseZiele(elements, punkt, km, { max = 25 } = {}) {
  const out = [];
  const seen = new Set();
  for (const el of elements || []) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const t = el.tags || {};
    if (typeof lat !== 'number' || typeof lng !== 'number' || !t.name) continue;
    if (t.brand || t['brand:wikidata']) continue; // Ketten raus
    if (KEIN_ZIEL.test(t.name)) continue;
    if (t.access === 'private' || t.access === 'no') continue;
    if (DAUERHAFT_ZU.test(t.opening_hours || '') || TEXT_ZU.test(t.description || '')) continue;
    if (t.tourism === 'museum' && /^(no|private)$/.test(t.access || '')) continue;
    const a = art(t);
    if (!a) continue;
    const e = erlebnis(t);
    const was = e?.art === a && t.tourism !== 'viewpoint' ? e.was : null;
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
      ...(was ? { was } : {}),
      ...(SAISON.has(was) ? { saison: true } : {}),
      beschreibung: t.description ? String(t.description).slice(0, 160) : '',
      oeffnungszeiten: !['wasser', 'natur'].includes(a) ? (t.opening_hours || null) : null,
      website: safeUrl(t.website || t['contact:website']),
      wiki: t.wikipedia ? String(t.wikipedia).slice(0, 120) : null,
    });
  }
  // Bekannte zuerst, sonst nahe; so bleibt die Liste klein und gut.
  const jeArt = {};
  return out.sort((a, b) => b.bekannt - a.bekannt || a.entfernungKm - b.entfernungKm)
    .filter((z) => { jeArt[z.art] = (jeArt[z.art] || 0) + 1; return jeArt[z.art] <= (MEHR[z.art] || max); });
}

// Nur diese Felder werden gebraucht und gespeichert.
export const ZIEL_FELDER = ['name', 'tourism', 'historic', 'ruins', 'castle_type', 'natural', 'water', 'waterway', 'leisure', 'highway', 'brand',
  'brand:wikidata', 'access', 'wikidata', 'wikipedia', 'description', 'website', 'contact:website', 'opening_hours',
  'man_made', 'tower:type', 'garden:type', 'attraction', 'sport', 'aerialway', 'shop', 'amenity', 'club'];

// Ziele im Rechteck: { elements, fehlt, gruende }. Aus den eigenen Kartendaten; wo es keine gibt, über Overpass.
export async function zieleImUmkreis(box, ctx = {}, { hole = fetchZiele } = {}) {
  const { elements, offen } = await orteInBoxen([box], { ...ctx, ordner: 'ziele' });
  if (!offen.length) return { elements, fehlt: [], gruende: [] };
  const teile = Object.keys(TEILE);
  const erg = await Promise.allSettled(teile.map((teil) => cached(`osm-ausflug-${teil}:v1:${box.join(',')}`, 14 * 86400, () => hole(box, { teil }))));
  return {
    elements: erg.flatMap((r) => (r.status === 'fulfilled' ? r.value.value : [])),
    fehlt: teile.filter((_, i) => erg[i].status === 'rejected'),
    gruende: erg.filter((r) => r.status === 'rejected').map((r) => r.reason),
  };
}

export async function fetchZiele(box, { fetchImpl = fetch, teil = null } = {}) {
  const elements = await overpass(ausflugQuery(box, teil), { fetchImpl });
  return elements.map((el) => {
    const tags = {};
    for (const k of ZIEL_FELDER) if (el.tags?.[k]) tags[k] = el.tags[k];
    return { type: el.type, id: el.id, lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon, tags };
  });
}
