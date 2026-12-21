import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unerlaubtesWort, pruefeTexte, LINK } from '../public/wortfilter.js';
import { netzTeil } from '../lib/wuensche.js';
import { parseHof, LIMIT_GESAMT, AENDERUNGEN_PRO_TAG } from '../lib/hoefe.js';
import { plusTage } from '../public/hof-feste.js';
import { heute } from '../public/hof-specials.js';
import { meldenKnopf } from '../public/hof-melden.js';
import { onRequestPost as eintragen } from '../functions/api/hoefe/index.js';
import { onRequestPost as eigenPost } from '../functions/api/hoefe/eintrag.js';
import { onRequestGet as adminGet, onRequestPost as adminPost } from '../functions/api/hoefe/admin.js';
import { onRequestPost as melden } from '../functions/api/hoefe/melden.js';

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
const special = (titel, text = '') => ({ titel, text, von: heute(), bis: plusTage(heute(), 5) });
const HOF = {
  name: 'Hofladen Sonnenhof', art: 'hofladen', ort: 'Bochum', lat: 51.43, lng: 7.15, produkte: ['eier'],
  email: 'hof@example.de', zustimmung: true, specials: [special('Weihnachtsgänse')], feste: [{ titel: 'Hoffest', datum: heute() }],
};
const post = (body, ip = '1.2.3.4', headers = {}) => new Request('https://x/', { method: 'POST', headers: { 'cf-connecting-ip': ip, ...headers }, body: JSON.stringify(body) });
const ADMIN = { 'x-admin-key': 'geheim' };
const neueEnv = () => ({ ALARME: fakeKv(), WUENSCHE_ADMIN_KEY: 'geheim' });
const index = (env) => JSON.parse(env.ALARME.data.get('hoefe:index')?.value || '[]');
const admin = (env, body) => adminPost({ request: post(body, '9.9.9.9', ADMIN), env });
async function aktiverHof(env) {
  const { id, schluessel } = await (await eintragen({ request: post(HOF), env })).json();
  await admin(env, { id, aktion: 'freischalten' });
  return { id, schluessel };
}

test('Wortfilter erkennt Beleidigungen, auch getarnt', () => {
  for (const t of ['So ein Arschloch', 'Schei\u00dfe hier', 'F1cken', 'f i c k e n', 'fiiicken', 'Scheissssse', 'H.u.r.e.n', 'Hu\u200brensohn', 'Heil Hitler', 'P\u043ern\u043e', 'fick dich', 'Online-Casino Bonus']) {
    assert.ok(unerlaubtesWort(t), t);
  }
});

test('Wortfilter lässt normale Hof-Texte durch', () => {
  for (const t of ['Ochsenschwanz und Schweineschwänze', 'Barsch, Dorsch und Marsch-Lamm', 'Zuchtsau, Eber, Hengst', 'Hanföl aus eigenem Anbau', 'Waffeln und Kaffee',
    'Pfiffikus-Kürbis', 'Nackthafer 5 kg', 'Mist und Kompost', 'Hofladen Fick', 'Hähnchenschenkel, Putenbrust, Eier 10 Stück!', 'Ohne Tierquälerei', 'Idiotensicher grillen',
    'Mo.Di.Mi.Do.Fr 9-18 Uhr', 'a b c d e', 'Essex-Schwein, Sussex-Hühner', 'Käse 100g ab 2,50 €', 'Zigeunersoße mild', 'Bestellung: 0234 123456']) {
    assert.equal(pruefeTexte([t]), null, t);
  }
});

test('Links werden in allen Textfeldern abgelehnt, auch in Preisliste und Specials', () => {
  for (const t of ['billig.shop', 'hxxp://x', 'www.x', 'bit.ly/abc']) assert.ok(LINK.test(t), t);
  assert.ok(parseHof({ ...HOF, strasse: 'www.spam.de' }).error);
  assert.ok(parseHof({ ...HOF, sortiment: [{ produkt: 'Arschloch' }] }).error);
  assert.match(parseHof({ ...HOF, specials: [special('Gänse', 'Scheiße')] }).error, /Special 1: Das Wort/);
  assert.match(parseHof({ ...HOF, feste: [{ titel: 'Hurensohn', datum: heute() }] }).error, /Termin 1: Das Wort/);
  assert.ok(parseHof(HOF).value);
});

test('Muster ohne Lookbehind, sonst startet die App auf älteren iPhones nicht', () => {
  assert.doesNotMatch(readFileSync(new URL('../public/wortfilter.js', import.meta.url), 'utf8'), /\(\?<[!=]/);
});

test('Limits: IPv6 zählt je Anschluss, gespeichert wird nur eine gekürzte Kennung', async () => {
  assert.equal(netzTeil('2001:db8::1'), netzTeil('2001:0db8:0:0:ffff::2'));
  assert.notEqual(netzTeil('2001:db8:0:1::1'), netzTeil('2001:db8:0:2::1'));
  const env = neueEnv();
  await eintragen({ request: post(HOF), env });
  const keys = [...env.ALARME.data.keys()].filter((k) => k.startsWith('wlimit:'));
  assert.equal(keys.length, 2);
  assert.ok(keys.every((k) => /:([0-9a-f]{4}|alle)$/.test(k)), keys.join());
});

test('Flut: höchstens LIMIT_GESAMT neue Höfe am Tag, zu große Anfragen werden abgelehnt', async () => {
  const env = neueEnv();
  let ok = 0;
  let zu = 0;
  for (let i = 0; i < LIMIT_GESAMT + 20; i++) {
    const s = (await eintragen({ request: post(HOF, `10.0.${i}.1`), env })).status;
    if (s === 201) ok++; else if (s === 429) zu++;
  }
  assert.equal(ok, LIMIT_GESAMT);
  assert.equal(zu, 20);
  assert.equal((await eintragen({ request: post({ ...HOF, muell: 'x'.repeat(70_000) }), env: neueEnv() })).status, 400);
});

test('Ein Hof kann seinen Eintrag am Tag nur begrenzt oft speichern, löschen geht immer', async () => {
  const env = neueEnv();
  const { schluessel } = await aktiverHof(env);
  const h = { 'x-hof-schluessel': schluessel };
  for (let i = 0; i < AENDERUNGEN_PRO_TAG; i++) assert.equal((await eigenPost({ request: post(HOF, '1.1.1.1', h), env })).status, 200);
  assert.equal((await eigenPost({ request: post(HOF, '1.1.1.1', h), env })).status, 429);
  assert.equal((await eigenPost({ request: post({ loeschen: true }, '1.1.1.1', h), env })).status, 200);
});

test('Melden: nach drei Anschlüssen sind Specials und Termine weg, der Hof bleibt; der Betreiber entscheidet', async () => {
  const env = neueEnv();
  const { id, schluessel } = await aktiverHof(env);
  const meld = (ip, grund = 'unpassend') => melden({ request: post({ id, grund }, ip), env });
  assert.equal((await meld('5.0.0.1', 'toString')).status, 400);
  assert.equal((await melden({ request: post({ id: 'gibtsnicht', grund: 'falsch' }), env })).status, 404);
  for (let i = 0; i < 4; i++) assert.equal((await meld('5.0.0.1')).status, 200);
  assert.equal(index(env)[0].specials.length, 1, 'ein Anschluss allein genügt nicht');
  await meld('5.0.0.2', 'falsch');
  await meld('5.0.0.3');
  assert.equal(index(env)[0].specials.length, 1, '„Angaben falsch“ zählt nicht für das Ausblenden');
  await meld('5.0.0.4', 'special');
  assert.deepEqual([index(env).length, index(env)[0].specials.length, index(env)[0].feste.length], [1, 0, 0]);
  assert.ok(![...env.ALARME.data].some(([k, v]) => `${k}${v.value}`.includes('5.0.0.')), 'keine IP gespeichert');

  // Neue Specials bleiben ebenfalls verborgen
  await eigenPost({ request: post({ ...HOF, specials: [special('Enten')] }, '1.1.1.1', { 'x-hof-schluessel': schluessel }), env });
  assert.equal(index(env)[0].specials.length, 0);

  const [h] = (await (await adminGet({ request: new Request('https://x/', { headers: ADMIN }), env })).json()).hoefe;
  assert.deepEqual(h.meldung.gruende, { unpassend: 2, falsch: 1, special: 1 });
  assert.equal(h.sofortPause, true);

  await admin(env, { id, aktion: 'sofort-zeigen' });
  assert.equal(index(env)[0].specials[0].titel, 'Enten');
  assert.ok(!env.ALARME.data.has(`hofmeldung:${id}`));
  // Geprüftes können Meldungen nicht erneut ausblenden
  for (const n of [5, 6, 7, 8]) await meld(`5.0.0.${n}`);
  assert.equal(index(env)[0].specials.length, 1);
  // Löschen räumt die Meldungen mit weg
  await admin(env, { id, aktion: 'loeschen' });
  assert.ok(!env.ALARME.data.has(`hofmeldung:${id}`));
});

test('Melden: ein nie bestätigter Hof verschwindet ganz, nach „Alles in Ordnung“ nicht noch einmal', async () => {
  const env = neueEnv();
  const { id, schluessel } = await (await eintragen({ request: post(HOF), env })).json();
  const meld = (ip) => melden({ request: post({ id, grund: 'gibtsnicht' }, ip), env });
  await meld('5.0.0.1');
  await meld('5.0.0.2');
  assert.equal(index(env).length, 1);
  await meld('5.0.0.3');
  assert.equal(index(env).length, 0);
  // Der Hof kann sich nicht selbst wieder einblenden
  await eigenPost({ request: post({ ...HOF, mehr: 'Honig' }, '1.1.1.1', { 'x-hof-schluessel': schluessel }), env });
  assert.equal(index(env).length, 0);
  await admin(env, { id, aktion: 'meldung-erledigt' });
  assert.equal(index(env)[0].mehr, 'Honig');
  for (const n of [4, 5, 6, 7]) await meld(`5.0.0.${n}`);
  assert.equal(index(env).length, 1);
});

test('Melde-Knopf nur bei selbst eingetragenen Höfen', () => {
  assert.equal(meldenKnopf({ id: 'node-1', name: 'X' }), '');
  assert.match(meldenKnopf({ id: 'hof-abc123', name: '<b>', eingetragen: true }), /data-hof-melden="abc123" data-hof-name="&lt;b&gt;"/);
});
