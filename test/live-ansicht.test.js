import test from 'node:test';
import assert from 'node:assert/strict';
import { liveZoom, ankunftUhr, zielKarteZeigen } from '../public/live-core.js';

test('liveZoom: vor dem Abbiegen nah heran, sonst nach Tempo', () => {
  assert.equal(liveZoom(120, null), 12);
  assert.equal(liveZoom(70, 5), 13);
  assert.equal(liveZoom(30, 3), 15);
  assert.equal(liveZoom(40, 0.2), 17);
  assert.equal(liveZoom(60, 0.6), 16);
  assert.equal(liveZoom(110, 1.2), 14, 'Autobahnausfahrt: früh etwas näher');
  assert.equal(liveZoom(110, 0.3), 17);
});

test('ankunftUhr', () => {
  assert.equal(ankunftUhr(47, new Date(2026, 11, 21, 15, 55)), '16:42');
  assert.equal(ankunftUhr(130, new Date(2026, 11, 21, 23, 0)), '01:10');
  assert.equal(ankunftUhr(null), null);
});

test('zielKarteZeigen: schlank, außer Tankstopp nah, Ziel erreicht oder Details an', () => {
  assert.equal(zielKarteZeigen({ details: false, arrived: false, targetDistKm: 40 }), false);
  assert.equal(zielKarteZeigen({ details: false, arrived: false, targetDistKm: null }), false);
  assert.equal(zielKarteZeigen({ details: false, arrived: false, targetDistKm: 12 }), true);
  assert.equal(zielKarteZeigen({ details: false, arrived: true, targetDistKm: null }), true);
  assert.equal(zielKarteZeigen({ details: true, arrived: false, targetDistKm: 80 }), true);
});

import { naechsterWinkel, drehKante, punktHoehe, kartenKurs } from '../public/live-core.js';

test('Kartendrehung geht den kurzen Weg über 0°/360°', () => {
  assert.equal(naechsterWinkel(0, 90), 90);
  assert.equal(naechsterWinkel(350, 10), 370);
  assert.equal(naechsterWinkel(370, 350), 350);
  assert.equal(naechsterWinkel(10, 350), -10);
  assert.equal(naechsterWinkel(720, 0), 720);
  assert.equal(naechsterWinkel(45, null), 45);
});

test('gedrehte Karte reicht vom Auto aus in jede Bildschirmecke, egal wie hoch es steht', () => {
  for (const [b, h] of [[390, 844], [844, 390], [1280, 800]]) {
    for (const y of [h * 0.3, h / 2, h * 0.7]) {
      const ecken = [[0, 0], [b, 0], [0, h], [b, h]].map(([x, yy]) => Math.hypot(x - b / 2, yy - y));
      assert.ok(drehKante(b, h, y) / 2 >= Math.max(...ecken));
    }
  }
});

test('Auto steht mitten in der freien Fläche und weicht nur eingeblendeten Karten aus', () => {
  assert.equal(punktHoehe(100, 700), 400);
  assert.equal(punktHoehe(100, 700, 250), 400);
  assert.equal(punktHoehe(100, 700, 450), 486);
  assert.equal(punktHoehe(100, 700, 900), 660);
});

test('Kurs: Straße, außer das GPS weicht stark ab', () => {
  assert.equal(kartenKurs(85, 90), 90);
  assert.equal(kartenKurs(350, 10), 10);
  assert.equal(kartenKurs(270, 90), 270);
  assert.equal(kartenKurs(null, 90), 90);
  assert.equal(kartenKurs(80, null), 80);
});
