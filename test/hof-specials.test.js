import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pruefeSpecials, aktuelleSpecials, nichtAbgelaufen, specialZeile, heute } from '../public/hof-specials.js';
import { besonderheit, hoefeMitSpecials, specialVoraus, tippAngebot } from '../public/hof-core.js';
import { parseHof, oeffentlich, gleicheDaten } from '../lib/hoefe.js';

// live-hof.js hängt über hoflaeden.js an window; für den Test reicht ein Platzhalter.
globalThis.window ??= { addEventListener() {} };
const { specialHtml } = await import('../public/live-hof.js');

const NOW = new Date('2026-12-21T12:00:00Z');
const gans = { titel: 'Weihnachtsgänse', text: 'Aus Weidehaltung', preis: '14,90', einheit: 'kg', von: '2026-11-15', bis: '2026-12-24' };

test('heute rechnet in deutscher Zeit', () => {
  assert.equal(heute(new Date('2026-12-21T23:30:00Z')), '2026-12-22');
});

test('Specials werden geprüft und Preise mit Komma gelesen', () => {
  const { specials, error } = pruefeSpecials([gans], NOW);
  assert.equal(error, undefined);
  assert.equal(specials.length, 1);
  assert.equal(specials[0].preis, 14.9);
  assert.equal(specials[0].einheit, 'kg');
  assert.match(specials[0].id, /^[0-9a-z]{4,12}$/);
});

test('ungültige Specials werden abgelehnt, leere und abgelaufene still übergangen', () => {
  assert.match(pruefeSpecials([{ ...gans, titel: '' }], NOW).error, /Titel/);
  assert.match(pruefeSpecials([{ ...gans, bis: '2026-11-01' }], NOW).error, /Ende/);
  assert.match(pruefeSpecials([{ ...gans, von: '2026-01-01', bis: '2026-12-31' }], NOW).error, /höchstens/);
  assert.match(pruefeSpecials([{ ...gans, text: 'mehr auf www.example.de' }], NOW).error, /Links/);
  assert.match(pruefeSpecials([{ ...gans, preis: 'teuer' }], NOW).error, /Preis/);
  assert.match(pruefeSpecials(Array(6).fill(gans), NOW).error, /Höchstens 5/);
  assert.deepEqual(pruefeSpecials([{ titel: '', text: '', von: '', bis: '' }], NOW).specials, []);
  assert.deepEqual(pruefeSpecials([{ ...gans, von: '2026-11-01', bis: '2026-12-01' }], NOW).specials, []);
});

test('Anzeige: laufende, bald beginnende (14 Tage vorher) und abgelaufene', () => {
  const hof = { specials: [
    { id: 'a1', titel: 'Gänse', von: '2026-11-15', bis: '2026-12-24' },
    { id: 'b2', titel: 'Silvesterkarpfen', von: '2026-12-28', bis: '2026-12-31' },
    { id: 'c3', titel: 'Osterlamm', von: '2027-03-20', bis: '2027-04-10' },
    { id: 'd4', titel: 'Kürbis', von: '2026-09-01', bis: '2026-10-31' },
  ] };
  const a = aktuelleSpecials(hof, NOW);
  assert.deepEqual(a.map((s) => s.titel), ['Gänse', 'Silvesterkarpfen']);
  assert.equal(a[0].laeuft, true);
  assert.equal(a[1].laeuft, false);
  assert.equal(specialZeile(a[1], NOW), 'Silvesterkarpfen · ab 28.12. bis 31.12.');
  assert.equal(nichtAbgelaufen(hof.specials, NOW).length, 3);
  assert.equal(specialZeile({ titel: 'Gänse', preis: 14.9, einheit: 'kg', von: '2026-11-15', bis: '2026-12-21' }, NOW), 'Gänse · 14,90\u00a0€ / kg · nur noch heute');
});

const formular = {
  name: 'Hof Sonnenschein', art: 'hofladen', ort: 'Bochum', lat: 51.48, lng: 7.22, produkte: ['eier'],
  email: 'hof@example.org', zustimmung: true,
};

test('Hof-Formular nimmt Specials an und hält sie aus den geprüften Daten heraus', () => {
  const { value, error } = parseHof({ ...formular, specials: [gans] });
  assert.equal(error, undefined);
  assert.equal(value.specials.length, 1);
  assert.equal(value.daten.specials, undefined);
  assert.match(parseHof({ ...formular, specials: [{ ...gans, titel: 'x' }] }).error, /Titel/);
  // Nur Specials geändert → Daten gleich → keine neue Prüfung nötig.
  assert.ok(gleicheDaten(value.daten, parseHof(formular).value.daten));
});

test('öffentlicher Eintrag enthält nur nicht abgelaufene Specials', () => {
  const pub = oeffentlich({ id: 'abc123', daten: { name: 'Hof' }, specials: [{ id: 'x', titel: 'Alt', von: '2020-01-01', bis: '2020-01-02' }, { id: 'y', titel: 'Gänse', von: '2026-11-15', bis: '2099-12-24' }] });
  assert.deepEqual(pub.specials.map((s) => s.titel), ['Gänse']);
});

const spHof = (extra = {}) => ({
  id: 'hof-1', name: 'Gänsehof', eingetragen: true, produkte: [], routeKm: 12, detourKm: 2, detourMin: 4, oeffnungszeiten: null,
  specials: [{ id: 'a1', titel: 'Weihnachtsgänse', preis: 14.9, einheit: 'kg', von: '2026-11-15', bis: '2026-12-24' }], ...extra,
});

test('laufendes Special macht den Hof zum Tipp und steht im Angebot vorne', () => {
  const b = besonderheit(spHof(), NOW);
  assert.ok(b.punkte >= 6);
  assert.equal(b.gruende[0], '🎁 Weihnachtsgänse');
  assert.match(tippAngebot(spHof(), (id) => id, { now: NOW })[0], /^🎁 Weihnachtsgänse · 14,90\s€ \/ kg · bis 24\.12\.$/);
});

test('Höfe mit Specials: laufende zuerst', () => {
  const bald = spHof({ id: 'hof-2', detourKm: 0.5, specials: [{ id: 'b', titel: 'Karpfen', von: '2026-12-28', bis: '2026-12-31' }] });
  const ohne = spHof({ id: 'hof-3', specials: [] });
  assert.deepEqual(hoefeMitSpecials([bald, ohne, spHof()], { now: NOW }).map((x) => x.hof.id), ['hof-1', 'hof-2']);
});

test('Live-Fahrt: Special voraus, nicht bei geschlossenem Hof oder großem Umweg', () => {
  const t = specialVoraus([spHof()], 5, { now: NOW });
  assert.equal(t.hof.id, 'hof-1');
  assert.equal(t.special.titel, 'Weihnachtsgänse');
  assert.equal(specialVoraus([spHof()], 11.8, { now: NOW }), null); // schon zu nah/vorbei
  assert.equal(specialVoraus([spHof({ detourMin: 25 })], 5, { now: NOW }), null);
  assert.equal(specialVoraus([spHof({ oeffnungszeiten: 'Mo-Su off' })], 5, { now: NOW }), null);
  assert.equal(specialVoraus([spHof()], 5, { now: NOW, gezeigt: new Set(['hof-1']) }), null);
  const html = specialHtml(t, 6.6);
  assert.match(html, /Special in 7 km/);
  assert.match(html, /Weihnachtsgänse · 14,90\s€ \/ kg/);
  assert.match(html, /data-hof="ja"/);
});
