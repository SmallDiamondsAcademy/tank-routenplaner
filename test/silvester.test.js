import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import '../public/festkleid.js';
import { neuesJahr, countdown, silvesterGruss, STRASSE, aufStrasse, deckend, BILD } from '../public/silvester-core.js';

const lies = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const am = (j, m, t, ...uhr) => new Date(j, m - 1, t, ...(uhr.length ? uhr : [12]));

test('Silvesterzeit: 30. Dezember bis 1. Januar, danach Januarkleid, jedes Jahr', () => {
  const { istSilvesterzeit, istJanuarzeit, istAbend } = globalThis.goldrouteFest;
  const soll = [[2026, 12, 29, false], [2026, 12, 30, true], [2027, 1, 1, true], [2027, 1, 2, false], [2027, 7, 1, false], [2027, 12, 31, true]];
  for (const [j, m, t, an] of soll) assert.equal(istSilvesterzeit(am(j, m, t)), an, `${t}.${m}.${j}`);
  for (const [m, t, an] of [[1, 1, false], [1, 2, true], [1, 31, true], [2, 1, false], [12, 31, false]]) assert.equal(istJanuarzeit(am(2027, m, t)), an, `${t}.${m}.`);
  for (const [h, an] of [[6, true], [7, false], [16, false], [17, true]]) assert.equal(istAbend(am(2027, 1, 5, h)), an, `${h} Uhr`);
});

test('Countdown zählt bis Mitternacht und endet dort', () => {
  assert.deepEqual(countdown(am(2026, 12, 30, 15, 0, 0)), { tage: 1, std: 9, min: 0, sek: 0 });
  assert.deepEqual(countdown(am(2026, 12, 31, 23, 59, 59)), { tage: 0, std: 0, min: 0, sek: 1 });
  assert.equal(countdown(am(2027, 1, 1, 0, 0, 0)), null);
  assert.equal(neuesJahr(am(2026, 12, 31)), 2027);
  assert.equal(neuesJahr(am(2027, 1, 1)), 2027);
});

test('Gruß vor und nach Mitternacht, auch ohne Namen', () => {
  assert.equal(silvesterGruss(am(2026, 12, 31), 'Kim', 'Guten Abend'), 'Guten Abend, Kim. Komm gut ins neue Jahr.');
  assert.equal(silvesterGruss(am(2027, 1, 1), 'Kim', 'Hallo'), 'Frohes neues Jahr, Kim!');
  assert.equal(silvesterGruss(am(2027, 1, 1), '', 'Hallo'), 'Frohes neues Jahr!');
});

test('Autolichter bleiben auf der Straße, auch an den Enden', () => {
  for (const stueck of STRASSE) {
    const [x, y] = stueck[0];
    assert.deepEqual([aufStrasse(stueck, -1).x, aufStrasse(stueck, 0).y], [x, y]);
    assert.ok(Math.abs(aufStrasse(stueck, 2).x - stueck.at(-1)[0]) < 0.01);
  }
  const lage = deckend(390, 577, 0.63, 1);
  assert.ok(lage.x <= 0 && lage.x + BILD.w * lage.s >= 390 - 0.01);
  assert.ok(lage.y <= 0.01 && lage.y + BILD.h * lage.s >= 577 - 0.01);
});

test('Seite und Offline-Speicher kennen das Silvesterkleid', () => {
  for (const f of ['festkleid.js', 'silvester.js', 'silvester-core.js', 'silvester.css', 'feuerwerk.js', 'start/silvester.webp', 'januar.css', 'start/januar-tag.webp', 'start/januar-abend.webp', 'start/januar-tag-breit.webp', 'start/januar-abend-breit.webp']) {
    assert.ok(lies('sw.js').includes(`'/${f}'`), f);
    assert.ok(existsSync(new URL(`../public/${f}`, import.meta.url)), f);
  }
  assert.match(lies('index.html'), /<script src="\/festkleid\.js"><\/script>/);
  assert.match(lies('index.html'), /id="silvester"[^>]*hidden/);
  assert.match(lies('datenschutz.html'), /Feuerwerk an Silvester/);
});
