import test from 'node:test';
import assert from 'node:assert/strict';
import { zeitenAus, robotsErlaubt, vorbehalten } from '../lib/zeiten-webseite.js';
import { ergaenzeZeiten } from '../lib/orte.js';
import { parseHoflaeden } from '../lib/hoflaeden.js';
import { zeitenText, offenJetzt } from '../public/hof-core.js';

const plan = (...html) => zeitenAus(html).plan;

test('Zeiten von der Webseite: übliche Schreibweisen', () => {
  assert.equal(plan('<h2>&Ouml;ffnungszeiten</h2><p>Mo. &ndash; Fr.: 9.00 &ndash; 18.00 Uhr<br>Sa: 8 - 13 Uhr</p><p>Wir freuen uns!</p>'), 'Mo-Fr 09:00-18:00; Sa 08:00-13:00');
  assert.equal(plan('<h3>Öffnungszeiten Hofladen</h3><table><tr><td>Dienstag und Donnerstag</td><td>14:00 bis 18:00 Uhr</td></tr><tr><td>Samstag</td><td>9:00 bis 12:00 Uhr</td></tr><tr><td>Sonntag</td><td>geschlossen</td></tr></table>'),
    'Tu 14:00-18:00; Th 14:00-18:00; Sa 09:00-12:00');
  assert.equal(plan('<p>Unser Hofladen ist täglich von 8 bis 19 Uhr geöffnet</p>'), 'Mo-Su 08:00-19:00');
  assert.equal(plan('<h2>Öffnungszeiten</h2><div>Montag - Freitag</div><div>9:00 - 12:30 Uhr</div><div>14:30 - 18:00 Uhr</div><div>Samstag</div><div>9:00 - 13:00 Uhr</div>'), 'Mo-Fr 09:00-12:30,14:30-18:00; Sa 09:00-13:00');
  assert.equal(plan('<h2>Öffnungszeiten</h2><p>Dienstag bis Freitag von 9 bis 12 Uhr und von 14 bis 18 Uhr</p>'), 'Tu-Fr 09:00-12:00,14:00-18:00');
  assert.equal(plan('<h2>Öffnungszeiten</h2>Mo, Mi, Fr 9-18 Uhr'), 'Mo 09:00-18:00; We 09:00-18:00; Fr 09:00-18:00');
});

test('Zusätze, die nichts ändern: Termine, Feiertage, vormittags', () => {
  const soll = 'Mo-Fr 09:00-18:00';
  for (const z of ['Mo-Fr 9-18 Uhr und nach Vereinbarung', 'Mo-Fr 9-18 Uhr</p><p>Samstag nach telefonischer Vereinbarung', 'Mo-Fr 9-18 Uhr</p><p>Sonn- und Feiertage geschlossen',
    'Mo-Fr 9-18 Uhr</p><p>An Feiertagen geschlossen', 'Mo-Fr 9-18 Uhr</p><p>sowie nach Absprache', 'Mo-Fr 9-18 Uhr</p><p>© 2026 Hof Test</p><p>Ferienwohnung']) assert.equal(plan(`<h2>Öffnungszeiten</h2><p>${z}</p>`), soll, z);
  assert.equal(plan('<h2>Öffnungszeiten</h2><p>Montag bis Freitag</p><p>vormittags</p><p>9:00 – 12:00 Uhr</p><p>nachmittags</p><p>13:00 – 17:00 Uhr</p>'), 'Mo-Fr 09:00-12:00,13:00-17:00');
  assert.equal(plan('<h2>Öffnungszeiten</h2><p>Sa, So und Feiertage 10-18 Uhr</p>'), 'Sa,Su 10:00-18:00');
});

test('Zeiten von der Webseite: im Zweifel nichts', () => {
  for (const html of [
    '<h2>Öffnungszeiten</h2><p>April bis Oktober</p><p>Mo-Fr 9-18 Uhr</p>',
    '<h2>Öffnungszeiten</h2><p>Mo-Fr 9-18 Uhr</p><p>Im Winter bis 17 Uhr</p>',
    '<h2>Öffnungszeiten</h2><p>Mo-Fr 9-18 Uhr nur nach Vereinbarung</p>',
    '<h2>Öffnungszeiten</h2><p>Nach Vereinbarung Mo-Fr 9-18 Uhr</p>',
    '<h2>Öffnungszeiten</h2><p>Mo-Fr</p><p>9-12 Uhr</p><p>irgendwann</p><p>13-17 Uhr</p>',
    '<h2>Öffnungszeiten</h2><p>Fr, Sa 18:00 - 24:00</p>',
    '<h2>Öffnungszeiten Gutsausschank</h2><p>Freitag 16-20 Uhr</p>',
    '<p>Hofladen mit Selbstbedienung täglich: 6.30 bis 21.00 Uhr</p><p>Öffnungszeiten</p><p>Donnerstag 13-19 Uhr</p>',
    '<h2>Weinfest</h2><p>Öffnungszeiten Weinstand:</p><p>Freitag 16-19 Uhr</p>',
    '<h2>Unser Hoffest</h2><p>Öffnungszeiten</p><p>Freitag 16-19 Uhr</p>',
    '<h2>Öffnungszeiten</h2><p>Aktuelle Zeiten entnehmen Sie bitte dem Kalender</p><p>Fr 9-18 Uhr</p>',
    '<h2>Öffnungszeiten Café</h2><p>Sa 14-18 Uhr</p>',
    '<h2>Öffnungszeiten</h2><p>Jeden ersten Samstag 9-12 Uhr</p>',
    '<h2>Öffnungszeiten</h2><p>Freitag ab 14 Uhr</p>',
    '<h2>Öffnungszeiten</h2><p>werktags 9-18 Uhr</p>',
    '<h2>Öffnungszeiten</h2><p>Mo-Fr 18-9 Uhr</p>',
    '<h2>Öffnungszeiten</h2><p>Vom 24.12. bis 6.1. geschlossen</p><p>Mo-Fr 9-18 Uhr</p>',
    '<p>Tel. 0234 12-34, Mo-Fr 9-18 Uhr</p>',
    '<script>var x = "Öffnungszeiten Mo-Fr 9-18 Uhr"</script>',
  ]) assert.equal(plan(html), null, html);
  assert.equal(plan('<h2>Öffnungszeiten</h2>Mo-Fr 9-18 Uhr', '<h2>Öffnungszeiten</h2>Mo-Sa 9-18 Uhr'), null, 'zwei Seiten, zwei Angaben');
});

test('Schema.org-Angaben', () => {
  const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
  const spec = (dayOfWeek, opens, closes, mehr = {}) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek, opens, closes, ...mehr });
  assert.equal(plan(ld({ openingHoursSpecification: [spec(['https://schema.org/Friday', 'Saturday'], '08:00', '13:00')] })), 'Fr,Sa 08:00-13:00');
  assert.equal(plan(ld({ openingHoursSpecification: spec('Friday', '08:00', '13:00', { validThrough: '2026-10-31' }) })), null);
});

test('robots.txt und Nutzungsvorbehalt gelten', () => {
  const r = 'User-agent: *\nDisallow: /intern\nAllow: /intern/laden\n\nUser-agent: anderer\nDisallow: /';
  assert.equal(robotsErlaubt(r, '/', 'oeffnungszeiten-leser'), true);
  assert.equal(robotsErlaubt(r, '/intern/x', 'oeffnungszeiten-leser'), false);
  assert.equal(robotsErlaubt(r, '/intern/laden', 'oeffnungszeiten-leser'), true);
  assert.equal(robotsErlaubt('User-agent: *\nDisallow: /', '/', 'oeffnungszeiten-leser'), false);
  assert.equal(vorbehalten({ kopf: { 'tdm-reservation': '1' } }), true);
  assert.equal(vorbehalten({ html: '<p>Nutzung für Text und Data Mining nach § 44b UrhG vorbehalten</p>' }), true);
  assert.equal(vorbehalten({ html: '<p>Hofladen</p>' }), false);
});

test('Karte hat Vorrang, Quelle und Datum stehen dabei', () => {
  const z = { 'node-1': { zeiten: 'Mo-Fr 09:00-18:00', stand: '2026-12-26' } };
  assert.deepEqual(ergaenzeZeiten('node-1', { opening_hours: 'Sa 08:00-12:00' }, z), { opening_hours: 'Sa 08:00-12:00' });
  const tags = ergaenzeZeiten('node-1', { shop: 'farm', name: 'Hof' }, z);
  const [h] = parseHoflaeden([{ type: 'node', id: 1, lat: 51.5, lon: 7, tags }], [[7, 51.5]], [0]);
  assert.equal(zeitenText(h), 'Mo–Fr 09:00–18:00 · laut Webseite, Stand 26.12.2026');
  assert.equal(offenJetzt(h.oeffnungszeiten, new Date(2027, 0, 13, 10)), true);
  assert.deepEqual(ergaenzeZeiten('node-1', tags, {}), { shop: 'farm', name: 'Hof' }, 'verschwindet, wenn sie dort nicht mehr stehen');
});
