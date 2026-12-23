import { test, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { erlaubteSeite, linkGefunden, seiteLaden, bestaetigen, bestaetigungPruefen, PRUEFUNGEN_PRO_TAG } from '../lib/hof-bestaetigung.js';
import { clearMemoryCache } from '../lib/cache.js';
import { hofSeiteHtml } from '../lib/hof-seite.js';
import { bestaetigtSchild } from '../public/hof-core.js';
import { onRequestPost as eintragen } from '../functions/api/hoefe/index.js';
import { onRequestPost as eigenPost } from '../functions/api/hoefe/eintrag.js';
import { onRequestGet as adminGet, onRequestPost as adminPost } from '../functions/api/hoefe/admin.js';

const realFetch = globalThis.fetch;
beforeEach(() => clearMemoryCache());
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
const HOF = { name: 'Hof Müller', ort: 'Bochum', lat: 51.43, lng: 7.15, produkte: ['eier'], email: 'hof@example.de', zustimmung: true, osm: 'node-77', website: 'https://eigene-seite.de' };
const post = (body, headers = {}) => new Request('https://goldroute.smalldiamonds.de/', { method: 'POST', headers: { 'cf-connecting-ip': '1.2.3.4', ...headers }, body: JSON.stringify(body) });
const neueEnv = () => ({ ALARME: fakeKv(), WUENSCHE_ADMIN_KEY: 'geheim' });
const index = (env) => JSON.parse(env.ALARME.data.get('hoefe:index')?.value || '[]');
const admin = async (env, body) => (await adminPost({ request: post(body, { 'x-admin-key': 'geheim' }), env })).json();
const neu = async (env, hof = HOF) => (await eintragen({ request: post(hof), env })).json();
const eigen = async (env, s, body) => { const r = await eigenPost({ request: post(body, { 'x-hof-schluessel': s }), env }); return { status: r.status, ...await r.json() }; };
const htmlAntwort = (t) => new Response(t, { headers: { 'content-type': 'text/html' } });
const link = (id) => `<a class="x" href="https://goldroute.smalldiamonds.de/hof/hof-mueller-${id}">Goldroute</a>`;

// OpenStreetMap kennt den Hof mit `web`; `seiten` sind die Webseiten im Internet.
function internet({ web = 'https://hof-mueller.de/', lat = 51.4301, seiten = {} }) {
  const abrufe = [];
  globalThis.fetch = async (url) => {
    if (/interpreter/.test(url)) return Response.json({ elements: [{ type: 'node', id: 77, lat, lon: 7.15, tags: { shop: 'farm', ...(web ? { website: web } : {}) } }] });
    abrufe.push(url);
    return seiten[url] ? htmlAntwort(seiten[url]) : new Response('weg', { status: 404 });
  };
  return abrufe;
}

test('Nur öffentliche Webadressen werden abgerufen, nie die Goldroute selbst', () => {
  for (const u of ['http://127.0.0.1/', 'http://[::1]/', 'http://2130706433/', 'https://localhost/', 'https://x.internal/', 'https://a.de:8080/', 'https://u:p@a.de/', 'ftp://a.de/', 'javascript:1',
    'https://goldroute.smalldiamonds.de/hof/x-abc123', 'https://vorschau.tank-routenplaner.pages.dev/', 'https://eigen.example/']) {
    assert.equal(erlaubteSeite(u, 'eigen.example'), null, u);
  }
  assert.ok(erlaubteSeite('https://www.hof-mueller.de/laden'));
});

test('Umleitungen werden einzeln geprüft', async () => {
  const zu = (ziel) => async (url) => (url === 'https://a.de/' ? new Response(null, { status: 301, headers: { location: ziel } }) : htmlAntwort('ok'));
  assert.equal((await seiteLaden('https://a.de/', { fetchImpl: zu('https://www.a.de/') })).url, 'https://www.a.de/');
  assert.equal(await seiteLaden('https://a.de/', { fetchImpl: zu('http://10.0.0.1/') }), null);
  assert.equal(await seiteLaden('https://a.de/', { fetchImpl: zu('https://goldroute.smalldiamonds.de/hof/x-abc123') }), null);
  assert.equal(await seiteLaden('https://a.de/', { fetchImpl: zu('https://a.de/') }), null, 'Endlosschleife');
});

test('Link-Suche: nur ein echter Link zur Seite genau dieses Hofs', () => {
  assert.ok(linkGefunden(link('abc123'), 'abc123'));
  assert.ok(linkGefunden("<IFRAME src='https://tank-routenplaner.pages.dev/hof/alter-name-abc123/einbetten'></IFRAME>", 'abc123'));
  assert.ok(linkGefunden('<a href=https://goldroute.smalldiamonds.de/hof/x-abc123?a=1&amp;b=2>x</a>', 'abc123'));
  for (const h of [link('fremd99'), `<!-- ${link('abc123')} -->`, `<script>var a='${link('abc123')}'</script>`, 'https://goldroute.smalldiamonds.de/hof/x-abc123',
    '<a href="https://evil.de/hof/x-abc123">x</a>', '<a href="https://goldroute.smalldiamonds.de.evil.de/hof/x-abc123">x</a>',
    '<a rel="nofollow ugc" href="https://goldroute.smalldiamonds.de/hof/x-abc123">x</a>', '<a href="https://goldroute.smalldiamonds.de/?u=/hof/x-abc123">x</a>', '<a href="http://%">x</a>']) {
    assert.equal(linkGefunden(h, 'abc123'), false, h);
  }
});

test('Webseite aus OpenStreetMap: Hof bestätigt sich selbst und ersetzt erst dann den Karteneintrag', async () => {
  const env = neueEnv();
  const { id, schluessel } = await neu(env);
  assert.equal(index(env)[0].bestaetigt, false);
  internet({ seiten: { 'https://hof-mueller.de/': 'noch nichts' } });
  const nein = await eigen(env, schluessel, { webseitePruefen: true });
  assert.equal(nein.ergebnis, 'nein');
  assert.match(nein.text, /hof-mueller\.de haben wir den Link noch nicht gefunden.*eigene-seite\.de konnten wir nicht öffnen/);
  internet({ seiten: { 'https://hof-mueller.de/': link(id) } });
  const ja = await eigen(env, schluessel, { webseitePruefen: true });
  assert.equal(ja.ergebnis, 'bestaetigt');
  assert.equal(ja.hof.bestaetigt.art, 'webseite');
  assert.equal(index(env)[0].bestaetigt, true);
  assert.ok(!JSON.stringify(index(env)).includes('stand'));
});

test('Selbst genannte Webseite reicht nicht: Der Betreiber vergleicht', async () => {
  const env = neueEnv();
  const { id, schluessel } = await neu(env);
  internet({ seiten: { 'https://eigene-seite.de/': link(id) } });
  const r = await eigen(env, schluessel, { webseitePruefen: true });
  assert.equal(r.ergebnis, 'vormerken');
  assert.equal(index(env)[0].bestaetigt, false);
  const [h] = (await (await adminGet({ request: new Request('https://x/api', { headers: { 'x-admin-key': 'geheim' } }), env })).json()).hoefe;
  assert.equal(h.webFund.url, 'https://eigene-seite.de/');
  assert.equal(h.daten.name, 'Hof Müller');
  // Andere Webseite eingetragen: Der alte Fund gilt nicht mehr.
  assert.equal((await eigen(env, schluessel, { ...HOF, website: 'https://andere.de' })).hof.webFund, null);
});

test('Karteneintrag weit weg: seine Webseite zählt nicht', async () => {
  const env = neueEnv();
  const { id, schluessel } = await neu(env, { ...HOF, website: '' });
  internet({ lat: 51.6, seiten: { 'https://hof-mueller.de/': link(id) } });
  assert.equal((await eigen(env, schluessel, { webseitePruefen: true })).ergebnis, 'nein');
});

test('Anruf: Betreiber bestätigt und nimmt zurück; ohne Schlüssel geht es nicht', async () => {
  const env = neueEnv();
  const { id } = await neu(env);
  assert.equal((await adminPost({ request: post({ id, aktion: 'bestaetigen' }), env })).status, 401);
  assert.equal((await admin(env, { id, aktion: 'bestaetigen' })).hof.bestaetigt.art, 'anruf');
  assert.equal(index(env)[0].bestaetigt, true);
  assert.equal((await admin(env, { id, aktion: 'bestaetigung-weg' })).hof.bestaetigt, null);
  assert.equal(index(env)[0].bestaetigt, false);
  await admin(env, { id, aktion: 'sperren' });
  assert.equal((await admin(env, { id, aktion: 'bestaetigen' })).hof.status, 'abgelehnt', 'ausgeblendet bleibt ausgeblendet');
});

test('Bestätigung verfällt, wenn daraus ein anderer Hof wird, auch in kleinen Schritten', async () => {
  const env = neueEnv();
  const { id, schluessel } = await neu(env, { ...HOF, osm: '' });
  await admin(env, { id, aktion: 'bestaetigen' });
  const ok = await eigen(env, schluessel, { ...HOF, osm: '', name: 'HOF  Müller', lat: 51.436, website: 'https://neu.de', beschreibung: 'Neu' });
  assert.ok(ok.hof.bestaetigt);
  assert.equal((await eigen(env, schluessel, { ...HOF, osm: '', lat: 51.442 })).hof.bestaetigt, null, 'zweiter Schritt über 1 km');
  const h = bestaetigen({ daten: { name: 'A', ort: 'B', lat: 51, lng: 7 } }, 'anruf');
  for (const x of [{ name: 'C' }, { ort: 'C' }, { osm: 'node-5' }]) assert.equal(bestaetigungPruefen({ ...h, daten: { ...h.daten, ...x } }).bestaetigt, null);
});

test('Falscher Hof war zuerst da: Der echte kommt über seine Webseite trotzdem rein', async () => {
  const env = neueEnv();
  await neu(env);
  const echt = await neu(env);
  assert.equal(echt.status, 'pruefung');
  internet({ seiten: { 'https://hof-mueller.de/': link(echt.id) } });
  const r = await eigen(env, echt.schluessel, { webseitePruefen: true });
  assert.deepEqual([r.ergebnis, r.hof.status, r.hof.grund], ['bestaetigt', 'aktiv', '']);
  // Ein dritter mit demselben Karteneintrag bestätigt sich nicht mehr von selbst.
  const dritter = await neu(env);
  internet({ seiten: { 'https://hof-mueller.de/': link(dritter.id) } });
  assert.equal((await eigen(env, dritter.schluessel, { webseitePruefen: true })).ergebnis, 'vormerken');
});

test('Prüfungen sind je Hof und Tag begrenzt', async () => {
  const env = neueEnv();
  const { schluessel } = await neu(env);
  internet({});
  for (let i = 0; i < PRUEFUNGEN_PRO_TAG; i++) assert.equal((await eigen(env, schluessel, { webseitePruefen: true })).status, 200);
  assert.equal((await eigen(env, schluessel, { webseitePruefen: true })).status, 429);
});

test('Schild in App und Hof-Seite', () => {
  assert.equal(bestaetigtSchild({ eingetragen: false }), '');
  assert.match(bestaetigtSchild({ eingetragen: true, bestaetigt: true }), /✓ Bestätigter Erzeuger/);
  assert.match(bestaetigtSchild({ eingetragen: true }), /noch nicht bestätigt/);
  const h = { id: 'abc123', name: 'Hof Müller', ort: 'Bochum', lat: 51, lng: 7, produkte: [] };
  assert.match(hofSeiteHtml(h, { origin: 'https://x' }), /Noch nicht bestätigt/);
  assert.match(hofSeiteHtml({ ...h, bestaetigt: true }, { origin: 'https://x' }), /✓ Bestätigter Erzeuger/);
});
