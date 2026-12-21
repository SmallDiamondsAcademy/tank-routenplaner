import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSwVersion } from '../public/version.js';

test('Versionsnummer wird aus sw.js gelesen', () => {
  assert.equal(parseSwVersion("const VERSION = 13;\nconst CACHE = `x`;"), 13);
  assert.equal(parseSwVersion('kein Treffer'), null);
  assert.equal(parseSwVersion(null), null);
});

test('sw.js hat eine Versionsnummer und koppelt den Cache daran', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.ok(Number.isInteger(parseSwVersion(sw)));
  assert.match(sw, /const CACHE = `tankplaner-v\$\{VERSION\}`;/);
  assert.match(sw, /'\/version\.js'/);
});
