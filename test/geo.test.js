import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haversineKm, samplePoints, distanceToRouteKm } from '../lib/geo.js';

const BOCHUM = [7.2162, 51.4818];
const VENLO = [6.1724, 51.3704];

test('haversine Bochum–Venlo ist rund 73 km Luftlinie', () => {
  const d = haversineKm(BOCHUM, VENLO);
  assert.ok(d > 70 && d < 77, `war ${d}`);
});

test('samplePoints enthält Start und Ziel und hält das Limit ein', () => {
  const coords = Array.from({ length: 101 }, (_, i) => [7 + i * 0.02, 51.5]);
  const pts = samplePoints(coords, 15, 6);
  assert.deepEqual(pts[0], coords[0]);
  assert.deepEqual(pts.at(-1), coords.at(-1));
  assert.ok(pts.length <= 6);
});

test('samplePoints mit leerer Route', () => {
  assert.deepEqual(samplePoints([]), []);
});

test('distanceToRouteKm ist 0 für Punkte auf der Route', () => {
  assert.equal(distanceToRouteKm(BOCHUM, [VENLO, BOCHUM]), 0);
});
