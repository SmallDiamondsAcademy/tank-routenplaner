import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEITEN, sichtbareSeiten, sollAutomatischZeigen, EINFUEHRUNG_STAND, plattformVon } from '../public/einfuehrung.js';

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
  const seiten = [{ id: 'x', titel: 't', text: 't', punkte: ['a'], punkteWenn: { '#extra': 'Zusatz' } }];
  assert.deepEqual(sichtbareSeiten(() => false, seiten)[0].punkte, ['a']);
  assert.deepEqual(sichtbareSeiten((sel) => sel === '#extra', seiten)[0].punkte, ['Zusatz', 'a']);
});

test('erscheint beim ersten Besuch, nicht bei geteilten Links, nicht nach dem Ansehen', () => {
  assert.equal(sollAutomatischZeigen(null, ''), true);
  assert.equal(sollAutomatischZeigen(String(EINFUEHRUNG_STAND), ''), false);
  assert.equal(sollAutomatischZeigen(null, '?von=Bochum&nach=Venlo'), false);
  assert.equal(sollAutomatischZeigen(String(EINFUEHRUNG_STAND), '?einfuehrung'), true);
  assert.equal(sollAutomatischZeigen('0', ''), true);
});

test('jede Seite hat Titel, Text und Punkte', () => {
  for (const s of sichtbareSeiten(() => true)) {
    assert.ok(s.titel && s.text && s.punkte.length, s.id);
  }
});

test('Anleitung zum Installieren passt zum Gerät und fehlt, wenn schon als App geöffnet', () => {
  assert.equal(plattformVon('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'), 'ios');
  assert.equal(plattformVon('Mozilla/5.0 (Linux; Android 15)'), 'android');
  assert.equal(plattformVon('Mozilla/5.0 (Macintosh)', true), 'ios');
  assert.equal(plattformVon('Mozilla/5.0 (Windows NT 10.0)'), 'sonst');
  const inst = (o) => sichtbareSeiten(() => true, SEITEN, o).find((s) => s.id === 'installieren');
  assert.ok(inst({ plattform: 'ios' }).punkte.some((p) => p.includes('Zum Home-Bildschirm')));
  assert.ok(inst({ plattform: 'android' }).punkte.some((p) => p.includes('App installieren')));
  assert.equal(inst({ plattform: 'ios', alsApp: true }), undefined);
  const alarm = sichtbareSeiten(() => true, SEITEN, { alsApp: true }).find((s) => s.id === 'alarm');
  assert.ok(!alarm.punkte.some((p) => p.startsWith('Am iPhone nur')));
});
