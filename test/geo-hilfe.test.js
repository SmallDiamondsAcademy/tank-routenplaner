import { test } from 'node:test';
import assert from 'node:assert/strict';
import { geraet, standortFehlerText, holeStandort, holeStandortGenau } from '../public/geo-hilfe.js';

test('erkennt iPhone, iPad, Mac und Android', () => {
  assert.equal(geraet('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5), 'ios');
  assert.equal(geraet('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5), 'ios');
  assert.equal(geraet('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0), 'mac');
  assert.equal(geraet('Mozilla/5.0 (Linux; Android 14)', 5), 'android');
});

test('Fehlertexte nennen den Weg zur Einstellung', () => {
  assert.match(standortFehlerText({ code: 1 }, 'ios'), /Safari-Websites/);
  assert.match(standortFehlerText({ code: 1 }, 'mac'), /Systemeinstellungen/);
  assert.match(standortFehlerText({ code: 2 }, 'mac'), /WLAN/);
  assert.match(standortFehlerText({ code: 3 }, 'ios'), /rechtzeitig/);
});

test('holeStandort versucht nach Zeitüberschreitung ein zweites Mal, bei Sperre nicht', async () => {
  let calls = 0;
  const geo = (fehler) => ({ getCurrentPosition(ok, err) { calls += 1; if (calls === 1) err({ code: fehler }); else ok({ coords: { latitude: 1, longitude: 2 } }); } });
  const pos = await holeStandort(geo(3));
  assert.equal(pos.coords.latitude, 1);
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(holeStandort(geo(1)), (e) => e.code === 1);
  assert.equal(calls, 1);
});

test('holeStandortGenau fragt zuerst frisches GPS, dann ungefähr, bei Sperre nur einmal', async () => {
  const optionen = [];
  const geo = (fehler) => ({ getCurrentPosition(ok, err, o) { optionen.push(o); if (optionen.length === 1) err({ code: fehler }); else ok({ coords: { accuracy: 80 } }); } });
  assert.equal((await holeStandortGenau(geo(3))).coords.accuracy, 80);
  assert.deepEqual(optionen.map((o) => o.enableHighAccuracy), [true, false]);
  assert.equal(optionen[0].maximumAge, 0);
  optionen.length = 0;
  await assert.rejects(holeStandortGenau(geo(1)), (e) => e.code === 1);
  assert.equal(optionen.length, 1);
});
