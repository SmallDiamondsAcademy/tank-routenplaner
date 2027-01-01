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
