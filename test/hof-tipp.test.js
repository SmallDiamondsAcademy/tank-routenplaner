import test from 'node:test';
import assert from 'node:assert/strict';
import { besonderheit, besondereHoefe, besondererVoraus, tippAngebot, BESONDERS_AB } from '../public/hof-core.js';

const mittag = new Date(2026, 11, 21, 12, 0); // Montag 12 Uhr
const hof = (id, extra = {}) => ({ id, name: id, routeKm: 10, detourKm: 2, detourMin: 4, produkte: [], ...extra });
const sicher = (...ids) => ids.map((id) => ({ id, sicher: true }));

test('besonderheit: selbst eingetragen mit Preisliste und offen ist ein starker Tipp', () => {
  const h = hof('a', { eingetragen: true, sortiment: [{ produkt: 'Eier', preis: 0.4 }, { produkt: 'Käse' }, { produkt: 'Honig' }], oeffnungszeiten: 'Mo-Sa 08:00-18:00' });
  const b = besonderheit(h, mittag);
  assert.equal(b.punkte, 7);
  assert.deepEqual(b.gruende, ['vom Hof selbst gepflegt', '3 Produkte mit Preisen', 'jetzt offen']);
});

test('besondereHoefe: gewöhnliche Höfe, geschlossene und große Umwege fallen raus', () => {
  const hoefe = [
    hof('normal', { produkte: sicher('eier') }),
    hof('viel-offen', { produkte: sicher('eier', 'milch', 'kartoffeln', 'honig'), oeffnungszeiten: 'Mo-Fr 09:00-18:00' }),
    hof('zu', { eingetragen: true, sortiment: [{ produkt: 'a' }, { produkt: 'b' }, { produkt: 'c' }], oeffnungszeiten: 'Mo-Fr 14:00-18:00' }),
    hof('weit', { eingetragen: true, bio: true, detourMin: 20, produkte: sicher('eier', 'milch') }),
    hof('eigen', { eingetragen: true, mehr: 'Hofkäse, Spargel', detourKm: 3 }),
  ];
  const ids = besondereHoefe(hoefe, { now: mittag }).map((t) => t.hof.id);
  assert.deepEqual(ids, ['viel-offen', 'eigen']);
  assert.ok(besonderheit(hoefe[0], mittag).punkte < BESONDERS_AB);
});

test('besondereHoefe: höchstens drei, die stärksten zuerst', () => {
  const stark = (id, detourKm) => hof(id, { eingetragen: true, bio: true, mehr: 'x', detourKm });
  const hoefe = [stark('a', 3), stark('b', 1), stark('c', 2), stark('d', 4), hof('e', { eingetragen: true, mehr: 'x', bio: true, website: 'https://x.de', oeffnungszeiten: '24/7' })];
  assert.deepEqual(besondereHoefe(hoefe, { now: mittag }).map((t) => t.hof.id), ['e', 'b', 'c']);
});

test('besondererVoraus: nur voraus, im Fenster, nicht doppelt', () => {
  const t = (id, routeKm) => hof(id, { routeKm, eingetragen: true, bio: true, produkte: sicher('eier', 'milch') });
  const hoefe = [t('hinten', 4), t('nah', 10.2), t('voraus', 13), t('weit', 30)];
  assert.equal(besondererVoraus(hoefe, 10, { now: mittag })?.hof.id, 'voraus', 'unter 0,5 km ist zu knapp');
  assert.equal(besondererVoraus(hoefe, 10, { gezeigt: new Set(['voraus']), now: mittag }), null);
  assert.equal(besondererVoraus(hoefe, 20, { now: mittag }), null);
});

test('tippAngebot: Preisliste zuerst, dann Spezialitäten, sonst Produktgruppen', () => {
  const name = (id) => id.toUpperCase();
  assert.deepEqual(tippAngebot(hof('a', { sortiment: [{ produkt: 'Eier', preis: 0.4, einheit: 'Stück' }, { produkt: 'Wurst' }], mehr: 'Spargel' }), name).map((z) => z.replace(/\s/g, ' ')),
    ['Eier · 0,40 € / Stück', 'Wurst', 'Spargel']);
  assert.deepEqual(tippAngebot(hof('b', { produkte: [...sicher('eier', 'milch'), { id: 'honig', sicher: false }] }), name), ['EIER, MILCH']);
  assert.deepEqual(tippAngebot(hof('c'), name), []);
});
