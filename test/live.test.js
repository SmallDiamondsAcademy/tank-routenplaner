import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrack, locate, targetsFrom, nextTarget, dueStage, rangeNow, rangeStatus, etaMin, pointAt,
  remainingCoords, bestAhead, bearing,
} from '../public/live-core.js';

// Gerade Strecke nach Osten auf dem 51. Breitengrad, ca. 0,7 km je 0,01 Grad.
const coords = Array.from({ length: 101 }, (_, i) => [7 + i * 0.01, 51]);
const track = buildTrack(coords, 0);

test('buildTrack: Länge und Hochrechnung auf Straßen-km', () => {
  assert.ok(Math.abs(track.totalKm - 70) < 0.5);
  const scaled = buildTrack(coords, 84);
  assert.equal(Math.round(scaled.totalKm), 84);
});

test('locate: Position auf und neben der Route', () => {
  const on = locate([7.505, 51], track);
  assert.ok(Math.abs(on.routeKm - track.totalKm * 0.505) < 0.1);
  assert.ok(on.offRouteKm < 0.01);
  const off = locate([7.2, 51.01], track, 20);
  assert.ok(off.offRouteKm > 1 && off.offRouteKm < 1.2);
});

test('locate: mit Hinweis bleibt die Suche lokal, findet aber auch weit entfernte Punkte', () => {
  const far = locate([7.95, 51], track, 0);
  assert.ok(far.routeKm > 60);
});

test('targetsFrom: Stopps aus dem Tankplan, sonst beste erreichbare', () => {
  const a = { id: 'a', routeKm: 10, price: 1.7, total: 90 };
  const b = { id: 'b', routeKm: 40, price: 1.6, total: 80 };
  const plan = { liters: 50, plan: { stops: [{ station: a, liters: 12 }, { station: b, liters: 38 }] } };
  const t = targetsFrom(plan);
  assert.deepEqual(t.map((x) => [x.id, x.liters, x.step, x.steps]), [['a', 12, 1, 2], ['b', 38, 2, 2]]);
  const noPlan = { liters: 50, plan: null, stations: [{ ...a, reachable: true }, { ...b, reachable: false }] };
  assert.deepEqual(targetsFrom(noPlan).map((x) => x.id), ['a']);
  assert.deepEqual(targetsFrom({ stations: [] }), []);
});

test('nextTarget: passierte Stopps fallen weg', () => {
  const t = [{ id: 'a', routeKm: 10 }, { id: 'b', routeKm: 40 }];
  assert.equal(nextTarget(t, 5).id, 'a');
  assert.equal(nextTarget(t, 10.5).id, 'a');
  assert.equal(nextTarget(t, 11.5).id, 'b');
  assert.equal(nextTarget(t, 5, new Set(['a'])).id, 'b');
  assert.equal(nextTarget(t, 45), null);
});

test('dueStage: Stufen 10 km, 3 km, jetzt, jeweils nur einmal', () => {
  assert.equal(dueStage(12), null);
  assert.equal(dueStage(9.5).id, 'vorschau');
  assert.equal(dueStage(2.5).id, 'bald');
  assert.equal(dueStage(0.5).id, 'jetzt');
  assert.equal(dueStage(9.5, new Set(['vorschau'])), null);
  // Start kurz vor der Tankstelle: nur die engste Stufe.
  assert.equal(dueStage(2, new Set()).id, 'bald');
});

test('rangeNow: gefahrene km vorsichtig abziehen', () => {
  assert.equal(rangeNow(null, 10), null);
  assert.equal(rangeNow(200, 30), 170);
  assert.equal(rangeNow(200, 30, 42), 158);
  assert.equal(rangeNow(20, 50), 0);
});

test('rangeStatus: knapp und kritisch', () => {
  // Reserve bei 200 km Start: 30 km.
  assert.equal(rangeStatus({ startRangeKm: 200, rangeLeftKm: 150, kmToTarget: 20 }), 'ok');
  assert.equal(rangeStatus({ startRangeKm: 200, rangeLeftKm: 45, kmToTarget: 20 }), 'knapp');
  assert.equal(rangeStatus({ startRangeKm: 200, rangeLeftKm: 28, kmToTarget: 5 }), 'kritisch');
  assert.equal(rangeStatus({ startRangeKm: 200, rangeLeftKm: 50, kmToTarget: null }), 'knapp');
  assert.equal(rangeStatus({ startRangeKm: null, rangeLeftKm: null }), null);
});

test('etaMin: mischt aktuelle und geplante Geschwindigkeit', () => {
  assert.equal(etaMin(10, 0, 60), 10);
  assert.equal(etaMin(10, 120, 80), 6);
  assert.equal(etaMin(0, 100, 80), 0);
});

test('pointAt und remainingCoords', () => {
  const { point } = pointAt(track, track.totalKm / 2);
  assert.ok(Math.abs(point[0] - 7.5) < 0.001);
  assert.deepEqual(pointAt(track, 999).point, coords[100]);
  const rest = remainingCoords(track, 50, 7);
  assert.equal(rest[0], coords[50]);
  assert.ok(rest.length >= 10 && rest.length <= 11);
});

test('bestAhead: günstigste erreichbare vor mir', () => {
  const st = [
    { id: 'hinten', routeKm: 5, detourKm: 0, total: 70 },
    { id: 'nah', routeKm: 20, detourKm: 1, total: 85 },
    { id: 'billig', routeKm: 60, detourKm: 1, total: 80 },
  ];
  assert.equal(bestAhead(st, 10).id, 'billig');
  // Mit 80 km Restreichweite (Reserve 30): nur bis km 60 von km 10 aus → 'billig' braucht 50,5 km > 50.
  assert.equal(bestAhead(st, 10, { rangeLeftKm: 80, startRangeKm: 200 }).id, 'nah');
  assert.equal(bestAhead(st, 10, { skip: new Set(['billig', 'nah']) }), null);
});

test('bearing: Osten = 90 Grad', () => {
  assert.ok(Math.abs(bearing([7, 51], [7.1, 51]) - 90) < 0.1);
});

import {
  turnText, nextStep, dueTurnCall, formatDistance, spokenDistance, turnAngle, spokenTurn,
  voiceLevelFrom, nextVoiceLevel, speaks,
} from '../public/live-core.js';

test('turnText: Du-Form mit Straße, Kreisverkehr, Tankstelle und Ziel', () => {
  assert.equal(turnText({ type: 1, name: 'Hauptstraße' }), 'Rechts abbiegen auf Hauptstraße');
  assert.equal(turnText({ type: 13, name: 'A40' }), 'Rechts halten Richtung A40');
  assert.equal(turnText({ type: 7, exit: 2, name: '' }), 'Im Kreisverkehr die 2. Ausfahrt nehmen');
  assert.equal(turnText({ type: 10, leg: 0 }, 1), 'Tankstelle erreicht');
  assert.equal(turnText({ type: 10, leg: 1 }, 1), 'Ziel erreicht');
  assert.equal(turnText({ type: 0, name: '' }), 'Links abbiegen');
  assert.equal(turnAngle(1), 90);
});

test('nextStep: überspringt Start und Geradeaus', () => {
  const steps = [{ km: 0, type: 11 }, { km: 1.2, type: 6 }, { km: 2, type: 1 }, { km: 5, type: 10 }];
  assert.equal(nextStep(steps, 0).km, 2);
  assert.equal(nextStep(steps, 2.5).type, 10);
  assert.equal(nextStep(steps, 6), null);
  assert.equal(nextStep(undefined, 0), null);
});

test('dueTurnCall: ab 500 m „demnächst“, auf der Autobahn zusätzlich 1,5 km vorher, jede nur einmal', () => {
  assert.equal(dueTurnCall(0.6, 40), null);
  assert.equal(dueTurnCall(0.5, 40).id, 'demnaechst');
  assert.equal(dueTurnCall(0.5, 120, new Set(['frueh'])).id, 'demnaechst');
  assert.equal(dueTurnCall(1.2, 120).id, 'frueh');
  assert.equal(dueTurnCall(1.2, 40), null);
  assert.equal(dueTurnCall(0.3, 40).id, 'demnaechst');
  assert.equal(dueTurnCall(0.25, 120).id, 'jetzt');
  assert.equal(dueTurnCall(0.05, 30).id, 'jetzt');
  assert.equal(dueTurnCall(0.25, 120, new Set(['frueh', 'jetzt'])), null);
  assert.equal(dueTurnCall(0.3, 40, new Set(['demnaechst'])), null);
});

test('dueTurnCall: nur „Jetzt“ bei dichten Manövern, leichten Kurven in der Stadt und „Nur Wichtiges“', () => {
  assert.equal(dueTurnCall(0.3, 40, new Set(), { gapKm: 0.3 }), null);
  assert.equal(dueTurnCall(0.05, 40, new Set(), { gapKm: 0.3 }).single, true);
  assert.equal(dueTurnCall(0.3, 40, new Set(), { type: 5 }), null);
  assert.equal(dueTurnCall(1.2, 120, new Set(), { type: 13 }).id, 'frueh');
  assert.equal(dueTurnCall(1.2, 120, new Set(), { level: 'wichtig' }), null);
  assert.equal(dueTurnCall(0.2, 120, new Set(), { level: 'wichtig' }).id, 'jetzt');
  assert.equal(dueTurnCall(0.05, 30, new Set(), { level: 'aus' }), null);
});

test('spokenTurn: früh mit Entfernung und Straße, „Jetzt“ knapp', () => {
  const st = { type: 1, name: 'Hauptstraße' };
  assert.equal(spokenTurn(st, { stageId: 'frueh', distKm: 0.4 }), 'In 400 Metern rechts abbiegen auf Hauptstraße');
  assert.equal(spokenTurn(st, { stageId: 'jetzt' }), 'Jetzt rechts abbiegen');
  assert.equal(spokenTurn({ type: 13, name: 'A40' }, { stageId: 'jetzt', single: true }), 'Jetzt rechts halten Richtung A40');
});

test('Ansagen-Umfang: speichern, umschalten, was gesprochen wird', () => {
  assert.equal(voiceLevelFrom(null), 'normal');
  assert.equal(voiceLevelFrom(null, 'aus'), 'aus');
  assert.equal(voiceLevelFrom('wichtig', 'aus'), 'wichtig');
  assert.equal(voiceLevelFrom('quatsch'), 'normal');
  assert.equal(nextVoiceLevel('normal'), 'wichtig');
  assert.equal(nextVoiceLevel('wichtig'), 'aus');
  assert.equal(nextVoiceLevel('aus'), 'normal');
  assert.equal(speaks('normal', 'tank-vorschau'), true);
  assert.equal(speaks('wichtig', 'tank-vorschau'), false);
  assert.equal(speaks('wichtig', 'tank-jetzt'), true);
  assert.equal(speaks('normal', 'stau'), true);
  assert.equal(speaks('wichtig', 'stau'), false);
  assert.equal(speaks('wichtig', 'stau-gross'), true);
  assert.equal(speaks('normal', 'neuberechnung'), false);
  assert.equal(speaks('aus', 'abbiegen'), false);
});

test('Entfernungen wie im Navi', () => {
  assert.equal(formatDistance(0.347), '350 m');
  assert.equal(formatDistance(0.04), '40 m');
  assert.equal(formatDistance(1.46), '1,5 km');
  assert.equal(spokenDistance(0.48), 'In 500 Metern');
  assert.equal(spokenDistance(2.04), 'In 2 Kilometern');
});
