import { test } from 'node:test';
import assert from 'node:assert/strict';
import { artAus } from '../lib/orte.js';
import { istAlkohol, hatAlkohol, artName, artAm, ALKOHOL_TEXT } from '../public/hof-arten.js';
import { produkteAus } from '../public/hof-produkte.js';
import { kategorieId } from '../public/hof-tabelle.js';
import { parseHof } from '../lib/hoefe.js';
import { parseHoflaeden, MAX_GETRAENKE } from '../lib/hoflaeden.js';
import { besondererVoraus, specialVoraus, hofVoraus } from '../public/hof-core.js';
import { hofSeiteHtml } from '../lib/hof-seite.js';
import { heute } from '../public/hof-specials.js';

globalThis.window ??= { addEventListener() {} };
const { popupHtml } = await import('../public/live-hof.js');

const eierlikoer = {
  name: 'Eierlikör Müller', art: 'getraenke', strasse: '', plz: '44787', ort: 'Bochum', lat: 51.48, lng: 7.22,
  produkte: ['getraenke'], sortiment: [{ produkt: 'Eierlikör klassisch', kategorie: 'Likör', preis: '14,90', einheit: '0,5 l', hinweis: '20 % vol' }],
  oeffnungszeiten: 'Abholung nach Absprache', email: 'a@example.de', zustimmung: true,
};

test('Eierlikör-Erzeuger ohne Laden kann sich eintragen und erscheint an der Route', () => {
  const { value, error } = parseHof(eierlikoer);
  assert.equal(error, undefined);
  assert.equal(value.daten.art, 'getraenke');
  assert.equal(value.daten.sortiment[0].kategorie, 'getraenke');
  const [h] = parseHoflaeden([{ type: 'eigen', id: 'abc123', lat: 51.48, lon: 7.22, eigen: { id: 'abc123', ...value.daten } }], [[7.2, 51.48], [7.3, 51.48]], [0, 7]);
  assert.equal(h.art, 'getraenke');
  assert.equal(artName(h), 'Getränke-Erzeuger');
  assert.equal(`Du bist ${artAm(h)} ${h.name}`, 'Du bist beim Getränke-Erzeuger Eierlikör Müller');
  assert.ok(popupHtml(h, new Set()).includes(ALKOHOL_TEXT));
  const seite = hofSeiteHtml({ id: 'abc123', ...value.daten }, { origin: 'https://x' });
  assert.ok(seite.includes(ALKOHOL_TEXT) && seite.includes('Getränke-Erzeuger in Bochum'));
});

test('Kategorien: alte Tabellen mit „Saft & Wein“ passen weiter', () => {
  for (const s of ['Saft & Wein', 'Saft', 'Likör', 'Wein', 'Saft, Wein & Likör', 'getraenke']) assert.equal(kategorieId(s), 'getraenke', s);
});

test('istAlkohol: Getränke ja, Schwein und Weintrauben nein', () => {
  for (const t of ['Eierlikör', 'Riesling trocken', 'Glühwein', 'Apfelwein', 'Weingut Schmitz', 'Obstbrand', 'Edelbrände', 'Craft-Bier', 'Gin', 'Kirschwasser', 'Whisky']) assert.ok(istAlkohol(t), t);
  for (const t of ['Apfelsaft', 'Schweinefleisch', 'Weintrauben', 'Weinessig', 'Bierschinken', 'Weinbergpfirsich', 'Brandenburger Gurken', 'Glühwein alkoholfrei', 'Ingwer', 'Original', 'Rumpsteak', 'Metzgerei', 'Eierlikörkuchen', '']) assert.equal(istAlkohol(t), false, t);
  assert.equal(hatAlkohol({ art: 'getraenke', name: 'Mosterei Apfelglück', sortiment: [{ produkt: 'Apfelsaft' }] }), false);
  assert.equal(hatAlkohol({ id: 'osm-node-1', art: 'getraenke', name: 'Hohenfelser Hof' }), true);
  assert.equal(hatAlkohol({ id: 'osm-node-1', art: 'getraenke', name: 'Mosterei Mack' }), false);
  assert.equal(hatAlkohol({ art: 'hofladen', name: 'Hof Weinhold' }), false); // Familienname
});

test('artAus: Erzeuger ja, Weinhandel, Gasthausbrauerei und Ketten nein', () => {
  for (const t of [
    { craft: 'winery', name: 'Weingut Schmitz' }, { craft: 'distillery', name: 'Brennerei Alt' }, { craft: 'juice_bottler', name: 'Obstkelter Klein' }, { shop: 'alcohol', name: 'Hausbrennerei Kemper' },
    { shop: 'wine', name: 'Winzerhof Kiefer' }, { shop: 'beverages', name: 'Mosterei Apfelglück' }, { craft: 'brewery', shop: 'beverages', name: 'Hofbräu Klein' },
    { shop: 'food', name: 'Likörmanufaktur Ruhr' }]) assert.equal(artAus(t), 'getraenke', t.name);
  for (const t of [
    { craft: 'winery' }, { craft: 'winery', name: 'Insieme Weinbar' }, { craft: 'winery', name: 'Weinkontor' }, { shop: 'wine', name: 'Weinhandlung Rot' }, { craft: 'brewery', name: 'Großbrauerei' }, { shop: 'beverages', name: 'Getränke Hoffmann' },
    { shop: 'wine', name: 'Weingut-Depot', brand: 'Jacques’ Wein-Depot' }, { shop: 'clothes', name: 'Brennerei Mode' }]) assert.equal(artAus(t), null, t.name);
  assert.equal(artAus({ shop: 'farm', name: 'Weingut und Hofladen' }), 'hofladen');
  assert.deepEqual(produkteAus({ craft: 'winery', name: 'Schmitz' }, 'getraenke'), [{ id: 'getraenke', sicher: true }]);
});

test('Live-Fahrt: kein ungefragter Tipp für Alkohol, aber ein Hinweis, wenn Getränke auf der Liste stehen', () => {
  const now = new Date(2026, 11, 23, 12);
  const h = { id: 'w', name: 'Weingut Schmitz', art: 'getraenke', eingetragen: true, bio: true, beschreibung: 'Familienbetrieb', website: 'https://x.de', oeffnungszeiten: 'Mo-Su 08:00-20:00',
    produkte: [{ id: 'getraenke', sicher: true }], sortiment: [], specials: [], routeKm: 13, detourMin: 3, detourKm: 2 };
  assert.equal(besondererVoraus([h], 10, { now }), null);
  assert.equal(besondererVoraus([{ ...h, name: 'Mosterei Apfelglück' }], 10, { now })?.hof.id, 'w');
  assert.equal(hofVoraus([h], 10, new Set(['getraenke']), { now })?.id, 'w');
  const tag = heute(now);
  const sp = (titel) => ({ titel, text: '', von: tag, bis: tag });
  assert.equal(specialVoraus([{ ...h, specials: [sp('Eierlikör')] }], 10, { now }), null);
  assert.equal(specialVoraus([{ ...h, specials: [sp('Eierlikör'), sp('Weihnachtsgänse')] }], 10, { now }).special.titel, 'Weihnachtsgänse');
});

test('Viele Weingüter verdrängen keine Hofläden', () => {
  const els = Array.from({ length: 150 }, (_, i) => ({ type: 'node', id: i, lat: 50, lon: 7 + i / 10000, tags: { craft: 'winery', name: `Weingut ${i}` } }));
  els.push({ type: 'node', id: 999, lat: 50.01, lon: 7.01, tags: { shop: 'farm', name: 'Hofladen' } });
  const out = parseHoflaeden(els, [[7, 50], [7.1, 50]], [0, 8]);
  assert.equal(out.length, MAX_GETRAENKE + 1);
  assert.ok(out.some((h) => h.name === 'Hofladen'));
});
