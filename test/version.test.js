import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSwVersion } from '../public/version.js';
import { versionText } from '../public/update-core.js';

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

test('Anzeige: 1.0 ist der Start als Goldroute (intern 49), danach zählt es hinten hoch', () => {
  assert.deepEqual([48, 49, 50, 59].map(versionText), ['0.48', '1.0', '1.1', '1.10']);
});
