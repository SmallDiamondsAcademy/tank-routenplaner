import test from 'node:test';
import assert from 'node:assert/strict';
import { hofVoraus } from '../public/hof-core.js';
import { turnText } from '../public/live-core.js';

const mittag = new Date(2026, 11, 21, 12, 0); // Montag 12 Uhr
const hof = (id, routeKm, produkte, oeffnungszeiten = '') => ({ id, name: id, routeKm, oeffnungszeiten, produkte: produkte.map((p) => ({ id: p, sicher: true })) });

test('hofVoraus: nächster passender Hof bis 4 km voraus', () => {
  const hoefe = [hof('weit', 20, ['eier']), hof('nah', 12, ['eier']), hof('ohne', 11, ['honig'])];
  const liste = new Set(['eier']);
  assert.equal(hofVoraus(hoefe, 10, liste, { now: mittag })?.id, 'nah');
  assert.equal(hofVoraus(hoefe, 5, liste, { now: mittag }), null, 'zu weit weg');
  assert.equal(hofVoraus(hoefe, 12, liste, { now: mittag }), null, 'schon zu nah / vorbei');
});

test('hofVoraus: ohne Einkaufsliste, schon gezeigt oder geschlossen kein Hinweis', () => {
  const hoefe = [hof('a', 12, ['eier'])];
  assert.equal(hofVoraus(hoefe, 10, new Set(), { now: mittag }), null);
  assert.equal(hofVoraus(hoefe, 10, new Set(['eier']), { gezeigt: new Set(['a']), now: mittag }), null);
  const zu = [hof('zu', 12, ['eier'], 'Mo-Fr 14:00-18:00')];
  assert.equal(hofVoraus(zu, 10, new Set(['eier']), { now: mittag }), null);
  const offen = [hof('offen', 12, ['eier'], 'Mo-Sa 08:00-18:00')];
  assert.equal(hofVoraus(offen, 10, new Set(['eier']), { now: mittag })?.id, 'offen');
});

test('turnText: Zwischenziele mit Namen (Hofladen vor Tankstelle)', () => {
  assert.equal(turnText({ type: 10, leg: 0 }, 1), 'Tankstelle erreicht');
  assert.equal(turnText({ type: 10, leg: 0 }, ['Hofladen', 'Tankstelle']), 'Hofladen erreicht');
  assert.equal(turnText({ type: 10, leg: 1 }, ['Hofladen', 'Tankstelle']), 'Tankstelle erreicht');
  assert.equal(turnText({ type: 10, leg: 2 }, ['Hofladen', 'Tankstelle']), 'Ziel erreicht');
  assert.equal(turnText({ type: 10, leg: 0 }, []), 'Ziel erreicht');
});
