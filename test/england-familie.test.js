import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILY, THEMES } from '../public/england/core.js';
import { gueltigesAlter } from '../public/kinder-core.js';
import { readFileSync } from 'node:fs';

test('England: Familientag hat einen eigenen Knopf und fragt kein Alter ab', () => {
  assert.deepEqual(gueltigesAlter(FAMILY.ages), FAMILY.ages);
  assert.ok(THEMES.familie);
  const app = readFileSync(new URL('../public/england/app.js', import.meta.url), 'utf8');
  assert.match(app, /data-go="family"/);
  assert.doesNotMatch(readFileSync(new URL('../public/england/index.html', import.meta.url), 'utf8'), /How old/);
});

test('England: Familientag erfüllt den gewählten Wunsch, auch mit unbekannten Zeiten', async () => {
  const { FUN, missingFun, planDay } = await import('../public/england/core.js');
  const { kinderInfo } = await import('../public/kinder-core.js');
  for (const f of Object.values(FUN)) for (const was of f.was) assert.ok(kinderInfo({ art: 'kinder', was }), was);
  const ort = (id, what, kind, n, mehr) => ({ id, name: id, lat: 52.5 + n / 100, lng: -1.9, what, kind, ...mehr });
  const places = [1, 2, 3, 4].map((n) => ort(`spiel${n}`, 'Adventure playground', 'kinder', n)).concat(ort('bahn', 'Miniature railway', 'kinder', 5, { summer: true }));
  const plan = (fun) => planDay({ start: [-1.9, 52.5], places, day: '2027-07-17', themes: ['familie'], kids: { ages: FAMILY.ages, fun }, now: new Date('2027-07-01T12:00:00Z'), rng: () => 0.5 });
  assert.deepEqual(missingFun(['rides'], plan(['rides']).stopps), []);
  assert.deepEqual(missingFun(['animals'], plan(['animals']).stopps), ['Animals']);
});
