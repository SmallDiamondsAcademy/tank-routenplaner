import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { warenAusKarte, marktAngebot, WAREN } from '../public/markt-waren-core.js';
import { warenHtml } from '../public/markt-waren.js';
import { warenZaehlen, gemeldeteWaren, MELDUNGEN_PRO_TAG } from '../lib/markt-waren.js';
import { onRequestPost } from '../functions/api/markt-waren.js';
import { onRequestGet as maerkte } from '../functions/api/maerkte.js';

function fakeKv() {
  const data = new Map();
  return {
    data,
    async get(k, type) { const v = data.get(k); return v == null ? null : type === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { data.set(k, v); },
  };
}
const kacheln = { 'index.json': { kacheln: { '7_51': 1 } }, '7_51.json': [
  ['node-1', 51.48, 7.21, { amenity: 'marketplace', name: 'Wochenmarkt', opening_hours: 'We 08:00-13:00' }],
  ['node-2', 51.48, 7.21, { shop: 'farm', name: 'Hof' }],
] };
const neuEnv = () => ({ ALARME: fakeKv(), ASSETS: { fetch: async (u) => { const d = kacheln[new URL(u).pathname.split('/').pop()]; return d ? Response.json(d) : new Response('', { status: 404 }); } } });
const sende = (env, body, ip = '1.1.1.1') => onRequestPost({ env, request: new Request('https://x/api/markt-waren', { method: 'POST', headers: { 'cf-connecting-ip': ip }, body: JSON.stringify({ id: 'osm-node-1', lat: 51.48, lng: 7.21, ...body }) }) });

test('Karteneintrag: nur eindeutige Waren', () => {
  const w = (description) => warenAusKarte({ description });
  assert.deepEqual(w('Fleisch und Wurstwaren, Käse, Obst, Gemüse, Brot und Kuchen, Blumen, Fisch'), ['gemuese', 'obst', 'kaese', 'fleisch', 'fisch', 'brot', 'blumen']);
  assert.deepEqual(w('Der Eiermann mit den Kartoffeln: In den 50er Jahren fuhr der deutsche Bauer …'), []);
  assert.deepEqual(w('Der Markt wurde um 1200 durch die Meißener Bischöfe angelegt.'), []);
  assert.deepEqual(w('Mittwochs und samstags Wochenmarkt'), []);
  assert.deepEqual(warenAusKarte({ product: 'vegetables; plants' }), ['gemuese', 'blumen']);
  assert.deepEqual(warenAusKarte({ product: 'second_hand' }), []);
});

test('marktAngebot führt Karte, Erzeuger und Besucher zusammen', () => {
  assert.deepEqual(marktAngebot({ organic: 'yes' }, [{ produkte: ['honig'] }], ['fisch', 'quatsch']), { waren: ['honig', 'fisch'], quellen: ['karte', 'erzeuger', 'besucher'], bio: 'auch' });
  assert.deepEqual(marktAngebot({ organic: 'no' }), { waren: [], quellen: [], bio: '' });
});

test('Eine Ware erscheint erst bei zwei Meldungen und läuft irgendwann ab', async () => {
  const env = neuEnv();
  assert.deepEqual(await warenZaehlen(env.ALARME, 'osm-node-1', ['kaese'], new Date('2026-01-01')), []);
  assert.deepEqual(await warenZaehlen(env.ALARME, 'osm-node-1', ['kaese', 'fisch'], new Date('2026-02-01')), ['kaese']);
  assert.deepEqual(await gemeldeteWaren(env), { 'osm-node-1': ['kaese'] });
  assert.deepEqual(await warenZaehlen(env.ALARME, 'osm-node-1', ['obst'], new Date('2027-12-01')), []);
  assert.deepEqual(await gemeldeteWaren(env), {});
  assert.deepEqual(await gemeldeteWaren({}), {});
});

test('/api/markt-waren: zwei Anschlüsse bestätigen, einer allein nicht', async () => {
  const env = neuEnv();
  const angebot = async () => (await (await maerkte({ request: new Request('https://x/api/maerkte?lat=51.48&lon=7.21&km=5'), env })).json()).maerkte[0].angebot.waren;
  assert.equal((await sende(env, { waren: ['kaese', 'fisch'] })).status, 200);
  assert.equal((await sende(env, { waren: ['kaese'] })).status, 200); // zählt nicht doppelt
  assert.deepEqual(await angebot(), []);
  assert.equal((await sende(env, { waren: ['kaese'] }, '2.2.2.2')).status, 200);
  assert.deepEqual(await angebot(), ['kaese']);
  assert.ok(![...env.ALARME.data].flat().join().includes('1.1.1.1'));
});

test('/api/markt-waren: lehnt Unsinn ab und begrenzt pro Tag', async () => {
  const env = neuEnv();
  assert.equal((await sende(env, { waren: ['autos'] })).status, 400);
  assert.equal((await sende(env, { waren: 'kaese' })).status, 400);
  assert.equal((await sende(env, { id: 'node-1', waren: ['kaese'] })).status, 400);
  assert.equal((await sende(env, { lat: 'x', waren: ['kaese'] })).status, 400);
  assert.equal((await sende(env, { id: 'osm-node-2', waren: ['kaese'] })).status, 404); // Hof, kein Markt
  assert.equal((await sende(env, { id: 'osm-node-99', waren: ['kaese'] })).status, 404);
  assert.equal(env.ALARME.data.size, 0);
  await sende(env, { waren: ['kaese'] });
  const k = [...env.ALARME.data.keys()].find((x) => x.startsWith('wlimit:marktwaren:') && !x.endsWith(':alle'));
  env.ALARME.data.set(k, JSON.stringify(Array(MELDUNGEN_PRO_TAG).fill('osm-node-5')));
  assert.equal((await sende(env, { waren: ['kaese'] })).status, 429);
});

test('Anzeige: Waren mit Quelle, in der Live-Fahrt ohne Knopf', () => {
  const m = { id: 'osm-node-1', name: 'Markt "A"', lat: 51, lng: 7, angebot: { waren: ['kaese'], quellen: ['besucher'], bio: 'auch' } };
  assert.match(warenHtml(m), /Käse[\s\S]*Besuchern[\s\S]*data-markt-waren="osm-node-1"/);
  assert.match(warenHtml(m), /Auch Bio/);
  assert.doesNotMatch(warenHtml(m, { melden: false }), /button/);
  assert.equal(warenHtml({ ...m, angebot: undefined }, { melden: false }), '');
  assert.equal(new Set(WAREN.map((w) => w.id)).size, 15);
  const lies = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
  assert.match(lies('sw.js'), /'\/markt-waren\.js', '\/markt-waren-core\.js'/);
  assert.match(lies('datenschutz.html'), /tankplaner-markt-gemeldet/);
});
