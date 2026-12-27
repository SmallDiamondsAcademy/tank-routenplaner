import test from 'node:test';
import assert from 'node:assert/strict';
import { spurenAus, spurWahl, spurText, spurHilfe, abfahrtInfo, einordnen, schildFuerMich } from '../public/spur-core.js';
import { compactWays, spurTags } from '../lib/tempo.js';
import { thinGenau } from '../lib/ors.js';
import { buildTrack, turnText, spokenTurn, vorbereitungText, manoeverEndeKm, stepsAufStrecke } from '../public/live-core.js';

const text = (lanes, art, ab) => spurText(spurWahl(spurenAus(lanes), art, ab));

test('Spurwahl: passende Spuren und kurzer Text', () => {
  assert.equal(text('left|through|through;right', 1), 'Rechte Spur');
  assert.equal(text('left|left|through|right', 0), 'Die 2 linken Spuren');
  assert.equal(text('left|through|right', 'gerade'), 'Mittlere Spur');
  assert.equal(text('||slight_right', 13, true), 'Rechte Spur');
  assert.equal(text('through|through|slight_right', 12, true), 'Die 2 linken Spuren');
  assert.equal(text('||right', 'gerade'), null, 'ohne eingetragenes Geradeaus nichts behaupten');
  assert.equal(text('right|right', 1), null, 'alle Spuren passen');
});

test('Spurwahl: keine Anzeige, wenn die Pfeile nicht zum Manöver passen', () => {
  assert.equal(spurWahl(spurenAus('left|through'), 1), null);
  assert.equal(spurWahl(spurenAus('left|through'), 12), null, 'links halten an einer Kreuzung ist nicht eindeutig');
  assert.equal(spurWahl(spurenAus('through|through'), 13), null);
  assert.equal(spurenAus('left'), null);
});

test('spurTags: Richtung, Busspur, widersprüchliche Angaben', () => {
  assert.deepEqual(spurTags({ 'turn:lanes': 'none|right' }, 1), { sf: '|right' });
  assert.deepEqual(spurTags({ 'turn:lanes': 'left|right' }, 0), {}, 'Gegenverkehr ohne Richtung: unklar');
  assert.deepEqual(spurTags({ 'turn:lanes:forward': 'left|right', 'turn:lanes:backward': 'through|right' }, 0), { sf: 'left|right', sb: 'through|right' });
  assert.deepEqual(spurTags({ 'turn:lanes': 'through|right|through', 'bus:lanes': '||designated' }, 1), { sf: 'through|right|x' });
  assert.deepEqual(spurTags({ 'turn:lanes': 'through|right', 'bus:lanes': '||designated' }, 1), {});
  assert.equal(text('through|right|x', 1), 'Rechte Spur');
});

// Autobahn nach Osten, Ausfahrt nach Südosten bei 7.05.
const g = (...p) => p.map(([lon, lat]) => ({ lon, lat }));
const bahn = compactWays([
  { type: 'way', tags: { highway: 'motorway', lanes: '2' }, geometry: g([7, 51], [7.04, 51]) },
  { type: 'way', tags: { highway: 'motorway', lanes: '3', 'turn:lanes': 'through|through|slight_right' }, geometry: g([7.04, 51], [7.05, 51]) },
  { type: 'way', tags: { highway: 'motorway', lanes: '2' }, geometry: g([7.05, 51], [7.1, 51]) },
  { type: 'way', tags: { highway: 'motorway_link', oneway: 'yes', destination: 'Venlo;Straelen', 'destination:ref': 'A 40' }, geometry: g([7.05, 51], [7.06, 50.998], [7.07, 50.996]) },
]);
const wege = () => bahn;
const ab = buildTrack([[7, 51], [7.04, 51], [7.05, 51], [7.06, 50.998], [7.07, 50.996]]);
const steps = stepsAufStrecke([{ type: 11, km: 0, at: [7, 51] }, { type: 13, km: 3.4, name: '', at: [7.05, 51] }, { type: 10, km: ab.totalKm, name: '' }], ab);

test('Ausfahrt erkennen, Schild und Spur', () => {
  assert.ok(Math.abs(steps[1].km - ab.cum[2]) < 0.01, 'Manöver liegt genau auf der Strecke');
  const info = abfahrtInfo(ab, steps[1], wege, new Map());
  assert.deepEqual(info, { abfahrt: 'rechts', strasse: 'A 40', richtung: 'Venlo', ziele: ['Venlo', 'Straelen'], strassen: ['A 40'] });
  const turn = { ...steps[1], ...info };
  assert.equal(turnText(turn), 'Rechts abfahren auf A 40 Richtung Venlo');
  assert.equal(spokenTurn(turn, { stageId: 'demnaechst', spur: 'Rechte Spur', kurz: true }), 'Demnächst rechts abfahren. Rechte Spur');
  assert.equal(spokenTurn(turn, { stageId: 'jetzt' }), 'Jetzt rechts abfahren');
  const h = spurHilfe({ track: ab, progressKm: turn.km - 0.5, turn, wege, speicher: new Map() });
  assert.equal(h.text, 'Rechte Spur');
  assert.equal(h.geradeaus, false);
  assert.equal(einordnen(ab, turn, wege, new Map()), 'Rechts einordnen');
});

test('Autobahnkreuz: Schild nur nennen, wenn es für den eigenen Weg gilt', () => {
  const st = { type: 13, km: 5, name: '', abfahrt: 'rechts', strasse: 'A 3', richtung: 'Köln', ziele: ['Köln', 'Venlo'], strassen: ['A 3'] };
  assert.equal(turnText(schildFuerMich(st, { km: 5.25, richtung: 'Venlo', strasse: 'A 40' })), 'Rechts abfahren Richtung Venlo');
  assert.equal(turnText(schildFuerMich(st, { km: 5.25, richtung: 'Moers' })), 'Rechts abfahren');
  assert.equal(turnText(schildFuerMich(st, { km: 9, richtung: 'Moers' })), 'Rechts abfahren auf A 3 Richtung Köln');
});

test('An der Ausfahrt vorbei: Spuren geradeaus', () => {
  const t = buildTrack([[7, 51], [7.04, 51], [7.05, 51], [7.1, 51]]);
  const h = spurHilfe({ track: t, progressKm: t.cum[2] - 0.5, turn: { type: 10, km: t.totalKm }, wege, speicher: new Map() });
  assert.equal(h.text, 'Die 2 linken Spuren');
  assert.equal(h.geradeaus, true);
});

test('Fehlende Kacheln: nichts zeigen und später noch einmal nachsehen', () => {
  const speicher = new Map();
  const turn = steps[1];
  assert.equal(abfahrtInfo(ab, turn, () => null, speicher), undefined);
  assert.equal(spurHilfe({ track: ab, progressKm: turn.km - 0.4, turn, wege: () => null, speicher }), null);
  assert.equal(speicher.size, 0);
});

test('Pfeile einer früheren Kreuzung gelten nicht für das eigene Abbiegen', () => {
  const stadt = compactWays([
    { type: 'way', tags: { highway: 'primary', oneway: 'yes', 'turn:lanes': 'left|through' }, geometry: g([7, 51], [7.002, 51]) },
    { type: 'way', tags: { highway: 'primary', oneway: 'yes', lanes: '2' }, geometry: g([7.002, 51], [7.004, 51]) },
    { type: 'way', tags: { highway: 'residential' }, geometry: g([7.004, 51], [7.004, 51.004]) },
  ]);
  const t = buildTrack([[7, 51], [7.002, 51], [7.004, 51], [7.004, 51.004]]);
  const turn = { type: 0, km: t.cum[2] };
  const h = spurHilfe({ track: t, progressKm: 0.03, turn, wege: () => stadt, speicher: new Map() });
  assert.equal(h, null);
  assert.equal(einordnen(t, turn, () => stadt, new Map()), 'Links einordnen');
});

test('Vorbereitung nach dem Abbiegen', () => {
  assert.equal(vorbereitungText({ type: 0, name: 'Ringstraße' }, 0.4, 50), 'In 400 Metern links abbiegen auf Ringstraße');
  assert.equal(vorbereitungText({ type: 13, name: '', abfahrt: 'rechts', richtung: 'Venlo' }, 28.3, 120), 'Der Straße 28 Kilometer folgen, danach rechts abfahren Richtung Venlo');
  assert.equal(vorbereitungText({ type: 10, leg: 0 }, 0.8, 50), 'Noch 800 Meter bis zum Ziel');
  assert.equal(vorbereitungText({ type: 10, leg: 0 }, 3, 50, 1), 'Noch 3 Kilometer bis zum nächsten Stopp');
  assert.equal(vorbereitungText({ type: 0 }, 0.12, 50), null, 'gleich kommt „Jetzt“');
  assert.equal(manoeverEndeKm([{ type: 7, km: 1 }, { type: 6, km: 1.1 }], 0).toFixed(2), '1.13');
});

test('thinGenau: um Manöver genau, höchstens max + extra Punkte', () => {
  const lang = Array.from({ length: 9000 }, (_, i) => [7 + i * 0.0003, 51]);
  const out = thinGenau(lang, 1400, 600, [4000]);
  assert.ok(out.length <= 2000);
  assert.deepEqual([out[0], out.at(-1)], [lang[0], lang.at(-1)]);
  for (let i = 3980; i <= 4005; i++) assert.ok(out.includes(lang[i]));
});
