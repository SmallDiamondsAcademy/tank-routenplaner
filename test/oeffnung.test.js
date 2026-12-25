import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planAus, wocheAus, planGueltig, oeffnungsStatus, statusText } from '../public/oeffnung-core.js';
import { offenJetzt, zeitenText, statusZeile, einkaufUnterwegs } from '../public/hof-core.js';
import { parseHof, zusammenfuehren } from '../lib/hoefe.js';
import { parseHoflaeden } from '../lib/hoflaeden.js';
import { hofSeiteHtml } from '../lib/hof-seite.js';

// 21.12.2026 ist ein Montag.
const am = (tag, hh, mm = 0) => new Date(2026, 11, 21 + tag, hh, mm);
const WOCHE = {
  Mo: [], Tu: [['09:00', '12:30'], ['14:00', '18:00']], We: [['09:00', '12:30'], ['14:00', '18:00']],
  Th: [['09:00', '12:30'], ['14:00', '18:00']], Fr: [['09:00', '18:00']], Sa: [['08:00', '13:00']], Su: [],
};

test('Wochenplan wird zum OSM-Format, gleiche Tage zusammengefasst', () => {
  assert.equal(planAus(WOCHE), 'Tu-Th 09:00-12:30,14:00-18:00; Fr 09:00-18:00; Sa 08:00-13:00');
  assert.equal(planAus({ Mo: [['08:00', '18:00']], Tu: [['08:00', '18:00']] }), 'Mo,Tu 08:00-18:00');
  assert.equal(planAus({}, { rund: true }), '24/7');
  assert.equal(planAus({}), '');
  assert.equal(planAus({ Mo: [['18:00', '18:00'], ['quatsch', '1']] }), '', 'ungültige Fenster fallen weg');
});

test('Wochenplan lässt sich zurücklesen und wird auf dem Server geprüft', () => {
  const plan = planAus(WOCHE);
  assert.deepEqual(wocheAus(plan).woche, WOCHE);
  assert.ok(planGueltig(plan));
  assert.ok(planGueltig(''));
  assert.ok(planGueltig('24/7'));
  assert.ok(!planGueltig('Di–Sa 9–18 Uhr'));
  assert.ok(!planGueltig('Mo 09:00-18:00 <script>'));
  assert.ok(!planGueltig('x'.repeat(300)));
});

test('offenJetzt versteht den Wochenplan (Mittagspause, Ruhetag)', () => {
  const plan = planAus(WOCHE);
  assert.equal(offenJetzt(plan, am(0, 10)), false, 'Montag Ruhetag');
  assert.equal(offenJetzt(plan, am(1, 10)), true);
  assert.equal(offenJetzt(plan, am(1, 13)), false, 'Mittagspause');
  assert.equal(offenJetzt(plan, am(12, 12, 59)), true);
  assert.equal(offenJetzt(plan, am(5, 12)), null, '26.12.: Feiertag ohne Angabe ist unsicher');
  assert.equal(offenJetzt(plan, am(5, 13)), false);
});

test('Status: „Jetzt offen · bis …“ und „Geschlossen · öffnet …“', () => {
  const plan = planAus(WOCHE);
  assert.equal(statusText(plan, am(1, 10)), 'Jetzt offen · bis 12:30 Uhr');
  assert.equal(statusText(plan, am(1, 13)), 'Geschlossen · öffnet heute 14:00 Uhr');
  assert.equal(statusText(plan, am(0, 20)), 'Geschlossen · öffnet morgen 09:00 Uhr');
  assert.equal(statusText(plan, am(5, 14)), 'Geschlossen · öffnet Di 09:00 Uhr');
  assert.equal(statusText('24/7', am(0, 3)), 'Jetzt offen · rund um die Uhr');
  assert.equal(statusText('Mo-Fr 08:00-18:00; PH off', am(0, 9)), '', 'Unbekanntes: kein Status');
  assert.equal(oeffnungsStatus('', am(0, 9)), null);
  // über Mitternacht und aneinander grenzende Fenster
  assert.equal(statusText('Fr 18:00-02:00', am(4, 23)), 'Jetzt offen · bis 02:00 Uhr');
  assert.equal(statusText('Mo 08:00-12:00,12:00-16:00', am(0, 9)), 'Jetzt offen · bis 16:00 Uhr');
});

test('zeitenText und Status-Schild für Hof-Popups', () => {
  const h = { oeffnungszeiten: 'Fr 09:00-18:00', oeffnungFrei: false, oeffnungHinweis: 'Im Winter kürzer' };
  assert.equal(zeitenText(h), 'Fr 09:00–18:00 · Im Winter kürzer');
  assert.equal(zeitenText({ oeffnungszeiten: 'Di–Sa 9–18', oeffnungFrei: true }), 'Di–Sa 9–18');
  assert.match(statusZeile(h, am(4, 10)), /class="hof-status offen">Jetzt offen · bis 18:00 Uhr/);
  assert.equal(statusZeile({ oeffnungszeiten: 'Di–Sa 9–18', oeffnungFrei: true }), '');
});

test('Selbst eingetragener Hof: Wochenplan prüfen, an der Route als Öffnungszeiten mit Hinweis', () => {
  const basis = {
    name: 'Sonnenhof', art: 'hofladen', strasse: 'Feldweg 3', plz: '44879', ort: 'Bochum', lat: 51.43, lng: 7.15,
    produkte: ['eier'], email: 'hof@example.de', zustimmung: true, oeffnungszeiten: 'Automat rund um die Uhr',
  };
  assert.match(parseHof({ ...basis, oeffnungsplan: 'Di–Sa 9–18' }).error, /Öffnungszeiten/);
  const ok = parseHof({ ...basis, oeffnungsplan: planAus(WOCHE) });
  assert.equal(ok.value.daten.oeffnungsplan, planAus(WOCHE));
  const eigen = { ...ok.value.daten, id: 'abc' };
  const [h] = parseHoflaeden(zusammenfuehren([], [eigen]), [[7.14, 51.43], [7.17, 51.43]], [0, 2]);
  assert.equal(h.oeffnungszeiten, planAus(WOCHE));
  assert.equal(h.oeffnungFrei, false);
  assert.equal(h.oeffnungHinweis, 'Automat rund um die Uhr');
  // Ohne Plan bleibt es wie bisher (Freitext).
  const alt = parseHoflaeden(zusammenfuehren([], [{ ...eigen, oeffnungsplan: '' }]), [[7.14, 51.43], [7.17, 51.43]], [0, 2])[0];
  assert.equal(alt.oeffnungFrei, true);
  assert.equal(alt.oeffnungszeiten, 'Automat rund um die Uhr');
  // Hof-Seite: lesbar, Status im Browser, openingHours für Suchmaschinen.
  const html = hofSeiteHtml({ ...eigen, status: 'aktiv' }, { origin: 'https://x' });
  assert.match(html, /Di–Do 09:00–12:30,14:00–18:00 · Fr 09:00–18:00 · Sa 08:00–13:00 · Automat rund um die Uhr/);
  assert.match(html, /data-plan="Tu-Th 09:00-12:30,14:00-18:00; Fr 09:00-18:00; Sa 08:00-13:00"/);
  assert.match(html, /"openingHours":\["Tu-Th 09:00-12:30,14:00-18:00","Fr 09:00-18:00","Sa 08:00-13:00"\]/);
});

test('Unterwegs einkaufen: nur Höfe, die bei Ankunft offen haben', () => {
  const hof = (id, routeKm, oeffnungszeiten, produkte) => ({
    id, name: id, routeKm, detourKm: 1, detourMin: 3, lat: 51, lng: 7, art: 'hofladen', eingetragen: true,
    oeffnungszeiten, produkte: produkte.map((p) => ({ id: p, sicher: true })),
  });
  const hoefe = [
    hof('frueh', 10, 'Mo 09:00-10:00', ['eier']), // Ankunft 9:50 → nach 10 min zu
    hof('spaeter', 60, 'Mo 09:00-18:00', ['eier', 'kartoffeln']),
    hof('automat', 30, null, ['honig']),
    hof('zu', 20, 'Tu 09:00-18:00', ['kaese']),
  ];
  const r = einkaufUnterwegs(hoefe, new Set(['eier', 'kartoffeln', 'honig', 'kaese']), { now: am(0, 9, 40), kmh: 60 });
  assert.deepEqual(r.stopps.map((x) => x.hof.id), ['automat', 'spaeter']);
  assert.deepEqual(r.fehlt, ['kaese']);
  assert.deepEqual(r.zu.map((h) => h.id).sort(), ['frueh', 'zu']);
  assert.equal(r.stopps[1].ankunft.getHours(), 10, '60 km bei 60 km/h → 10:40');
  assert.deepEqual(einkaufUnterwegs(hoefe, new Set()).stopps, []);
});
