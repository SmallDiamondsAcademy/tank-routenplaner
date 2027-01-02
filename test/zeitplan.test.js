import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zeitbedarf, pausenMin, wetterZuschlag, spaetesteAbfahrt, naechsteUhrzeit, lokalWert } from '../public/zeitplan-core.js';
import { verstehe, bestaetigung } from '../public/sprache-core.js';

test('Zeitbedarf: alles zusammen, Nullen fallen weg', () => {
  const b = zeitbedarf({ fahrMin: 150, distanceKm: 200, stauMin: 12, tankStopps: 1, warnungen: [{ art: 'glaette', stufe: 'gefahr', vonKm: 0, bisKm: 100 }] });
  assert.deepEqual(b.teile.map((t) => [t.name, t.min]), [['Fahrzeit', 150], ['Stau', 12], ['Langsamer wegen des Wetters', 23], ['Tankstopp', 10], ['Pausen', 15], ['Puffer', 8]]);
  assert.equal(b.gesamt, 218);
  assert.equal(b.ohnePuffer, 210);
  assert.equal(zeitbedarf({ fahrMin: 20 }).gesamt, 25);
  assert.equal(zeitbedarf({ fahrMin: 300, ladeMin: 40 }).teile.some((t) => t.name === 'Pausen'), false, 'Laden zählt als Pause');
});

test('Pausen: privat alle 2 Stunden, beruflich nach 4,5 Stunden', () => {
  assert.deepEqual([60, 124, 145, 300].map((m) => pausenMin(m)), [0, 0, 15, 30]);
  assert.equal(pausenMin(280, true), 45);
  assert.equal(wetterZuschlag([{ art: 'glaette', stufe: 'gefahr', vonKm: 0, bisKm: 100 }, { art: 'schnee', stufe: 'gefahr', vonKm: 0, bisKm: 100 }], 100, 100), 40);
});

test('Abfahrt auf 5 Minuten nach vorn, nächste Uhrzeit auch morgen', () => {
  const an = new Date(2027, 0, 3, 17, 0).getTime();
  assert.equal(spaetesteAbfahrt(an, 62), new Date(2027, 0, 3, 15, 55).getTime());
  assert.equal(naechsteUhrzeit('17:30', an), an + 30 * 60000);
  assert.equal(naechsteUhrzeit('08:00', an), new Date(2027, 0, 4, 8, 0).getTime());
  assert.equal(lokalWert(an), '2027-01-03T17:00');
});

test('Sprache: Ankunftszeit im Satz', () => {
  const v = (t) => { const { typ, ziel, start, startHier, ankunft, planen, reichweite } = verstehe(t); return JSON.parse(JSON.stringify({ typ, ziel, start, startHier, ankunft, planen, reichweite })); };
  const venlo = (ankunft, mehr = {}) => ({ typ: 'route', ziel: 'Venlo', ankunft, planen: true, ...mehr });
  assert.deepEqual(v('Ich will um 17 Uhr in Venlo sein'), venlo('17:00'));
  assert.deepEqual(v('Ich muss um 17:30 Uhr in Venlo sein.'), venlo('17:30'));
  assert.deepEqual(v('Ich muss bis acht Uhr dreißig in Venlo ankommen'), venlo('08:30'));
  assert.deepEqual(v('Nach Venlo, Ankunft 17:30'), venlo('17:30'));
  assert.deepEqual(v('Nach Venlo bis 17 Uhr'), venlo('17:00'));
  assert.deepEqual(v('Von Bochum nach Venlo, Ankunft um 9 Uhr'), venlo('09:00', { start: 'Bochum' }));
  assert.deepEqual(v('Nach Venlo, Ankunft 17 Uhr, Reichweite 180'), venlo('17:00', { reichweite: 180 }));
  assert.deepEqual(v('Ankunft 17 Uhr'), { typ: 'route', ankunft: '17:00', planen: false });
  // Abfahrt ist keine Ankunft, und Gewohntes bleibt.
  assert.equal(verstehe('Um 14 Uhr losfahren nach Venlo').ankunft, undefined);
  assert.deepEqual(v('Nach Venlo, Reichweite 180'), { typ: 'route', ziel: 'Venlo', planen: true, reichweite: 180 });
  assert.equal(verstehe('Verbrauch 5,7').typ, 'verbrauch');
  assert.equal(bestaetigung(verstehe('Ich will um 17:30 in Venlo sein')), 'Ich plane die Route nach Venlo mit Ankunft um 17 Uhr 30.');
  assert.equal(bestaetigung(verstehe('Nach Venlo bis 9 Uhr')), 'Ich plane die Route nach Venlo mit Ankunft um 9 Uhr.');
});
