import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KATEGORIEN, parseWunsch, toMeta, fromMeta, toggleStimme, isAdmin } from '../lib/wuensche.js';
import { onRequestGet as liste, onRequestPost as einreichen } from '../functions/api/wuensche/index.js';
import { onRequestPost as stimme } from '../functions/api/wuensche/stimme.js';
import { onRequestGet as adminListe, onRequestPost as admin } from '../functions/api/wuensche/admin.js';
import { neuigkeiten, filtern, mitWartenden } from '../public/wuensche.js';
import { clearMemoryCache } from '../lib/cache.js';
import { KATEGORIE_TEXT, aehnliche, erzeugerTitel, ohneBetriebsart } from '../public/wuensche-core.js';
import { NEUHEITEN } from '../public/neuheiten.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });

// KV-Speicher im Speicher, mit Metadaten wie bei Cloudflare.
function fakeKv() {
  const data = new Map();
  return {
    data,
    async get(k, type) { const e = data.get(k); if (!e) return null; return type === 'json' ? JSON.parse(e.value) : e.value; },
    async put(k, value, opts = {}) {
      if (opts.metadata && new TextEncoder().encode(JSON.stringify(opts.metadata)).length > 1024) throw new Error('Metadaten zu groß');
      data.set(k, { value, metadata: opts.metadata });
    },
    async delete(k) { data.delete(k); },
    async list({ prefix }) {
      return { keys: [...data].filter(([k]) => k.startsWith(prefix)).map(([name, e]) => ({ name, metadata: e.metadata })), list_complete: true };
    },
  };
}

const VOTER = 'a'.repeat(32);
const req = (path, body, headers = {}) => new Request(`https://x${path}`, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });

test('parseWunsch: prüft Länge, Links und Gerätekennung', () => {
  assert.ok(parseWunsch({ titel: 'kurz', voter: VOTER }).error);
  assert.ok(parseWunsch({ titel: 'Schau auf www.spam.de vorbei', voter: VOTER }).error);
  assert.ok(parseWunsch({ titel: 'Waschanlagen anzeigen', voter: 'x' }).error);
  assert.ok(parseWunsch({ titel: 'Waschanlagen anzeigen', voter: VOTER, website: 'bot' }).error, 'Honigtopf-Feld');
  const ok = parseWunsch({ titel: '  Waschanlagen\nanzeigen ', text: 'bitte', kategorie: 'quatsch', voter: VOTER });
  assert.deepEqual(ok.value, { titel: 'Waschanlagen anzeigen', text: 'bitte', kategorie: 'sonstiges' });
});

test('toMeta bleibt auch mit vielen Emojis unter 1024 Byte', () => {
  const w = { titel: '🚗'.repeat(80), text: '⛽'.repeat(400), kategorie: 'tanken', status: 'neu', stimmen: ['x'], createdAt: 'c', antwort: 'ä'.repeat(300) };
  const meta = toMeta(w);
  assert.ok(new TextEncoder().encode(JSON.stringify(meta)).length <= 1000);
  assert.equal(fromMeta('id1', meta).stimmen, 1);
});

test('toggleStimme schaltet an und aus', () => {
  const an = toggleStimme(['a'], 'b');
  assert.deepEqual(an, { stimmen: ['a', 'b'], gestimmt: true });
  assert.deepEqual(toggleStimme(an.stimmen, 'b'), { stimmen: ['a'], gestimmt: false });
});

test('isAdmin nur mit passendem Schlüssel', () => {
  const env = { WUENSCHE_ADMIN_KEY: 'geheim123' };
  assert.equal(isAdmin(req('/', null, { 'x-admin-key': 'geheim123' }), env), true);
  assert.equal(isAdmin(req('/', null, { 'x-admin-key': 'geheim124' }), env), false);
  assert.equal(isAdmin(req('/', null, {}), {}), false);
});

test('Ablauf: einreichen → erst nach Freischalten sichtbar → GitHub-Issue → abstimmen', async () => {
  const ALARME = fakeKv();
  const env = { ALARME, WUENSCHE_ADMIN_KEY: 'k', GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r' };
  const issues = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(url, 'https://api.github.com/repos/o/r/issues');
    issues.push(JSON.parse(init.body));
    return Response.json({ number: 42 }, { status: 201 });
  };

  const res = await einreichen({ request: req('/api/wuensche', { titel: 'Waschanlagen anzeigen', text: 'mit Preis', kategorie: 'tanken', voter: VOTER }), env });
  assert.equal(res.status, 201);
  const { wunsch } = await res.json();
  assert.equal(wunsch.status, 'pruefung');
  assert.equal(wunsch.stimmen, 1);
  assert.equal(issues.length, 0, 'kein Issue vor der Freischaltung');

  const vorher = await (await liste({ env })).json();
  assert.equal(vorher.wuensche.length, 0, 'ungeprüfte Wünsche sind nicht öffentlich');
  assert.equal((await stimme({ request: req('/api/wuensche/stimme', { id: wunsch.id, voter: 'b'.repeat(32) }), env })).status, 404);

  assert.equal((await adminListe({ request: req('/api/wuensche/admin', null, { 'x-admin-key': 'falsch' }), env })).status, 401);
  const frei = await admin({ request: req('/api/wuensche/admin', { id: wunsch.id, freischalten: true, antwort: 'Gute Idee!' }, { 'x-admin-key': 'k' }), env });
  const freiBody = await frei.json();
  assert.equal(freiBody.wunsch.status, 'neu');
  assert.equal(freiBody.wunsch.issue, 42);
  assert.equal(issues.length, 1);
  assert.match(issues[0].title, /Waschanlagen/);

  // Nochmal speichern legt kein zweites Issue an.
  await admin({ request: req('/api/wuensche/admin', { id: wunsch.id, status: 'geplant' }, { 'x-admin-key': 'k' }), env });
  assert.equal(issues.length, 1);

  clearMemoryCache();
  const nachher = await (await liste({ env })).json();
  assert.equal(nachher.wuensche.length, 1);
  assert.equal(nachher.wuensche[0].status, 'geplant');
  assert.equal(nachher.wuensche[0].antwort, 'Gute Idee!');

  const s1 = await (await stimme({ request: req('/api/wuensche/stimme', { id: wunsch.id, voter: 'b'.repeat(32) }), env })).json();
  assert.equal(s1.gestimmt, true);
  assert.equal(s1.wunsch.stimmen, 2);
  const s2 = await (await stimme({ request: req('/api/wuensche/stimme', { id: wunsch.id, voter: 'b'.repeat(32) }), env })).json();
  assert.equal(s2.gestimmt, false);
  assert.equal(s2.wunsch.stimmen, 1);
  const stored = JSON.stringify([...ALARME.data.values()]);
  assert.ok(!stored.includes('b'.repeat(32)), 'Gerätekennung wird nur gehasht gespeichert');

  const del = await admin({ request: req('/api/wuensche/admin', { id: wunsch.id, loeschen: true }, { 'x-admin-key': 'k' }), env });
  assert.equal((await del.json()).geloescht, true);
});

test('Tageslimit für neue Wünsche', async () => {
  const env = { ALARME: fakeKv() };
  for (let i = 0; i < 5; i++) {
    const r = await einreichen({ request: req('/api/wuensche', { titel: `Wunsch Nummer ${i}`, voter: VOTER }), env });
    assert.equal(r.status, 201);
  }
  const r = await einreichen({ request: req('/api/wuensche', { titel: 'Wunsch Nummer 6', voter: VOTER }), env });
  assert.equal(r.status, 429);
});

test('ohne KV-Speicher eine verständliche Meldung', async () => {
  const r = await liste({ env: {} });
  assert.equal(r.status, 503);
});

test('Oberfläche: Neuigkeiten, Filter und wartende eigene Wünsche', () => {
  const list = [
    { id: 'a', status: 'umgesetzt', stimmen: 9, createdAt: '2026-12-01', updatedAt: '2026-12-20' },
    { id: 'b', status: 'neu', stimmen: 3, createdAt: '2026-12-02' },
    { id: 'c', status: 'abgelehnt', stimmen: 20, createdAt: '2026-12-03' },
    { id: 'd', status: 'geplant', stimmen: 5, createdAt: '2026-12-04' },
  ];
  assert.deepEqual(neuigkeiten(list, { a: 'geplant', b: 'neu' }).map((w) => w.id), ['a']);
  assert.deepEqual(filtern(list, 'beliebt').map((w) => w.id), ['d', 'b', 'c']);
  assert.deepEqual(filtern(list, 'umgesetzt').map((w) => w.id), ['a']);
  const now = Date.parse('2026-12-21');
  const wartend = [{ id: 'x', status: 'pruefung', createdAt: '2026-12-20' }, { id: 'alt', status: 'pruefung', createdAt: '2026-10-01' }, { id: 'b', createdAt: '2026-12-02' }];
  assert.deepEqual(mitWartenden(list, wartend, now).map((w) => w.id), ['x', 'a', 'b', 'c', 'd']);
});

test('Bereiche: Server, Beschriftung und Neuheiten passen zusammen', () => {
  assert.deepEqual([...KATEGORIEN].sort(), Object.keys(KATEGORIE_TEXT).sort());
  for (const n of NEUHEITEN) {
    assert.ok(KATEGORIEN.includes(n.bereich), n.titel);
    assert.match(n.am, /^\d{4}-\d{2}-\d{2}$/);
  }
  assert.deepEqual(NEUHEITEN.map((n) => n.am), NEUHEITEN.map((n) => n.am).sort().reverse(), 'neueste zuerst');
});

test('Neuheiten verlinken nur auf vorhandene Reiter und Abschnitte', () => {
  const lies = (datei) => readFileSync(new URL(`../public/${datei}`, import.meta.url), 'utf8');
  const app = lies('index.html');
  const anleitung = lies('anleitung.html');
  for (const { link, titel } of NEUHEITEN) {
    const [seite, anker] = link.split('#');
    assert.ok(seite === '/' ? app.includes(`data-tab="${anker}"`) : anleitung.includes(`id="${anker}"`), titel);
  }
});

test('aehnliche: findet Vorhandenes, aber nichts Unpassendes', () => {
  const list = ['Autowaschanlage an der Tankstelle', 'Ladesäulen für E-Autos', 'Dunkles Design'].map((titel) => ({ titel }));
  const suche = (s) => aehnliche(s, list, (w) => w.titel).map((w) => w.titel);
  assert.deepEqual(suche('Tankstellen mit Waschanlagen zeigen'), ['Autowaschanlage an der Tankstelle']);
  assert.deepEqual(suche('Tankstellen mit Waschanlage zeigen'), ['Autowaschanlage an der Tankstelle']);
  assert.deepEqual(suche('Ladesaeule'), ['Ladesäulen für E-Autos']);
  assert.deepEqual(suche('Tankstelle anzeigen bitte'), [], 'nur Füllwörter');
  assert.deepEqual(suche(''), []);
  const neu = (s) => aehnliche(s, NEUHEITEN, (n) => `${n.titel} ${n.worte}`, 2).map((n) => n.titel);
  assert.ok(neu('Honig vom Imker').includes('Imkereien und Manufakturen'));
  assert.ok(neu('Staus anzeigen').includes('Stau und Sperrungen'));
  assert.deepEqual(neu('Tankstellen mit Waschanlage zeigen'), []);
});

test('ohneBetriebsart: „Imkerei A“ gilt nicht als „Imkerei B“', () => {
  const list = [{ titel: 'Imkerei Sonnenhang, Haltern am See' }];
  const suche = (s) => aehnliche(ohneBetriebsart(s), list, (w) => w.titel).length;
  assert.equal(suche('Imkerei Birkenhof'), 0);
  assert.equal(suche('Imkerei'), 0);
  assert.equal(suche('Hofladen Sonnenhang'), 1);
});

test('Erzeuger-Vorschlag: wird gespeichert, aber nie an GitHub übertragen', async () => {
  const env = { ALARME: fakeKv(), WUENSCHE_ADMIN_KEY: 'k', GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r' };
  globalThis.fetch = async () => { throw new Error('kein Aufruf erwartet'); };
  const titel = erzeugerTitel(' Imkerei Sonnenhang ', 'Haltern am See');
  assert.equal(titel, 'Imkerei Sonnenhang, Haltern am See');
  const { wunsch } = await (await einreichen({ request: req('/api/wuensche', { titel, kategorie: 'erzeuger', voter: VOTER }), env })).json();
  assert.equal(wunsch.kategorie, 'erzeuger');
  const frei = await (await admin({ request: req('/api/wuensche/admin', { id: wunsch.id, freischalten: true }, { 'x-admin-key': 'k' }), env })).json();
  assert.equal(frei.wunsch.status, 'neu');
  assert.equal(frei.wunsch.issue, null);
});
