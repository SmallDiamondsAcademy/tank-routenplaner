import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { cached, clearMemoryCache } from '../lib/cache.js';
import { onRequestPost as stations } from '../functions/api/stations.js';
import { onRequestPost as route } from '../functions/api/route.js';
import { onRequestGet as geocode } from '../functions/api/geocode.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });

const env = { TANKERKOENIG_API_KEY: 'tk', ORS_API_KEY: 'ors' };
const post = (path, body) => new Request(`https://x${path}`, { method: 'POST', body: JSON.stringify(body) });

test('cached: zweiter Aufruf kommt aus dem Speicher, Fehler werden nicht gespeichert', async () => {
  let calls = 0;
  await assert.rejects(cached('k', 60, async () => { calls++; throw new Error('weg'); }));
  const a = await cached('k', 60, async () => ++calls);
  const b = await cached('k', 60, async () => ++calls);
  assert.equal(a.hit, false);
  assert.equal(b.hit, true);
  assert.equal(b.value, 2);
  assert.equal(b.cachedAt, a.cachedAt);
});

test('cached: abgelaufene Einträge werden neu geladen', async () => {
  let calls = 0;
  await cached('t', 0, async () => ++calls);
  const again = await cached('t', 0, async () => ++calls);
  assert.equal(again.value, 2);
});

test('stations: zwei Nutzer kurz nacheinander lösen nur einmal Tankerkönig-Anfragen aus', async () => {
  let tk = 0;
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    if (u.hostname === 'creativecommons.tankerkoenig.de') {
      tk++;
      return Response.json({ ok: true, stations: [{ id: '1', name: 'A', brand: 'Aral', lat: 51.48, lng: 7.21, diesel: 1.99, e10: 2.09, isOpen: true }] });
    }
    if (u.hostname === 'opendata.cbs.nl') return Response.json({ value: [{ Perioden: new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10).replaceAll('-', ''), BenzineEuro95_1: 2.07, Diesel_2: 2.12 }] });
    throw new Error('unerwartet ' + url);
  };
  const body = { coords: [[7.2, 51.48], [7.25, 51.48]], fuel: 'diesel' };
  const first = await (await stations({ request: post('/api/stations', body), env })).json();
  const afterFirst = tk;
  assert.ok(afterFirst > 0);
  const second = await (await stations({ request: post('/api/stations', body), env })).json();
  assert.equal(tk, afterFirst, 'keine neuen Anfragen');
  assert.equal(second.stations[0].id, '1');
  const e10 = await (await stations({ request: post('/api/stations', { ...body, fuel: 'e10' }), env })).json();
  assert.equal(tk, afterFirst, 'andere Sorte braucht keine neue Anfrage');
  assert.equal(e10.stations[0].price, 2.09);
  assert.equal(second.fetchedAt, first.fetchedAt, 'Abrufzeit zeigt das Alter der Daten');
});

test('stations: Tankerkönig-Limit führt zu Hinweis statt Fehler', async () => {
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    if (u.hostname === 'creativecommons.tankerkoenig.de') return new Response('', { status: 503 });
    if (u.hostname === 'opendata.cbs.nl') return Response.json({ value: [{ Perioden: new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10).replaceAll('-', ''), BenzineEuro95_1: 2.07, Diesel_2: 2.12 }] });
    throw new Error('unerwartet ' + url);
  };
  const res = await stations({ request: post('/api/stations', { coords: [[7.2, 51.48], [7.25, 51.48]] }), env });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.deUnavailable, true);
  assert.deepEqual(body.stations, []);
});

const orsRoute = { features: [{ geometry: { coordinates: [[7.2, 51.48], [6.17, 51.37]] }, properties: { summary: { distance: 80000, duration: 3600 } } }] };

test('route: gleiche Strecke wird nur einmal bei openrouteservice angefragt', async () => {
  let ors = 0;
  globalThis.fetch = async () => { ors++; return Response.json(orsRoute); };
  const body = { start: [7.21601, 51.48155], end: [6.1724, 51.3704] };
  const a = await (await route({ request: post('/api/route', body), env })).json();
  const b = await (await route({ request: post('/api/route', { ...body, start: [7.21604, 51.48152] }), env })).json();
  assert.equal(ors, 1);
  assert.deepEqual(a, b);
  assert.equal(a.distanceKm, 80);
});

test('route: aufgebrauchtes Kontingent gibt eine verständliche Meldung', async () => {
  globalThis.fetch = async () => new Response('', { status: 429 });
  const res = await route({ request: post('/api/route', { start: [7.2, 51.4], end: [6.1, 51.3] }), env });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /ausgelastet/);
});

test('geocode: Ortssuche wird geteilt, Standort nicht', async () => {
  let ors = 0;
  globalThis.fetch = async () => { ors++; return Response.json({ features: [{ geometry: { coordinates: [7.2, 51.48] }, properties: { label: 'Bochum', country_code: 'de' } }] }); };
  await geocode({ request: new Request('https://x/api/geocode?q=Bochum'), env });
  await geocode({ request: new Request('https://x/api/geocode?q=bochum'), env });
  assert.equal(ors, 1);
  await geocode({ request: new Request('https://x/api/geocode?lat=51.48&lon=7.2'), env });
  await geocode({ request: new Request('https://x/api/geocode?lat=51.48&lon=7.2'), env });
  assert.equal(ors, 3);
});
