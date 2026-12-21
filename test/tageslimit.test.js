import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { sucheErlaubt, SUCHEN_PRO_TAG } from '../lib/tageslimit.js';
import { nlAveragePrices } from '../lib/nl-price.js';
import { clearMemoryCache } from '../lib/cache.js';
import { onRequestPost as stations } from '../functions/api/stations.js';

const realFetch = globalThis.fetch;
beforeEach(clearMemoryCache);
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });

const kv = () => {
  const m = new Map();
  return { m, puts: 0, async get(k) { return m.get(k) ?? null; }, async put(k, v) { this.puts++; m.set(k, v); } };
};

test('Tageslimit: genau 700 Suchen, wenig Schreibvorgänge, nach Mitternacht (deutsche Zeit) wieder frei', async () => {
  const store = kv();
  const abends = new Date('2026-12-21T22:30:00Z');
  let ok = 0;
  for (let i = 0; i < SUCHEN_PRO_TAG + 20; i++) if (await sucheErlaubt(store, abends)) ok++;
  assert.equal(ok, SUCHEN_PRO_TAG);
  assert.equal(store.puts, SUCHEN_PRO_TAG / 5);
  assert.deepEqual([...store.m], [['suchen:2026-12-21', '700']]);
  assert.equal(await sucheErlaubt(store, new Date('2026-12-21T23:05:00Z')), true);
});

test('Tageslimit: ohne oder mit gestörtem Speicher läuft die Suche weiter', async () => {
  assert.equal(await sucheErlaubt(undefined), true);
  const kaputt = { get: async () => { throw new Error('weg'); }, put: async () => { throw new Error('weg'); } };
  for (let i = 0; i < 12; i++) assert.equal(await sucheErlaubt(kaputt), true);
});

test('stations: am Limit keine Abfrage, Durchschnitt mit Hinweis; gespeicherte Preise gehen weiter und zählen nicht', async () => {
  let abfragen = 0;
  globalThis.fetch = async (url) => {
    if (new URL(url).hostname !== 'creativecommons.tankerkoenig.de') throw new Error('weg');
    abfragen++;
    return Response.json({ ok: true, stations: [{ id: '1', brand: 'Aral', lat: 51.48, lng: 7.21, diesel: 1.99, isOpen: true }] });
  };
  const store = kv();
  const env = { TANKERKOENIG_API_KEY: 'tk', ALARME: store };
  const suche = async (coords) => (await stations({ env, request: new Request('https://x/api/stations', { method: 'POST', body: JSON.stringify({ coords, fuel: 'diesel' }) }) })).json();
  const A = [[7.2, 51.48], [7.25, 51.48]];
  assert.equal((await suche(A)).stations.length, 1);
  store.get = async () => '700';
  const wieder = await suche(A);
  assert.equal(wieder.stations.length, 1);
  assert.equal(wieder.deLimit, false);
  const neu = await suche([[10, 53.5], [10.05, 53.5]]);
  assert.equal(abfragen, 1);
  assert.equal(neu.deLimit, true);
  assert.equal(neu.dePricesUnavailable, true);
  assert.ok(neu.deAverage.price > 0);
});

test('NL-Durchschnitt: neuester Tag, bei Ausfall die zweite Schnittstelle, sonst Rückfallwert mit Grund', async () => {
  const now = new Date('2026-12-21T12:00:00Z');
  const alt = [{ Perioden: '20261214', BenzineEuro95_1: 2.082, Diesel_2: 2.048 }, { Perioden: '20261213', BenzineEuro95_1: 2.081, Diesel_2: 2.043 }];
  const erwartet = { date: '2026-12-14', diesel: 2.048, e10: 2.082, e5: null, source: 'CBS' };
  let url;
  assert.deepEqual(await nlAveragePrices(async (u) => { url = u; return Response.json({ value: alt }); }, now), erwartet);
  assert.equal(new URL(url).searchParams.get('$filter'), "Perioden ge '20261123'");
  assert.ok(!url.includes('+'));
  const v4 = [['A047220', 2.082], ['A019275', 2.048], ['A027841', 1.021]].map(([Measure, Value]) => ({ Measure, Value, Perioden: '20261214' }));
  assert.deepEqual(await nlAveragePrices(async (u) => (u.includes('datasets') ? Response.json({ value: v4 }) : new Response('', { status: 403 })), now), erwartet);
  const uralt = await nlAveragePrices(async () => Response.json({ value: [{ Perioden: '20060101', BenzineEuro95_1: 1.3, Diesel_2: 1 }] }), now);
  assert.equal(uralt.source, 'Rückfallwert');
  assert.match(uralt.grund, /keine aktuellen Werte/);
});
