import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { angebotAnRoute } from '../public/hof-core.js';

globalThis.window ??= new EventTarget();
const { planHtml } = await import('../public/einkauf-frage.js');

const hof = (id, ...p) => ({ id, name: id, ort: '', routeKm: 12, detourMin: 5, oeffnungszeiten: null, produkte: p.map((x) => ({ id: x, sicher: true })) });

test('angebotAnRoute zählt Höfe je Kategorie', () => {
  assert.deepEqual([...angebotAnRoute([hof('a', 'eier', 'obst'), hof('b', 'eier')])], [['eier', 2], ['obst', 1]]);
  assert.equal(angebotAnRoute(null).size, 0);
});

test('Einkaufsplan: Laden, Fehler, leere Auswahl', () => {
  const liste = new Set();
  assert.match(planHtml({ hoefe: null, liste }), /Suche Hofläden/);
  assert.match(planHtml({ hoefe: null, fehler: true, liste }), /nicht geladen/);
  const html = planHtml({ hoefe: [hof('a', 'eier')], liste, plan: { stopps: [], fehlt: [], zu: [] } });
  assert.match(html, /Was möchtest du einkaufen/);
  assert.match(html, /data-produkt="eier"/);
  assert.doesNotMatch(html, /data-produkt="obst"/, 'nur, was es an der Strecke gibt');
});

test('Einkaufsplan: Höfe mit Umweg, unbekannte Öffnungszeiten ehrlich benannt, Namen maskiert', () => {
  const h = hof('<b>Hof', 'eier');
  const html = planHtml({ hoefe: [h], liste: new Set(['eier', 'obst']), plan: { stopps: [{ hof: h, produkte: ['eier'], ankunft: new Date(2026, 11, 22, 10, 0) }], fehlt: ['obst'], zu: [] } });
  assert.match(html, /Ein Hof ist eingeplant, zusammen ca. 5 Min Umweg/);
  assert.match(html, /Öffnungszeiten unbekannt/);
  assert.match(html, /nicht zu bekommen: 🍎 Obst/);
  assert.ok(!html.includes('<b>Hof'));
});

test('Formular fragt vor dem Absenden, und die App lädt das Modul auch offline', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('id="einkauf-frage"') > html.indexOf('id="plan"'));
  assert.ok(html.indexOf('id="einkauf-frage"') < html.indexOf('type="submit"'));
  assert.ok(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8').includes("'/einkauf-frage.js'"));
});

test('Formular: „Losfahren“ ist der Hauptknopf, „Nur planen“ der zweite', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const form = html.slice(html.indexOf('id="plan"'), html.indexOf('</form>', html.indexOf('id="plan"')));
  assert.deepEqual([...form.matchAll(/type="submit" class="([^"]+)"( data-losfahren)?/g)].map((m) => [m[1], Boolean(m[2])]), [['primary', true], ['ghost nur-planen', false]]);
});
