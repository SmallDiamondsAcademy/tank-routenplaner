import test from 'node:test';
import assert from 'node:assert/strict';
import { REGIONEN, TEILE, jetztDort, regionBei, regionenDerRoute, hoefeInRegion } from '../public/regionen.js';
import { inGb } from '../public/gb-core.js';
import { REGIONS } from '../public/ampel-regionen.js';

const dez = new Date(2026, 11, 21);
const mai = new Date(2027, 4, 10);

test('Regionen: gültige Daten', () => {
  const ids = new Set();
  for (const r of REGIONEN) {
    assert.ok(!ids.has(r.id), r.id); ids.add(r.id);
    if (r.teil === 'England') assert.ok(inGb([r.lng, r.lat]), r.id);
    else assert.ok(r.lat > 47 && r.lat < 55.5 && r.lng > 5.5 && r.lng < 15.5, r.id);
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

test('Auswahllisten decken Deutschland ab: von überall ist eine Region in der Nähe', () => {
  const orte = {
    Jever: [53.57, 7.9], Westerland: [54.91, 8.3], Flensburg: [54.78, 9.44], Heringsdorf: [53.95, 14.17], Pasewalk: [53.5, 13.99],
    Wittstock: [53.16, 12.48], Uelzen: [52.97, 10.56], Bremen: [53.08, 8.8], Hannover: [52.37, 9.73], Berlin: [52.52, 13.4],
    'Frankfurt (Oder)': [52.34, 14.55], Borken: [51.84, 6.86], Bochum: [51.48, 7.22], Magdeburg: [52.13, 11.63], Görlitz: [51.15, 14.99],
    Leipzig: [51.34, 12.37], Eisenach: [50.98, 10.32], Hersfeld: [50.87, 9.7], Monschau: [50.55, 6.24], Trier: [49.76, 6.64],
    Saarbrücken: [49.23, 7.0], Aschaffenburg: [49.97, 9.15], Coburg: [50.26, 10.96], Hof: [50.31, 11.91], Cham: [49.22, 12.66],
    Passau: [48.57, 13.43], Berchtesgaden: [47.63, 13.0], Garmisch: [47.49, 11.1], Oberstdorf: [47.41, 10.28], München: [48.14, 11.58],
    Ulm: [48.4, 9.99], Sigmaringen: [48.09, 9.22], Waldshut: [47.62, 8.21], Freiburg: [48.0, 7.85],
  };
  for (const [liste, regionen] of [['Preis-Ampel', REGIONS], ['Genussrouten', REGIONEN]]) {
    for (const [ort, [lat, lng]] of Object.entries(orte)) {
      const km = Math.min(...regionen.map((r) => Math.hypot((r.lng - lng) * 111.3 * Math.cos((lat * Math.PI) / 180), (r.lat - lat) * 110.6)));
      assert.ok(km <= 36, `${liste}: ${ort} ist ${Math.round(km)} km entfernt`);
    }
    assert.ok(regionen.some((r) => r.name.startsWith('Friesland')), liste);
  }
});
