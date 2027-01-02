import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as stations } from '../functions/api/stations.js';
import { onRequestGet as geocode } from '../functions/api/geocode.js';
import { parseCbsRow, FALLBACK } from '../lib/nl-price.js';
import { clearMemoryCache } from '../lib/cache.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });

const env = { TANKERKOENIG_API_KEY: 'tk', ORS_API_KEY: 'ors' };
const post = (body) => new Request('https://x/api/stations', { method: 'POST', body: JSON.stringify(body) });

test('stations: rankt Tankerkönig-Ergebnisse und vergleicht mit NL', async () => {
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    if (u.hostname === 'creativecommons.tankerkoenig.de') {
      assert.equal(u.searchParams.get('type'), 'all');
      return Response.json({ ok: true, stations: [
        { id: '1', name: 'A', brand: 'Aral', lat: 51.48, lng: 7.21, diesel: 1.99, isOpen: true },
        { id: '2', name: 'B', brand: 'Shell', lat: 51.48, lng: 7.22, diesel: 2.05, isOpen: true },
        { id: '3', name: 'C', brand: 'Zu', lat: 51.48, lng: 7.22, diesel: 1.50, isOpen: false },
      ] });
    }
    if (u.hostname === 'opendata.cbs.nl') {
      return Response.json({ value: [{ Perioden: new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10).replaceAll('-', ''), BenzineEuro95_1: 2.07, Diesel_2: 2.12 }] });
    }
    throw new Error('unerwartet ' + url);
  };
  const res = await stations({ request: post({ coords: [[7.2, 51.48], [7.25, 51.48]], fuel: 'diesel', liters: 50, consumption: 7 }), env });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.stations[0].id, '1');
  assert.ok(!body.stations.some((s) => s.id === '3'), 'geschlossene Tankstelle ausgeblendet');
  assert.equal(body.nl.source, 'CBS');
  assert.equal(body.nl.price, 2.12);
  assert.equal(body.nlComparison.worthIt, false);
  assert.ok(!Number.isNaN(Date.parse(body.fetchedAt)), 'Abrufzeit wird mitgeliefert');
  assert.equal(res.headers.get('cache-control'), null, 'Live-Preise werden nicht zwischengespeichert');
});

test('stations: ohne Tankerkönig-Schlüssel gibt es DE- und NL-Durchschnitt, aber keine DE-Tankstellen', async () => {
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    if (u.hostname === 'opendata.cbs.nl') {
      return Response.json({ value: [{ Perioden: new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10).replaceAll('-', ''), BenzineEuro95_1: 2.07, Diesel_2: 2.12 }] });
    }
    throw new Error('unerwartet ' + url);
  };
  const res = await stations({ request: post({ coords: [[7, 51], [7.1, 51]], fuel: 'diesel' }), env: {} });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.dePricesUnavailable, true);
  assert.deepEqual(body.stations, []);
  assert.equal(body.nl.price, 2.12);
  assert.equal(body.deAverage.source, 'EU Weekly Oil Bulletin');
  assert.equal(body.referencePrice, body.deAverage.price);
  assert.equal(body.nlComparison.bestDePrice, body.deAverage.price);
  assert.equal(body.nlComparison.nlPrice, 2.12);
});

test('DE-Durchschnitt: E10 hat keinen Bulletin-Wert, Diesel schon', async () => {
  const { deAveragePrice } = await import('../lib/de-price.js');
  assert.ok(deAveragePrice('diesel').price > 0);
  assert.equal(deAveragePrice('e10'), null);
});

test('stations: ungültige Route wird abgelehnt', async () => {
  const res = await stations({ request: post({ coords: 'kaputt' }), env });
  assert.equal(res.status, 400);
});

test('geocode: leerer Suchbegriff wird abgelehnt', async () => {
  const res = await geocode({ request: new Request('https://x/api/geocode?q='), env });
  assert.equal(res.status, 400);
});

test('NL-Preis: CBS-Zeile wird gelesen, fehlerhafte nicht', () => {
  assert.deepEqual(parseCbsRow({ Perioden: '2026MM12DD19', BenzineEuro95_1: 2.07, Diesel_2: 2.12 }),
    { date: '2026-12-19', diesel: 2.12, e10: 2.07, e5: null, source: 'CBS' });
  assert.equal(parseCbsRow({ Perioden: 'x' }), null);
  assert.ok(FALLBACK.diesel > 0);
});

test('ORS: Ortssuche nutzt Photon, Route den Host api.heigit.org', async () => {
  const { geocode: geo, route } = await import('../lib/ors.js');
  const seen = [];
  const fake = async (url, init) => {
    const u = new URL(url);
    seen.push(u.hostname + u.pathname);
    if (u.pathname === '/photon/v1/api') {
      assert.equal(u.searchParams.has('api_key'), false, 'Photon lehnt unbekannte Parameter ab');
      assert.equal(init.headers.authorization, 'ors');
      assert.equal(u.searchParams.get('q'), 'Bochum');
      assert.equal(u.searchParams.get('lang'), 'de');
      assert.deepEqual(u.searchParams.getAll('countrycode'), ['DE', 'NL', 'BE', 'LU', 'GB']);
      return Response.json({ features: [
        { properties: { name: 'Bochum', type: 'city', state: 'Nordrhein-Westfalen', country: 'Deutschland', countrycode: 'DE' }, geometry: { coordinates: [7.2, 51.48] } },
        { properties: { name: 'Bochum', type: 'street', city: 'Bocholt', country: 'Frankreich', countrycode: 'FR' }, geometry: { coordinates: [3, 50] } },
      ] });
    }
    return Response.json({ features: [{ geometry: { coordinates: [[7.2, 51.48], [6.9, 51.45]] }, properties: { summary: { distance: 20000, duration: 1200 } } }] });
  };
  const places = await geo('Bochum', 'ors', fake);
  assert.deepEqual(places, [{ label: 'Bochum, Nordrhein-Westfalen, Deutschland', country: 'DE', coord: [7.2, 51.48] }]);
  const r = await route([7.2, 51.48], [6.9, 51.45], 'ors', fake);
  assert.equal(r.distanceKm, 20);
  assert.deepEqual(r.steps, []);
  assert.deepEqual(seen, ['api.heigit.org/photon/v1/api', 'api.heigit.org/openrouteservice/v2/directions/driving-car/geojson']);
});

test('Photon: Bezeichnungen für Adresse, Ort und Tankstelle', async () => {
  const { photonLabel } = await import('../lib/ors.js');
  assert.equal(photonLabel({ street: 'Kortumstraße', housenumber: '1', postcode: '44787', city: 'Bochum', state: 'Nordrhein-Westfalen', country: 'Deutschland' }),
    'Kortumstraße 1, 44787 Bochum, Deutschland');
  assert.equal(photonLabel({ name: 'Venlo', city: 'Venlo', state: 'Limburg', country: 'Niederlande' }), 'Venlo, Limburg, Niederlande');
  assert.equal(photonLabel({ name: 'Tinq', street: 'Eindhovenseweg', postcode: '5916 PA', city: 'Venlo', country: 'Niederlande' }),
    'Tinq, Eindhovenseweg, 5916 PA Venlo, Niederlande');
});

test('ORS: Abbiegehinweise mit km-Position, Abschnitt und Zwischenziel', async () => {
  const { route, compactSteps } = await import('../lib/ors.js');
  let sent;
  const fake = async (url, init) => {
    sent = JSON.parse(init.body);
    return Response.json({ features: [{
      geometry: { coordinates: [[7, 51], [7.01, 51], [7.02, 51], [7.03, 51]] },
      properties: { summary: { distance: 2100, duration: 180 }, segments: [
        { steps: [{ type: 11, name: 'Hauptstraße', distance: 800, way_points: [0, 1] }, { type: 1, name: 'A40', distance: 0, way_points: [1, 1] }, { type: 10, name: '-', distance: 0, way_points: [1, 1] }] },
        { steps: [{ type: 7, name: '-', exit_number: 2, distance: 1300, way_points: [1, 3] }, { type: 10, name: '', distance: 0, way_points: [3, 3] }] },
      ] },
    }] });
  };
  const r = await route([7, 51], [7.03, 51], 'ors', fake, { via: [[7.01, 51]] });
  assert.deepEqual(sent.coordinates, [[7, 51], [7.01, 51], [7.03, 51]]);
  assert.equal(sent.language, 'de');
  assert.deepEqual(r.steps.map((s) => [s.km, s.type, s.leg, s.name]), [[0, 11, 0, 'Hauptstraße'], [0.8, 1, 0, 'A40'], [0.8, 10, 0, ''], [0.8, 7, 1, ''], [2.1, 10, 1, '']]);
  assert.equal(r.steps[3].exit, 2);
  assert.deepEqual(r.steps[1].at, [7.01, 51]);
  assert.deepEqual(compactSteps(undefined), []);
});
