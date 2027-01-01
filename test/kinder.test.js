import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALTER, kinderInfo, kinderZiele, kostenlos, packliste, passtAlter, preisText } from '../public/kinder-core.js';
import { ueberraschung } from '../public/ueberraschung-core.js';
import { planeTag } from '../public/genuss-core.js';
import { istZiel, kinderZiel, parseZiele } from '../lib/ausflug.js';
import { placeKind } from '../lib/england.js';
import { planDay } from '../public/england/core.js';

const START = [7.22, 51.48];
const NOW = new Date(2027, 0, 5, 9);
const SA = '2027-01-09';
const was = (t) => kinderZiel({ name: 'X', ...t })?.was ?? null;
const z = (id, art, w, n, mehr = {}) => ({ id, name: id, art, was: w, bekannt: 0, lat: 51.48 + Math.sin(n) * 0.07, lng: 7.22 + Math.cos(n) * 0.1, oeffnungszeiten: 'Mo-Su 09:00-18:00', ...mehr });

test('Kartendaten: besondere Orte für Kinder ja, Spielplatz um die Ecke nein', () => {
  for (const name of ['Spielplatz', 'Spielplatz Ritterstraße', 'Spielplatz Drachenweg']) assert.equal(was({ name, leisure: 'playground' }), null, name);
  assert.equal(was({ name: 'Abenteuerspielplatz Hasenkamp', leisure: 'playground' }), 'Abenteuerspielplatz');
  assert.equal(was({ name: 'Piratenspielplatz', leisure: 'playground' }), 'Besonderer Spielplatz');
  assert.equal(was({ name: 'Tobeland', leisure: 'playground', indoor: 'yes' }), 'Indoorspielplatz');
  assert.equal(was({ name: 'Südbad', leisure: 'sports_centre', sport: 'swimming' }), 'Schwimmbad');
  assert.equal(was({ name: 'Freizeitbad Heveney', leisure: 'water_park' }), 'Erlebnisbad');
  assert.equal(was({ name: 'Freibad Werne', leisure: 'sports_centre', sport: 'swimming' }), 'Freibad');
  assert.equal(was({ name: 'Schwimmverein Hallenbad e.V.', leisure: 'sports_centre', sport: 'swimming' }), null);
  assert.equal(was({ name: 'Parkplatz Barfußpfad', amenity: 'parking' }), null);
  assert.equal(was({ name: 'Barfußpfad', highway: 'bus_stop' }), null);
  assert.equal(istZiel({ name: 'Kette', leisure: 'water_park', brand: 'K' }), false);
});

test('Auswahl: Alter, Wetter, kostenlos und Jahreszeit', () => {
  const alle = [z('wald', 'action', 'Kletterwald', 1), z('halle', 'kinder', 'Indoorspielplatz', 2), z('platz', 'kinder', 'Besonderer Spielplatz', 3), z('frei', 'kinder', 'Freibad', 4),
    z('esc', 'action', 'Escape Room', 5), { ...z('mus', 'museum', null, 6), kind: true }, z('kunst', 'museum', null, 7), z('gehege', 'tiere', 'Wildpark', 8, { eintritt: false })];
  const ids = (o) => kinderZiele(alle, { datum: SA, ...o }).map((x) => x.id);
  assert.deepEqual(ids({ alter: ['klein'] }), ['halle', 'platz', 'gehege']);
  assert.deepEqual(ids({ alter: ['klein', 'gross'] }), ['gehege']);
  assert.deepEqual(ids({ alter: ['grund'], wetter: 'drinnen' }), ['halle', 'mus']);
  assert.deepEqual(ids({ gratis: true }), ['platz', 'gehege']);
  assert.ok(ids({ datum: '2027-07-10' }).includes('frei') && !ids({}).includes('frei'));
  assert.ok(!ids({}).includes('kunst'));
  assert.equal(passtAlter({ art: 'kinder', was: 'Indoorspielplatz', ab: 3 }, ['klein']), false, 'Mindestalter aus der Karte gilt');
  assert.equal(passtAlter(alle[1], ['quatsch', '__proto__']), true);
  assert.equal(Object.keys(ALTER).length, 4);
});

test('Preis: Angabe aus der Karte sicher, sonst nur „meist“', () => {
  assert.equal(preisText(z('a', 'kinder', 'Besonderer Spielplatz', 1)), 'meist kostenlos');
  assert.equal(preisText(z('a', 'tiere', 'Wildpark', 1, { eintritt: false })), 'kostenlos');
  assert.equal(preisText(z('a', 'kinder', 'Schwimmbad', 1)), 'meist mit Eintritt');
  assert.equal(preisText(z('a', 'burg', null, 1)), '');
  assert.equal(kostenlos(z('a', 'action', 'Minigolf', 1)), null);
  const [x] = parseZiele([{ type: 'node', id: 1, lat: 51.48, lon: 7.22, tags: { name: 'Wildgehege', tourism: 'zoo', fee: 'no', toilets: 'yes', min_age: '3' } }], START, 5);
  assert.deepEqual([x.eintritt, x.wc, x.ab], [false, true, 3]);
});

test('Plan: Kinderort ist dabei, nie zwei Schwimmbäder am Tag, Zeiten zählen', () => {
  const baeder = [1, 2, 3].map((n) => z(`bad${n}`, 'kinder', 'Schwimmbad', n));
  const plan = (ziele, o = {}) => ueberraschung({ start: START, ziele: kinderZiele(ziele, { datum: SA }), datum: SA, dauer: 'tag', themen: ['familie'], now: NOW, ...o }).planen(1);
  assert.equal(plan(baeder).stopps.length, 1);
  assert.equal(plan([...baeder, z('p', 'kinder', 'Besonderer Spielplatz', 5, { oeffnungszeiten: null })]).stopps.length, 2);
  assert.equal(plan([z('zu', 'kinder', 'Schwimmbad', 1, { oeffnungszeiten: 'Mo-Fr 09:00-18:00' })]).stopps.length, 0);
  assert.equal(planeTag({ start: START, ziele: baeder, datum: SA, now: NOW }).leer, true, 'ohne Wunsch keine Kinderorte');
});

test('Kostenlose und nahe Ziele kommen zuerst', () => {
  const ziele = [z('zoo', 'tiere', 'Tierpark', 1, { bekannt: 3.5, entfernungKm: 8 }), z('gehege', 'tiere', 'Wildpark', 2, { eintritt: false, entfernungKm: 8 })];
  const b = Object.fromEntries(kinderZiele(ziele, { datum: SA }).map((x) => [x.id, x.bonus + x.bekannt]));
  assert.ok(b.gehege > b.zoo);
  const [nah, fern] = kinderZiele([z('n', 'kinder', 'Besonderer Spielplatz', 1, { entfernungKm: 2 }), z('f', 'kinder', 'Besonderer Spielplatz', 1, { entfernungKm: 30 })], { datum: SA });
  assert.ok(nah.bonus > fern.bonus);
});

test('Packliste passt zu den Zielen', () => {
  assert.ok(packliste([{ typ: 'ziel', item: z('b', 'kinder', 'Schwimmbad', 1) }])[0].includes('Badesachen'));
  assert.equal(packliste([{ typ: 'hof', item: {} }]).length, 1);
});

test('England: Orte für Kinder, Alter und „free“ nur beim Thema mit Kindern', () => {
  for (const [t, w] of [[{ leisure: 'playground', name: 'Splash Park' }, 'Water play'], [{ leisure: 'indoor_play', name: 'Jungle' }, 'Indoor play'], [{ leisure: 'sports_centre', sport: 'swimming', name: 'Harborne Pool' }, 'Swimming pool'], [{ tourism: 'aquarium', name: 'Sea' }, 'Aquarium']]) {
    assert.equal(placeKind(t).what, w);
    assert.ok(kinderInfo({ art: placeKind(t).kind, was: w }), w);
  }
  assert.equal(placeKind({ leisure: 'playground', name: 'Mill Road Play Area' }), null);
  const places = [{ id: 'n1', name: 'Jungle', kind: 'kinder', what: 'Indoor play', lat: 51.5, lng: 7.25, hours: 'Mo-Su 09:00-18:00' }, { id: 'n2', name: 'Kart', kind: 'action', what: 'Karting', lat: 51.45, lng: 7.2, hours: 'Mo-Su 09:00-18:00' }];
  const ids = (kids, themes = ['familie']) => planDay({ start: START, places, day: SA, themes, kids, now: NOW }).stopps.map((s) => s.item.id).sort();
  assert.deepEqual(ids({ ages: ['klein'] }), ['n1']);
  assert.deepEqual(ids({ free: true }), []);
  assert.deepEqual(ids({}, ['action']), ['n2']);
});

test('Eingebunden: Startseite, Offline-Speicher, Datenschutz, kein Hinweis auf den englischen Bereich', () => {
  const lies = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
  for (const f of ['kinder.js', 'kinder-core.js']) assert.ok(lies('sw.js').includes(`'/${f}'`), f);
  assert.ok(lies('datenschutz.html').includes('tankplaner-kinder'));
  assert.ok(lies('index.html').includes('id="kinder"'));
  assert.doesNotMatch(lies('kinder.js') + lies('index.html'), /\/england/);
});

test('Kinderziele: Einzelteile fallen weg, Bäder heißen richtig', async () => {
  const { kinderZiel } = await import('../lib/ausflug.js');
  const was = (t) => kinderZiel(t)?.was ?? null;
  assert.equal(was({ name: 'Station 16 (Naturerlebnispfad Erlangen)' }), null);
  assert.equal(was({ name: 'Barfußpfad Ötisheim' }), 'Barfußpfad');
  assert.equal(was({ name: 'Ungerstraße', leisure: 'playground', wikidata: 'Q1' }), null);
  assert.equal(was({ name: 'Hallenfreibad Hofstede', leisure: 'sports_centre', sport: 'swimming' }), 'Schwimmbad');
  assert.equal(was({ name: 'Hallenbad Germering', leisure: 'water_park' }), 'Schwimmbad');
  assert.equal(was({ name: 'Waldschwimmbad Rastenberg', leisure: 'water_park' }), 'Freibad');
  assert.equal(was({ name: 'Maximare', leisure: 'water_park' }), 'Erlebnisbad');
  assert.equal(was({ name: 'Sommerrodelbahn Hirschalm', railway: 'miniature' }), null);
  assert.equal(was({ name: 'Killesbergbahn', railway: 'miniature' }), 'Parkeisenbahn');
});
