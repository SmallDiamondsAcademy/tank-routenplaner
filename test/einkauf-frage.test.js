import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { angebotAnRoute, einkaufUnterwegs } from '../public/hof-core.js';
import { ART_WAHL, PRODUKTE } from '../public/hof-produkte.js';

globalThis.window ??= new EventTarget();
const { planHtml } = await import('../public/einkauf-frage.js');
const { listeHtml } = await import('../public/hoflaeden.js');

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
  assert.ok(html.indexOf('id="einkauf-frage"') < html.indexOf('type="submit"', html.indexOf('id="plan"')));
  assert.ok(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8').includes("'/einkauf-frage.js'"));
});

test('Formular: „Losfahren“ ist der Hauptknopf, „Nur planen“ der zweite', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const form = html.slice(html.indexOf('id="plan"'), html.indexOf('</form>', html.indexOf('id="plan"')));
  assert.deepEqual([...form.matchAll(/type="submit" class="([^"]+)"( data-losfahren)?/g)].map((m) => [m[1], Boolean(m[2])]), [['primary', true], ['ghost nur-planen', false]]);
});

const art = (id, a, km, extra = {}) => ({ ...hof(id), art: a, routeKm: km, detourKm: 2, ...extra });
const mittwoch = new Date(2026, 11, 16, 9, 0);
const maerkteUndCo = [
  art('imker', 'imkerei', 10), art('senf', 'manufaktur', 20), art('winzer', 'getraenke', 30),
  art('mi-markt', 'markt', 40, { oeffnungszeiten: 'We 08:00-13:00', haendler: [] }),
  art('sa-markt', 'markt', 5, { oeffnungszeiten: 'Sa 08:00-13:00', haendler: [] }),
  art('ohne-zeiten', 'markt', 5, { haendler: [] }),
];

test('Arten sind auswählbar: Wochenmarkt nur, wenn bei der Ankunft Markt ist', () => {
  const nur = (id) => einkaufUnterwegs(maerkteUndCo, new Set([id]), { now: mittwoch, kmh: 60 });
  assert.deepEqual(nur('art-imkerei').stopps.map((s) => s.hof.id), ['imker']);
  assert.deepEqual(nur('art-manufaktur').stopps.map((s) => s.hof.id), ['senf']);
  assert.deepEqual(nur('art-getraenke').stopps.map((s) => s.hof.id), ['winzer']);
  assert.deepEqual(nur('art-markt').stopps.map((s) => s.hof.id), ['mi-markt']);
  const zu = einkaufUnterwegs(maerkteUndCo, new Set(['art-markt']), { now: new Date(2026, 11, 17, 9, 0), kmh: 60 });
  assert.equal(zu.stopps.length, 0);
  assert.match(planHtml({ hoefe: [], liste: new Set(['art-markt']), plan: zu }), /ist dann kein Markt/);
});

test('Alle vier Arten zusammen ergeben vier Stopps; was nicht mehr passt, wird ehrlich benannt', () => {
  const liste = new Set(['art-markt', 'art-imkerei', 'art-manufaktur', 'art-getraenke']);
  const plan = einkaufUnterwegs(maerkteUndCo, liste, { now: mittwoch, kmh: 60 });
  assert.deepEqual(plan.stopps.map((s) => s.hof.id), ['imker', 'senf', 'winzer', 'mi-markt']);
  assert.match(planHtml({ hoefe: [], liste, plan }), /4 Stopps sind eingeplant/);
  const drei = einkaufUnterwegs(maerkteUndCo, liste, { now: mittwoch, kmh: 60, maxStopps: 3 });
  assert.equal(drei.zuviel.length, 1);
  assert.deepEqual(drei.fehlt, []);
  assert.match(planHtml({ hoefe: [], liste, plan: drei }), /passt aber nicht mehr in 3 Stopps/);
});

test('Auswahlliste zeigt die Arten; die Hoftour ohne Wochenmarkt', () => {
  for (const a of ART_WAHL) assert.ok(listeHtml(new Set()).includes(`data-produkt="${a.id}"`));
  assert.doesNotMatch(listeHtml(new Set(), { maerkte: false }), /art-markt/);
});

test('Suche bleibt auch mit voller Liste und vielen Erzeugern schnell', () => {
  const viele = Array.from({ length: 150 }, (_, i) => ({ ...hof(`h${i}`, PRODUKTE[i % PRODUKTE.length].id), art: ['imkerei', 'manufaktur', 'getraenke'][i % 3], routeKm: i, detourKm: i % 7 }));
  const t = performance.now();
  einkaufUnterwegs(viele, new Set([...PRODUKTE, ...ART_WAHL].map((p) => p.id)), { now: mittwoch });
  einkaufUnterwegs(viele, new Set([...ART_WAHL.map((p) => p.id), 'eier', 'obst']), { now: mittwoch });
  assert.ok(performance.now() - t < 3000);
});
