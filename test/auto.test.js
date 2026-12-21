import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAuto, fillLiters, fullRangeKm, loadAuto, saveAuto, AUTO_KEY } from '../public/auto.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};

test('Alte Einstellungen (liters) werden zur Tankgröße', () => {
  const a = normalizeAuto({ fuel: 'e10', liters: '60', consumption: '7.2' });
  assert.deepEqual(a, { name: '', fuel: 'e10', tankL: 60, consumption: 7.2 });
});

test('Ungültige Werte fallen auf Standard zurück', () => {
  const a = normalizeAuto({ fuel: 'kerosin', tankL: 999, consumption: 'abc', name: '  Golf  ' });
  assert.deepEqual(a, { name: 'Golf', fuel: 'diesel', tankL: 50, consumption: 6.5 });
  assert.equal(normalizeAuto({ consumption: '5,4' }).consumption, 5.4);
});

test('Füllmenge aus Restreichweite', () => {
  // 55-l-Tank, 6 l/100 km, 150 km Rest = 9 l drin → 46 l passen rein
  assert.deepEqual(fillLiters({ tankL: 55, consumption: 6 }, 150), { liters: 46, leftL: 9, estimated: false });
});

test('Ohne Restreichweite: Tank fast leer angenommen', () => {
  const f = fillLiters({ tankL: 50, consumption: 6 }, null);
  assert.equal(f.liters, 45);
  assert.equal(f.estimated, true);
});

test('Füllmenge bleibt zwischen 5 l und Tankgröße', () => {
  assert.equal(fillLiters({ tankL: 50, consumption: 6 }, 2000).liters, 5);
  assert.equal(fillLiters({ tankL: 50, consumption: 6 }, 0).liters, 50);
});

test('Volle Reichweite', () => {
  assert.equal(fullRangeKm({ tankL: 50, consumption: 5 }), 1000);
});

test('Speichern und Laden nur lokal', () => {
  const s = memory();
  assert.equal(loadAuto(s).saved, false);
  saveAuto({ name: 'Passat', fuel: 'diesel', tankL: '66', consumption: '5.8' }, s);
  assert.deepEqual(JSON.parse(s.getItem(AUTO_KEY)), { name: 'Passat', fuel: 'diesel', tankL: 66, consumption: 5.8 });
  assert.deepEqual(loadAuto(s), { name: 'Passat', fuel: 'diesel', tankL: 66, consumption: 5.8, saved: true });
});
