import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { ueberblick } from '../lib/wetter.js';
import { onRequestGet } from '../functions/api/strassen.js';
import { ortPunkte, nurGefahren, artNamen, laenderText, abWann, gefahrWert, gefahrKm, bessereAbfahrt, sichererGrund } from '../public/strassen-core.js';
import { clearMemoryCache } from '../lib/cache.js';
import { bewerteRouten, sichererVorschlag } from '../public/routenwahl-core.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });

const JETZT = Date.parse('2027-01-02T17:00:00Z');
const H = 3600000;
const alarm = (event_de, severity, warn_cell_ids, over = {}) => ({
  event_de, severity, warn_cell_ids, status: 'actual', onset: new Date(JETZT - H).toISOString(), expires: new Date(JETZT + 5 * H).toISOString(), ...over,
});
// 20 Kreise in NRW
const NRW = Array.from({ length: 20 }, (_, i) => 805000000 + (100 + i) * 1000);

test('Überblick: Länder aus den Warnzellen, wenige Kreise heißen örtlich', () => {
  const r = ueberblick([
    alarm('GLÄTTE', 'minor', [...NRW, 809162000, 105911000]),
    alarm('GLATTEIS', 'severe', [711000001]),
    alarm('NEBEL', 'minor', [501000001]), // nur Küste/See
  ], JETZT);
  assert.deepEqual(r, [{ art: 'glaette', stufe: 'gefahr', laender: [
    { name: 'Berlin', oertlich: false }, { name: 'Nordrhein-Westfalen', oertlich: false }, { name: 'Bayern', oertlich: true },
  ] }]);
});

test('Überblick: Abgelaufenes, Späteres, Tests und für Straßen Unwichtiges fallen weg', () => {
  assert.deepEqual(ueberblick([
    alarm('GLÄTTE', 'minor', NRW, { expires: new Date(JETZT - 1).toISOString() }),
    alarm('SCHNEEFALL', 'moderate', NRW, { onset: new Date(JETZT + 8 * H).toISOString() }),
    alarm('GLATTEIS', 'severe', NRW, { status: 'test' }),
    alarm('FROST', 'minor', NRW), alarm('FROST', 'moderate', NRW), alarm('WINDBÖEN', 'minor', NRW),
  ], JETZT), []);
});

test('API: ohne Ort, aus dem Speicher, Ausfall ist kein „alles ruhig“', async () => {
  globalThis.fetch = async () => new Response('x', { status: 500 });
  assert.equal((await onRequestGet()).status, 503);
  const urls = [];
  globalThis.fetch = async (u) => { urls.push(String(u)); return Response.json({ alerts: [alarm('GLÄTTE', 'minor', NRW, { onset: new Date().toISOString(), expires: null })] }); };
  const a = await (await onRequestGet()).json();
  await onRequestGet();
  assert.equal(a.arten[0].art, 'glaette');
  assert.deepEqual(urls, ['https://api.brightsky.dev/alerts']);
});

test('Eigener Ort: gerundet, sechs Stunden voraus, nur Gefährliches', () => {
  const p = ortPunkte(51.4818, 7.2162);
  assert.deepEqual(p.map((x) => [x.lat, x.lon, x.min]), [[51.5, 7.2, 0], [51.5, 7.2, 120], [51.5, 7.2, 240], [51.5, 7.2, 360]]);
  const g = nurGefahren([{ art: 'kaelte', stufe: 'warnung' }, { art: 'glaette', stufe: 'info' }, { art: 'nebel', stufe: 'warnung' }, { art: 'schnee', stufe: 'gefahr' }, { art: 'glaette', stufe: 'warnung' }]);
  assert.deepEqual(g.map((w) => w.art), ['schnee', 'glaette', 'nebel']);
  assert.equal(artNamen(g), 'Schnee, Glätte und Nebel');
});

test('Texte: Länder und Uhrzeit', () => {
  const l = (name, oertlich) => ({ name, oertlich });
  assert.equal(laenderText([l('Hessen', false), l('Bayern', true)]), 'Hessen, örtlich auch Bayern');
  assert.equal(laenderText([l('Bayern', true)]), 'örtlich in Bayern');
  assert.equal(laenderText(Array.from({ length: 12 }, (_, i) => l(`L${i}`, false))), 'fast überall in Deutschland');
  const um = new Date(2027, 0, 2, 18, 0);
  assert.equal(abWann(new Date(+um + 10 * 60000), +um), 'jetzt');
  assert.equal(abWann(new Date(+um + 2 * H), +um), 'ab etwa 20 Uhr');
  assert.equal(abWann(new Date(+um + 7 * H), +um), 'morgen ab etwa 1 Uhr');
});

const warn = (art, stufe, vonKm, bisKm) => ({ art, stufe, vonKm, bisKm });
const strecke = (distanceKm, durationMin) => ({ distanceKm, durationMin, coords: [], steps: [] });

test('Gefahr einer Route: Kilometer, Stufe und kleine Straßen zählen', () => {
  const autobahn = strecke(100, 60);
  const land = strecke(100, 110);
  const w = [warn('glaette', 'warnung', 0, 50)];
  assert.equal(Math.round(gefahrWert(w, autobahn)), 6);
  assert.equal(Math.round(gefahrWert(w, land)), 9);
  assert.ok(gefahrWert([warn('glaette', 'gefahr', 0, 50)], autobahn) > 15);
  assert.equal(gefahrWert([warn('frostnah', 'info', 0, 100), warn('kaelte', 'warnung', 0, 100)], land), 0);
  assert.equal(gefahrKm([warn('nebel', 'warnung', 20, 60), warn('glaette', 'warnung', 0, 30), warn('schnee', 'gefahr', 80, 90)]), 70);
});

test('Routenwahl: deutlich ungefährlichere Route wird empfohlen, Zufall und große Umwege nicht', () => {
  const routen = [strecke(200, 120), strecke(215, 132), strecke(260, 190)];
  const empfohlen = (gefahr) => bewerteRouten(routen, { gefahr }).find((r) => r.arten.includes('optimal'));
  assert.equal(empfohlen(null).index, 0);
  assert.deepEqual([empfohlen([60, 5, 0]).index, empfohlen([60, 5, 0]).statt], [1, 0]);
  assert.equal(empfohlen([20, 18, 17]).index, 0, 'kleiner Unterschied');
  assert.equal(empfohlen([900, 900, 0]).index, 0, '70 Minuten Umweg sind zu viel');
  const b = bewerteRouten(routen, { gefahr: [60, 5, 0] });
  assert.equal(sichererVorschlag(b, 0).index, 1);
  assert.equal(sichererVorschlag(b, 1), null);
  assert.equal(sichererVorschlag(bewerteRouten(routen), 1), null, 'ohne Wetter kein Vorschlag');
});

test('Bessere Abfahrt: früheste deutlich bessere zwischen 5 und 22 Uhr', () => {
  const um = (h, tag = 2) => new Date(2027, 0, tag, h).toISOString();
  const jetzt = [warn('glaette', 'gefahr', 0, 80)];
  const r = strecke(100, 70);
  const spaeter = [{ abfahrt: um(20), warnungen: jetzt }, { abfahrt: um(2, 3), warnungen: [] }, { abfahrt: um(8, 3), warnungen: [warn('nebel', 'warnung', 0, 10)] }, { abfahrt: um(10, 3), warnungen: [] }];
  assert.equal(bessereAbfahrt(jetzt, spaeter, r).abfahrt, um(8, 3));
  assert.equal(bessereAbfahrt([], spaeter, r), null);
  assert.equal(bessereAbfahrt(jetzt, undefined, r), null);
  assert.match(sichererGrund(20, 90), /20 statt 90 km/);
  assert.match(sichererGrund(88, 90), /große Straßen/);
});
