import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { istSchneezeit, schneitEs, flockenZahl } from '../public/schnee-core.js';

const lies = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

test('Schneezeit: 1. Dezember bis 31. Januar', () => {
  const tag = (j, m, t) => istSchneezeit(new Date(j, m - 1, t, 12));
  assert.equal(tag(2026, 11, 30), false);
  assert.equal(tag(2026, 12, 1), true);
  assert.equal(tag(2026, 12, 25), true);
  assert.equal(tag(2027, 1, 6), true);
  assert.equal(tag(2027, 1, 31), true);
  assert.equal(tag(2027, 2, 1), false);
  assert.equal(tag(2027, 12, 24), true);
});

test('Eigene Wahl geht vor, sonst zählt „weniger Bewegung“', () => {
  assert.equal(schneitEs(null, false), true);
  assert.equal(schneitEs(null, true), false);
  assert.equal(schneitEs('an', true), true);
  assert.equal(schneitEs('aus', false), false);
});

test('Flockenzahl bleibt klein', () => {
  assert.equal(flockenZahl(390, 844), 44);
  assert.equal(flockenZahl(200, 200), 30);
  assert.equal(flockenZahl(3840, 2160), 110);
});

test('Knopf, Skript, Offline-Speicher und Datenschutz kennen den Schnee', () => {
  assert.match(lies('index.html'), /id="schnee-knopf"[^>]*hidden/);
  assert.match(lies('index.html'), /src="\/schnee\.js"/);
  assert.match(lies('sw.js'), /'\/schnee\.js', '\/schnee-core\.js'/);
  assert.match(lies('datenschutz.html'), /Schneefall/);
});
