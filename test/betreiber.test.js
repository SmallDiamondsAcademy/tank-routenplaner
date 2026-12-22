import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { b64url } from '../lib/webpush.js';
import { berichtAus, tagesbericht, melde, ladeGeraete, istRuhe, GERAETE_MAX, geraetAnmelden } from '../lib/betreiber.js';
import { zaehlen, listZaehler } from '../lib/hof-zaehler.js';
import { onRequestGet as betriebGet, onRequestPost as betriebPost } from '../functions/api/betrieb/index.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

function fakeKv() {
  const data = new Map();
  return {
    data,
    async get(k, type) { const e = data.get(k); if (!e) return null; return type === 'json' ? JSON.parse(e.value) : e.value; },
    async put(k, value, opts = {}) { data.set(k, { value, metadata: opts.metadata }); },
    async delete(k) { data.delete(k); },
    async list({ prefix }) {
      return { keys: [...data].filter(([k]) => k.startsWith(prefix)).map(([name, e]) => ({ name, metadata: e.metadata })), list_complete: true };
    },
  };
}
async function abo(name) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return { endpoint: `https://push.example/${name}`, keys: { p256dh: b64url(await crypto.subtle.exportKey('raw', pair.publicKey)), auth: b64url(crypto.getRandomValues(new Uint8Array(16))) } };
}
const req = (body, key = 'geheim') => new Request('https://x/api/betrieb', { headers: { 'x-admin-key': key }, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) });
const neueEnv = () => ({ ALARME: fakeKv(), WUENSCHE_ADMIN_KEY: 'geheim' });
const MITTAG = new Date('2026-12-22T11:00:00Z');
const NACHT = new Date('2026-12-22T01:00:00Z');

test('Push anmelden nur mit Admin-Schlüssel, Probe, abgelaufene Abos fallen weg', async () => {
  const env = neueEnv();
  const a = await abo('a');
  assert.equal((await betriebPost({ request: req({ aktion: 'push-an', subscription: a }, 'falsch!'), env })).status, 401);
  assert.equal((await betriebGet({ request: req(null, ''), env })).status, 401);
  assert.equal((await betriebPost({ request: req({ aktion: 'push-an', subscription: { endpoint: 'http://x' } }), env })).status, 400);
  assert.equal((await betriebPost({ request: req({ aktion: 'push-an', subscription: a }), env })).status, 200);
  await betriebPost({ request: req({ aktion: 'push-an', subscription: a }), env });
  await betriebPost({ request: req({ aktion: 'push-an', subscription: await abo('b') }), env });
  assert.equal((await ladeGeraete(env.ALARME)).length, 2);

  const ziele = [];
  globalThis.fetch = async (url) => { ziele.push(url); return new Response(null, { status: 201 }); };
  assert.equal((await betriebPost({ request: req({ aktion: 'push-probe', endpoint: a.endpoint }), env })).status, 200);
  assert.deepEqual(ziele, [a.endpoint], 'Probe nur an dieses Gerät');

  globalThis.fetch = async (url) => new Response(null, { status: url.endsWith('/a') ? 410 : 201 });
  await melde({ env, request: req() }, { title: 't', body: 'b' }, MITTAG);
  assert.deepEqual((await ladeGeraete(env.ALARME)).map((g) => g.subscription.endpoint), ['https://push.example/b']);
  await betriebPost({ request: req({ aktion: 'push-aus', endpoint: 'https://push.example/b' }), env });
  assert.deepEqual(await ladeGeraete(env.ALARME), []);
  for (let i = 0; i < GERAETE_MAX + 2; i++) await geraetAnmelden(env.ALARME, await abo(i));
  assert.equal((await ladeGeraete(env.ALARME)).length, GERAETE_MAX);
});

test('Nachts kommt nichts, ohne Speicher oder bei Push-Ausfall stört die Nachricht nicht', async () => {
  const env = neueEnv();
  await geraetAnmelden(env.ALARME, await abo('a'));
  let n = 0;
  globalThis.fetch = async () => { n++; throw new Error('aus'); };
  await melde({ env, request: req() }, { title: 't', body: 'b' }, NACHT);
  assert.equal(n, 0);
  await melde({ env, request: req() }, { title: 't', body: 'b' }, MITTAG);
  assert.equal(n, 1);
  await melde({ env: {}, request: req() }, { title: 't', body: 'b' }, MITTAG);
  assert.deepEqual([22, 23, 0, 7, 8, 21].map(istRuhe), [true, true, true, true, false, false]);
});

test('Zusammenfassung: nur bei Neuem, höchstens einmal am Tag', async () => {
  const alt = '2026-12-01T10:00:00Z';
  const neu = '2026-12-22T09:00:00Z';
  const hof = (x) => ({ name: 'Hof', status: 'aktiv', createdAt: alt, updatedAt: alt, ...x });
  const still = berichtAus({ hoefe: [hof(), hof({ druck: true, druckAm: alt })], wuensche: [{ status: 'pruefung', createdAt: alt }], meldungen: new Map() }, MITTAG);
  assert.equal(still.neues, false, 'Altes Offenes allein löst keine Nachricht aus');
  const b = berichtAus({
    hoefe: [hof({ name: 'Sonnenhof', createdAt: neu, updatedAt: neu }), hof({ updatedAt: neu }), hof({ druck: true, druckAm: neu })],
    wuensche: [], meldungen: new Map([['x', { zuletzt: '2026-12-22' }]]),
  }, MITTAG);
  assert.equal(b.neues, true);
  assert.equal(b.text, 'Seit gestern: 1 neuer Hof (Sonnenhof), 1 Hof hat etwas geändert.\nOffen: 1 gemeldeter Hof, 3 Höfe zum Anrufen und Bestätigen, 1 Druck-Anfrage.');

  const env = neueEnv();
  assert.equal(await tagesbericht(env, req(), MITTAG), false, 'ohne Gerät nichts');
  await geraetAnmelden(env.ALARME, await abo('a'));
  await env.ALARME.put('hof:abc123', '{}', { metadata: { n: 'Sonnenhof', o: 'Bochum', s: 'aktiv', c: neu, u: neu } });
  let n = 0;
  globalThis.fetch = async () => { n++; return new Response(null, { status: 201 }); };
  assert.equal(await tagesbericht(env, req(), NACHT), false);
  assert.equal(await tagesbericht(env, req(), MITTAG), true);
  assert.equal(await tagesbericht(env, req(), MITTAG), false);
  assert.equal(n, 1);
});

test('Kennzahlen enthalten nur Summen; QR-Scans je Hof, auch alte Zähler ohne Metadaten', async () => {
  const env = neueEnv();
  await env.ALARME.put('alarm:x', '{}');
  await env.ALARME.put('ampel:v1', JSON.stringify({ gesehen: { x: 1 } }));
  const d = await (await betriebGet({ request: req(), env })).json();
  assert.deepEqual([d.alarme, d.suchen.heute, d.suchen.limit, d.ampel.regionen, d.ampel.zuletzt, d.zeitplan.ampel], [1, 0, 700, 0, null, null]);

  await zaehlen(env.ALARME, 'neu123', 'a', MITTAG);
  await zaehlen(env.ALARME, 'neu123', 'a', MITTAG);
  await env.ALARME.put('qrzahl:alt123', JSON.stringify({ gesamt: 7, monate: { '2026-12': 3 }, arten: {} }));
  const z = await listZaehler(env.ALARME, MITTAG);
  assert.deepEqual([z.get('neu123'), z.get('alt123')], [{ gesamt: 2, monat: 2 }, { gesamt: 7, monat: 3 }]);
  assert.equal((await listZaehler(env.ALARME, new Date('2027-01-05T12:00:00Z'))).get('neu123').monat, 0);
});

test('Anleitung für Höfe: Verweise stimmen, keine Handelsketten', () => {
  const html = readFileSync(new URL('../public/hof-anleitung.html', import.meta.url), 'utf8');
  for (const [, id] of html.matchAll(/href="#([\w-]+)"/g)) assert.ok(html.includes(`id="${id}"`), id);
  assert.doesNotMatch(html, /\b(aldi|lidl|netto|penny|norma|rewe|edeka|kaufland|albert heijn|jumbo)\b/i);
  assert.ok(readFileSync(new URL('../public/hof-eintragen.html', import.meta.url), 'utf8').includes('/hof-anleitung.html#tabelle'));
});
