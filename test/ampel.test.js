import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { summarize, addSample, dueRegions, verdict, hourProfile, nearestRegion, REGIONS, KEEP_MS } from '../lib/ampel.js';
import { collect } from '../lib/ampel-store.js';
import { onRequestGet as ampelGet } from '../functions/api/ampel/index.js';
import { clearMemoryCache } from '../lib/cache.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });

const H = 3600e3;
// 21.12.2026 00:00 Uhr deutscher Zeit (UTC+1)
const MIDNIGHT = Date.UTC(2026, 11, 20, 23, 0);

// Wochenverlauf: Tagesmuster morgens teuer, abends billig, um basis herum.
function week(basis = 1.70, profile = (h) => (h === 7 ? 0.08 : h >= 19 && h <= 21 ? -0.05 : 0)) {
  const pts = [];
  for (let t = MIDNIGHT - 7 * 24 * H; t < MIDNIGHT; t += H) {
    const h = new Date(t + H).getUTCHours(); // UTC+1
    pts.push({ t, price: Math.round((basis + profile(h)) * 1000) / 1000 });
  }
  return pts;
}

class FakeKV {
  constructor() { this.m = new Map(); this.puts = 0; }
  async get(k, type) { const v = this.m.get(k); return v == null ? null : type === 'json' ? JSON.parse(v) : v; }
  async put(k, v) { this.puts++; this.m.set(k, v); }
}

test('summarize: Median und Minimum je Sorte, nur geöffnete Tankstellen', () => {
  const s = summarize([
    { isOpen: true, diesel: 1.70, e5: 1.80, e10: 1.75 },
    { isOpen: true, diesel: 1.60, e5: 1.82, e10: null },
    { isOpen: true, diesel: 1.66, e5: false, e10: 1.77 },
    { isOpen: false, diesel: 1.20, e5: 1.20, e10: 1.20 },
    { isOpen: true, diesel: 1.75, e5: 1.85, e10: 1.70 },
  ], 1);
  assert.deepEqual(s.diesel, [1.68, 1.6]);
  assert.deepEqual(s.e5, [1.82, 1.8]);
  assert.deepEqual(s.e10, [1.75, 1.7]);
});

test('addSample verwirft alte Messungen', () => {
  const now = 10 * KEEP_MS;
  const out = addSample([{ t: now - KEEP_MS - 1 }, { t: now - 1000 }], { t: now }, now);
  assert.deepEqual(out.map((s) => s.t), [now - 1000, now]);
});

test('dueRegions: älteste zuerst, frisch gemessene nicht', () => {
  const now = 100 * H;
  const data = Object.fromEntries(REGIONS.map((r, i) => [r.id, [{ t: now - (i + 1) * 10 * 60e3 }]]));
  const due = dueRegions(data, now, 2);
  assert.deepEqual(due, [REGIONS[7].id, REGIONS[6].id]);
  assert.equal(dueRegions(data, now, 10).length, 4, 'nur Regionen mit Messung älter als 50 Minuten');
});

test('nearestRegion: Venlo-Strecke ab Bochum → Ruhrgebiet', () => {
  assert.equal(nearestRegion(51.48, 7.22).id, 'ruhr');
  assert.equal(nearestRegion(48.2, 11.6).id, 'muenchen');
});

test('hourProfile erkennt den eigenen Tagesverlauf', () => {
  const p = hourProfile(week());
  assert.ok(p[7] > 0.05 && p[20] < -0.03);
});

test('verdict: morgens um 7 → lieber warten bis abends', () => {
  const pts = week();
  const now = MIDNIGHT - 24 * H + 7 * H + 10 * 60e3; // gestern 7:10
  const v = verdict(pts.filter((p) => p.t <= now), now);
  assert.equal(v.level, 'rot');
  assert.equal(v.profileSource, 'messung');
  assert.equal(v.bestHour, 19);
  assert.match(v.text, /^Gegen 19 Uhr/);
});

test('verdict: abends im Wochentief → jetzt tanken', () => {
  const pts = week();
  const now = MIDNIGHT - 24 * H + 20 * H + 5 * 60e3; // gestern 20:05
  const v = verdict(pts.filter((p) => p.t <= now), now);
  assert.equal(v.level, 'gruen');
  assert.ok(v.week && v.week.min === 1.65);
});

test('verdict: mittags auf normalem Niveau → gelb', () => {
  const pts = week();
  const now = MIDNIGHT - 24 * H + 14 * H + 5 * 60e3;
  const v = verdict(pts.filter((p) => p.t <= now), now);
  assert.equal(v.level, 'rot', 'abends sind es 5 ct weniger → warten');
  const flat = week(1.7, (h) => (h === 7 ? 0.08 : h >= 19 && h <= 21 ? -0.02 : 0));
  const v2 = verdict(flat.filter((p) => p.t <= now), now);
  assert.equal(v2.level, 'gelb');
});

test('verdict ohne Messungen: Faustregel', () => {
  const v = verdict([], Date.UTC(2026, 11, 21, 6, 0)); // 7 Uhr
  assert.equal(v.profileSource, 'faustregel');
  assert.equal(v.level, 'rot');
  const v2 = verdict([], Date.UTC(2026, 11, 21, 19, 30)); // 20:30
  assert.equal(v2.level, 'gruen');
});

test('collect: misst höchstens 2 Regionen pro Lauf und bremst zu schnelle Läufe', async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    calls.push(u);
    assert.equal(u.searchParams.get('type'), 'all');
    return Response.json({ ok: true, stations: [
      { isOpen: true, diesel: 1.7, e5: 1.8, e10: 1.75 },
      { isOpen: true, diesel: 1.6, e5: 1.9, e10: 1.74 },
      { isOpen: true, diesel: 1.65, e5: 1.85, e10: 1.73 },
    ] });
  };
  const ALARME = new FakeKV();
  const env = { ALARME, TANKERKOENIG_API_KEY: 'k' };
  const r1 = await collect(env, 1e12);
  assert.equal(r1.measured.length, 2);
  assert.deepEqual((await collect(env, 1e12 + 60e3)).skipped, true);
  const r3 = await collect(env, 1e12 + 6 * 60e3);
  assert.equal(r3.measured.length, 2);
  assert.notDeepEqual(r3.measured, r1.measured);
  assert.equal(calls.length, 4);
  const data = JSON.parse(ALARME.m.get('ampel:v1'));
  assert.deepEqual(data[r1.measured[0]][0].diesel, [1.65, 1.6]);
});

test('GET /api/ampel liefert Verlauf und Ansage; ohne KV nur die Faustregel', async () => {
  const ALARME = new FakeKV();
  const now = Date.now();
  await ALARME.put('ampel:v1', JSON.stringify({ ruhr: [
    { t: now - 2 * H, diesel: [1.7, 1.6] },
    { t: now - H, diesel: [1.68, 1.59] },
  ] }));
  const res = await ampelGet({ request: new Request('https://x/api/ampel?lat=51.48&lng=7.22&fuel=diesel'), env: { ALARME } });
  const body = await res.json();
  assert.equal(body.region.id, 'ruhr');
  assert.equal(body.series.length, 2);
  assert.equal(body.verdict.current.price, 1.68);
  assert.ok(['gruen', 'gelb', 'rot'].includes(body.verdict.level));

  const res2 = await ampelGet({ request: new Request('https://x/api/ampel?region=berlin&fuel=e10'), env: {} });
  const body2 = await res2.json();
  assert.equal(body2.collecting, false);
  assert.equal(body2.series.length, 0);
  assert.equal(body2.verdict.profileSource, 'faustregel');
  assert.equal((await ampelGet({ request: new Request('https://x/api/ampel?fuel=lpg'), env: {} })).status, 400);
});
