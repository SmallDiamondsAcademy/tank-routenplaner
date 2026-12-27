// Tempolimits aus OpenStreetMap (Tag maxspeed) für die Live-Fahrt, gekachelt.
// Eine Kachel ist ca. 1,7 × 1,4 km groß. Die App lädt die Kachel unter sich und die nächste auf der Route.
// Alle Nutzer teilen sich die Kacheln über den Zwischenspeicher (7 Tage), Overpass wird also selten gefragt.
// Ausgewertet wird erst im Browser (public/tempo-core.js), weil zeitabhängige Limits
// („100 von 6 bis 19 Uhr“ auf niederländischen Autobahnen) von der Uhrzeit beim Fahren abhängen.
import { overpass } from './overpass.js';

export const TILE_LAT = 0.015;
export const TILE_LON = 0.02;

// Straßen, auf denen man mit dem Auto fährt. Wege ohne maxspeed kommen mit, damit eine Nebenstraße
// ohne Angabe nicht fälschlich das Limit der Straße daneben bekommt.
const HIGHWAYS = 'motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|road|service';
const TAGS = {
  maxspeed: 'm',
  'maxspeed:forward': 'mf',
  'maxspeed:backward': 'mb',
  'maxspeed:conditional': 'mc',
  'maxspeed:forward:conditional': 'mcf',
  'maxspeed:backward:conditional': 'mcb',
  'zone:maxspeed': 'z',
};

export function isTile(id) {
  return /^-?\d{1,5}_-?\d{1,5}$/.test(String(id));
}

export function tileBox(id) {
  const [y, x] = String(id).split('_').map(Number);
  const r = (n) => Math.round(n * 1e6) / 1e6;
  return { south: r(y * TILE_LAT), west: r(x * TILE_LON), north: r((y + 1) * TILE_LAT), east: r((x + 1) * TILE_LON) };
}

export function tileQuery(id) {
  const b = tileBox(id);
  return `[out:json][timeout:20];way(${b.south},${b.west},${b.north},${b.east})[highway~"^(${HIGHWAYS})$"][access!~"^(no|private)$"];out tags geom;`;
}

// Kompakte Form: { h: highway, k: 1 (Kraftfahrstraße), o: 1 (Einbahn) | -1 (Einbahn gegen Zeichenrichtung), m…: Limits, g: [[lon,lat],…] }
export function compactWays(elements) {
  const out = [];
  for (const el of elements || []) {
    if (el.type !== 'way' || !Array.isArray(el.geometry) || el.geometry.length < 2) continue;
    const t = el.tags || {};
    if (t.highway === 'service' && !t.maxspeed) continue; // Parkplatzgassen und Zufahrten ohne Angabe weglassen
    const w = { h: t.highway };
    const ow = t.oneway === 'yes' || t.oneway === '1' || t.highway === 'motorway' || t.junction === 'roundabout' ? 1 : t.oneway === '-1' ? -1 : 0;
    if (ow) w.o = ow;
    if (t.motorroad === 'yes') w.k = 1; // Kraftfahrstraße: zählt beim Tempo mit Anhänger
    Object.assign(w, spurTags(t, ow));
    for (const [tag, k] of Object.entries(TAGS)) if (t[tag]) w[k] = String(t[tag]).slice(0, 200);
    w.g = el.geometry.map((p) => [Math.round(p.lon * 1e5) / 1e5, Math.round(p.lat * 1e5) / 1e5]);
    out.push(w);
  }
  return out;
}

// Fahrspuren (public/spur-core.js): sf/sb = Pfeile je Spur in bzw. gegen Zeichenrichtung, von links nach rechts,
// l = Zahl der Spuren, d/dr = Schild an Einbahnstraßen und Ausfahrten (Ziel und Straßennummer).
// Bus- und Radspuren werden zu „x“. Passt die Zahl der Angaben nicht zusammen, bleiben die Pfeile weg.
export function spurTags(t, ow = 0) {
  const out = {};
  const pfeile = (suffix) => {
    const roh = t[`turn:lanes${suffix}`];
    if (!roh || roh.length > 300) return null;
    const spuren = roh.split('|').map((l) => (l === 'none' ? '' : l));
    for (const art of ['access', 'vehicle', 'motor_vehicle', 'motorcar', 'bus', 'psv', 'bicycle']) {
      const angabe = t[`${art}:lanes${suffix}`];
      if (!angabe) continue;
      const teile = angabe.split('|');
      if (teile.length !== spuren.length) return null;
      const zu = ['bus', 'psv', 'bicycle'].includes(art) ? /^designated$/ : /^no$/;
      teile.forEach((v, i) => { if (zu.test(v)) spuren[i] = 'x'; });
    }
    return spuren.some((l) => l && l !== 'x') ? spuren.join('|') : null;
  };
  // Ohne Richtungsangabe gelten die Pfeile nur an Einbahnstraßen eindeutig.
  const einfach = ow ? pfeile('') : null;
  const vor = pfeile(':forward') || (ow === 1 ? einfach : null);
  const gegen = pfeile(':backward') || (ow === -1 ? einfach : null);
  if (vor && ow !== -1) out.sf = vor;
  if (gegen && ow !== 1) out.sb = gegen;
  if (ow) {
    if (/^\d{1,2}$/.test(t.lanes || '')) out.l = Number(t.lanes);
    if (t.destination) out.d = String(t.destination).slice(0, 80);
    if (t['destination:ref']) out.dr = String(t['destination:ref']).slice(0, 40);
  }
  return out;
}

export async function fetchTile(id, opts) {
  return compactWays(await overpass(tileQuery(id), opts));
}
