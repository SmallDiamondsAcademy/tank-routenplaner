// Hofläden und Hofautomaten (Milch, Eier, Kartoffeln …) direkt an der geplanten Route.
// Quelle: OpenStreetMap über Overpass (ohne Schlüssel), Daten © OpenStreetMap-Mitwirkende, ODbL.
// Overpass bittet um sparsame Nutzung. Deshalb:
//  - Abfrage über wenige Rechtecke entlang der Route (routeBoxes). Ein „around“ um eine lange Linie
//    war auf den öffentlichen Servern zu langsam und lief in Zeitüberschreitungen; Rechtecke sind schnell.
//    Was weiter als 3 km neben der Strecke liegt, filtern wir danach selbst heraus.
//  - das Ergebnis liegt eine Woche im gemeinsamen Zwischenspeicher (Hofläden ändern sich selten).
import { overpass } from './overpass.js';
import { cached } from './cache.js';
import { haversineKm } from './geo.js';
import { telefonAus, emailAus } from '../public/hof-kontakt.js';
import { produkteAus } from '../public/hof-produkte.js';
import { nichtAbgelaufen } from '../public/hof-specials.js';
import { festeNichtVorbei } from '../public/hof-feste.js';
import { marktAngebot } from '../public/markt-waren-core.js';
import { EINTRAG_ARTEN, ARTEN, hatHolz } from '../public/hof-arten.js';
import { artAus, FELDER } from './orte.js';
import { orteInBoxen } from './orte-daten.js';
import { zahlungAusOsm, zahlungVomHof } from '../public/zahlung.js';
import { nichtVorbei } from '../public/ausnahmen.js';
import { zeitenMeldbar } from '../public/hof-zeiten-core.js';
import { oeffnungDeutsch } from '../public/hof-core.js';
import { umkreisBox } from './ausflug.js';

export const HOF_RADIUS_M = 3000;
export const MAX_POINTS = 100;
export const MAX_HOEFE = 100;
// An der Mosel liegt ein Weingut neben dem anderen: Sie sollen Hofläden und Automaten nicht aus der Liste drängen.
export const MAX_GETRAENKE = 30;
export const MAX_HOLZ_EXTRA = 15;
// Straßen sind länger als die Luftlinie, und abseits der Autobahn fährt man langsamer.
export const ROAD_FACTOR = 1.4;
export const LOCAL_KMH = 35;

const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;

// Routenpunkte etwa alle `stepKm`, höchstens MAX_POINTS, auf ~100 m gerundet (gleiche Strecke = gleicher Cache).
export function routePoints(coords, stepKm = 1) {
  if (!coords.length) return [];
  let len = 0;
  for (let i = 1; i < coords.length; i++) len += haversineKm(coords[i - 1], coords[i]);
  const step = Math.max(stepKm, len / (MAX_POINTS - 1));
  const out = [coords[0]];
  let since = 0;
  for (let i = 1; i < coords.length; i++) {
    since += haversineKm(coords[i - 1], coords[i]);
    if (since >= step) {
      out.push(coords[i]);
      since = 0;
    }
  }
  if (out[out.length - 1] !== coords[coords.length - 1]) out.push(coords[coords.length - 1]);
  return out.slice(0, MAX_POINTS).map(([lon, lat]) => [round(lon, 3), round(lat, 3)]);
}

const HOF_FILTER = (around) => `(
  nwr["shop"="farm"](${around});
  nwr["amenity"="vending_machine"]["vending"~"milk|eggs|potatoes|meat|sausage|cheese|honey|fruit|vegetables|asparagus|firewood"](${around});
  nwr["shop"="firewood"](${around});
  nwr["craft"="beekeeper"](${around});
  nwr["shop"="honey"](${around});
  nwr["craft"~"^(winery|distillery|cider)$"](${around});
  nwr["amenity"="marketplace"](${around});
);`;

// Rechtecke [süd, west, nord, ost] entlang der Route, je etwa `segKm` Strecke, um `padKm` vergrößert,
// höchstens `max` Stück, nach außen auf 0,01° gerundet (gleiche Strecke = gleicher Cache).
export function routeBoxes(coords, { segKm = 20, padKm = HOF_RADIUS_M / 1000, max = 25 } = {}) {
  if (!coords.length) return [];
  let len = 0;
  for (let i = 1; i < coords.length; i++) len += haversineKm(coords[i - 1], coords[i]);
  const seg = Math.max(segKm, len / max);
  const boxes = [];
  let box = null;
  let since = 0;
  const add = ([lon, lat]) => {
    if (!box) box = [lat, lon, lat, lon];
    else box = [Math.min(box[0], lat), Math.min(box[1], lon), Math.max(box[2], lat), Math.max(box[3], lon)];
  };
  for (let i = 0; i < coords.length; i++) {
    add(coords[i]);
    if (i > 0) since += haversineKm(coords[i - 1], coords[i]);
    if (since >= seg && i < coords.length - 1) {
      boxes.push(box);
      box = null;
      since = 0;
      add(coords[i]); // nahtlos weiter
    }
  }
  boxes.push(box);
  return boxes.map(([s, w, n, e]) => {
    const dLat = padKm / 111;
    const dLon = padKm / (111 * Math.cos((((s + n) / 2) * Math.PI) / 180));
    return [Math.floor((s - dLat) * 100) / 100, Math.floor((w - dLon) * 100) / 100,
      Math.ceil((n + dLat) * 100) / 100, Math.ceil((e + dLon) * 100) / 100];
  });
}

export function overpassQuery(boxes) {
  const teile = boxes.map((b) => HOF_FILTER(b.join(',')).slice(2, -3)).join('\n');
  return `[out:json][timeout:25];
(
${teile}
);
out center tags;`;
}

// Für die Hoftour ab zu Hause: alle Höfe und Hofautomaten im Umkreis eines Punktes.
// Handelsketten bleiben bewusst draußen (Entscheidung Carsten, 21.12.2026): nur Erzeuger.
export function umkreisQuery([lon, lat], radiusM) {
  return `[out:json][timeout:25];
${HOF_FILTER(`around:${radiusM},${lat},${lon}`)}
out center tags;`;
}

// Kurzer, stabiler Schlüssel für den Zwischenspeicher.
export function pointsKey(points) {
  let h = 2166136261;
  for (const ch of points.map((p) => p.join(',')).join(';')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return `${points.length}-${(h >>> 0).toString(36)}`;
}

// Fragt Overpass und behält nur die Felder, die parseHoflaeden braucht (klein für den Zwischenspeicher).
export async function fetchHofElements(points, { fetchImpl = fetch, query = overpassQuery(points) } = {}) {
  if (!points.length) return [];
  const elements = await overpass(query, { fetchImpl });
  return elements.map((el) => {
    const tags = {};
    for (const k of FELDER) if (el.tags?.[k]) tags[k] = el.tags[k];
    return { type: el.type, id: el.id, lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon, tags };
  });
}

// Hofläden an der Route: jedes Rechteck einzeln abfragen (kleine, schnelle Abfragen, je 4 gleichzeitig)
// und einzeln eine Woche zwischenspeichern. Scheitert ein Teil, kommen die übrigen trotzdem;
// nur wenn alle scheitern, gibt es einen Fehler. → { elements, fehlend }
export async function fetchRouteHoefe(boxes, { fetchImpl = fetch } = {}) {
  const ergebnisse = [];
  for (let i = 0; i < boxes.length; i += 4) {
    ergebnisse.push(...await Promise.allSettled(boxes.slice(i, i + 4).map((b) =>
      cached(`osm-hof-box:v5:${b.join(',')}`, 7 * 86400, () => fetchHofElements([b], { fetchImpl, query: overpassQuery([b]) })))));
  }
  const ok = ergebnisse.filter((r) => r.status === 'fulfilled');
  if (!ok.length) throw ergebnisse[0]?.reason || new Error('Keine Rechtecke');
  const seen = new Set();
  const elements = [];
  for (const r of ok) {
    for (const el of r.value.value) {
      const key = `${el.type}-${el.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      elements.push(el);
    }
  }
  return { elements, fehlend: ergebnisse.length - ok.length };
}

// Alle Orte an der Route: aus den eigenen Kartendaten, nur für nicht abgedeckte Teilstücke über Overpass.
export async function orteAnRoute(boxes, ctx = {}) {
  const { elements, offen } = await orteInBoxen(boxes, ctx);
  if (!offen.length) return { elements, fehlend: 0 };
  try {
    const rest = await fetchRouteHoefe(offen);
    return { elements: [...elements, ...rest.elements], fehlend: rest.fehlend };
  } catch (fehler) {
    // Ein Teil der Strecke ist da: lieber den zeigen (mit Hinweis) als gar nichts.
    return { elements, fehlend: offen.length, ...(elements.length ? {} : { fehler }) };
  }
}

// Dasselbe im Umkreis eines Punktes.
export async function orteImUmkreis(point, km, ctx = {}) {
  const { elements, offen } = await orteInBoxen([umkreisBox(point, km)], ctx);
  if (!offen.length) return elements;
  const { value } = await cached(`osm-hof-umkreis:v6:${pointsKey([point])}:${km}`, 7 * 86400,
    () => fetchHofElements([point], { query: umkreisQuery(point, km * 1000) }));
  return value;
}

function safeUrl(u) {
  if (!u) return null;
  const s = /^https?:\/\//i.test(u) ? u : `https://${u}`;
  try {
    const url = new URL(s);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

// Nächste Stelle der Route (auf der Linie zwischen zwei Punkten, nicht nur an den Punkten selbst):
// Straßenkilometer ab Start und Umweg hin und zurück.
function lageAnRoute(punkt, coords, cum) {
  const [px, py] = punkt;
  const kx = 111.32 * Math.cos((py * Math.PI) / 180);
  const ky = 110.57;
  let best = Infinity;
  let km = 0;
  for (let i = 0; i < coords.length; i++) {
    const [ax, ay] = coords[i];
    const b = coords[i + 1];
    let t = 0;
    let dx = (px - ax) * kx;
    let dy = (py - ay) * ky;
    if (b) {
      const sx = (b[0] - ax) * kx;
      const sy = (b[1] - ay) * ky;
      const l2 = sx * sx + sy * sy;
      t = l2 > 0 ? Math.max(0, Math.min(1, (dx * sx + dy * sy) / l2)) : 0;
      dx -= t * sx;
      dy -= t * sy;
    }
    const d = Math.hypot(dx, dy);
    if (d < best) {
      best = d;
      km = b ? cum[i] + t * (cum[i + 1] - cum[i]) : cum[i];
    }
  }
  const idxKm = km;
  const detourKm = round(best * 2 * ROAD_FACTOR, 1);
  return {
    routeKm: Math.round(idxKm),
    entfernungKm: round(best * ROAD_FACTOR, 1),
    detourKm,
    detourMin: Math.max(1, Math.round((detourKm / LOCAL_KMH) * 60)),
  };
}

// Ein Hof, der sich selbst in der App eingetragen hat (siehe hoefe.js). Seine Produkte gelten als sicher.
function eingetragen(h) {
  return {
    id: `hof-${h.id}`,
    name: h.name,
    art: EINTRAG_ARTEN.includes(h.art) ? h.art : 'hofladen',
    maerkte: h.maerkte || [],
    eingetragen: true,
    bestaetigt: Boolean(h.bestaetigt),
    bio: Boolean(h.bio),
    produkte: (h.produkte || []).map((id) => ({ id, sicher: true })),
    mehr: h.mehr || '',
    beschreibung: h.beschreibung || '',
    sortiment: h.sortiment || [],
    specials: nichtAbgelaufen(h.specials),
    feste: festeNichtVorbei(h.feste),
    adresse: h.strasse || '',
    ort: [h.plz, h.ort].filter(Boolean).join(' '),
    // Mit Wochenplan weiß die App, ob der Hof offen hat; der Freitext wird dann zum Hinweis.
    oeffnungszeiten: h.oeffnungsplan || h.oeffnungszeiten || null,
    oeffnungFrei: !h.oeffnungsplan,
    oeffnungHinweis: h.oeffnungsplan ? (h.oeffnungszeiten || '') : '',
    ausnahmen: nichtVorbei(h.ausnahmen),
    zahlung: zahlungVomHof(h),
    rundAngenommen: h.art === 'automat' && !h.oeffnungsplan && !h.oeffnungszeiten,
    website: safeUrl(h.website),
    facebook: h.facebook || null,
    instagram: h.instagram || null,
    telefon: h.telefon || null,
    email: h.kontaktmail || null, // nur die freiwillige öffentliche Adresse, nie die für Rückfragen
    lat: h.lat,
    lng: h.lng,
  };
}

// Fehlen in der Karte die Öffnungszeiten, gelten die von Besuchern bestätigten (siehe hof-zeiten.js), immer mit Quelle.
// Sind erst einzelne Tage bekannt, stehen sie nur als Text da: Über die anderen Tage sagt die App nichts.
function mitBesucherzeiten(h, zeiten) {
  const z = zeiten?.[h.id];
  if (!z?.plan || !zeitenMeldbar(h)) return h;
  return z.fehlt?.length
    ? { ...h, zeitenBesucher: true, rundAngenommen: false, oeffnungHinweis: `${oeffnungDeutsch(z.plan)} (laut Besuchern, übrige Tage nicht bekannt)` }
    : { ...h, zeitenBesucher: true, rundAngenommen: false, oeffnungszeiten: z.plan, oeffnungHinweis: 'laut Besuchern' };
}

// Hofläden mit Lage an der Route: routeKm (Straßenkilometer ab Start), Umweg hin und zurück.
// `cum` sind die kumulierten Straßenkilometer je Routenpunkt (siehe route-pos.js).
export function parseHoflaeden(elements, coords, cum, { max = MAX_HOEFE, maxAbstandKm = Infinity, zeiten = {} } = {}) {
  const out = [];
  const seen = new Set();
  for (const el of elements) {
    const { lat, lon: lng } = el;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    if (el.eigen) {
      const key = `eigen-${el.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...eingetragen(el.eigen), ...lageAnRoute([lng, lat], coords, cum) });
      continue;
    }
    const lage = lageAnRoute([lng, lat], coords, cum);
    if (lage.entfernungKm / ROAD_FACTOR > maxAbstandKm) continue;
    const t = el.tags || {};
    const art = artAus(t); // nur Erzeuger, keine Handelsketten
    if (!art || art === 'markt') continue;
    const automat = art === 'automat';
    const name = t.name || (automat ? `${t.operator ? `${t.operator}: ` : ''}Hofautomat` : t.operator || ARTEN[art].name);
    const key = `${el.type}-${el.id ?? `${lat},${lng}`}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(mitBesucherzeiten({
      id: `osm-${key}`,
      name,
      art,
      bio: t.organic === 'only' || t.organic === 'yes',
      produkte: produkteAus(t, art),
      beschreibung: t.description ? String(t.description).slice(0, 200) : '',
      adresse: [t['addr:street'] && `${t['addr:street']} ${t['addr:housenumber'] || ''}`.trim()].filter(Boolean).join(''),
      ort: t['addr:city'] || t['addr:place'] || '',
      ...(t.nahe ? { nahe: t.nahe } : {}),
      oeffnungszeiten: t.opening_hours || null,
      // Nicht aus der Karte, sondern von der Webseite des Betriebs (scripts/zeiten-holen.mjs): Quelle und Datum dazuschreiben.
      ...(t.zeiten_stand ? { oeffnungHinweis: `laut Webseite, Stand ${t.zeiten_stand.split('-').reverse().join('.')}` } : {}),
      // Automaten stehen fast immer frei zugänglich: ohne Angabe nehmen wir 24/7 an und schreiben das dazu.
      rundAngenommen: automat && !t.opening_hours,
      website: safeUrl(t.website || t['contact:website']),
      telefon: telefonAus([t.phone, t['contact:phone'], t.mobile, t['contact:mobile']].filter(Boolean).join(';')),
      email: emailAus([t.email, t['contact:email']].filter(Boolean).join(';')),
      lat,
      lng,
      ...(zahlungAusOsm(t) ? { zahlung: zahlungAusOsm(t) } : {}),
      ...lage,
    }, zeiten));
  }
  // Nah an der Strecke zuerst, damit lange Routen nicht nur weit entfernte Höfe liefern; dann in Fahrtrichtung.
  let getraenke = 0;
  const nah = out
    .sort((a, b) => a.detourKm - b.detourKm)
    .filter((h) => h.art !== 'getraenke' || h.eingetragen || ++getraenke <= MAX_GETRAENKE);
  // Kaminholz ist selten: Im Ruhrgebiet wären die Plätze sonst schon mit näheren Hofläden belegt.
  const holz = nah.slice(max).filter(hatHolz).slice(0, MAX_HOLZ_EXTRA);
  return [...nah.slice(0, max), ...holz]
    .sort((a, b) => a.routeKm - b.routeKm);
}

// Wochenmärkte aus denselben Elementen. `index` = alle eingetragenen Höfe: Wer bei sich angegeben hat, dass er auf
// diesem Markt steht, erscheint dort als Anbieter. `gemeldet` = Waren, die Besucher bestätigt haben (markt-waren.js). Andere Anbieter kennt die App nicht und behauptet auch keine.
export function parseMaerkte(elements, coords, cum, { max = 40, maxAbstandKm = Infinity, index = [], gemeldet = {} } = {}) {
  const anbieter = new Map();
  for (const h of index) {
    for (const m of h.maerkte || []) {
      if (!m.osm) continue;
      if (!anbieter.has(m.osm)) anbieter.set(m.osm, []);
      anbieter.get(m.osm).push({
        id: h.id, name: h.name, ort: h.ort, art: h.art, bestaetigt: Boolean(h.bestaetigt),
        produkte: h.produkte || [], plan: m.plan, lat: h.lat, lng: h.lng,
      });
    }
  }
  const out = [];
  const seen = new Set();
  for (const el of elements) {
    if (el.eigen || typeof el.lat !== 'number' || typeof el.lon !== 'number' || artAus(el.tags) !== 'markt') continue;
    const id = `${el.type}-${el.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const lage = lageAnRoute([el.lon, el.lat], coords, cum);
    if (lage.entfernungKm / ROAD_FACTOR > maxAbstandKm) continue;
    const t = el.tags;
    const haendler = (anbieter.get(id) || [])
      .filter((h) => haversineKm([h.lng, h.lat], [el.lon, el.lat]) <= MARKT_ANBIETER_KM)
      .map(({ lat, lng, ...h }) => h)
      .sort((a, b) => Number(b.bestaetigt) - Number(a.bestaetigt) || a.name.localeCompare(b.name, 'de'));
    // „24/7“ und „Altmarkt“ ohne Zeiten beschreiben den Platz, nicht den Markt.
    const zeiten = /^(24\/7|Mo-Su(,PH)? 00:00-24:00)$/.test(t.opening_hours || '') ? null : t.opening_hours || null;
    if (!zeiten && !haendler.length && !/(wochen|bauern|feierabend|abend|bio|öko|week|boeren|regional)-?markt/i.test(t.name || '')) continue;
    out.push({
      id: `osm-${id}`, art: 'markt', name: t.name || 'Wochenmarkt',
      adresse: [t['addr:street'], t['addr:street'] && t['addr:housenumber']].filter(Boolean).join(' '),
      ort: t['addr:city'] || t['addr:place'] || '',
      ...(t.nahe ? { nahe: t.nahe } : {}),
      oeffnungszeiten: zeiten,
      beschreibung: t.description ? String(t.description).slice(0, 200) : '',
      website: safeUrl(t.website || t['contact:website']),
      telefon: telefonAus([t.phone, t['contact:phone']].filter(Boolean).join(';')),
      email: emailAus([t.email, t['contact:email']].filter(Boolean).join(';')),
      produkte: [], haendler, angebot: marktAngebot(t, haendler, gemeldet[`osm-${id}`]), lat: el.lat, lng: el.lon, ...lage,
    });
  }
  // Märkte mit Markttagen zuerst behalten, dann die nah an der Strecke; Ausgabe in Fahrtrichtung.
  return out
    .sort((a, b) => Boolean(b.oeffnungszeiten) - Boolean(a.oeffnungszeiten) || a.detourKm - b.detourKm)
    .slice(0, max)
    .sort((a, b) => a.routeKm - b.routeKm);
}
export const MARKT_ANBIETER_KM = 100; // weiter fährt kaum ein Hof zum Markt, schützt vor Unfug
