import test from 'node:test';
import assert from 'node:assert/strict';
import { liveZoom, ankunftUhr, zielKarteZeigen } from '../public/live-core.js';

test('liveZoom: vor dem Abbiegen nah heran, sonst nach Tempo', () => {
  assert.equal(liveZoom(120, null), 12);
  assert.equal(liveZoom(70, 5), 13);
  assert.equal(liveZoom(30, 3), 15);
  assert.equal(liveZoom(40, 0.2), 17);
  assert.equal(liveZoom(60, 0.6), 16);
  assert.equal(liveZoom(110, 1.2), 14, 'Autobahnausfahrt: früh etwas näher');
  assert.equal(liveZoom(110, 0.3), 17);
});

test('ankunftUhr', () => {
  assert.equal(ankunftUhr(47, new Date(2026, 11, 21, 15, 55)), '16:42');
  assert.equal(ankunftUhr(130, new Date(2026, 11, 21, 23, 0)), '01:10');
  assert.equal(ankunftUhr(null), null);
});

test('zielKarteZeigen: schlank, außer Tankstopp nah, Ziel erreicht oder Details an', () => {
  assert.equal(zielKarteZeigen({ details: false, arrived: false, targetDistKm: 40 }), false);
  assert.equal(zielKarteZeigen({ details: false, arrived: false, targetDistKm: null }), false);
  assert.equal(zielKarteZeigen({ details: false, arrived: false, targetDistKm: 12 }), true);
  assert.equal(zielKarteZeigen({ details: false, arrived: true, targetDistKm: null }), true);
  assert.equal(zielKarteZeigen({ details: true, arrived: false, targetDistKm: 80 }), true);
});
