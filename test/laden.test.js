import test from 'node:test';
import assert from 'node:assert/strict';
import { ausOsm, ausRegister, ohneDoppelte, zusammenfassen } from '../lib/ladesaeulen.js';
import { fussMin, kachelnUm, ladenBei, ladenBonus, raster, saeuleText } from '../public/laden-core.js';
import { hofWert } from '../public/genuss-core.js';
import { kachel } from '../lib/orte.js';

test('Ladesäulenregister: Kopfzeile finden, Leistung je Ladepunkt, nur Säulen in Betrieb', () => {
  const csv = ['Ladesäulenregister;;', 'Betreiber;Anzeigename (Karte);Status;Anzahl Ladepunkte;Nennleistung Ladeeinrichtung [kW];Breitengrad;Längengrad;Nennleistung Stecker1',
    '"Stadtwerke; Nord";;In Betrieb;2;300;51,5;7,2;150', 'B;;In Wartung;2;44;51,5;7,2;22', 'C GmbH;C;In Betrieb;2;44;51,6;7,2;', 'D;;In Betrieb;1;22;0;0;22', ''].join('\r\n');
  assert.deepEqual(ausRegister(csv).standorte, [[51.5, 7.2, 150, 2, 'Stadtwerke; Nord'], [51.6, 7.2, 22, 2, 'C']]);
});

test('OpenStreetMap: Leistung lesen, private und Fahrrad-Säulen weglassen', () => {
  const t = { amenity: 'charging_station', 'socket:type2:output': '11 kW', 'socket:type2_combo:output': '150kW', capacity: '4', operator: 'Fastned' };
  assert.deepEqual(ausOsm(t, 51.4, 6.1), [51.4, 6.1, 150, 4, 'Fastned']);
  assert.equal(ausOsm({ ...t, 'socket:type2_combo:output': '50000' }, 51.4, 6.1)[2], 50);
  assert.equal(ausOsm({ ...t, access: 'private' }, 51.4, 6.1), null);
  assert.equal(ausOsm({ amenity: 'charging_station', bicycle: 'yes' }, 51.4, 6.1), null);
});

test('Säulen nebeneinander sind ein Standort, Doppelte aus der zweiten Quelle fallen weg', () => {
  const z = zusammenfassen([[51.5, 7.2, 22, 2, 'A'], [51.5001, 7.2, 150, 2, 'A'], [51.5, 7.2, 22, 2, 'B']]);
  assert.deepEqual(z.map((s) => s.slice(2)).sort(), [[150, 4, 'A'], [22, 2, 'B']]);
  assert.equal(ohneDoppelte(z, [[51.5003, 7.2, 0, 0, ''], [51.6, 7.2, 0, 0, '']]).length, 1);
});

test('Ladesäule zu Fuß: Schnelllader geht vor, sonst die nächste, dazu der nächste Schnelllader', () => {
  const ort = { lat: 51.5, lng: 7.2 };
  const langsam = [51.501, 7.2, 22, 2, 'A'];
  const beide = ladenBei(ort, raster([langsam, [51.504, 7.2, 150, 4, 'B']]));
  assert.equal(beide.fuss.betreiber, 'B');
  assert.equal(beide.nah, null);
  const eine = ladenBei(ort, raster([langsam, [51.53, 7.2, 300, 8, 'C']]));
  assert.equal(eine.fuss.betreiber, 'A');
  assert.equal(eine.nah.betreiber, 'C');
  assert.deepEqual(ladenBei(ort, raster([[51.6, 7.2, 300, 8, 'D']])), { fuss: null, nah: null });
  assert.equal(fussMin(700), 12);
  assert.equal(saeuleText({ kw: 0, punkte: 1, betreiber: '' }), 'Leistung nicht bekannt · 1 Ladepunkt');
});

test('Kacheln passen zu denen des Monatslaufs, auch am Rand', () => {
  assert.ok(kachelnUm([{ lat: 51.48, lng: 7.22 }]).includes(kachel(51.48, 7.22)));
  assert.deepEqual(kachelnUm([{ lat: 51.499, lng: 7.499 }]).sort(), ['7.5_51', '7.5_51.5', '7_51', '7_51.5']);
});

test('Genussroute: ein Hof mit Ladesäule in Laufweite zählt mehr', () => {
  const h = { id: 'a', name: 'Hof', art: 'hofladen', produkte: [], oeffnungszeiten: 'Mo-Su 08:00-20:00' };
  const mit = { ...h, laden: { fuss: { kw: 150 }, nah: null } };
  assert.ok(hofWert(mit, '2027-01-09').punkte > hofWert(h, '2027-01-09').punkte);
  assert.equal(ladenBonus(h), 0);
});
