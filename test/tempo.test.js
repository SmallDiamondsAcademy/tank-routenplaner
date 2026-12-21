import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLimit, conditionalLimit, limitOf, matchWay, createWatch, watchStep, tileOf, warnText,
} from '../public/tempo-core.js';
import { compactWays, tileBox, tileQuery, isTile, TILE_LAT, TILE_LON } from '../lib/tempo.js';
import * as core from '../public/tempo-core.js';
import { onRequestGet } from '../functions/api/tempo.js';
import { clearMemoryCache } from '../lib/cache.js';
import { speaks } from '../public/live-core.js';

test('parseLimit: Zahlen, Länder-Angaben, Sonderfälle', () => {
  assert.equal(parseLimit('50'), 50);
  assert.equal(parseLimit('30 mph'), 48);
  assert.equal(parseLimit('DE:urban'), 50);
  assert.equal(parseLimit('DE:rural'), 100);
  assert.equal(parseLimit('DE:motorway'), 'none');
  assert.equal(parseLimit('DE:zone30'), 30);
  assert.equal(parseLimit('DE:zone:30'), 30);
  assert.equal(parseLimit('none'), 'none');
  assert.equal(parseLimit('walk'), 7);
  assert.equal(parseLimit('signals'), 'signals');
  assert.equal(parseLimit('variable'), 'signals');
  assert.equal(parseLimit('50;30'), null);
  assert.equal(parseLimit(undefined), null);
});

test('conditionalLimit: NL-Autobahn tagsüber 100, nachts nicht', () => {
  const tag = new Date(2026, 11, 21, 10, 0);
  const nacht = new Date(2026, 11, 21, 22, 0);
  assert.equal(conditionalLimit('100 @ (06:00-19:00)', tag), 100);
  assert.equal(conditionalLimit('100 @ (06:00-19:00)', nacht), null);
  assert.equal(conditionalLimit('80 @ wet; 30 @ (Mo-Fr 07:00-17:00)', tag), 30, 'Montag');
  assert.equal(conditionalLimit('30 @ (Mo-Fr 07:00-17:00)', new Date(2026, 11, 20, 10, 0)), null, 'Sonntag');
  assert.equal(conditionalLimit('30 @ (22:00-06:00)', nacht), 30, 'über Mitternacht');
  assert.equal(conditionalLimit('80 @ wet', tag), null);
  assert.equal(limitOf({ m: '130', mc: '100 @ (06:00-19:00)' }, true, tag), 100);
  assert.equal(limitOf({ m: '130', mc: '100 @ (06:00-19:00)' }, true, nacht), 130);
});

test('limitOf: Richtung', () => {
  const w = { m: '70', mf: '50' };
  assert.equal(limitOf(w, true), 50);
  assert.equal(limitOf(w, false), 70);
  assert.equal(limitOf({ z: 'DE:zone30' }), 30);
  assert.equal(limitOf({ h: 'residential' }), null);
});

// Ost-West-Hauptstraße (50) und darüber eine Nord-Süd-Brücke (Autobahn, ohne Limit).
const ways = [
  { h: 'primary', m: '50', g: [[7.0, 51.0], [7.01, 51.0]] },
  { h: 'motorway', o: 1, m: 'none', g: [[7.005, 50.995], [7.005, 51.005]] },
];

test('matchWay: Straße in Fahrtrichtung gewinnt an der Brücke', () => {
  const p = [7.00505, 51.00002];
  assert.equal(matchWay(ways, p, 90).way.h, 'primary');
  assert.equal(matchWay(ways, p, 0).way.h, 'motorway');
  assert.equal(matchWay(ways, [7.003, 51.0001], 270).forward, false);
  assert.equal(matchWay(ways, [7.003, 51.003], 90), null, 'weit weg: nichts');
});

test('watchStep: warnt erst nach 3 s über 10 %, dann nicht dauernd', () => {
  const w = createWatch();
  let t = 0;
  const step = (speedKmh, limit = 50) => { const r = watchStep(w, { limit, speedKmh, now: t }); t += 1000; return r; };
  for (let i = 0; i < 5; i++) assert.equal(step(54).warn, false, 'unter 10 % keine Warnung');
  assert.equal(step(54).over, false);
  assert.equal(step(60).warn, false);
  assert.equal(step(60).warn, false);
  assert.equal(step(60).warn, false);
  assert.equal(step(60).warn, true, 'nach 3 s');
  for (let i = 0; i < 70; i++) assert.equal(step(60).warn, false, 'bleibt man zu schnell, keine Wiederholung');
  step(50);
  for (let i = 0; i < 60; i++) step(50);
  step(62); step(62); step(62);
  assert.equal(step(62).warn, true, 'nach Abbremsen und 60 s Pause wieder');
  assert.equal(step(120, 'none').warn, false, 'ohne Limit nie');
  assert.equal(step(120, null).warn, false, 'unbekannt nie');
});

test('watchStep: neues Limit braucht 4 s, bevor gewarnt wird', () => {
  const w = createWatch();
  let r;
  for (let t = 0; t <= 10000; t += 1000) {
    r = watchStep(w, { limit: 50, speedKmh: 80, now: t });
    if (r.warn) { assert.ok(t >= 4000); break; }
  }
  assert.equal(r.warn, true);
});

test('Ansage nur bei Ansagen und Nur Wichtiges', () => {
  assert.equal(speaks('normal', 'tempo'), true);
  assert.equal(speaks('wichtig', 'tempo'), true);
  assert.equal(speaks('aus', 'tempo'), false);
  assert.equal(warnText(50), 'Bitte Geschwindigkeit reduzieren. Hier gilt 50.');
});

test('Kacheln: Browser und Server rechnen gleich', () => {
  assert.equal(core.TILE_LAT, TILE_LAT);
  assert.equal(core.TILE_LON, TILE_LON);
  const id = tileOf([7.2162, 51.4818]);
  assert.ok(isTile(id));
  const b = tileBox(id);
  assert.ok(b.south <= 51.4818 && b.north > 51.4818 && b.west <= 7.2162 && b.east > 7.2162);
  assert.match(tileQuery(id), /way\(51\.4\d+,7\.2\d*,/);
  assert.equal(isTile('1;out'), false);
});

test('compactWays: Tags und Geometrie, Einbahn, Zufahrten ohne Limit weg', () => {
  const out = compactWays([
    { type: 'way', tags: { highway: 'primary', maxspeed: '50', 'maxspeed:conditional': '30 @ (22:00-06:00)', name: 'X' }, geometry: [{ lat: 51.1234567, lon: 7.1 }, { lat: 51.2, lon: 7.2 }] },
    { type: 'way', tags: { highway: 'motorway' }, geometry: [{ lat: 51, lon: 7 }, { lat: 51.1, lon: 7 }] },
    { type: 'way', tags: { highway: 'service' }, geometry: [{ lat: 51, lon: 7 }, { lat: 51.1, lon: 7 }] },
  ]);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0], { h: 'primary', m: '50', mc: '30 @ (22:00-06:00)', g: [[7.1, 51.12346], [7.2, 51.2]] });
  assert.equal(out[1].o, 1);
});

test('/api/tempo: lädt Kachel einmal und speichert sie', async () => {
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({ elements: [{ type: 'way', tags: { highway: 'residential', maxspeed: '30' }, geometry: [{ lat: 51, lon: 7 }, { lat: 51.001, lon: 7 }] }] }), { status: 200 });
  };
  try {
    const req = () => new Request('https://x/api/tempo?t=3400_350');
    const a = await (await onRequestGet({ request: req() })).json();
    const b = await (await onRequestGet({ request: req() })).json();
    assert.equal(a.ways[0].m, '30');
    assert.deepEqual(a, b);
    assert.equal(calls, 1);
    assert.equal((await onRequestGet({ request: new Request('https://x/api/tempo?t=abc') })).status, 400);
  } finally {
    globalThis.fetch = real;
    clearMemoryCache();
  }
});

test('Wechselverkehrszeichen: Schild „Anzeige beachten“, aber nie eine Warnung', () => {
  assert.equal(limitOf({ m: 'signals' }), 'signals');
  const w = createWatch();
  for (let t = 0; t < 20000; t += 1000) assert.equal(watchStep(w, { limit: 'signals', speedKmh: 160, now: t }).warn, false);
});

test('tilesNear: Nachbarkachel nur nahe am Rand', () => {
  const mitte = [7.25, 51.4875];
  assert.deepEqual(core.tilesNear(mitte), [tileOf(mitte)]);
  const rand = [7.26 - 0.0002, 51.4875]; // 14 m vor der Kachelgrenze bei 7,26°
  const ids = core.tilesNear(rand);
  assert.equal(ids[0], tileOf(rand));
  assert.ok(ids.includes(tileOf([7.2601, 51.4875])));
  assert.equal(ids.length, 2);
});
