import { test } from 'node:test';
import assert from 'node:assert/strict';
import { schaetzeFortschritt, spokenTurnGeschaetzt, hintergrundText, dueTurnCall } from '../public/live-core.js';

const step = { type: 1, name: 'A40', km: 20 };

test('Schätzung: Tempo × Zeit seit letztem Standort', () => {
  const km = schaetzeFortschritt({ progressKm: 10, fixAt: 0, now: 60000, speedKmh: 120 });
  assert.equal(Math.round(km * 10) / 10, 12);
});

test('Schätzung nur, wenn GPS ausbleibt, bei flüssiger Fahrt und höchstens 15 min', () => {
  assert.equal(schaetzeFortschritt({ progressKm: 10, fixAt: 0, now: 3000, speedKmh: 120 }), null);
  assert.equal(schaetzeFortschritt({ progressKm: 10, fixAt: 0, now: 60000, speedKmh: 10 }), null);
  assert.equal(schaetzeFortschritt({ progressKm: 10, fixAt: 0, now: 16 * 60000, speedKmh: 120 }), null);
  assert.equal(schaetzeFortschritt({ progressKm: 10, fixAt: null, now: 60000, speedKmh: 120 }), null);
});

test('Geschätzte Ansage sagt „etwa“ bzw. „gleich“', () => {
  assert.match(spokenTurnGeschaetzt(step, { stageId: 'frueh', distKm: 1.4 }), /^In etwa 1,5 Kilometern/);
  assert.match(spokenTurnGeschaetzt(step, { stageId: 'jetzt', distKm: 0.2 }), /^Gleich /);
});

test('Schätzung über die Strecke löst die Abbiege-Ansage rechtzeitig aus', () => {
  // Letzter Standort 3 km vor der Ausfahrt, 120 km/h: nach 50 s etwa 1,33 km davor → frühe Ansage fällig.
  const est = schaetzeFortschritt({ progressKm: 17, fixAt: 0, now: 50000, speedKmh: 120 });
  const call = dueTurnCall(step.km - est, 120, new Set());
  assert.equal(call.id, 'frueh');
});

test('Mitteilungstext im Hintergrund', () => {
  assert.match(hintergrundText(step, 3.2), /^In 3,2 km: /);
  assert.match(hintergrundText(step, 3.2, { geschaetzt: true }), /^In etwa 3,2 km: /);
  assert.equal(hintergrundText(null, 0), 'Weiter der Route folgen.');
});
