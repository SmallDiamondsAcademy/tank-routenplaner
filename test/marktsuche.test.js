import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { marktAm, maerkteAm, suchTag } from '../public/hof-maerkte.js';
import { onRequestGet } from '../functions/api/maerkte.js';

const mi = (h = 10, m = 0) => new Date(2026, 11, 23, h, m); // Mittwoch

test('suchTag: heute, morgen, Samstag und Datum', () => {
  const tag = (...a) => suchTag(...a)?.toDateString();
  assert.equal(tag('heute', '', mi()), new Date(2026, 11, 23).toDateString());
  assert.equal(tag('morgen', '', new Date(2026, 11, 31, 22)), new Date(2027, 0, 1).toDateString());
  assert.equal(tag('samstag', '', mi()), new Date(2026, 11, 26).toDateString());
  assert.equal(tag('samstag', '', new Date(2027, 0, 2, 9)), new Date(2027, 0, 2).toDateString()); // Samstag selbst
  assert.equal(tag('datum', '2026-12-30', mi()), new Date(2026, 11, 30).toDateString());
  assert.equal(suchTag('datum', '2026-12-22', mi()), null); // vorbei
  assert.equal(suchTag('datum', '2027-02-31', mi()), null);
  assert.equal(suchTag('datum', '', mi()), null);
});

test('marktAm: Zeiten des Tages, läuft, vorbei, Feiertag, Jahreszeit', () => {
  const heute = suchTag('heute', '', mi());
  assert.equal(marktAm('We 08:00-13:00', heute, mi(10)).jetzt, true);
  assert.equal(marktAm('We 08:00-13:00', heute, mi(13)).vorbei, true);
  assert.equal(marktAm('Th 08:00-13:00', heute, mi()), null);
  assert.equal(marktAm('We 08:00-12:00,14:00-18:00', heute, mi(13)).von.getHours(), 14);
  const abend = marktAm('We 18:00-00:00', heute, mi(20));
  assert.deepEqual([abend.jetzt, abend.bis.getDate()], [true, 24]);
  assert.equal(marktAm('Sa 08:00-13:00', suchTag('samstag', '', mi()), mi()).feiertag, true); // 26.12.
  // Es zählt die Jahreszeit des gesuchten Tages, nicht die von heute.
  assert.equal(marktAm('Apr-Oct Sa 07:00-13:00; Nov-Mar Sa 08:00-13:00', new Date(2027, 4, 8), mi()).von.getHours(), 7);
});

test('maerkteAm: teilt in offen, vorbei und unklar, das Nächste zuerst', () => {
  const m = [
    { id: 'weit', oeffnungszeiten: 'We 08:00-18:00', entfernungKm: 9 },
    { id: 'nah', oeffnungszeiten: 'We 08:00-13:00', entfernungKm: 2 },
    { id: 'zu', oeffnungszeiten: 'We 07:00-09:00', entfernungKm: 1 },
    { id: 'do', oeffnungszeiten: 'Th 08:00-13:00', entfernungKm: 1 },
    { id: 'frei', oeffnungszeiten: 'Sa[1] 08:00-13:00', entfernungKm: 1 },
    { id: 'stand', oeffnungszeiten: null, haendler: [{ plan: 'We 08:00-12:00' }], entfernungKm: 5 },
  ];
  const r = maerkteAm(m, suchTag('heute', '', mi()), mi());
  assert.deepEqual([r.offen, r.vorbei, r.unklar].map((l) => l.map((x) => x.id)), [['nah', 'stand', 'weit'], ['zu'], ['frei']]);
});

test('/api/maerkte: nur Märkte im Umkreis, Fehler ohne Ort', async () => {
  const daten = { 'index.json': { kacheln: { '7_51.5': 1 } }, '7_51.5.json': [
    ['node-1', 51.55, 7.12, { amenity: 'marketplace', name: 'Wochenmarkt Nah', opening_hours: 'We 08:00-13:00' }],
    ['node-2', 51.95, 7.4, { amenity: 'marketplace', name: 'Wochenmarkt Weit', opening_hours: 'We 08:00-13:00' }],
    ['node-3', 51.55, 7.12, { shop: 'farm', name: 'Hof' }],
  ] };
  const env = { ASSETS: { fetch: async (u) => { const d = daten[new URL(u).pathname.split('/').pop()]; return d ? Response.json(d) : new Response('', { status: 404 }); } } };
  const res = await onRequestGet({ request: new Request('https://x/api/maerkte?lat=51.55&lon=7.1&km=5'), env });
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).maerkte.map((m) => m.name), ['Wochenmarkt Nah']);
  assert.equal((await onRequestGet({ request: new Request('https://x/api/maerkte?km=5'), env })).status, 400);
});

test('Marktsuche ist eingebunden, offline dabei und im Datenschutz genannt', () => {
  const lies = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
  assert.match(lies('index.html'), /id="markt"/);
  assert.match(lies('sw.js'), /'\/marktsuche\.js'/);
  assert.match(lies('datenschutz.html'), /tankplaner-markt/);
});
