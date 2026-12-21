import test from 'node:test';
import assert from 'node:assert/strict';
import { REGIONEN, TEILE, jetztDort, regionBei, regionenDerRoute, hoefeInRegion } from '../public/regionen.js';

const dez = new Date(2026, 11, 21);
const mai = new Date(2027, 4, 10);

test('Regionen: gültige Daten', () => {
  const ids = new Set();
  for (const r of REGIONEN) {
    assert.ok(!ids.has(r.id), r.id); ids.add(r.id);
    assert.ok(r.lat > 47 && r.lat < 55.5 && r.lng > 5.5 && r.lng < 15.5, r.id);
    assert.ok(TEILE.includes(r.teil), r.id);
    assert.ok(r.km > 0 && r.dinge.length, r.id);
    for (const d of r.dinge) assert.ok(!d.monate || d.monate.every((m) => m >= 1 && m <= 12), `${r.id} ${d.text}`);
  }
});

test('jetztDort: Saison zuerst, außerhalb der Saison nichts davon', () => {
  const nr = REGIONEN.find((r) => r.id === 'niederrhein');
  assert.deepEqual(jetztDort(nr, dez).map((d) => d.text), ['Grünkohl', 'Kartoffeln']);
  assert.deepEqual(jetztDort(nr, mai).map((d) => [d.text, d.saison]), [['Spargel', true], ['Erdbeeren', true], ['Kartoffeln', false]]);
  const sch = REGIONEN.find((r) => r.id === 'schwetzingen');
  assert.equal(jetztDort(sch, dez).length, 0);
});

test('regionBei: beim Hineinfahren, nicht doppelt, nicht ohne Saisonware', () => {
  assert.equal(regionBei([6.35, 51.62], { now: dez })?.id, 'niederrhein');
  assert.equal(regionBei([6.35, 51.62], { now: dez, gezeigt: new Set(['niederrhein']) })?.id, undefined);
  assert.equal(regionBei([7.22, 51.48], { now: dez }), null, 'Bochum ist keine Spezialitätenregion');
  assert.notEqual(regionBei([8.57, 49.38], { now: dez })?.id, 'schwetzingen', 'Schwetzingen im Dezember: kein Spargel');
  assert.equal(regionBei([8.57, 49.38], { now: mai })?.id, 'schwetzingen');
});

test('regionenDerRoute: Bochum → Venlo in Fahrtrichtung', () => {
  const coords = [];
  for (let i = 0; i <= 100; i++) coords.push([7.22 - i * 0.011, 51.48 - i * 0.0006]);
  assert.deepEqual(regionenDerRoute(coords, { now: dez }).map((r) => r.id), ['niederrhein', 'limburg-nl']);
});

test('hoefeInRegion', () => {
  const r = REGIONEN.find((x) => x.id === 'niederrhein');
  assert.equal(hoefeInRegion(r, [{ lng: 6.4, lat: 51.6 }, { lng: 7.2, lat: 51.48 }]).length, 1);
});
