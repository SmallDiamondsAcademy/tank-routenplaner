import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { alleKacheln, kachelnFuer, kachelQuery, kachelnFuellen } from '../lib/nl-speicher.js';
import { clearMemoryCache } from '../lib/cache.js';
import { nlStationsAlong } from '../lib/nl-stations.js';

beforeEach(clearMemoryCache);

const kv = () => {
  const m = new Map();
  return {
    m,
    async get(k) { return m.has(k) ? JSON.parse(m.get(k).v) : null; },
    async put(k, v, o) { m.set(k, { v, metadata: o?.metadata }); },
    async list({ prefix }) { return { keys: [...m].filter(([k]) => k.startsWith(prefix)).map(([name, x]) => ({ name, metadata: x.metadata })), list_complete: true }; },
  };
};
const gebiet = { type: 'area', id: 1 };
const tango = { type: 'node', id: 5, lat: 51.37, lon: 6.19, tags: { amenity: 'fuel', brand: 'Tango', website: 'x' } };
const fern = { type: 'node', id: 6, lat: 51.45, lon: 6.05, tags: { amenity: 'fuel', brand: 'Shell' } };
const antwort = (...elements) => async () => Response.json({ elements });
const kaputt = async () => { throw new Error('weg'); };
const route = Array.from({ length: 21 }, (_, i) => [7.2 - i * 0.05, 51.48 - i * 0.0055]);
const opt = { nlAverage: 2, fuel: 'diesel' };

test('NL-Kacheln: Route Bochum–Venlo braucht wenige, Venlo kommt im Zeitplan zuerst', () => {
  assert.ok(kachelnFuer(route).length <= 6);
  assert.deepEqual(kachelnFuer([[13.4, 52.5]]), []);
  assert.ok(alleKacheln().length < 130);
  assert.ok(kachelnFuer([[6.17, 51.37]]).includes(alleKacheln()[0]));
  const alle = new Set(alleKacheln());
  assert.ok(kachelnFuer(route.filter(([lon]) => lon < 7)).every((k) => alle.has(k)));
  assert.match(kachelQuery(['12:205']), /\(51\.25,6,51\.5,6\.5\)\(area\.nl\)/);
});

test('NL-Tankstellen: einmal geladen, danach auch bei Overpass-Ausfall da, nur nahe der Route', async () => {
  const store = kv();
  assert.deepEqual(await nlStationsAlong(route, { ...opt, store, fetchImpl: kaputt }), []);
  clearMemoryCache();
  assert.deepEqual(await nlStationsAlong(route, { ...opt, store, fetchImpl: antwort(tango) }), [], 'ohne Landesgrenze unbrauchbar');
  clearMemoryCache();
  assert.equal(store.m.size, 0);
  const erst = await nlStationsAlong(route, { ...opt, store, fetchImpl: antwort(gebiet, tango, fern) });
  assert.deepEqual(erst.map((s) => s.id), ['osm-node-5']);
  assert.deepEqual(await nlStationsAlong(route, { ...opt, store, fetchImpl: kaputt }), erst);
  assert.ok(![...store.m.values()].some((x) => x.v.includes('website')));
  clearMemoryCache();
  // Eine Kachel fehlt und Overpass fällt aus: die übrigen Tankstellen bleiben sichtbar.
  store.m.delete([...store.m].find(([, x]) => x.v === '[]')[0]);
  assert.deepEqual(await nlStationsAlong(route, { ...opt, store, fetchImpl: kaputt }), erst);
});

test('Zeitplan füllt nach und nach alle Kacheln und erneuert sie nach 30 Tagen', async () => {
  const store = kv();
  let now = 1.8e12;
  let laeufe = 0;
  assert.match((await kachelnFuellen(store, { fetchImpl: kaputt, now })).fehler, /weg/);
  while ((await kachelnFuellen(store, { fetchImpl: antwort(gebiet, tango), now })).offen) { now += 9e5; laeufe++; }
  assert.equal(store.m.size, alleKacheln().length);
  assert.ok(laeufe < 40);
  assert.deepEqual(await kachelnFuellen(store, { fetchImpl: kaputt, now }), { offen: 0 });
  now += 31 * 864e5;
  assert.match((await kachelnFuellen(store, { fetchImpl: kaputt, now })).fehler, /weg/);
  assert.equal(store.m.size, alleKacheln().length, 'alte Standorte bleiben bei Ausfall erhalten');
});

test('NL-Tankstellen: langsames Overpass hält die Suche nicht auf und lädt im Hintergrund weiter', async () => {
  const store = kv();
  let fertig;
  let anfragen = 0;
  const langsam = () => { anfragen++; return new Promise((r) => { fertig = () => r(Response.json({ elements: [gebiet, tango] })); }); };
  let hintergrund;
  const o = { ...opt, store, fetchImpl: langsam, warteMs: 20, imHintergrund: (p) => { hintergrund = p; } };
  assert.deepEqual(await nlStationsAlong(route, o), []);
  assert.deepEqual(await nlStationsAlong(route, o), []);
  assert.equal(anfragen, 1, 'gleichzeitige Suchen fragen nicht doppelt');
  fertig();
  await hintergrund;
  assert.deepEqual((await nlStationsAlong(route, o)).map((s) => s.id), ['osm-node-5']);
});
