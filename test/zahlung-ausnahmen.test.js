import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pruefeAusnahmen, statusMitAusnahmen, ausnahmenText } from '../public/ausnahmen.js';
import { zahlungAusOsm, zahlungVomHof, zahlungText, zahlungHtml, nurBar } from '../public/zahlung.js';
import { offenJetzt, zeitenText, statusZeile, einkaufUnterwegs } from '../public/hof-core.js';
import { ersatzHoefe } from '../public/ankunft-core.js';
import { amTagZu, hofWert } from '../public/genuss-core.js';
import { parseHof, alsElement } from '../lib/hoefe.js';
import { parseHoflaeden } from '../lib/hoflaeden.js';
import { hofSeiteHtml, einbettenHtml } from '../lib/hof-seite.js';
import { alsFormular } from '../public/hof-vorhanden.js';

const PLAN = 'Mo-Fr 09:00-18:00; Sa 08:00-13:00';
// 29.12.2026 ist ein Dienstag.
const JETZT = new Date(2026, 11, 29, 11);
const FERIEN = { von: '2026-12-28', bis: '2027-01-06', grund: 'Betriebsferien' };
const SILVESTER = { von: '2026-12-31', bis: '2026-12-31', grund: 'Silvester', zeiten: ['09:00', '12:00'] };
const HOF = { name: 'Hofladen Sonnenhof', art: 'hofladen', ort: 'Bochum', lat: 51.43, lng: 7.15, produkte: ['eier'], email: 'a@b.de', zustimmung: true, oeffnungsplan: PLAN };

test('Betriebsferien: Prüfung beim Speichern', () => {
  const p = (l) => pruefeAusnahmen(l, JETZT);
  assert.deepEqual(p([SILVESTER, FERIEN]).ausnahmen, [FERIEN, SILVESTER], 'nach Beginn sortiert');
  assert.deepEqual(p([{ von: '2026-12-01', bis: '2026-12-10', grund: 'x' }]).ausnahmen, [], 'vorbei: fällt weg');
  assert.deepEqual(p([{ von: '2027-01-02' }]).ausnahmen, [{ von: '2027-01-02', bis: '2027-01-02', grund: '' }], 'ein Tag genügt');
  assert.deepEqual(p(undefined).ausnahmen, []);
  assert.match(p([{ von: '2027-01-05', bis: '2027-01-02' }]).error, /vor dem ersten/);
  assert.match(p([{ grund: 'Ferien' }]).error, /ersten und den letzten Tag/);
  assert.ok(p([{ von: '2027-02-31', bis: '2027-03-02' }]).error, 'Datum gibt es nicht');
  assert.ok(p([{ ...SILVESTER, zeiten: ['12:00', '09:00'] }]).error);
  assert.ok(p([{ ...SILVESTER, zeiten: ['', ''] }]).error);
  assert.ok(p([{ ...FERIEN, grund: 'mehr auf www.spam.de' }]).error);
  assert.ok(p(Array.from({ length: 13 }, () => FERIEN)).error);
});

test('Betriebsferien gehen dem Wochenplan vor, die kürzere Abweichung gewinnt', () => {
  const h = { oeffnungszeiten: PLAN, ausnahmen: [FERIEN, SILVESTER] };
  assert.equal(offenJetzt(PLAN, JETZT), true);
  assert.equal(offenJetzt(h, JETZT), false);
  assert.equal(offenJetzt(h, new Date(2026, 11, 31, 10)), true, 'Silvester vormittags trotz Ferien offen');
  assert.equal(offenJetzt(h, new Date(2026, 11, 31, 13)), false);
  assert.equal(offenJetzt(h, new Date(2027, 0, 7, 10)), true, 'danach gilt der Wochenplan');
  assert.equal(offenJetzt({ oeffnungszeiten: 'nach Absprache', ausnahmen: [FERIEN] }, JETZT), false, 'auch ohne Wochenplan');
  assert.equal(offenJetzt({ oeffnungszeiten: 'nach Absprache', ausnahmen: [FERIEN] }, new Date(2027, 0, 8, 10)), null);
  assert.equal(offenJetzt({ oeffnungszeiten: '24/7', ausnahmen: [FERIEN] }, JETZT), false);
  assert.equal(amTagZu(h, '2026-12-30'), true);
});

test('Status und Text bei Betriebsferien', () => {
  assert.equal(statusMitAusnahmen(PLAN, [FERIEN], JETZT), 'Betriebsferien bis 06.01. · öffnet Do 07.01. 09:00 Uhr');
  assert.equal(statusMitAusnahmen(PLAN, [FERIEN, SILVESTER], JETZT), 'Betriebsferien bis 06.01. · öffnet Do 09:00 Uhr');
  assert.equal(statusMitAusnahmen(PLAN, [FERIEN, SILVESTER], new Date(2026, 11, 31, 10)), 'Jetzt offen · bis 12:00 Uhr');
  assert.equal(statusMitAusnahmen(PLAN, [{ ...FERIEN, von: '2026-12-29', bis: '2026-12-29', grund: '' }], JETZT), 'Heute geschlossen · öffnet morgen 09:00 Uhr');
  assert.equal(statusMitAusnahmen('', [FERIEN], JETZT), 'Betriebsferien bis 06.01.');
  assert.equal(statusMitAusnahmen('', [SILVESTER], JETZT), '');
  assert.equal(statusMitAusnahmen('24/7', [SILVESTER], JETZT), 'Jetzt offen · rund um die Uhr');
  assert.equal(statusMitAusnahmen(PLAN, [SILVESTER], JETZT), 'Jetzt offen · bis 18:00 Uhr');
  assert.equal(statusMitAusnahmen(PLAN, [], JETZT), 'Jetzt offen · bis 18:00 Uhr');
  assert.equal(statusMitAusnahmen('Fr 18:00-02:00', [{ von: '2027-01-20', bis: '2027-01-21', grund: '' }], new Date(2027, 0, 2, 1)), 'Jetzt offen · bis 02:00 Uhr');
  assert.equal(ausnahmenText({ ausnahmen: [FERIEN, SILVESTER] }, JETZT), 'Betriebsferien 28.12.–06.01. geschlossen · Silvester 31.12. 09:00–12:00 Uhr geöffnet');
  assert.equal(ausnahmenText({ ausnahmen: [{ von: '2027-07-01', bis: '2027-07-14', grund: '' }] }, JETZT), '', 'noch lange hin');
  assert.match(zeitenText({ oeffnungszeiten: PLAN, ausnahmen: [FERIEN] }, JETZT), /^Mo–Fr .* · Betriebsferien 28\.12\./);
  assert.ok(!statusZeile({ oeffnungszeiten: PLAN, ausnahmen: [{ ...FERIEN, grund: '<img>' }] }, JETZT).includes('<img>'));
});

test('Höfe in Betriebsferien werden nicht eingeplant und nicht als Ersatz vorgeschlagen', () => {
  const h = { id: 'a', name: 'A', art: 'hofladen', lat: 51.43, lng: 7.15, routeKm: 10, detourKm: 1, detourMin: 2, produkte: [{ id: 'eier', sicher: true }], oeffnungszeiten: PLAN };
  const zu = { ...h, ausnahmen: [FERIEN] };
  const liste = new Set(['eier']);
  assert.equal(einkaufUnterwegs([h], liste, { now: JETZT }).stopps.length, 1);
  assert.equal(einkaufUnterwegs([zu], liste, { now: JETZT }).stopps.length, 0);
  const opts = { point: [7.1, 51.4], weiter: [7.2, 51.5], wunsch: liste, now: JETZT };
  assert.equal(ersatzHoefe([h], opts).length, 1);
  assert.equal(ersatzHoefe([zu], opts).length, 0);
  assert.equal(hofWert(zu, '2026-12-30'), null);
});

test('Zahlungsarten aus OpenStreetMap', () => {
  const t = (tags) => zahlungText({ zahlung: zahlungAusOsm(Object.fromEntries(Object.entries(tags).map(([k, v]) => [`payment:${k}`, v]))) });
  assert.equal(zahlungAusOsm({ shop: 'farm' }), null);
  assert.equal(zahlungAusOsm({}), null);
  assert.equal(t({ cash: 'yes' }), 'Bargeld', 'über Karten ist nichts bekannt');
  assert.equal(t({ cash: 'yes', cards: 'no' }), 'Nur Bargeld, keine Kartenzahlung');
  assert.equal(t({ cash: 'yes', credit_cards: 'no', debit_cards: 'no' }), 'Nur Bargeld, keine Kartenzahlung');
  assert.equal(t({ cash: 'yes', credit_cards: 'no' }), 'Bargeld', 'Girocard kann noch gehen');
  assert.equal(t({ cash: 'yes', debit_cards: 'yes', contactless: 'yes' }), 'Bargeld, Girocard');
  assert.equal(t({ cash: 'no', cards: 'yes' }), 'Karte, kein Bargeld');
  assert.equal(t({ coins: 'yes', notes: 'no' }), 'Bargeld · keine Scheine');
  assert.equal(t({ cash: 'no' }), 'Kein Bargeld');
});

test('Zahlungsarten vom Hof: Liste ist vollständig', () => {
  const z = (zahlung, zahlungHinweis) => ({ zahlung: zahlungVomHof({ zahlung, zahlungHinweis }) });
  assert.equal(zahlungText(z(['bar'])), 'Nur Bargeld, keine Kartenzahlung');
  assert.ok(nurBar(z(['bar'])));
  assert.equal(zahlungText(z(['girocard', 'bar'], 'Karte ab 10 €')), 'Bargeld, Girocard · Karte ab 10 €');
  assert.equal(zahlungText(z(['bar', 'paypal'])), 'Bargeld, PayPal, keine Kartenzahlung');
  assert.equal(zahlungText(z(['handy'])), 'Handy, kein Bargeld');
  assert.equal(zahlungText(z([], 'Kasse des Vertrauens')), 'Kasse des Vertrauens');
  assert.equal(z().zahlung, null, 'nichts angegeben: nichts behaupten');
  assert.equal(zahlungHtml({}), '');
  assert.ok(!zahlungHtml(z(['bar'], '<b>')).includes('<b>'));
});

test('Vom Formular bis zu Suche und Hof-Seite', () => {
  const jahr = new Date().getFullYear() + 1;
  const ferien = { von: `${jahr}-07-01`, bis: `${jahr}-07-14`, grund: 'Sommerpause' };
  const { value, error } = parseHof({ ...HOF, zahlung: ['girocard', 'gold', 'bar'], zahlungHinweis: 'Karte ab 10 €', ausnahmen: [ferien] });
  assert.equal(error, undefined);
  assert.deepEqual(value.daten.zahlung, ['bar', 'girocard']);
  assert.deepEqual(value.daten.ausnahmen, [ferien]);
  assert.ok(parseHof({ ...HOF, zahlungHinweis: 'www.spam.de' }).error);
  assert.ok(!('zahlung' in parseHof(HOF).value.daten), 'ohne Angabe kein Feld');
  const h = { id: 'abcdef12', ...value.daten };
  const [x] = parseHoflaeden([alsElement(h)], [[7.1, 51.4], [7.2, 51.5]], [0, 13]);
  assert.deepEqual(x.ausnahmen, [ferien]);
  assert.equal(zahlungText(x), 'Bargeld, Girocard · Karte ab 10 €');
  for (const html of [hofSeiteHtml(h, { origin: 'https://x' }), einbettenHtml(h, { origin: 'https://x' })]) {
    assert.match(html, /Sommerpause 01\.07\.–14\.07\. geschlossen/);
    assert.match(html, /Bargeld, Girocard · Karte ab 10 €/);
  }
  assert.match(hofSeiteHtml(h, { origin: 'https://x' }), /"specialOpeningHoursSpecification"/);
  const [o] = parseHoflaeden([{ type: 'node', id: 5, lat: 51.43, lon: 7.15, tags: { shop: 'farm', name: 'Hof Alt', 'payment:cash': 'yes', 'payment:cards': 'yes' } }], [[7.1, 51.4], [7.2, 51.5]], [0, 13]);
  assert.equal(zahlungText(o), 'Bargeld, Karte');
  assert.deepEqual(alsFormular(o).zahlung, ['bar']);
});
