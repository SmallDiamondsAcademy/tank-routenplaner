import { test } from 'node:test';
import assert from 'node:assert/strict';
import { artAus } from '../lib/orte.js';
import { produkteAus } from '../public/hof-produkte.js';
import { kategorieId } from '../public/hof-tabelle.js';
import { parseHof } from '../lib/hoefe.js';
import { parseHoflaeden } from '../lib/hoflaeden.js';
import { hofSeiteHtml } from '../lib/hof-seite.js';
import { hofVoraus, besondererVoraus, einkaufUnterwegs } from '../public/hof-core.js';
import { planeTag } from '../public/genuss-core.js';
import { ersatzHoefe } from '../public/ankunft-core.js';
import { HOLZ_TEXT } from '../public/hof-arten.js';

globalThis.window ??= { addEventListener() {} };
const { popupHtml } = await import('../public/live-hof.js');

const strecke = [[[7.2, 51.48], [7.3, 51.48]], [0, 7]];
const ausKarte = (tags) => parseHoflaeden([{ type: 'node', id: 1, lat: 51.48, lon: 7.25, tags }], ...strecke)[0];

test('Brennholz-Betriebe werden erkannt, Baumärkte, Straßen und Tankstellen nicht', () => {
  for (const t of [{ shop: 'firewood' }, { shop: 'fuel', 'fuel:firewood': 'yes', name: 'Müller' }, { shop: 'yes', name: 'Brennholz Müller' }, { landuse: 'industrial', name: 'Kaminholz Schulte' },
    { office: 'company', name: 'Brennholzhandel Alt' }, { craft: 'sawmill', product: 'firewood', name: 'Sägewerk' }, { shop: 'farm', produce: 'firewood' },
    { shop: 'farm', name: 'Forstbetrieb Grieb', description: 'Brennholzverkauf' }]) assert.equal(artAus(t), 'holz', JSON.stringify(t));
  for (const t of [{ shop: 'doityourself', name: 'Kaminholz und mehr' }, { highway: 'residential', name: 'Brennholzweg' }, { amenity: 'fuel', shop: 'convenience', product: 'firewood' },
    { shop: 'fuel', name: 'Heizöl Meyer' }, { name: 'Brennholzplatz' }, { craft: 'metal_construction', product: 'möbel;Brennholzlager', name: 'Metallbau' }, { shop: 'wood', name: 'Brennholzlager' }, { office: 'company', name: 'Brennholz-Technik Alt' }, { shop: 'yes', name: 'Brennholz AG', brand: 'Kette' }]) assert.equal(artAus(t), null, JSON.stringify(t));
  assert.equal(artAus({ shop: 'farm', description: 'Kartoffeln, Brennholz, Eier', name: 'Hof A' }), 'hofladen');
  assert.equal(artAus({ shop: 'farm', name: 'Hofladen Boeswirth Brennholz' }), 'hofladen');
  assert.equal(artAus({ shop: 'farm', name: 'Hof B', produce: 'Galloway in Mischpaketen, jeden Freitag Zopf, Brennholz in Varianten' }), 'hofladen');
  assert.equal(artAus({ amenity: 'vending_machine', vending: 'firewood' }), 'automat');
});

test('Kaminholz steht als Produkt auf der Einkaufsliste', () => {
  const holz = (t, art) => produkteAus(t, art).find((p) => p.id === 'kaminholz');
  assert.deepEqual(holz({ product: 'firewood;honey' }), { id: 'kaminholz', sicher: true });
  assert.deepEqual(holz({ produce: 'Eier, Brennholz auf gewünschte Länge zugeschnitten' }), { id: 'kaminholz', sicher: true });
  assert.deepEqual(holz({ description: 'Eier und Brennholz' }), { id: 'kaminholz', sicher: false });
  for (const name of ['Holzofenbrot Meyer', 'Bauernhof im Eichholz', 'Brændekilde Gård']) assert.equal(holz({ name }), undefined, name);
  for (const s of ['Kaminholz', 'Brennholz', 'Holz']) assert.equal(kategorieId(s), 'kaminholz', s);
});

test('Brennholz-Betrieb trägt sich ein und erscheint mit Hinweis zu Maß und Trockenheit', () => {
  const { value, error } = parseHof({ name: 'Forsthof Beispiel', art: 'holz', strasse: '', plz: '44787', ort: 'Bochum', lat: 51.48, lng: 7.22, produkte: ['kaminholz'],
    sortiment: [{ produkt: 'Buche, 33 cm, trocken', kategorie: 'Brennholz', preis: '140', einheit: 'Schüttraummeter', hinweis: '' }], oeffnungszeiten: 'nach Absprache', email: 'a@example.de', zustimmung: true });
  assert.equal(error, undefined);
  assert.equal(value.daten.sortiment[0].kategorie, 'kaminholz');
  const [h] = parseHoflaeden([{ type: 'eigen', id: 'abc123', lat: 51.48, lon: 7.22, eigen: { id: 'abc123', ...value.daten } }], ...strecke);
  assert.equal(h.art, 'holz');
  assert.ok(popupHtml(h, new Set()).includes(HOLZ_TEXT));
  assert.ok(hofSeiteHtml({ id: 'abc123', ...value.daten }, { origin: 'https://x' }).includes(HOLZ_TEXT));
});

test('Kaminholz kommt nur auf Wunsch: eingeplant mit Einkaufsliste, sonst kein Tipp, Ausflug oder Ersatz', () => {
  const h = { ...ausKarte({ shop: 'firewood', name: 'Brennholz Müller', opening_hours: '24/7', website: 'https://x.de', description: 'Buche' }), eingetragen: true };
  const liste = new Set(['kaminholz']);
  assert.equal(hofVoraus([h], h.routeKm - 2, liste)?.id, h.id);
  assert.equal(hofVoraus([h], h.routeKm - 2, new Set(['eier'])), null);
  assert.equal(einkaufUnterwegs([h], liste).stopps.length, 1);
  assert.equal(besondererVoraus([h], h.routeKm - 2), null);
  const lage = { point: [7.2, 51.48], weiter: [7.3, 51.48] };
  assert.equal(ersatzHoefe([h], lage).length, 0);
  assert.equal(ersatzHoefe([h], { ...lage, wunsch: liste }).length, 1);
  const tag = { start: [7.25, 51.48], datum: '2027-01-09', now: new Date(2027, 0, 8, 12) };
  assert.ok(!planeTag({ ...tag, hoefe: [h] }).stopps.some((s) => s.item.id === h.id));
});

test('Viele nahe Hofläden verdrängen den Brennholz-Betrieb nicht', () => {
  const els = Array.from({ length: 150 }, (_, i) => ({ type: 'node', id: i, lat: 51.48, lon: 7.2 + i / 10000, tags: { shop: 'farm', name: `Hof ${i}` } }));
  els.push({ type: 'node', id: 999, lat: 51.5, lon: 7.25, tags: { shop: 'firewood', name: 'Brennholz Müller' } });
  const out = parseHoflaeden(els, ...strecke);
  assert.equal(out.length, 101);
  assert.ok(out.some((h) => h.name === 'Brennholz Müller'));
});
