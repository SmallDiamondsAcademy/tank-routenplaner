import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankStations, compareWithNl, dedupeById } from '../lib/cost.js';

const coords = [[7.0, 51.5], [7.1, 51.5], [7.2, 51.5]];

test('Umweg wird eingerechnet: nahe teurere Tankstelle kann gewinnen', () => {
  const stations = [
    { id: 'nah', name: 'Nah', lat: 51.5, lng: 7.1, price: 1.90 },
    // ca. 11 km neben der Route: 1 Cent billiger, aber Umweg kostet mehr
    { id: 'weit', name: 'Weit', lat: 51.6, lng: 7.1, price: 1.89 },
  ];
  const { stations: ranked } = rankStations(stations, { coords, liters: 50, consumption: 7 });
  assert.equal(ranked[0].id, 'nah');
  assert.equal(ranked[0].detourKm, 0);
  assert.ok(ranked[1].detourKm > 20);
});

test('Tankstellen ohne Preis werden ignoriert', () => {
  const { stations, referencePrice } = rankStations(
    [{ id: 'x', lat: 51.5, lng: 7.0, price: null }],
    { coords, liters: 50, consumption: 7 },
  );
  assert.equal(stations.length, 0);
  assert.equal(referencePrice, null);
});

test('NL-Vergleich: teurer in NL ergibt negatives Sparpotenzial', () => {
  const r = compareWithNl({ bestDePrice: 2.0, nlPrice: 2.15, liters: 50 });
  assert.equal(r.savingsInNl, -7.5);
  assert.equal(r.worthIt, false);
});

test('NL-Vergleich ohne Preis gibt null', () => {
  assert.equal(compareWithNl({ bestDePrice: undefined, nlPrice: 2, liters: 50 }), null);
});

test('dedupeById entfernt doppelte Tankstellen', () => {
  assert.equal(dedupeById([{ id: 'a' }, { id: 'a' }, { id: 'b' }]).length, 2);
});
