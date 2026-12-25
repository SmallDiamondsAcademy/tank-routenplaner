import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tagWert, meldungPruefen, meldungAus, planAusTagen, zeitenMeldbar } from '../public/hof-zeiten-core.js';
import { zeitenFrageHtml } from '../public/hof-zeiten.js';
import { zeitenText, offenJetzt, statusZeile } from '../public/hof-core.js';
import { bestaetigt, zeitenZaehlen, gemeldeteZeiten, MELDUNGEN_PRO_TAG } from '../lib/hof-zeiten.js';
import { onRequestPost } from '../functions/api/hof-zeiten.js';
import { onRequestGet as umkreis } from '../functions/api/hof-umkreis.js';
import { onRequestPost as anRoute } from '../functions/api/hoflaeden.js';
import { onRequestGet as genuss } from '../functions/api/genuss.js';

function fakeKv() {
  const data = new Map();
  return {
    data,
    async get(k, type) { const v = data.get(k); return v == null ? null : type === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { data.set(k, v); },
  };
}
const kacheln = { 'index.json': { kacheln: { '7_51': 1 } }, '7_51.json': [
  ['node-1', 51.48, 7.21, { shop: 'farm', name: 'Hof ohne Zeiten' }],
  ['node-2', 51.48, 7.21, { shop: 'farm', name: 'Hof mit Zeiten', opening_hours: 'Sa 08:00-13:00' }],
  ['node-3', 51.48, 7.21, { craft: 'beekeeper', name: 'Imkerei Muster' }],
  ['node-4', 51.48, 7.21, { amenity: 'marketplace', name: 'Wochenmarkt' }],
  ['node-5', 51.48, 7.21, { amenity: 'vending_machine', vending: 'milk', name: 'Milchautomat' }],
] };
const neuEnv = () => ({ ALARME: fakeKv(), ASSETS: { fetch: async (u) => { const p = new URL(u).pathname; const d = p.startsWith('/orte/') ? kacheln[p.split('/').pop()] : p.endsWith('index.json') ? { kacheln: { '7_51': 0 } } : null; return d ? Response.json(d) : new Response('', { status: 404 }); } } });
const sende = (env, body, ip = '1.1.1.1') => onRequestPost({ env, request: new Request('https://x/api/hof-zeiten', { method: 'POST', headers: { 'cf-connecting-ip': ip }, body: JSON.stringify({ id: 'osm-node-1', lat: 51.48, lng: 7.21, ...body }) }) });
const hofAus = async (env, id = 'osm-node-1') => (await (await umkreis({ env, request: new Request('https://x/api/hof-umkreis?lat=51.48&lon=7.21&km=5') })).json()).hoflaeden.find((h) => h.id === id);
const GANZ = { Mo: [], Tu: [['09:00', '18:00']], We: [['09:00', '18:00']], Th: [['09:00', '18:00']], Fr: [['14:00', '18:00'], ['09:00', '12:00']], Sa: [['08:00', '13:00']], Su: [] };

test('Zeiten eines Tages prüfen', () => {
  assert.equal(tagWert([['14:00', '18:00'], ['09:00', '12:00']]), '09:00-12:00,14:00-18:00');
  assert.equal(tagWert([]), 'zu');
  assert.equal(tagWert([['10:00', '00:00']]), '10:00-24:00');
  for (const f of [[['18:00', '09:00']], [['9:00', '18:00']], [['09:00', '12:00'], ['11:00', '13:00']], [['24:00', '24:00']], [['<b>', '18:00']], 'x', Array(3).fill(['09:00', '10:00'])]) assert.equal(tagWert(f), null);
  assert.equal(meldungPruefen({ Mo: [], Su: [] }), null);
  assert.equal(meldungPruefen({ Xx: [['09:00', '18:00']] }), null);
  assert.deepEqual(meldungPruefen({ Sa: [['08:00', '13:00']], Su: [] }), { Sa: '08:00-13:00', Su: 'zu' });
});

test('Formular: nur Bekanntes, übrige Tage nur auf Wunsch zu', () => {
  const z = { tage: ['Sa'], von: '08:00', bis: '13:00' };
  const leer = { tage: [], von: '', bis: '' };
  assert.deepEqual(meldungAus([z, leer]).tage, { Sa: [['08:00', '13:00']] });
  assert.equal(Object.keys(meldungAus([z], { restZu: true }).tage).length, 7);
  assert.equal(planAusTagen(meldungPruefen(meldungAus([], { rund: true }).tage)).plan, '24/7');
  for (const x of [leer, { ...z, tage: [] }, { ...z, bis: '' }, { ...z, bis: '07:00' }]) assert.ok(meldungAus([x]).fehler);
  assert.ok(meldungAus([z, z]).fehler);
});

test('Plan: geschlossene und unbekannte Tage bleiben unterscheidbar', () => {
  assert.deepEqual(planAusTagen({ Mo: '09:00-18:00', Tu: '09:00-18:00', Sa: '08:00-13:00', Su: 'zu' }),
    { plan: 'Mo,Tu 09:00-18:00; Sa 08:00-13:00; Su off', fehlt: ['We', 'Th', 'Fr'] });
  assert.equal(planAusTagen({ Su: 'zu' }), null);
});

test('Es gilt, was zuletzt zweimal gleich gemeldet wurde', () => {
  const m = (...w) => w.map((x) => [x, '2026-12-25']); // neueste zuerst
  assert.equal(bestaetigt(m('a')), null);
  assert.equal(bestaetigt(m('a', 'b')), null);
  assert.equal(bestaetigt(m('b', 'a', 'a')), 'a'); // eine abweichende Meldung ändert nichts
  assert.equal(bestaetigt(m('b', 'b', 'a', 'a', 'a')), 'b');
});

test('Zwei gleiche Meldungen von verschiedenen Anschlüssen machen die Zeiten sichtbar', async () => {
  const env = neuEnv();
  assert.equal((await sende(env, { tage: GANZ })).status, 200);
  assert.equal((await sende(env, { tage: GANZ })).status, 200); // derselbe Anschluss zählt nicht doppelt
  assert.equal((await hofAus(env)).oeffnungszeiten, null);
  await sende(env, { tage: { Sa: [['08:00', '13:00']] } }, '2.2.2.2');
  let h = await hofAus(env);
  assert.equal(h.oeffnungszeiten, null);
  assert.equal(zeitenText(h), 'Sa 08:00–13:00 (laut Besuchern, übrige Tage nicht bekannt)');
  assert.equal(offenJetzt(h.oeffnungszeiten), null);
  assert.equal(statusZeile(h), '');
  assert.ok(zeitenMeldbar(h));
  await sende(env, { tage: GANZ }, '3.3.3.3');
  h = await hofAus(env);
  assert.equal(h.oeffnungszeiten, 'Mo off; Tu-Th 09:00-18:00; Fr 09:00-12:00,14:00-18:00; Sa 08:00-13:00; Su off');
  assert.match(zeitenText(h), /So zu · laut Besuchern$/);
  assert.equal(offenJetzt(h.oeffnungszeiten, new Date(2027, 0, 12, 10)), true);
  assert.equal(offenJetzt(h.oeffnungszeiten, new Date(2027, 0, 11, 10)), false);
  assert.match(statusZeile(h, new Date(2027, 0, 12, 10)), /bis 18:00/);
  // auch an der Route und in Genussrouten
  const route = await (await anRoute({ env, request: new Request('https://x/', { method: 'POST', body: JSON.stringify({ coords: [[7.2, 51.48], [7.22, 51.48]], distanceKm: 2 }) }) })).json();
  assert.ok(route.hoflaeden.find((x) => x.id === 'osm-node-1').zeitenBesucher);
  const g = await (await genuss({ env, request: new Request('https://x/api/genuss?lat=51.48&lon=7.21') })).json();
  assert.ok(g.hoflaeden.find((x) => x.id === 'osm-node-1').zeitenBesucher);
  // gespeichert ist nichts zur Person
  assert.doesNotMatch(JSON.stringify([...env.ALARME.data]), /\d\.\d\.\d\.\d/);
});

test('Meldungen verfallen, Zeiten aus der Karte gehen vor', async () => {
  const env = neuEnv();
  await zeitenZaehlen(env.ALARME, 'osm-node-1', { Sa: '08:00-13:00' }, new Date('2025-01-01'));
  assert.equal(await zeitenZaehlen(env.ALARME, 'osm-node-1', { Sa: '08:00-13:00' }, new Date('2026-12-25')), null);
  env.ALARME.data.set('hofzeiten-index', JSON.stringify({ 'osm-node-2': { plan: '24/7', fehlt: [] } }));
  const h = await hofAus(env, 'osm-node-2');
  assert.equal(h.oeffnungszeiten, 'Sa 08:00-13:00');
  assert.equal(h.zeitenBesucher, undefined);
  assert.deepEqual(await gemeldeteZeiten({}), {});
});

test('Automat: bestätigt rund um die Uhr statt nur angenommen', async () => {
  const env = neuEnv();
  const { tage } = meldungAus([], { rund: true });
  for (const ip of ['1.1.1.1', '2.2.2.2']) assert.equal((await sende(env, { id: 'osm-node-5', tage }, ip)).status, 200);
  assert.equal(zeitenText(await hofAus(env, 'osm-node-5')), '24/7, rund um die Uhr · laut Besuchern');
});

test('/api/hof-zeiten: lehnt Unsinn ab und begrenzt pro Tag', async () => {
  const env = neuEnv();
  const tage = { Sa: [['08:00', '13:00']] };
  assert.equal((await sende(env, { tage: { Sa: 'immer' } })).status, 400);
  assert.equal((await sende(env, {})).status, 400);
  assert.equal((await sende(env, { id: 'hof-abc', tage })).status, 400);
  assert.equal((await sende(env, { lat: 'x', tage })).status, 400);
  assert.equal((await sende(env, { id: 'osm-node-99', tage })).status, 404);
  assert.equal((await sende(env, { id: 'osm-node-4', tage })).status, 404); // Markt
  assert.equal((await sende(env, { id: 'osm-node-2', tage })).status, 409); // hat schon Zeiten
  assert.equal((await sende(env, { id: 'osm-node-3', tage })).status, 409); // Imkerei
  assert.equal(env.ALARME.data.size, 0);
  await sende(env, { tage });
  const k = [...env.ALARME.data.keys()].find((x) => x.startsWith('wlimit:hofzeiten:') && !x.endsWith(':alle'));
  env.ALARME.data.set(k, JSON.stringify(Array(MELDUNGEN_PRO_TAG).fill('osm-node-7')));
  assert.equal((await sende(env, { tage })).status, 429);
});

test('Frage erscheint nur, wo Zeiten fehlen', () => {
  const h = { id: 'osm-node-1', art: 'hofladen', name: 'Hof "A"', lat: 51, lng: 7, oeffnungszeiten: null };
  assert.match(zeitenFrageHtml(h), /Weißt du, wann hier offen ist\?/);
  assert.doesNotMatch(zeitenFrageHtml(h), /"A"/);
  assert.match(zeitenFrageHtml({ ...h, oeffnungszeiten: '24/7', zeitenBesucher: true }), /stimmen nicht/);
  for (const x of [{ oeffnungszeiten: 'Sa 08:00-13:00' }, { id: 'hof-abc' }, { art: 'imkerei' }]) assert.equal(zeitenFrageHtml({ ...h, ...x }), '');
  const lies = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
  assert.match(lies('sw.js'), /'\/hof-zeiten\.js', '\/hof-zeiten-core\.js'/);
  assert.match(lies('datenschutz.html'), /tankplaner-zeiten-gemeldet/);
  assert.doesNotMatch(lies('live-hof.js'), /zeitenFrageHtml/);
});
