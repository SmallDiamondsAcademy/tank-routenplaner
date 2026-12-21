import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { gebiet, mittelpunkte, naheRoute, preiseFuer, MAX_PUNKTE } from '../lib/tk-gebiet.js';
import { distanceToRouteKm, haversineKm } from '../lib/geo.js';
import { clearMemoryCache } from '../lib/cache.js';

beforeEach(() => { clearMemoryCache(); mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-21T12:00:00Z') }); });
afterEach(() => { mock.timers.reset(); clearMemoryCache(); });

const linie = (km) => Array.from({ length: Math.round(km) + 1 }, (_, i) => [7.2 + i / 69.5, 51.48]);

test('mittelpunkte: wenige Kreise, die Strecke bis 110 km bleibt lückenlos', () => {
  assert.equal(mittelpunkte([[7.2, 51.48], [7.25, 51.48]]).length, 1);
  assert.equal(mittelpunkte(linie(75)).length, 2);
  assert.equal(mittelpunkte(linie(600)).length, MAX_PUNKTE);
  for (const km of [5, 37, 75, 110]) {
    const punkte = mittelpunkte(linie(km));
    for (const [lng, lat] of linie(km)) {
      for (const seite of [-0.07, 0, 0.07]) { // rund 8 km neben der Route
        assert.ok(punkte.some((p) => haversineKm(p, [lng, lat + seite]) <= 25), `${km} km: ${lng}`);
      }
    }
  }
  assert.equal(mittelpunkte([[7.2, 51.48], [8.5, 51.48]]).length, 3, 'auch mit nur zwei Routenpunkten');
});

test('naheRoute: weit entfernte Tankstellen fallen weg', () => {
  const route = linie(50);
  const stations = Array.from({ length: 200 }, (_, i) => ({ id: i, lng: 7.1 + (i % 20) * 0.05, lat: 51.3 + Math.floor(i / 20) * 0.04 }));
  const nah = new Set(naheRoute(stations, route).map((s) => s.id));
  for (const s of stations) {
    const d = distanceToRouteKm([s.lng, s.lat], route);
    if (d < 8.5) assert.ok(nah.has(s.id), `${d}`);
    if (d > 9.6) assert.ok(!nah.has(s.id), `${d}`);
  }
});

test('gebiet: teilt Antworten, nimmt kurz nach einer Abfrage ältere Preise, höchstens 15 Minuten', async () => {
  let calls = 0;
  let kaputt = false;
  const fake = async () => {
    calls++;
    if (kaputt) throw new Error('weg');
    return Response.json({ ok: true, stations: [{ id: 'a', lat: 51.5, lng: 7.2, diesel: 1.7, e5: false, e10: 1.8, isOpen: true }, { id: 'b', isOpen: false, diesel: 1 }] });
  };
  const A = [7.2, 51.5];
  const B = [8.2, 51.5];
  const min = (n) => mock.timers.tick(n * 60e3);
  const erste = await gebiet(A, 'k', fake);
  assert.deepEqual(preiseFuer(erste.value, 'diesel').map((s) => [s.id, s.price]), [['a', 1.7]]);
  assert.equal(preiseFuer(erste.value, 'e5').length, 0);
  min(4);
  await gebiet(A, 'k', fake);
  assert.equal(calls, 1, 'unter 5 Minuten geteilt');
  min(3);
  await gebiet(B, 'k', fake);
  assert.equal((await gebiet(A, 'k', fake)).cachedAt, erste.cachedAt, 'gerade erst abgefragt: 7 Minuten alte Preise');
  assert.equal(calls, 2);
  min(2);
  assert.notEqual((await gebiet(A, 'k', fake)).cachedAt, erste.cachedAt);
  assert.equal(calls, 3);
  kaputt = true;
  min(10);
  assert.equal((await gebiet(A, 'k', fake)).value.length, 1, 'bei Ausfall bis 15 Minuten alt');
  min(10);
  await assert.rejects(gebiet(A, 'k', fake));
});
