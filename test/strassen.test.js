import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { ueberblick } from '../lib/wetter.js';
import { onRequestGet } from '../functions/api/strassen.js';
import { ortPunkte, nurGefahren, artNamen, laenderText, abWann } from '../public/strassen-core.js';
import { clearMemoryCache } from '../lib/cache.js';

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
