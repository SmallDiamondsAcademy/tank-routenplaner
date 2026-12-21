// Pausenorte voraus auf der Route: Rastplätze, kleine Cafés, Bäckereien und Hofcafés.
// Quelle: OpenStreetMap über Overpass (siehe overpass.js), Daten © OpenStreetMap-Mitwirkende, ODbL.
// Grundsatz der App (Carsten, 21.12.2026): keine Handelsketten, keine Fastfood-Ketten, nur Unabhängige.
// Auf der Autobahn zählt die nächste Ausfahrt: Ein Café neben der Autobahn ohne Ausfahrt in der Nähe hilft nicht.
import { overpass } from './overpass.js';
import { cached } from './cache.js';
import { routeBoxes } from './hoflaeden.js';

// Wie weit vom Weg darf ein Pausenort liegen? (Luftlinie)
export const MAX_AB_AUSFAHRT_KM = 3; // von einer Autobahnausfahrt
export const MAX_AB_STRASSE_KM = 1.5; // neben einer normalen Straße
export const ROAD_FACTOR = 1.4;
export const LOCAL_KMH = 35;
export const MAX_ORTE = 40;

// Ketten, die oft ohne „brand“-Angabe in OpenStreetMap stehen (DE und NL). Kleinschreibung, Teilwort reicht.
export const KETTEN = [
  'mcdonald', 'burger king', 'kfc', 'subway', 'starbucks', 'tim hortons', 'costa coffee', 'coffee fellows', 'tchibo',
  'dunkin', 'espresso house', 'balzac', 'nordsee', 'backwerk', 'back-factory', 'back factory', 'le crobag', 'ditsch',
  'kamps', 'lila bäcker', 'wiener feinbäcker', 'steinecke', 'sternenbäck', 'junge die bäckerei', 'bäckerei junge',
  'malzers', 'oebel', 'büsch', 'yormas', 'cafe extrablatt', 'café extrablatt', 'segafredo', 'mcafé', 'mccafé',
  'tank & rast', 'serways', 'autogrill', 'marché', 'moevenpick', 'mövenpick', 'ikea', 'rewe', 'edeka', 'lidl', 'aldi',
  'kaufland', 'netto', 'penny', 'aral', 'shell', 'esso', 'total', 'jet ', 'bagels & beans', 'bagels and beans',
  'la place', 'bakker bart', 'albert heijn', 'hema', 'jumbo', 'kiosk',
];

const istKettenName = (name) => {
  const n = ` ${String(name || '').toLowerCase()} `;
  return KETTEN.some((k) => n.includes(k));
};

// Ganz gleich, wie ein Laden heißt: mit „brand“ in OpenStreetMap gehört er zu einer Marke/Kette.
export function istKette(tags, nameAnzahl = 1) {
  if (!tags) return true;
  if (tags.brand || tags['brand:wikidata'] || tags['brand:de']) return true;
  if (istKettenName(tags.name) || istKettenName(tags.operator)) return true;
  // Derselbe Name drei Mal in einer kleinen Gegend: Filialist.
  return nameAnzahl >= 3;
}

const FILTER = (box) => `
  nwr["highway"="rest_area"](${box});
  nwr["amenity"="cafe"](${box});
  nwr["shop"="bakery"](${box});
  nwr["shop"="farm"]["cafe"="yes"](${box});
  node["highway"="motorway_junction"](${box});`;

export function pauseQuery(box) {
  return `[out:json][timeout:25];
(${FILTER(box.join(','))}
);
out center tags;`;
}

const KEEP = ['name', 'brand', 'brand:wikidata', 'brand:de', 'operator', 'shop', 'amenity', 'highway', 'cafe', 'cuisine',
  'opening_hours', 'toilets', 'ref', 'exit_to', 'hgv', 'cannabis', 'organic'];

export async function fetchPauseElements(box, { fetchImpl = fetch } = {}) {
  const elements = await overpass(pauseQuery(box), { fetchImpl });
  return elements.map((el) => {
    const tags = {};
    for (const k of KEEP) if (el.tags?.[k]) tags[k] = el.tags[k];
    return { type: el.type, id: el.id, lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon, tags };
  });
}

// Alle Rechtecke einzeln (wie bei den Hofläden), eine Woche zwischengespeichert. Teilausfall ist in Ordnung.
export async function fetchRoutePause(boxes, { fetchImpl = fetch } = {}) {
  const ergebnisse = await Promise.allSettled(boxes.map((b) =>
    cached(`osm-pause-box:v1:${b.join(',')}`, 7 * 86400, () => fetchPauseElements(b, { fetchImpl }))));
  const ok = ergebnisse.filter((r) => r.status === 'fulfilled');
  if (!ok.length) throw ergebnisse[0]?.reason || new Error('Keine Rechtecke');
  const seen = new Set();
  const elements = [];
  for (const r of ok) {
    for (const el of r.value.value) {
      const k = `${el.type}-${el.id}`;
      if (seen.has(k)) continue;
      seen.add(k);
      elements.push(el);
    }
  }
  return { elements, fehlend: ergebnisse.length - ok.length };
}

// Rechtecke für den vorausliegenden Abschnitt (kurz, daher klein und schnell).
export function pauseBoxes(coords) {
  return routeBoxes(coords, { segKm: 12, padKm: MAX_AB_AUSFAHRT_KM, max: 6 });
}

// Lage eines Punktes zur Route: Straßenkilometer, Abstand (Luftlinie) und Seite (rechts/links in Fahrtrichtung).
export function lage([px, py], coords, cum) {
  const kx = 111.32 * Math.cos((py * Math.PI) / 180);
  const ky = 110.57;
  let best = { d: Infinity, km: 0, seite: 0 };
  for (let i = 0; i < coords.length; i++) {
    const [ax, ay] = coords[i];
    const b = coords[i + 1];
    let t = 0;
    let dx = (px - ax) * kx;
    let dy = (py - ay) * ky;
    let sx = 0;
    let sy = 0;
    if (b) {
      sx = (b[0] - ax) * kx;
      sy = (b[1] - ay) * ky;
      const l2 = sx * sx + sy * sy;
      t = l2 > 0 ? Math.max(0, Math.min(1, (dx * sx + dy * sy) / l2)) : 0;
    }
    const cross = sx * dy - sy * dx; // > 0: links der Fahrtrichtung
    dx -= t * sx;
    dy -= t * sy;
    const d = Math.hypot(dx, dy);
    if (d < best.d) best = { d, km: b ? cum[i] + t * (cum[i + 1] - cum[i]) : cum[i], seite: cross > 0 ? -1 : cross < 0 ? 1 : 0 };
  }
  return { abstandKm: best.d, routeKm: best.km, rechts: best.seite >= 0 };
}

function dist([x1, y1], [x2, y2]) {
  const kx = 111.32 * Math.cos((((y1 + y2) / 2) * Math.PI) / 180);
  return Math.hypot((x2 - x1) * kx, (y2 - y1) * 110.57);
}

const r1 = (n) => Math.round(n * 10) / 10;

function art(t) {
  if (t.highway === 'rest_area') return 'rastplatz';
  const name = String(t.name || '').toLowerCase();
  if (t.shop === 'farm' || /hof|bauern|landcafé|landcafe|scheune|melkhuis|boerderij/.test(name)) return 'hofcafe';
  if (t.shop === 'bakery') return 'baeckerei';
  return 'cafe';
}

function ausfahrtText(j) {
  const t = j.tags || {};
  const nr = t.ref ? `Ausfahrt ${t.ref}` : 'Ausfahrt';
  return t.name ? `${nr} ${t.name}` : nr;
}

// Pausenorte mit Lage an der Route. `coords`/`cum` = vorausliegender Abschnitt (km ab dessen Anfang).
// Auf Autobahnabschnitten (Ausfahrten in der Nähe der Route) zählt der Weg ab der nächsten Ausfahrt,
// Rastplätze nur auf der eigenen (rechten) Seite.
export function parsePauseOrte(elements, coords, cum, { max = MAX_ORTE } = {}) {
  const pts = elements.filter((el) => typeof el.lat === 'number' && typeof el.lon === 'number');
  // Ausfahrten direkt an der Route.
  const ausfahrten = [];
  for (const el of pts) {
    if (el.tags?.highway !== 'motorway_junction') continue;
    const l = lage([el.lon, el.lat], coords, cum);
    if (l.abstandKm <= 0.15) ausfahrten.push({ el, routeKm: l.routeKm, p: [el.lon, el.lat] });
  }
  const namen = new Map();
  for (const el of pts) {
    const n = String(el.tags?.name || '').trim().toLowerCase();
    if (n) namen.set(n, (namen.get(n) || 0) + 1);
  }
  const out = [];
  for (const el of pts) {
    const t = el.tags || {};
    if (t.highway === 'motorway_junction') continue;
    const a = art(t);
    const p = [el.lon, el.lat];
    const l = lage(p, coords, cum);
    if (a === 'rastplatz') {
      if (l.abstandKm > 0.4 || !l.rechts) continue; // nur Rastplätze an der eigenen Fahrbahn
      out.push({
        id: `osm-${el.type}-${el.id}`, art: a, name: t.name || 'Rastplatz', lat: el.lat, lng: el.lon,
        routeKm: Math.round(l.routeKm * 10) / 10, bei: p, umwegKm: 0, umwegMin: 0, ausfahrt: null,
        toiletten: t.toilets === 'yes' ? true : t.toilets === 'no' ? false : null, lkw: t.hgv === 'yes' || t.hgv === 'designated',
        oeffnungszeiten: null,
      });
      continue;
    }
    if (t.cannabis || /coffee\s?shop/i.test(t.name || '') || t.amenity === 'cafe' && /cannabis|coffeeshop/.test(t.cuisine || '')) continue;
    if (istKette(t, namen.get(String(t.name || '').trim().toLowerCase()) || 1)) continue;
    if (!t.name) continue; // ohne Namen findet man ihn kaum
    // Autobahnabschnitt, wenn innerhalb von 8 km Route eine Ausfahrt liegt.
    const nahe = ausfahrten.filter((j) => Math.abs(j.routeKm - l.routeKm) <= 8);
    let routeKm;
    let wegKm;
    let ausfahrt = null;
    let bei = p;
    if (nahe.length) {
      let best = null;
      for (const j of nahe) {
        const d = dist(j.p, p);
        if (!best || d < best.d) best = { d, j };
      }
      if (best.d > MAX_AB_AUSFAHRT_KM) continue;
      routeKm = best.j.routeKm;
      wegKm = best.d;
      ausfahrt = ausfahrtText(best.j.el);
      bei = best.j.p;
    } else {
      if (l.abstandKm > MAX_AB_STRASSE_KM) continue;
      routeKm = l.routeKm;
      wegKm = l.abstandKm;
    }
    const umwegKm = r1(wegKm * 2 * ROAD_FACTOR);
    out.push({
      id: `osm-${el.type}-${el.id}`, art: a, name: t.name, lat: el.lat, lng: el.lon,
      routeKm: Math.round(routeKm * 10) / 10, bei, umwegKm, umwegMin: Math.max(1, Math.round((umwegKm / LOCAL_KMH) * 60)),
      ausfahrt, oeffnungszeiten: t.opening_hours || null, bio: t.organic === 'only' || t.organic === 'yes',
    });
  }
  return out
    .sort((a, b) => a.umwegKm - b.umwegKm)
    .slice(0, max)
    .sort((a, b) => a.routeKm - b.routeKm);
}
