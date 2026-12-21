import test from 'node:test';
import assert from 'node:assert/strict';
import { bewerteRouten, waehle, unterschied, hauptStrassen, stuetzpunkt, spritKosten } from '../public/routenwahl-core.js';
import { routeVariants, dedupeRoutes, compactSteps, QuotaError } from '../lib/ors.js';

const v = (distanceKm, durationMin, extra = {}) => ({ distanceKm, durationMin, coords: [], steps: [], ...extra });

test('Routenwahl: günstigste, schnellste und empfohlene', () => {
  // A: schnell über Autobahn, B: kürzer aber langsam, C: Mittelweg
  const r = bewerteRouten([v(100, 60), v(80, 95), v(90, 66)], { consumption: 6, price: 1.8 });
  const art = (a) => r.find((x) => x.arten.includes(a)).index;
  assert.equal(art('schnell'), 0);
  assert.equal(art('guenstig'), 1);
  // C: 9,72 € + 66 min × 0,20 = 22,92; A: 10,80 + 12 = 22,80; B: 8,64 + 19 = 27,64 → A
  assert.equal(art('optimal'), 0);
  assert.equal(r[0].index, 0, 'Empfohlene steht oben');
  assert.equal(r.find((x) => x.index === 1).kosten, 8.64);
  assert.equal(spritKosten(100, 6, 1.8), 10.8);
});

test('Routenwahl: Mittelweg wird empfohlen, wenn er genug spart', () => {
  const r = bewerteRouten([v(120, 60), v(80, 110), v(95, 63)], { consumption: 7, price: 1.8 });
  const opt = r.find((x) => x.arten.includes('optimal'));
  assert.equal(opt.index, 2);
  assert.deepEqual(r.map((x) => x.index), [2, 1, 0]);
  assert.equal(waehle(r, 'guenstig').index, 1);
  assert.equal(waehle(r, 'schnell').index, 0);
  assert.equal(waehle(r, 'quatsch').index, 2);
  assert.equal(waehle([], 'optimal'), null);
});

test('Routenwahl: eine Route trägt alle drei Titel', () => {
  const r = bewerteRouten([v(50, 40)]);
  assert.deepEqual(r[0].arten, ['optimal', 'guenstig', 'schnell']);
});

test('Routenwahl: Unterschied in Worten', () => {
  const eur = (n) => `${n.toFixed(2)} €`;
  const a = { durationMin: 60, kosten: 10 };
  assert.equal(unterschied({ durationMin: 72, kosten: 8.2 }, a, eur), '+12 min · 1.80 € günstiger');
  assert.equal(unterschied({ durationMin: 55, kosten: 11 }, a, eur), '−5 min · 1.00 € teurer');
  assert.equal(unterschied({ durationMin: 60, kosten: 10.01 }, a, eur), 'etwa gleich');
  assert.equal(unterschied(a, a, eur), '');
});

test('Routenwahl: Hauptstraßen aus den Abbiegehinweisen', () => {
  const steps = [
    { km: 0, name: 'Hauptstraße' }, { km: 2, name: 'A40' }, { km: 40, name: 'A 61, E 31' }, { km: 70, name: 'B1' }, { km: 71, name: '' },
  ];
  assert.deepEqual(hauptStrassen(steps), ['A 40', 'A 61']);
  assert.deepEqual(hauptStrassen(), []);
});

test('Routenwahl: Stützpunkt liegt dort, wo die Routen am weitesten auseinander sind', () => {
  const schnell = [[7, 51], [7.5, 51], [8, 51]];
  const alt = [[7, 51], [7.5, 51.2], [8, 51]];
  assert.deepEqual(stuetzpunkt(alt, schnell), [7.5, 51.2]);
  assert.equal(stuetzpunkt(schnell, schnell), null);
});

test('ORS: Routenvarianten mit Alternativen, kürzester und empfohlener', async () => {
  const sent = [];
  const feat = (km, min) => ({ geometry: { coordinates: [[7, 51], [7.1, 51]] }, properties: { summary: { distance: km * 1000, duration: min * 60 }, segments: [] } });
  const fake = async (url, init) => {
    const b = JSON.parse(init.body);
    sent.push(b);
    if (b.alternative_routes) return Response.json({ features: [feat(90, 60), feat(95, 70)] });
    if (b.preference === 'shortest') return Response.json({ features: [feat(80, 90)] });
    return Response.json({ features: [feat(90, 60)] }); // recommended = schnellste
  };
  const r = await routeVariants([7.2, 51.48], [6.17, 51.37], 'k', fake);
  assert.deepEqual(r.map((x) => [x.preference, x.alt, x.distanceKm, x.durationMin]),
    [['fastest', 0, 90, 60], ['fastest', 1, 95, 70], ['shortest', 0, 80, 90]]);
  assert.equal(sent.length, 3);
  assert.equal(sent.find((b) => b.alternative_routes).alternative_routes.target_count, 3);
});

test('ORS: lange Strecke ohne Alternativen, abgelehnte Alternativen fallen zurück', async () => {
  const feat = { geometry: { coordinates: [[7, 51], [7.1, 51]] }, properties: { summary: { distance: 500000, duration: 18000 }, segments: [] } };
  let alts = 0;
  const lang = await routeVariants([7.2, 51.48], [11.5, 48.1], 'k', async (url, init) => {
    if (JSON.parse(init.body).alternative_routes) alts++;
    return Response.json({ features: [feat] });
  });
  assert.equal(alts, 0);
  assert.equal(lang.length, 1);
  const kurz = await routeVariants([7.2, 51.48], [6.9, 51.45], 'k', async (url, init) => {
    const b = JSON.parse(init.body);
    if (b.alternative_routes) return new Response('{}', { status: 400 });
    if (b.preference) return new Response('{}', { status: 500 });
    return Response.json({ features: [feat] });
  });
  assert.deepEqual(kurz.map((x) => x.preference), ['fastest']);
  await assert.rejects(routeVariants([7.2, 51.48], [6.9, 51.45], 'k', async () => new Response('{}', { status: 429 })), QuotaError);
});

test('ORS: fast gleiche Routen zusammenfassen', () => {
  const r = dedupeRoutes([v(90, 60), v(90.2, 60), v(90, 64), v(80, 60)]);
  assert.deepEqual(r.map((x) => [x.distanceKm, x.durationMin]), [[90, 60], [90, 64], [80, 60]]);
});

test('ORS: Stützpunkt ohne Ankunftsansage, Abschnitte zählen weiter', () => {
  const segs = [
    { steps: [{ type: 11, distance: 1000 }, { type: 10, distance: 0 }] },
    { steps: [{ type: 11, distance: 0 }, { type: 1, name: 'A3', distance: 2000 }, { type: 10, distance: 0 }] },
    { steps: [{ type: 0, distance: 500 }, { type: 10, distance: 0 }] },
  ];
  // via[0] ist ein Stützpunkt, via[1] die Tankstelle
  assert.deepEqual(compactSteps(segs, [], [0]).map((x) => [x.km, x.type, x.leg]),
    [[0, 11, 0], [1, 1, 0], [3, 10, 0], [3, 0, 1], [3.5, 10, 1]]);
});

test('/api/route liefert Varianten und gibt Wahl an ORS weiter', async () => {
  const { onRequestPost } = await import('../functions/api/route.js');
  const realFetch = globalThis.fetch;
  const bodies = [];
  globalThis.fetch = async (url, init) => {
    const b = JSON.parse(init.body);
    bodies.push(b);
    const km = b.preference === 'shortest' ? 70 : 90;
    return Response.json({ features: [{ geometry: { coordinates: [[7, 51], [7.1, 51]] }, properties: { summary: { distance: km * 1000, duration: 3600 + km * 10 }, segments: [] } }] });
  };
  try {
    const req = (body) => new Request('https://x/api/route', { method: 'POST', body: JSON.stringify(body) });
    const env = { ORS_API_KEY: 'k' };
    const res = await onRequestPost({ request: req({ start: [7.21, 51.48], end: [6.17, 51.37], varianten: true }), env });
    const data = await res.json();
    assert.equal(data.distanceKm, 90);
    assert.ok(data.varianten.length >= 2);
    bodies.length = 0;
    await onRequestPost({ request: req({ start: [7.31, 51.48], end: [6.17, 51.37], via: [[6.5, 51.4]], durch: [0, 5], preference: 'shortest' }), env });
    assert.equal(bodies[0].preference, 'shortest');
    assert.equal(bodies.length, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});
