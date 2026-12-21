import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verstehe, bestaetigung, verbrauchAus } from '../public/sprache-core.js';
import { rangeForConsumption } from '../public/live-core.js';

test('Sprachbefehl Verbrauch in vielen Formen', () => {
  const l = (t) => verstehe(t);
  assert.deepEqual(l('Verbrauch 5,7'), { typ: 'verbrauch', l: 5.7 });
  assert.deepEqual(l('Verbrauch 5.7'), { typ: 'verbrauch', l: 5.7 });
  assert.deepEqual(l('Verbrauch 57'), { typ: 'verbrauch', l: 5.7 }); // Erkennung hat das Komma verschluckt
  assert.deepEqual(l('Mein Verbrauch ist fünf Komma sieben Liter'), { typ: 'verbrauch', l: 5.7 });
  assert.deepEqual(l('Verbrauch auf 5,7 setzen'), { typ: 'verbrauch', l: 5.7 });
  assert.deepEqual(l('Verbrauch 5,7 l/100 km'), { typ: 'verbrauch', l: 5.7 });
  assert.deepEqual(l('ich verbrauche 6 Liter'), { typ: 'verbrauch', l: 6 });
  assert.deepEqual(l('5,7 Liter auf 100 Kilometer'), { typ: 'verbrauch', l: 5.7 });
  assert.deepEqual(l('Spritverbrauch sieben Komma zwei'), { typ: 'verbrauch', l: 7.2 });
  assert.deepEqual(l('Verbrauch'), { typ: 'verbrauch', l: null });
  assert.deepEqual(l('Verbrauch 0,5'), { typ: 'verbrauch', l: null }); // unplausibel
  // Andere Befehle bleiben unberührt
  assert.equal(l('Reichweite 180').typ, 'reichweite');
  assert.equal(l('Getankt, Reichweite 600').typ, 'reichweite');
});

test('verbrauchAus und Bestätigung', () => {
  assert.equal(verbrauchAus('5 komma 7'), 5.7);
  assert.equal(verbrauchAus('keine zahl'), null);
  assert.equal(bestaetigung({ typ: 'verbrauch', l: 5.7 }), 'Verbrauch 5,7 Liter auf 100 Kilometer.');
  assert.match(bestaetigung({ typ: 'verbrauch', l: null }), /Verbrauch 5,7/);
});

test('Reichweite passt sich dem Verbrauch an, Sprit im Tank bleibt gleich', () => {
  assert.equal(rangeForConsumption(300, 6.5, 5.7), 342);
  assert.equal(rangeForConsumption(342, 5.7, 6.5), 300);
  assert.equal(rangeForConsumption(null, 6.5, 5.7), null);
  assert.equal(rangeForConsumption(300, 6.5, 6.5), 300);
});
