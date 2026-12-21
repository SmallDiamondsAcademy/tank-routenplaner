import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEITEN, sichtbareSeiten, sollAutomatischZeigen, EINFUEHRUNG_STAND } from '../public/einfuehrung.js';

test('Seiten für fehlende Funktionen werden ausgeblendet', () => {
  const ohne = sichtbareSeiten(() => false).map((s) => s.id);
  assert.ok(!ohne.includes('verkehr'));
  assert.ok(!ohne.includes('beutezug'));
  assert.equal(ohne[0], 'willkommen');
  assert.equal(ohne.at(-1), 'los');
  const mit = sichtbareSeiten(() => true).map((s) => s.id);
  assert.deepEqual(mit, SEITEN.map((s) => s.id));
});

test('Zusatzpunkte erscheinen nur, wenn es den Bereich gibt', () => {
  const einkauf = (hat) => sichtbareSeiten(hat).find((s) => s.id === 'einkauf');
  assert.ok(!einkauf(() => false).punkte.some((p) => p.includes('an deiner Route')));
  assert.ok(einkauf((sel) => sel === '#einkauf-route').punkte[0].includes('an deiner Route'));
});

test('erscheint beim ersten Besuch, nicht bei geteilten Links, nicht nach dem Ansehen', () => {
  assert.equal(sollAutomatischZeigen(null, ''), true);
  assert.equal(sollAutomatischZeigen(String(EINFUEHRUNG_STAND), ''), false);
  assert.equal(sollAutomatischZeigen(null, '?von=Bochum&nach=Venlo'), false);
  assert.equal(sollAutomatischZeigen(String(EINFUEHRUNG_STAND), '?einfuehrung'), true);
  assert.equal(sollAutomatischZeigen('0', ''), true);
});

test('jede Seite hat Titel, Text und Punkte', () => {
  for (const s of SEITEN) {
    assert.ok(s.titel && s.text && s.punkte.length, s.id);
  }
});
