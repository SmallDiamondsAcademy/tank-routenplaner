import { test, afterEach } from 'node:test';
import { OVERPASS_SERVER, overpass } from '../lib/overpass.js';
import assert from 'node:assert/strict';
import { EINKAUF_NL, matchKette, naechsterGrenzort } from '../lib/einkauf-nl.js';
import { rankLaeden, overpassQuery, findLaeden } from '../lib/laeden.js';
import { haversineKm } from '../lib/geo.js';
import { onRequestGet as einkauf } from '../functions/api/einkauf.js';
import { onRequestGet as laeden } from '../functions/api/laeden.js';
import { onRequestGet as geocode } from '../functions/api/geocode.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

test('Einkaufstipps: jede Empfehlung hat eine eindeutige id und einen Hinweis', () => {
  const all = [...EINKAUF_NL.guenstiger, ...EINKAUF_NL.teurer];
  assert.equal(new Set(all.map((i) => i.id)).size, all.length);
  for (const i of all) assert.ok(i.was && i.hinweis, i.id);
  for (const q of EINKAUF_NL.quellen) assert.match(q.url, /^https:\/\//);
});

test('Ketten werden erkannt, ohne Fehltreffer wie „Plusmarkt“ oder „Jumbo“ im Wort', () => {
  assert.equal(matchKette('Lidl', 'Lidl Venlo').name, 'Lidl');
  assert.equal(matchKette(null, 'Albert Heijn XL').name, 'Albert Heijn');
  assert.equal(matchKette('PLUS', 'PLUS Jansen').name, 'PLUS');
  assert.equal(matchKette(null, 'Plusmarkt'), null);
  assert.equal(matchKette(null, 'Bakkerij de Vries'), null);
});

test('nächster Grenzort von Bochum aus ist Venlo', () => {
  const g = naechsterGrenzort([7.2162, 51.4818], haversineKm);
  assert.equal(g.name, 'Venlo');
  assert.ok(g.km > 50 && g.km < 90, String(g.km));
});

test('/api/einkauf liefert Tipps und mit Standort den Grenzort', async () => {
  const plain = await (await einkauf({ request: new Request('https://x/api/einkauf') })).json();
  assert.equal(plain.grenzort, null);
  assert.ok(plain.guenstiger.length > 0);
  const withPoint = await (await einkauf({ request: new Request('https://x/api/einkauf?lat=52.2&lon=7.0') })).json();
  assert.equal(withPoint.grenzort.name, 'Enschede');
});

test('Läden: günstige Ketten zuerst, Dubletten und Einträge ohne Namen fliegen raus', () => {
  const point = [6.17, 51.37];
  const els = [
    { type: 'node', lat: 51.371, lon: 6.171, tags: { shop: 'supermarket', name: 'Jumbo Venlo', brand: 'Jumbo' } },
    { type: 'way', center: { lat: 51.38, lon: 6.18 }, tags: { shop: 'supermarket', name: 'Lidl', brand: 'Lidl', 'addr:street': 'Straelseweg', 'addr:housenumber': '5', 'addr:city': 'Venlo', opening_hours: 'Mo-Su 08:00-21:00' } },
    { type: 'node', lat: 51.38, lon: 6.18, tags: { shop: 'supermarket', name: 'Lidl', brand: 'Lidl' } },
    { type: 'node', lat: 51.372, lon: 6.172, tags: { shop: 'supermarket' } },
    { type: 'node', lat: 51.369, lon: 6.169, tags: { shop: 'variety_store', name: 'Action', brand: 'Action' } },
    { type: 'node', lat: 51.36, lon: 6.16, tags: { shop: 'supermarket', name: 'Toko Asia' } },
  ];
  const out = rankLaeden(els, point);
  assert.deepEqual(out.map((l) => l.name), ['Lidl', 'Action', 'Jumbo Venlo', 'Toko Asia']);
  assert.equal(out[0].adresse, 'Straelseweg 5, Venlo');
  assert.equal(out[0].preisniveau, -6);
  assert.equal(out[1].art, 'Non-Food-Discounter');
});

test('Läden: Overpass wird mit Umkreis abgefragt', async () => {
  assert.match(overpassQuery([6.17, 51.37], 5000), /around:5000,51\.37,6\.17/);
  let body;
  const fake = async (url, init) => {
    assert.equal(url, OVERPASS_SERVER[0]);
    body = init.body.toString();
    return Response.json({ elements: [{ lat: 51.37, lon: 6.17, tags: { name: 'Dirk', brand: 'Dirk' } }] });
  };
  const res = await findLaeden([6.17, 51.37], { fetchImpl: fake });
  assert.equal(res[0].kette, 'Dirk');
  assert.match(decodeURIComponent(body), /shop/);
});

test('/api/laeden prüft Koordinaten und rundet für den Cache', async () => {
  assert.equal((await laeden({ request: new Request('https://x/api/laeden?lat=abc&lon=6') })).status, 400);
  assert.equal((await laeden({ request: new Request('https://x/api/laeden') })).status, 400);
  globalThis.fetch = async (url, init) => {
    assert.match(decodeURIComponent(init.body.toString()), /51\.37,6\.168/);
    return Response.json({ elements: [] });
  };
  const res = await laeden({ request: new Request('https://x/api/laeden?lat=51.37012&lon=6.16833') });
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).laeden, []);
});

test('/api/geocode mit Standort nutzt die Umkehrsuche', async () => {
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    assert.equal(u.pathname, '/photon/v1/reverse');
    assert.equal(u.searchParams.has('api_key'), false);
    assert.equal(u.searchParams.get('lat'), '51.4818');
    assert.equal(u.searchParams.get('lon'), '7.2162');
    return Response.json({ features: [{ properties: { street: 'Kortumstraße', housenumber: '1', postcode: '44787', city: 'Bochum', country: 'Deutschland', countrycode: 'DE' }, geometry: { coordinates: [7.2161, 51.4819] } }] });
  };
  const res = await geocode({ request: new Request('https://x/api/geocode?lat=51.4818&lon=7.2162'), env: { ORS_API_KEY: 'k' } });
  assert.equal(res.status, 200);
  const { results } = await res.json();
  assert.deepEqual(results[0], { label: 'Kortumstraße 1, 44787 Bochum, Deutschland', country: 'DE', coord: [7.2162, 51.4818] });
  assert.equal((await geocode({ request: new Request('https://x/api/geocode?lat=51'), env: { ORS_API_KEY: 'k' } })).status, 400);
});
