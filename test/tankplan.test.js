import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planTank, countryVerdict, markReachable, reserveKm } from '../lib/tankplan.js';
import { cumulativeKm, locateOnRoute, sliceRoute } from '../lib/route-pos.js';
import { parseNlStations, touchesNl, overpassQuery, nlStationsAlong } from '../lib/nl-stations.js';

const st = (id, routeKm, price, extra = {}) => ({ id, routeKm, price, detourKm: 0, country: 'DE', ...extra });
const opts = { liters: 50, consumption: 7 };

test('Reserve: mindestens 30 km, sonst 10 %', () => {
  assert.equal(reserveKm(100), 30);
  assert.equal(reserveKm(600), 60);
});

test('Nur erreichbare Tankstellen kommen in den Plan', () => {
  const plan = planTank([st('nah', 20, 2.0), st('weit', 200, 1.8)], { ...opts, rangeKm: 100 });
  assert.equal(plan.type === 'single' ? plan.stops[0].station.id : plan.stops[0].station.id, 'nah');
});

test('Vortanken: wenig an teurer Station, Rest an viel günstigerer weiter vorne', () => {
  // Reichweite 100 km (Reserve 30), günstige Station bei km 150 ist nicht direkt erreichbar.
  const plan = planTank([st('teuer', 20, 2.1), st('billig', 150, 1.8, { country: 'NL' })], { ...opts, rangeKm: 100 });
  assert.equal(plan.type, 'split');
  assert.equal(plan.stops[0].station.id, 'teuer');
  assert.equal(plan.stops[1].station.id, 'billig');
  // Fehlende km: 130 - 50 = 80 km bei 7 l/100 km = 5,6 l → aufgerundet 10 l
  assert.equal(plan.stops[0].liters, 10);
  assert.equal(plan.stops[1].liters, 40);
  assert.ok(plan.savingsVsBestSingle > 10);
});

test('Ohne nennenswerten Vorteil bleibt es bei einem Stopp', () => {
  const plan = planTank([st('a', 20, 2.0), st('b', 150, 1.99)], { ...opts, rangeKm: 100 });
  assert.equal(plan.type, 'single');
});

test('Ohne Restreichweite: günstigste Füllung gewinnt', () => {
  const plan = planTank([st('a', 20, 2.0), st('b', 300, 1.9)], opts);
  assert.equal(plan.stops[0].station.id, 'b');
});

test('Keine erreichbare Tankstelle ergibt null', () => {
  assert.equal(planTank([st('a', 200, 2.0)], { ...opts, rangeKm: 50 }), null);
});

test('Länderurteil: NL deutlich günstiger', () => {
  const v = countryVerdict([st('de', 10, 2.1), st('nl', 60, 1.95, { country: 'NL' })], opts);
  assert.equal(v.winner, 'NL');
  assert.equal(v.diff, 7.5);
});

test('Länderurteil: kleiner Unterschied ist „gleich“', () => {
  const v = countryVerdict([st('de', 10, 2.0), st('nl', 60, 1.99, { country: 'NL' })], opts);
  assert.equal(v.winner, 'gleich');
});

test('markReachable setzt Reserve bei Ankunft', () => {
  const [a, b] = markReachable([st('a', 40, 2), st('b', 95, 2)], 120);
  assert.equal(a.reachable, true);
  assert.equal(a.rangeLeftKm, 80);
  assert.equal(b.reachable, false);
});

test('Routenposition wird auf Straßenkilometer hochgerechnet', () => {
  const coords = [[7.0, 51.5], [7.1, 51.5], [7.2, 51.5]];
  const cum = cumulativeKm(coords, 20);
  assert.equal(Math.round(cum[2]), 20);
  const pos = locateOnRoute([7.1, 51.51], coords, cum);
  assert.equal(Math.round(pos.routeKm), 10);
  assert.ok(pos.offRouteKm > 1 && pos.offRouteKm < 1.2);
  assert.equal(sliceRoute(coords, cum, 12).length, 2);
});

test('NL-Tankstellen: Discounter günstiger, Raststätte teurer, alles geschätzt', () => {
  const elements = [
    { type: 'node', id: 1, lat: 51.37, lon: 6.17, tags: { amenity: 'fuel', brand: 'Tango', 'addr:city': 'Venlo' } },
    { type: 'node', id: 2, lat: 51.40, lon: 6.10, tags: { amenity: 'fuel', brand: 'Shell' } },
    { type: 'node', id: 3, lat: 51.45, lon: 6.05, tags: { amenity: 'fuel', brand: 'BP' } },
    { type: 'way', id: 4, center: { lat: 51.4502, lon: 6.0502 }, tags: { highway: 'services' } },
  ];
  const out = parseNlStations(elements, 2.29, 'diesel');
  assert.equal(out.length, 3);
  const by = Object.fromEntries(out.map((s) => [s.brand, s]));
  assert.equal(by.Tango.price, 2.25);
  assert.equal(by.Shell.price, 2.29);
  assert.equal(by.BP.price, 2.49);
  assert.ok(by.BP.motorway && by.Tango.unstaffed);
  assert.ok(out.every((s) => s.estimated && s.country === 'NL'));
});

test('Overpass wird nur gefragt, wenn die Route NL berührt', async () => {
  assert.equal(touchesNl([[13.4, 52.5], [11.5, 48.1]]), false);
  assert.equal(touchesNl([[7.2, 51.48], [6.17, 51.37]]), true);
  let called = false;
  const r = await nlStationsAlong([[13.4, 52.5], [11.5, 48.1]], { nlAverage: 2.2, fuel: 'diesel', fetchImpl: () => { called = true; } });
  assert.deepEqual(r, []);
  assert.equal(called, false);
  assert.match(overpassQuery([[6.17, 51.37]]), /area\["ISO3166-1"="NL"\]/);
});
