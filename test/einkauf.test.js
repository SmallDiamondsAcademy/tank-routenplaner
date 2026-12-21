import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { EINKAUF_NL, naechsterGrenzort } from '../lib/einkauf-nl.js';
import { haversineKm } from '../lib/geo.js';
import { onRequestGet as einkauf } from '../functions/api/einkauf.js';
import { onRequestGet as geocode } from '../functions/api/geocode.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

test('Einkaufstipps: jede Empfehlung hat eine eindeutige id und einen Hinweis', () => {
  const all = [...EINKAUF_NL.guenstiger, ...EINKAUF_NL.teurer];
  assert.equal(new Set(all.map((i) => i.id)).size, all.length);
  for (const i of all) assert.ok(i.was && i.hinweis, i.id);
  for (const q of EINKAUF_NL.quellen) assert.match(q.url, /^https:\/\//);
});

test('Keine Handelsketten in den Einkaufstipps (Entscheidung: Kommerz bleibt draußen)', () => {
  assert.equal(EINKAUF_NL.ketten, undefined);
  assert.doesNotMatch(JSON.stringify(EINKAUF_NL), /Albert Heijn|Jumbo|Lidl|Aldi|Norma/);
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
