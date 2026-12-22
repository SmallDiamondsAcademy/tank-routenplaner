import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alsFormular, osmAus } from '../public/hof-vorhanden.js';
import { parseHof, istDoppelt, zusammenfuehren } from '../lib/hoefe.js';
import { parseHoflaeden } from '../lib/hoflaeden.js';

const OSM = { type: 'node', id: 77, lat: 51.43, lon: 7.15, tags: { shop: 'farm', name: 'Hof Müller', opening_hours: 'Mo-Fr 09:00-18:00', 'addr:street': 'Feldweg', 'addr:housenumber': '3', 'addr:city': 'Bochum', phone: '0234 123456', produce: 'eggs' } };
const eigen = (x = {}) => ({ id: 'abc123', name: 'Müllers Hofladen', ort: 'Bochum', lat: 51.4345, lng: 7.15, bestaetigt: true, ...x }); // rund 500 m weiter
const osmNamen = (els) => els.filter((e) => e.type !== 'eigen').map((e) => e.tags.name);

test('Übernehmen: bekannte Angaben landen im Formular und bestehen die Prüfung', () => {
  const [h] = parseHoflaeden([OSM], [[7.15, 51.43]], [0]);
  const f = alsFormular(h);
  assert.deepEqual([f.osm, f.name, f.strasse, f.ort, f.oeffnungsplan, f.oeffnungszeiten, f.telefon, f.produkte], ['node-77', 'Hof Müller', 'Feldweg 3', 'Bochum', 'Mo-Fr 09:00-18:00', '', '0234 123456', ['eier']]);
  const { value, error } = parseHof({ ...f, email: 'a@example.de', zustimmung: true });
  assert.equal(error, undefined);
  assert.equal(value.daten.osm, 'node-77');
  assert.equal(alsFormular({ ...h, oeffnungszeiten: 'nach Vereinbarung' }).oeffnungszeiten, 'nach Vereinbarung');
  assert.equal(alsFormular({ ...h, oeffnungszeiten: '24/7' }).oeffnungsplan, '24/7');
});

test('Nur echte OSM-Nummern werden gespeichert', () => {
  assert.equal(osmAus('osm-way-5'), 'way-5');
  for (const x of ['hof-abc123', 'node-', '<b>', null, 'node-1 x']) assert.equal(osmAus(x), '');
});

test('Der alte Karteneintrag verschwindet durch Verknüpfung oder gleichen Namen, nicht nur durch Nähe', () => {
  assert.deepEqual(osmNamen(zusammenfuehren([OSM], [eigen()])), ['Hof Müller'], 'ohne Verknüpfung 500 m weiter: bleibt');
  assert.deepEqual(osmNamen(zusammenfuehren([OSM], [eigen({ osm: 'node-77' })])), []);
  assert.deepEqual(osmNamen(zusammenfuehren([OSM], [], [eigen({ osm: 'node-77' })])), [], 'auch wenn der Hof selbst außerhalb der Suche liegt');
  assert.deepEqual(osmNamen(zusammenfuehren([OSM], [eigen({ osm: 'node-77', lat: 52.5 })])), ['Hof Müller'], 'zu weit weg gilt die Verknüpfung nicht');
  assert.deepEqual(osmNamen(zusammenfuehren([OSM], [eigen({ name: 'HOF MÜLLER' })])), []);
  for (const x of [{ osm: 'node-77' }, { name: 'Hof Müller' }, { lat: 51.43 }]) {
    assert.deepEqual(osmNamen(zusammenfuehren([OSM], [eigen({ ...x, bestaetigt: false })])), ['Hof Müller'], 'unbestätigt ersetzt nichts');
  }
  const laden = { ...OSM, tags: { shop: 'farm', name: 'Hofladen' } };
  assert.deepEqual(osmNamen(zusammenfuehren([laden], [eigen({ name: 'Hofladen' })])), ['Hofladen'], 'Allerweltsname genügt nicht');
});

test('Zwei Höfe können nicht denselben Karteneintrag übernehmen', () => {
  assert.ok(istDoppelt([eigen({ osm: 'node-77' })], { name: 'Ganz anders', ort: 'Witten', osm: 'node-77' }));
  assert.ok(!istDoppelt([eigen()], { name: 'Ganz anders', ort: 'Witten' }));
});
