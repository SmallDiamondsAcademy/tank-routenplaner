import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const lies = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const code = lies('public/groesse.js');
const umgebung = vm.createContext({});
vm.runInContext(code, umgebung);
const { faktor, gilt } = umgebung.goldrouteGroesse;

test('Android größer: Systemschrift zählt mit, Seite wird nie zu schmal', () => {
  assert.equal(faktor(1, 360), 1.15);
  assert.equal(faktor(0.85, 412), 1.15, 'kleinere Systemschrift verkleinert nicht');
  assert.equal(faktor(1.15, 412), 1.32);
  assert.equal(faktor(2, 360), 1.32, 'gedeckelt durch die Bildschirmbreite');
  assert.equal(faktor(1, 280), 1.03);
  assert.equal(faktor(1, 240), 1, 'nie kleiner als bisher');
  assert.equal(faktor(NaN, 412), 1.15);
});

test('Android größer: nur Handys mit Chrome-Technik', () => {
  assert.ok(gilt('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'));
  assert.ok(gilt('Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36'));
  assert.ok(!gilt('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'), 'Tablet');
  assert.ok(!gilt('Mozilla/5.0 (Android 14; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0'));
  assert.ok(!gilt('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'));
});

test('Jede Seite lädt groesse.js gleich nach der viewport-Angabe', () => {
  const seiten = readdirSync(new URL('../public/', import.meta.url)).filter((f) => f.endsWith('.html')).map((f) => `public/${f}`);
  for (const f of [...seiten, 'lib/hof-seite.js']) assert.match(lies(f), /<meta name="viewport"[^>]*>\n\s*<script src="\/groesse\.js"><\/script>/, f);
});
