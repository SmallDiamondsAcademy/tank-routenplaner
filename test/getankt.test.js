import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectRefuel, reach, estimateLiters, startReference, savedEur, buildEntry, addEntry, loadLog,
  updateEntry, removeEntry, summarize, nearestStation, LOG_KEY,
} from '../public/getankt.js';
import { startPrice } from '../lib/tankplan.js';
import { targetsFrom } from '../public/live-core.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const auto = { fuel: 'diesel', tankL: 50, consumption: 6 };

test('detectRefuel: erst ab 40 km mehr gilt es als getankt', () => {
  assert.equal(detectRefuel({ beforeKm: 120, afterKm: 150, remainingKm: 300 }), null);
  assert.equal(detectRefuel({ beforeKm: null, afterKm: 600, remainingKm: 300 }), null);
  assert.equal(detectRefuel({ beforeKm: 200, afterKm: 150, remainingKm: 300 }), null);
  const d = detectRefuel({ beforeKm: 120, afterKm: 650, remainingKm: 300 });
  assert.equal(d.gainedKm, 530);
  assert.equal(d.reaches, true);
});

test('reach: Reserve 10 %, mindestens 30 km', () => {
  assert.equal(reach(330, 300).reaches, false); // 330 − 33 = 297 km nutzbar
  assert.equal(reach(340, 300).reaches, true); // 340 − 34 = 306 km
  assert.equal(reach(100, 70).reaches, true); // Reserve mindestens 30 km
  assert.equal(reach(100, 71).reaches, false);
  assert.equal(reach(500, null).reaches, null);
});

test('estimateLiters: gewonnene km × Verbrauch, höchstens ein voller Tank', () => {
  assert.equal(estimateLiters(500, auto), 30);
  assert.equal(estimateLiters(2000, auto), 50);
});

test('Vergleichspreis: Tankstellen am Startort, sonst DE-Durchschnitt', () => {
  const stations = [
    { price: 1.7, routeKm: 2 }, { price: 1.8, routeKm: 8 }, { price: 1.6, routeKm: 50 }, { price: 1.9, routeKm: 11 },
  ];
  assert.deepEqual(startPrice(stations), { price: 1.75, count: 2, withinKm: 10 });
  assert.equal(startPrice([{ price: 1.6, routeKm: 40 }]), null);
  assert.deepEqual(startReference({ startPrice: { price: 1.75 }, stations }), { price: 1.75, label: 'Tankstellen am Startort' });
  assert.deepEqual(startReference({ stations }), { price: 1.75, label: 'Tankstellen am Startort' });
  assert.deepEqual(startReference({ stations: [], deAverage: { price: 1.69 } }), { price: 1.69, label: 'DE-Durchschnitt' });
  assert.equal(startReference({}), null);
});

test('savedEur: Preisunterschied × Liter minus Umweg', () => {
  assert.equal(savedEur({ liters: 40, price: 1.6, refPrice: 1.75, detourKm: 0, consumption: 6 }), 6);
  assert.equal(savedEur({ liters: 40, price: 1.6, refPrice: 1.75, detourKm: 10, consumption: 6 }), 5.04);
  assert.equal(savedEur({ liters: 40, price: null, refPrice: 1.75 }), null);
});

test('Tankvorgänge speichern, ändern, löschen und zusammenzählen', () => {
  const st = memory();
  const station = { name: 'Tamoil', brand: 'Tamoil', place: 'Venlo', country: 'NL', price: 1.55, detourKm: 0 };
  const e1 = addEntry(buildEntry({ beforeKm: 100, afterKm: 600, auto, station, ref: { price: 1.75, label: 'Tankstellen am Startort' }, trip: 'Bochum → Venlo', at: new Date('2026-12-20T10:00:00Z') }), st);
  assert.equal(e1.liters, 30);
  assert.equal(e1.savedEur, 6);
  assert.equal(e1.station.country, 'NL');
  const e2 = addEntry(buildEntry({ beforeKm: 50, afterKm: 550, auto, station: null, ref: null, at: new Date('2025-06-01T10:00:00Z') }), st);
  assert.equal(e2.savedEur, null);
  assert.equal(loadLog(st).length, 2);

  const changed = updateEntry(e1.id, { liters: 42.5, price: 1.5 }, st);
  assert.equal(changed.litersEstimated, false);
  assert.equal(changed.savedEur, 10.63);
  assert.equal(updateEntry(e1.id, { price: 99 }, st).price, 1.5); // unsinnige Preise ignorieren

  const sum = summarize(loadLog(st), new Date('2026-12-21T12:00:00Z'));
  assert.equal(sum.month.eur, 10.63);
  assert.equal(sum.year.count, 1);
  assert.equal(sum.total.count, 2);
  assert.equal(sum.unknown, 1);

  removeEntry(e2.id, st);
  assert.equal(loadLog(st).length, 1);
  st.setItem(LOG_KEY, 'kaputt');
  assert.deepEqual(loadLog(st), []);
});

test('nearestStation: nur Tankstellen in der Nähe', () => {
  const list = [{ id: 'a', lat: 51.4, lng: 7.2 }, { id: 'b', lat: 51.5, lng: 7.2 }];
  assert.equal(nearestStation(list, [7.201, 51.401]).id, 'a');
  assert.equal(nearestStation(list, [7.5, 51.45]), null);
});

test('Live-Fahrt: nach Tanken mit genug Reichweite kein Tankziel mehr', () => {
  const prices = { plan: { stops: [{ station: { id: 'x', routeKm: 20 }, liters: 40 }] }, stations: [], liters: 40 };
  assert.equal(targetsFrom(prices).length, 1);
  assert.deepEqual(targetsFrom({ ...prices, getankt: true }), []);
});


import { freeLiters, stationsAhead, topUpOffer } from '../public/getankt.js';

test('Nachtanken: freier Platz im Tank', () => {
  assert.equal(freeLiters(500, { tankL: 50, consumption: 6 }), 20);
  assert.equal(freeLiters(900, { tankL: 50, consumption: 6 }), 0);
  assert.equal(freeLiters(null, { tankL: 50, consumption: 6 }), 0);
});

test('Nachtanken: nur wenn deutlich günstiger und genug Platz im Tank', () => {
  const st = (id, km, price, extra = {}) => ({ id, routeKm: km, price, detourKm: 1, ...extra });
  const list = [st('a', 30, 1.75), st('b', 50, 1.74), st('c', 70, 1.62), st('d', 90, 1.76), st('e', 400, 1.40)];
  const opts = { progressKm: 10, rangeLeftKm: 300, tankL: 50, consumption: 6 };
  const o = topUpOffer(list, opts);
  assert.equal(o.station.id, 'c'); // e liegt außer Reichweite
  assert.equal(o.liters, 32);
  assert.ok(o.savingEur > 3);
  // Tank fast voll: kein Angebot
  assert.equal(topUpOffer(list, { ...opts, rangeLeftKm: 700 }), null);
  // Alle etwa gleich teuer: kein Angebot
  assert.equal(topUpOffer(list.map((x) => ({ ...x, price: 1.7 })), opts), null);
  // Abgelehnte Tankstelle überspringen
  assert.equal(topUpOffer(list, { ...opts, skip: new Set(['c']) }), null);
  // Geschätzte Preise zählen nicht
  assert.equal(topUpOffer(list.map((x) => (x.id === 'c' ? { ...x, estimated: true } : x)), opts), null);
  assert.equal(stationsAhead(list, { progressKm: 10, rangeLeftKm: 300, liters: 30, consumption: 6 })[0].id, 'c');
});
