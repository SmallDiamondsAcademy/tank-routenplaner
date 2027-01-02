import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { VORHABEN, ZULETZT_KEY, reihenfolge, startGruss } from '../public/start.js';
import { erlaubterKey } from '../public/sicherung-core.js';

const lies = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

test('Zuletzt Genutztes steht vorn, Unbekanntes ändert nichts', () => {
  assert.deepEqual(reihenfolge(null), ['tanken', 'ueberraschung', 'kinder', 'hof', 'markt', 'ausflug', 'verschenken']);
  assert.deepEqual(reihenfolge('markt'), ['markt', 'tanken', 'ueberraschung', 'kinder', 'hof', 'ausflug', 'verschenken']);
  assert.deepEqual(reihenfolge('quatsch'), reihenfolge(null));
  assert.deepEqual(reihenfolge('reise'), reihenfolge(null));
});

test('Der Reiseplan steht fest ganz oben und nicht noch einmal in der Liste', () => {
  const html = lies('index.html');
  assert.equal(html.split('data-los="reise"').length, 2);
  assert.ok(html.indexOf('data-los="reise"') < html.indexOf('id="start-geschenk"'));
});

test('Gruß passt zur Tageszeit und geht auch ohne Namen', () => {
  assert.equal(startGruss('Kim', 20), 'Guten Abend, Kim. Schön, dass du da bist.');
  assert.equal(startGruss('', 8), 'Guten Morgen. Schön, dass du da bist.');
  assert.equal(startGruss('', 2), 'Hallo. Schön, dass du da bist.');
  assert.equal(startGruss('Kim', 20, 2027), 'Guten Abend, Kim. Auf ein goldenes 2027!');
});

test('Jeder Wunsch hat einen Knopf und ein Ziel, das es gibt', () => {
  const html = lies('index.html');
  for (const [id, v] of Object.entries(VORHABEN)) {
    assert.ok(html.includes(`data-los="${id}"`), id);
    if (v.tab) assert.ok(html.includes(`id="tab-${v.tab}"`), id);
    if (v.ziel) assert.ok(html.includes(`id="${v.ziel.slice(1)}"`), id);
  }
  assert.ok(lies('genuss.js').includes(VORHABEN.verschenken.hash));
  assert.ok(lies('genuss.js').includes(VORHABEN.ausflug.ereignis));
});

test('Offline-Speicher, Datenschutz und Sicherung kennen die Startseite', () => {
  for (const f of ['start.js', 'start.css', 'start/sommer.webp', 'start/winter.webp']) {
    assert.ok(lies('sw.js').includes(`'/${f}'`), f);
    assert.ok(existsSync(new URL(`../public/${f}`, import.meta.url)), f);
  }
  assert.ok(lies('datenschutz.html').includes(ZULETZT_KEY));
  assert.ok(erlaubterKey(ZULETZT_KEY));
});
