import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anhaengerLimit, laenderNahe, fahrzeugLimit, gespannWarnText, mitAnhaenger } from '../public/gespann-core.js';
import { normalizeAuto, saveAuto, loadAuto } from '../public/auto.js';
import { compactWays } from '../lib/tempo.js';
import { minutenMitHoechsttempo } from '../lib/ors.js';
import { ausVorhersage } from '../lib/wetter.js';

const laender = JSON.parse(readFileSync(new URL('../public/laender.json', import.meta.url)));
const BAB = { schnell: true };
const auto = { h: 'motorway' };
const land = { h: 'primary' };

test('Anhänger: Höchsttempo je Land, Straße und Gewicht', () => {
  const l = (c, a, w) => anhaengerLimit(c, a, w);
  assert.equal(l('DE', { anhaenger: 'leicht' }, BAB), 80);
  assert.equal(l('DE', { anhaenger: 'leicht', tempo100: true }, BAB), 100);
  assert.equal(l('DE', { anhaenger: 'leicht', tempo100: true }, { auto: true }), 100);
  assert.equal(l('DE', { anhaenger: 'leicht', tempo100: true }, {}), 80, 'Landstraße bleibt 80');
  assert.equal(l('NL', { anhaenger: 'mittel', tempo100: true }, BAB), 90, 'deutsche Plakette zählt im Ausland nicht');
  assert.equal(l('NL', { anhaenger: 'mittel' }, {}), 80);
  assert.deepEqual(['leicht', 'mittel', 'schwer'].map((a) => l('AT', { anhaenger: a }, {})), [100, 80, 70]);
  assert.deepEqual(['leicht', 'mittel', 'schwer'].map((a) => l('AT', { anhaenger: a }, BAB)), [100, 100, 80]);
  assert.equal(l('CH', { anhaenger: 'leicht', tempo100: true }, BAB), 80);
  assert.equal(l('DK', { anhaenger: 'leicht', tempo100: true }, BAB), 80);
  assert.equal(l('LU', { anhaenger: 'leicht' }, BAB), 90);
  assert.equal(l('LU', { anhaenger: 'leicht' }, { schnell: true, nass: true }), 75);
  assert.equal(l('BE', { anhaenger: 'mittel' }, BAB), null);
  assert.equal(l('BE', { anhaenger: 'schwer' }, BAB), 90);
  assert.equal(l('PL', { anhaenger: 'schwer' }, BAB), null);
  assert.equal(l('DE', {}, BAB), null);
});

test('Land am Standort, an der Grenze beide', () => {
  assert.deepEqual(laenderNahe(laender, [7.22, 51.48]), ['DE']);
  assert.deepEqual(laenderNahe(laender, [5.47, 51.44]), ['NL']);
  assert.deepEqual(laenderNahe(laender, [16.37, 48.2]), ['AT']);
  assert.deepEqual(laenderNahe(laender, [6.13, 49.61]), ['LU']);
  assert.deepEqual(laenderNahe(laender, [8.54, 47.37]), ['CH']);
  assert.deepEqual(laenderNahe(laender, [12.57, 55.68]), ['DK']);
  assert.deepEqual(laenderNahe(laender, [4.35, 50.85]), ['BE']);
  assert.deepEqual(laenderNahe(laender, [6.21, 51.39]).sort(), ['DE', 'NL'], 'bei Venlo');
  assert.deepEqual(laenderNahe(null, [7, 51]), []);
});

test('Schild: niedrigerer Wert gewinnt, Schilder unter der Grenze bleiben', () => {
  const a = { anhaenger: 'mittel' };
  assert.deepEqual(fahrzeugLimit('none', auto, a, ['DE']), { limit: 80, grund: 'anhaenger', hoechstens: null, warnAb: 80 });
  assert.equal(fahrzeugLimit(60, auto, a, ['DE']).limit, 60);
  assert.equal(fahrzeugLimit(60, auto, a, ['DE']).grund, null);
  assert.equal(fahrzeugLimit(100, land, a, ['DE']).limit, 80);
  assert.equal(fahrzeugLimit(null, auto, a, ['DE']).limit, 80, 'Autobahn ohne Angabe');
  assert.equal(fahrzeugLimit(null, land, a, ['DE']).limit, null, 'Straße ohne Angabe: nicht raten');
  const led = fahrzeugLimit('signals', auto, a, ['DE']);
  assert.deepEqual([led.limit, led.hoechstens, led.warnAb], ['signals', 80, 80]);
  assert.equal(fahrzeugLimit('none', auto, { ...a, tempo100: true }, ['DE', 'NL']).limit, 90, 'Grenze: niedrigerer Wert');
  assert.equal(fahrzeugLimit(100, { h: 'trunk', k: 1 }, { ...a, tempo100: true }, ['DE']).limit, 100);
  assert.equal(fahrzeugLimit('none', auto, {}, ['DE']).limit, 'none');
  assert.equal(fahrzeugLimit(null, null, a, []).limit, null);
});

test('Reifen: nur ohne Tempolimit, Schild bleibt „Ende“', () => {
  const r = fahrzeugLimit('none', auto, { reifenKmh: 190 }, []);
  assert.deepEqual(r, { limit: 'none', grund: 'reifen', hoechstens: 190, warnAb: 190 });
  assert.equal(fahrzeugLimit(120, auto, { reifenKmh: 190 }, []).grund, null);
  assert.match(gespannWarnText(r), /Reifen sind mit 190 eingetragen/);
  assert.equal(gespannWarnText({ grund: 'anhaenger', warnAb: 80 }), 'Bitte Geschwindigkeit reduzieren. Mit Anhänger gilt hier in der Regel 80.');
  assert.equal(gespannWarnText({ grund: null, warnAb: 50 }), 'Bitte Geschwindigkeit reduzieren. Hier gilt 50.');
});

test('Mein Auto merkt sich Anhänger und Reifen und wird sie wieder los', () => {
  const m = new Map();
  const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  saveAuto({ anhaenger: 'leicht', tempo100: true, reifenKmh: '190' }, st);
  const a = loadAuto(st);
  assert.deepEqual([a.anhaenger, a.tempo100, a.reifenKmh], ['leicht', true, 190]);
  saveAuto({ ...a, anhaenger: '', reifenKmh: '' }, st);
  assert.equal('anhaenger' in loadAuto(st) || 'tempo100' in loadAuto(st) || 'reifenKmh' in loadAuto(st), false);
  assert.equal('anhaenger' in normalizeAuto({ anhaenger: 'toString' }), false);
});

test('Fahrzeit mit Anhänger: nur schnelle Abschnitte dauern länger', () => {
  const seg = [{ steps: [{ distance: 76000, duration: 2400 }, { distance: 10000, duration: 1200 }] }];
  assert.equal(minutenMitHoechsttempo(seg, 80), 80);
  assert.equal(minutenMitHoechsttempo(undefined, 80), 0);
  const r = { durationMin: 60, min80: 80, min100: 68, varianten: [{ durationMin: 60, min80: 80, min100: 68 }] };
  assert.equal(mitAnhaenger(r, {}).durationMin, 60);
  assert.equal(mitAnhaenger(r, { anhaenger: 'leicht' }).varianten[0].durationMin, 80);
  assert.equal(mitAnhaenger(r, { anhaenger: 'leicht', tempo100: true }).durationMin, 68);
  assert.equal(mitAnhaenger({ durationMin: 60 }, { anhaenger: 'leicht' }).durationMin, 60);
  assert.equal(mitAnhaenger({ error: 'x' }, { anhaenger: 'leicht' }).error, 'x');
});

test('Kraftfahrstraße kommt in der Kachel mit', () => {
  const geometry = [{ lat: 51, lon: 7 }, { lat: 51.1, lon: 7 }];
  assert.equal(compactWays([{ type: 'way', tags: { highway: 'trunk', motorroad: 'yes' }, geometry }])[0].k, 1);
});

test('Nässe: Hinweis bei Regen, nicht zusätzlich zu Glätte oder Starkregen', () => {
  const lage = (o) => ausVorhersage({ tempMin: 8, tempMax: 9, regen: 0, vorherNass: 0, boeen: 10, sicht: 9999, feuchte: 80, lagen: [], ...o }).map((w) => `${w.art}:${w.stufe}`);
  assert.deepEqual(lage({ regen: 3 }), ['naesse:warnung']);
  assert.deepEqual(lage({ regen: 0.5 }), ['naesse:info']);
  assert.deepEqual(lage({ vorherNass: 1.2 }), ['naesse:info']);
  assert.deepEqual(lage({ regen: 6 }), ['regen:warnung']);
  assert.deepEqual(lage({ regen: 3, tempMin: 2 }), ['glaette:warnung']);
  assert.deepEqual(lage({}), []);
});
