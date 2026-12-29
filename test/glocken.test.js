import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KLAENGE } from '../public/glocken.js';

const live = readFileSync(new URL('../public/live.js', import.meta.url), 'utf8');

test('Jeder in der Live-Fahrt benutzte Klang ist vorhanden', () => {
  const namen = [...live.matchAll(/klang\('(\w+)'\)/g)].map((m) => m[1]);
  assert.ok(namen.length >= 6);
  for (const n of [...namen, 'vorschau', 'bald', 'jetzt']) assert.ok(KLAENGE[n], n);
  assert.doesNotMatch(live, /beep\(/);
});

test('Klänge sind angeschlagen, bevor die Ansage nach 0,9 s beginnt', () => {
  for (const [name, toene] of Object.entries(KLAENGE)) {
    for (const [, nach] of toene) assert.ok(nach < 0.8, name);
  }
});
