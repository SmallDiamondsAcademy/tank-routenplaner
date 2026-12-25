import { test, afterEach } from 'node:test';
import { OVERPASS_SERVER, overpass, fehlerText } from '../lib/overpass.js';
import assert from 'node:assert/strict';
import { produkteAus } from '../public/hof-produkte.js';
import { routePoints, routeBoxes, overpassQuery, parseHoflaeden, fetchRouteHoefe, MAX_POINTS } from '../lib/hoflaeden.js';
import { cumulativeKm } from '../lib/route-pos.js';
import { einkaufsPlan, einkaufsTour, rundfahrt, fahrtkosten, sortiere, offenJetzt, oeffnungDeutsch } from '../public/hof-core.js';
import { onRequestGet as umkreis } from '../functions/api/hof-umkreis.js';
import { onRequestPost } from '../functions/api/hoflaeden.js';
import { clearMemoryCache } from '../lib/cache.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });

test('produkteAus: OSM-Felder sicher, Name nur vermutet', () => {
  assert.deepEqual(produkteAus({ produce: 'Eggs; potatoes', vending: 'milk' }), [
    { id: 'eier', sicher: true }, { id: 'milch', sicher: true }, { id: 'kartoffeln', sicher: true },
  ]);
  assert.deepEqual(produkteAus({ name: 'Spargelhof Schulte' }), [{ id: 'spargel', sicher: false }]);
  assert.deepEqual(produkteAus({ name: 'Hof Meier' }), []); // „Meier“ ist keine Eier-Angabe
  assert.deepEqual(produkteAus({ produce: 'christmas trees' }), [{ id: 'baum', sicher: true }]);
});

test('routePoints: höchstens MAX_POINTS, Anfang und Ende dabei', () => {
  const coords = Array.from({ length: 3000 }, (_, i) => [7 + i * 0.001, 51.5]);
  const pts = routePoints(coords);
  assert.ok(pts.length <= MAX_POINTS);
  assert.deepEqual(pts[0], [7, 51.5]);
  assert.deepEqual(pts.at(-1), [9.999, 51.5]);
});

const coords = [[7.0, 51.5], [7.1, 51.5], [7.2, 51.5]];
const cum = cumulativeKm(coords, 15);
const els = [
  { type: 'node', id: 1, lat: 51.505, lon: 7.19, tags: { shop: 'farm', name: 'Hof A', produce: 'eggs;potatoes', organic: 'only', website: 'hof-a.de' } },
  { type: 'node', id: 2, lat: 51.51, lon: 7.01, tags: { amenity: 'vending_machine', vending: 'milk', operator: 'Hof B' } },
  { type: 'way', id: 3, lat: 51.52, lon: 7.1, tags: { shop: 'farm', name: 'Kartoffelhof C' } },
  { type: 'node', id: 4, tags: { shop: 'farm' } },
];

test('routeBoxes: wenige Rechtecke decken die Strecke mit 3 km Rand ab', () => {
  // Bochum → Venlo, etwa 90 km, ein Punkt alle ~100 m
  const route = Array.from({ length: 900 }, (_, i) => [7.22 - i * 0.00117, 51.48 - i * 0.000122]);
  const boxes = routeBoxes(route);
  assert.ok(boxes.length >= 3 && boxes.length <= 6, `${boxes.length} Rechtecke`);
  for (const [lon, lat] of route) {
    assert.ok(boxes.some(([s, w, n, e]) => lat - 0.027 >= s && lat + 0.027 <= n && lon - 0.043 >= w && lon + 0.043 <= e));
  }
  const lang = Array.from({ length: 4000 }, (_, i) => [6 + i * 0.002, 48 + i * 0.002]);
  assert.ok(routeBoxes(lang).length <= 25);
  const q = overpassQuery(boxes.slice(0, 1));
  assert.match(q, /nwr\["shop"="farm"\]\(51\.\d+,6\.\d+,51\.\d+,7\.\d+\);/);
  assert.doesNotMatch(q, /around/);
});

test('parseHoflaeden: Lage, Umweg, Art und Produkte', () => {
  const h = parseHoflaeden(els, coords, cum);
  assert.equal(h.length, 3);
  assert.deepEqual(h.map((x) => x.name), ['Hof B: Hofautomat', 'Kartoffelhof C', 'Hof A']); // in Fahrtrichtung
  assert.equal(h[0].art, 'automat');
  assert.equal(h[2].bio, true);
  assert.equal(h[2].website, 'https://hof-a.de/');
  assert.equal(h[2].routeKm, 14); // genau auf der Linie, nicht am letzten Routenpunkt
  assert.ok(h[1].detourKm > h[0].detourKm);
});

test('einkaufsPlan: wenige Stopps decken die Liste ab', () => {
  const h = parseHoflaeden(els, coords, cum);
  const plan = einkaufsPlan(h, new Set(['eier', 'kartoffeln', 'milch', 'honig']));
  assert.deepEqual(plan.stopps.map((s) => s.hof.name), ['Hof B: Hofautomat', 'Hof A']);
  assert.deepEqual(plan.fehlt, ['honig']);
  // Hof A hat Kartoffeln sicher eingetragen, darum nicht zusätzlich der nur vermutete Kartoffelhof.
  assert.deepEqual(plan.stopps[1].produkte, ['eier', 'kartoffeln']);
  assert.equal(sortiere(h, new Set(['milch']))[0].name, 'Hof B: Hofautomat');
});

test('offenJetzt und oeffnungDeutsch', () => {
  const mo10 = new Date(2026, 11, 21, 10, 0); // Montag
  const so10 = new Date(2026, 11, 20, 10, 0); // Sonntag
  assert.equal(offenJetzt('24/7', mo10), true);
  assert.equal(offenJetzt('Mo-Fr 09:00-12:00,14:00-18:00; Sa 08:00-12:00', mo10), true);
  assert.equal(offenJetzt('Mo-Fr 09:00-12:00,14:00-18:00', new Date(2026, 11, 21, 13, 0)), false);
  assert.equal(offenJetzt('Mo-Sa 08:00-18:00; PH off', so10), false);
  assert.equal(offenJetzt('Fr-Mo 08:00-18:00', so10), true);
  assert.equal(offenJetzt('Apr-Jun Mo-Sa 08:00-18:00', mo10), false);
  assert.equal(offenJetzt('Apr-Oct: Mo-Su 10:00-18:00; Nov-Mar: Mo-Sa 10:00-16:00', mo10), true);
  assert.equal(offenJetzt('Mo-Fr 08:00-18:00, Sa 08:00-12:00', new Date(2027, 0, 9, 11)), true);
  assert.equal(offenJetzt('Nov-Apr closed', mo10), false);
  assert.equal(offenJetzt('Nov-Apr closed', new Date(2027, 4, 5, 11)), null);
  assert.equal(offenJetzt('Mar 15-Oct 31 10:00-18:00', new Date(2027, 2, 14, 11)), false);
  assert.equal(offenJetzt('Mar 15-Oct 31 10:00-18:00', new Date(2027, 2, 15, 11)), true);
  assert.equal(offenJetzt('Su[1] 14:00-17:00', new Date(2027, 0, 3, 15)), true);
  assert.equal(offenJetzt('Su[1] 14:00-17:00', new Date(2027, 0, 10, 15)), false);
  assert.equal(offenJetzt('sunrise-sunset', mo10), null);
  // Feiertage: ausdrücklich genannt gilt, sonst unsicher; rund um die Uhr bleibt offen
  const w = (h) => new Date(2026, 11, 25, h);
  assert.equal(offenJetzt('Mo-Sa 08:00-18:00; PH off', w(11)), false);
  assert.equal(offenJetzt('Tu-Su,PH 10:00-17:00', w(11)), true);
  assert.equal(offenJetzt('Mo-Sa 08:00-18:00; PH 14:00-16:00', w(11)), false);
  assert.equal(offenJetzt('Mo-Sa 08:00-18:00', w(11)), null);
  assert.equal(offenJetzt('Mo-Su 00:00-24:00', w(11)), true);
  assert.equal(offenJetzt('Mo-Sa 08:00-18:00', new Date(2026, 11, 24, 15)), null, 'Heiligabend nachmittags');
  assert.equal(offenJetzt('08:00-20:00', so10), true);
  assert.equal(oeffnungDeutsch('Mo-Fr 09:00-18:00; Su off'), 'Mo–Fr 09:00–18:00 · So zu');
});

test('/api/hoflaeden fragt Overpass einmal und nutzt danach den Zwischenspeicher', async () => {
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, OVERPASS_SERVER[0]);
    assert.match(init.body.toString(), /shop/);
    calls++;
    return Response.json({ elements: [{ type: 'node', id: 9, lat: 51.5, lon: 7.05, tags: { shop: 'farm', name: 'Hof X', produce: 'honey', fixme: 'x' } }] });
  };
  const req = () => new Request('https://x/api/hoflaeden', { method: 'POST', body: JSON.stringify({ coords, distanceKm: 15 }) });
  const res = await onRequestPost({ request: req() });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.hoflaeden[0].name, 'Hof X');
  assert.deepEqual(body.hoflaeden[0].produkte, [{ id: 'honig', sicher: true }]);
  await onRequestPost({ request: req() });
  assert.equal(calls, 1);
  const bad = await onRequestPost({ request: new Request('https://x', { method: 'POST', body: '{}' }) });
  assert.equal(bad.status, 400);
});

const home = [7.2, 51.48];
const h = (id, art, lng, lat, produkte, sicher = true) => ({ id, name: id, art, lng, lat, produkte: produkte.map((p) => ({ id: p, sicher })), detourKm: 0, routeKm: 0 });
const umgebung = [
  h('nahHof', 'hofladen', 7.21, 51.48, ['eier', 'kartoffeln']),
  h('fernHof', 'hofladen', 7.5, 51.6, ['eier', 'kartoffeln', 'milch']),
  h('milchAutomat', 'automat', 7.19, 51.49, ['milch']),
];
for (const x of umgebung) x.detourKm = rundfahrt(home, [x]).km;

test('einkaufsTour: nur Höfe, kürzeste Rundfahrt, Fehlendes wird benannt', async () => {
  const t = einkaufsTour(home, umgebung, new Set(['eier', 'kartoffeln', 'milch', 'kaese']));
  assert.deepEqual(t.stopps.map((s) => s.hof.id).sort(), ['milchAutomat', 'nahHof']);
  assert.deepEqual(t.fehlt, ['kaese']);
  assert.ok(t.km < 8); // statt über den fernen Hof (über 40 km)
  assert.equal(fahrtkosten(100, 6.5, 2), 13);
});

test('parseHoflaeden: Supermärkte und andere Läden fallen weg, nur Erzeuger', () => {
  const x = parseHoflaeden([
    { type: 'node', id: 1, lat: 51.48, lon: 7.2, tags: { shop: 'supermarket', brand: 'Lidl' } },
    { type: 'node', id: 2, lat: 51.48, lon: 7.2, tags: { shop: 'farm', name: 'Hof' } },
  ], [home], [0]);
  assert.deepEqual(x.map((h) => h.name), ['Hof']);
});

test('/api/hof-umkreis liefert nur Höfe (keine Ketten) und den Spritpreis', async () => {
  globalThis.fetch = async (url, init) => {
    assert.doesNotMatch(decodeURIComponent(init.body.toString()), /supermarket/);
    return Response.json({ elements: [
      { type: 'node', id: 1, lat: 51.49, lon: 7.21, tags: { shop: 'farm', name: 'Hof', produce: 'eggs' } },
      { type: 'node', id: 2, lat: 51.48, lon: 7.2, tags: { shop: 'supermarket', brand: 'Penny' } },
    ] });
  };
  const res = await umkreis({ request: new Request('https://x/api/hof-umkreis?lat=51.48&lon=7.2&km=50&fuel=diesel') });
  const body = await res.json();
  assert.deepEqual(body.hoflaeden.map((x) => x.art), ['hofladen']);
  assert.equal(body.sprit.fuel, 'diesel');
  assert.ok(body.sprit.price > 1);
});

test('overpass: weicht bei Sperre, Überlast und Zeitüberschreitung auf den nächsten Server aus', async () => {
  const gefragt = [];
  const fetchImpl = async (url, init) => {
    gefragt.push(new URL(url).hostname);
    assert.match(init.headers['user-agent'], /tank-routenplaner/);
    if (gefragt.length === 1) return new Response('blocked', { status: 406 });
    if (gefragt.length === 2) return Response.json({ elements: [], remark: 'runtime error: Query timed out' });
    return Response.json({ elements: [{ type: 'node', id: 1 }] });
  };
  const els = await overpass('[out:json];node(1);out;', { fetchImpl });
  assert.equal(els.length, 1);
  assert.deepEqual(gefragt, OVERPASS_SERVER.map((u) => new URL(u).hostname));
  const netzfehler = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(overpass('x', { fetchImpl: netzfehler }), /fetch failed/);
  await assert.rejects(overpass('x', { fetchImpl: async () => new Response('', { status: 429 }) }), /nicht erreichbar.*429/);
});

test('overpass: XML-Fehlerseite mit Status 200 führt zum nächsten Server, Grund lesbar', async () => {
  const xml = '<?xml version="1.0" encoding="UTF-8"?><osm><remark> runtime error: Query timed out in "query" at line 3 after 26 seconds. </remark></osm>';
  assert.equal(fehlerText(xml), 'runtime error: Query timed out in "query" at line 3 after 26 seconds.');
  assert.equal(fehlerText('<html><body><p><strong style="color:#FF0000">Error</strong>: rate_limited</p></body></html>'), 'rate_limited');
  let n = 0;
  const els = await overpass('q', { fetchImpl: async () => (++n === 1 ? new Response(xml, { status: 200 }) : Response.json({ elements: [{ id: 1 }] })) });
  assert.equal(els.length, 1);
  await assert.rejects(overpass('q', { fetchImpl: async () => new Response(xml) }), /Query timed out/);
});

test('fetchRouteHoefe: Rechtecke einzeln, Teilausfall liefert den Rest', async () => {
  const boxes = [[51.4, 6.9, 51.5, 7.3], [51.3, 6.5, 51.45, 6.95], [51.3, 6.1, 51.4, 6.5]];
  const fetchImpl = async (url, init) => {
    const q = new URLSearchParams(init.body.toString()).get('data');
    if (q.includes('51.3,6.5,51.45,6.95')) return new Response('', { status: 504 });
    const id = q.includes('51.4,6.9') ? 1 : 2;
    return Response.json({ elements: [{ type: 'node', id, lat: 51.4, lon: 7, tags: { shop: 'farm' } }, { type: 'node', id: 7, lat: 51.4, lon: 7, tags: { shop: 'farm' } }] });
  };
  const r = await fetchRouteHoefe(boxes, { fetchImpl });
  assert.deepEqual(r.elements.map((e) => e.id).sort(), [1, 2, 7]);
  assert.equal(r.fehlend, 1);
  await assert.rejects(fetchRouteHoefe([[1, 2, 3, 4]], { fetchImpl: async () => new Response('', { status: 503 }) }), /nicht erreichbar/);
});
