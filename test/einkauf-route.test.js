import { test, afterEach } from 'node:test';
import { OVERPASS_SERVER, overpass } from '../lib/overpass.js';
import assert from 'node:assert/strict';
import { inNl, nlRoutePoints, overpassQuery, parseShops, limitPerKette, pointsKey, MAX_POINTS } from '../lib/einkauf-route.js';
import { cumulativeKm } from '../lib/route-pos.js';
import { EINKAUF_NL } from '../lib/einkauf-nl.js';
import { basketSavingsPct, scoreShops, nlStops, fuelPriceFor } from '../public/einkauf-core.js';
import { onRequestPost as einkaufRoute } from '../functions/api/einkauf-route.js';
import { clearMemoryCache } from '../lib/cache.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });

test('grobe Landesgrenze: Orte in NL drin, Grenzorte in DE und BE draußen', () => {
  const drin = { Venlo: [6.17, 51.37], Roermond: [5.99, 51.19], Maastricht: [5.69, 50.85], Enschede: [6.89, 52.22],
    Nijmegen: [5.85, 51.84], Amsterdam: [4.9, 52.37], Eindhoven: [5.48, 51.44], Groningen: [6.57, 53.22],
    Winterswijk: [6.72, 51.97], Kerkrade: [6.06, 50.87], Sittard: [5.87, 51.0], Emmen: [6.91, 52.78] };
  const draussen = { Bochum: [7.22, 51.48], Kleve: [6.14, 51.79], Aachen: [6.08, 50.78], Gronau: [7.04, 52.21],
    Nordhorn: [7.07, 52.43], Emmerich: [6.25, 51.83], Antwerpen: [4.4, 51.22], Bocholt: [6.62, 51.84],
    Heinsberg: [6.1, 51.06], Kaldenkirchen: [6.21, 51.31], Emden: [7.2, 53.37], Duesseldorf: [6.78, 51.22] };
  for (const [n, p] of Object.entries(drin)) assert.ok(inNl(p), `${n} sollte in NL liegen`);
  for (const [n, p] of Object.entries(draussen)) assert.ok(!inNl(p), `${n} sollte nicht in NL liegen`);
});

// Gerade Linie Bochum → Venlo, 200 Punkte.
const line = (a, b, n = 200) => Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / (n - 1), a[1] + ((b[1] - a[1]) * i) / (n - 1)]);

test('nur der niederländische Teil der Route wird abgefragt, höchstens 80 Punkte', () => {
  assert.deepEqual(nlRoutePoints(line([7.22, 51.48], [6.6, 51.3])), [], 'Bochum → Krefeld bleibt in DE');
  const pts = nlRoutePoints(line([7.22, 51.48], [6.17, 51.37]));
  assert.ok(pts.length >= 2 && pts.length < 10, String(pts.length));
  assert.ok(pts.every(inNl));
  const lang = nlRoutePoints(line([6.17, 51.37], [4.9, 52.37], 3000));
  assert.ok(lang.length <= MAX_POINTS);
  assert.equal(pointsKey(lang), pointsKey(nlRoutePoints(line([6.17, 51.37], [4.9, 52.37], 3000))));
  assert.match(overpassQuery(pts), /shop"="supermarket"\]\(around:1500,51\.\d+,6\.\d+/);
  assert.match(overpassQuery(pts), /area\.nl/);
});

test('Läden bekommen Lage an der Route, Umweg und Kette', () => {
  const coords = line([7.22, 51.48], [6.17, 51.37]);
  const cum = cumulativeKm(coords, 80);
  const shops = parseShops([
    { type: 'node', id: 1, lat: 51.37, lon: 6.17, tags: { brand: 'Albert Heijn', name: 'Albert Heijn Venlo' } },
    { type: 'way', id: 2, center: { lat: 51.38, lon: 6.19 }, tags: { brand: 'Lidl', 'addr:street': 'Kaldenkerkerweg', 'addr:housenumber': '20', 'addr:city': 'Venlo', opening_hours: 'Mo-Sa 08:00-21:00' } },
    { type: 'node', id: 3, lat: 51.37, lon: 6.17, tags: {} },
    { type: 'node', id: 4, lat: 51.371, lon: 6.171, tags: { name: 'Toko Asia' } },
  ], coords, cum);
  assert.equal(shops.length, 3);
  assert.deepEqual(shops.map((s) => s.name).slice(0, 2), ['Albert Heijn', 'Lidl']);
  const lidl = shops.find((s) => s.kette === 'Lidl');
  assert.equal(lidl.preisniveau, -6);
  assert.equal(lidl.adresse, 'Kaldenkerkerweg 20');
  assert.equal(lidl.ort, 'Venlo');
  assert.ok(lidl.routeKm > 70 && lidl.routeKm <= 80);
  assert.ok(lidl.detourKm > 0 && lidl.detourMin >= 1);
  assert.equal(shops[2].kette, null);
});

test('je Kette höchstens vier Filialen', () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ kette: 'Albert Heijn', detourKm: i })).concat([{ kette: 'Dirk', detourKm: 3 }]);
  const out = limitPerKette(many);
  assert.equal(out.filter((s) => s.kette === 'Albert Heijn').length, 4);
  assert.ok(out.some((s) => s.kette === 'Dirk'));
});

test('Warenkorb: Liste zählt, ohne Liste der Schnitt aller günstigeren Lebensmittel', () => {
  const g = EINKAUF_NL.guenstiger;
  const ohne = basketSavingsPct(g, new Set());
  assert.equal(ohne.fromList, false);
  assert.ok(ohne.pct > 8 && ohne.pct < 20, String(ohne.pct));
  const kaffee = basketSavingsPct(g, new Set(['kaffee', 'fisch']));
  assert.equal(kaffee.fromList, true);
  assert.equal(kaffee.pct, 22.5);
  // Nur Sachen ohne Prozentwert auf der Liste: dann wieder der Schnitt
  assert.equal(basketSavingsPct(g, new Set(['spezialitaeten'])).fromList, false);
});

test('Bewertung: günstige Kette gewinnt trotz etwas mehr Umweg, Laden am Tankstopp kostet kaum Umweg', () => {
  const shops = [
    { name: 'Albert Heijn', kette: 'Albert Heijn', preisniveau: 0, lat: 51.37, lng: 6.17, detourKm: 0.8, detourMin: 2, routeKm: 78 },
    { name: 'Dirk', kette: 'Dirk', preisniveau: -9, lat: 51.38, lng: 6.15, detourKm: 3, detourMin: 6, routeKm: 79 },
    { name: 'Lidl', kette: 'Lidl', preisniveau: -6, lat: 51.3601, lng: 6.1801, detourKm: 2.5, detourMin: 5, routeKm: 77 },
  ];
  const r = scoreShops(shops, { budget: 100, pct: 12, consumption: 6, fuelPrice: 2, stops: [] });
  assert.equal(r[0].name, 'Dirk');
  // 100 € · (1 − 0,88 · 0,91) = 19,92 €, Umweg 3 km · 6 l/100 km · 2 € = 0,36 €
  assert.equal(r[0].ersparnisEinkauf, 19.92);
  assert.equal(r[0].umwegKosten, 0.36);
  assert.equal(r[0].netto, 19.56);
  const mitStopp = scoreShops(shops, { budget: 100, pct: 12, consumption: 6, fuelPrice: 2, stops: [[6.18, 51.36]] });
  const lidl = mitStopp.find((s) => s.name === 'Lidl');
  assert.equal(lidl.beimTankstopp, true);
  assert.ok(lidl.detourKm < 0.1 && lidl.stopM < 50);
  assert.equal(mitStopp.find((s) => s.name === 'Dirk').beimTankstopp, false);
});

test('Tankstopps in NL und Spritpreis kommen aus dem Tankplan', () => {
  const prices = { nl: { price: 2.29 }, plan: { stops: [
    { station: { country: 'DE', lat: 51.4, lng: 6.9, price: 1.7 } },
    { station: { country: 'NL', lat: 51.36, lng: 6.18, price: 2.25 } },
  ] } };
  assert.deepEqual(nlStops(prices), [[6.18, 51.36]]);
  assert.equal(fuelPriceFor(prices), 1.7);
  assert.equal(fuelPriceFor({ nl: { price: 2.29 } }), 2.29);
  assert.equal(fuelPriceFor({}), 2);
});

const post = (body) => einkaufRoute({ request: new Request('https://x/api/einkauf-route', { method: 'POST', body: JSON.stringify(body) }) });

test('/api/einkauf-route fragt Overpass nur bei Routen durch NL und speichert zwischen', async () => {
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.equal(url, OVERPASS_SERVER[0]);
    assert.match(decodeURIComponent(init.body.toString()), /supermarket/);
    return Response.json({ elements: [
      { type: 'node', id: 7, lat: 51.37, lon: 6.17, tags: { brand: 'Dirk', name: 'Dirk van den Broek', 'addr:city': 'Venlo', website: 'x' } },
    ] });
  };
  assert.equal((await post({})).status, 400);
  const de = await (await post({ coords: line([7.22, 51.48], [6.6, 51.3]), distanceKm: 60 })).json();
  assert.deepEqual(de, { nl: false, laeden: [] });
  assert.equal(calls, 0);
  const body = { coords: line([7.22, 51.48], [6.17, 51.37]), distanceKm: 85 };
  const res = await (await post(body)).json();
  assert.equal(res.nl, true);
  assert.equal(res.laeden[0].kette, 'Dirk');
  assert.equal(res.laeden[0].ort, 'Venlo');
  await post(body);
  assert.equal(calls, 1, 'zweite gleiche Anfrage kommt aus dem Zwischenspeicher');
});

test('/api/einkauf-route meldet Overpass-Fehler', async () => {
  globalThis.fetch = async () => new Response('busy', { status: 429 });
  const res = await post({ coords: line([7.22, 51.48], [6.17, 51.37]), distanceKm: 85 });
  assert.equal(res.status, 502);
});
