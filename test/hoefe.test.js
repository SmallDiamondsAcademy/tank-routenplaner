import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { parseHof, hoefeNahe, zusammenfuehren, parseSchluessel, safeWebsite } from '../lib/hoefe.js';
import { parseHoflaeden } from '../lib/hoflaeden.js';
import { sortimentAusCsv, vorlageCsv, preisAus, leseCsv } from '../public/hof-tabelle.js';
import { onRequestPost as eintragen } from '../functions/api/hoefe/index.js';
import { onRequestGet as eigenGet, onRequestPost as eigenPost } from '../functions/api/hoefe/eintrag.js';
import { onRequestGet as adminGet, onRequestPost as adminPost } from '../functions/api/hoefe/admin.js';
import { onRequestGet as umkreis } from '../functions/api/hof-umkreis.js';
import { clearMemoryCache } from '../lib/cache.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });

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

const HOF = {
  name: 'Hofladen Sonnenhof', art: 'hofladen', strasse: 'Feldweg 3', plz: '44879', ort: 'Bochum',
  lat: 51.43, lng: 7.15, produkte: ['eier', 'quatsch'], oeffnungszeiten: 'Di–Sa 9–18 Uhr',
  website: 'sonnenhof.de', email: 'Hof@Example.de', zustimmung: true,
  sortiment: [{ produkt: 'Kartoffeln 5 kg', kategorie: 'Kartoffeln', preis: '4,50 €', einheit: '5 kg' }],
};
const req = (path, body, headers = {}) => new Request(`https://x${path}`, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
const ADMIN = { 'x-admin-key': 'geheim' };
const index = (env) => JSON.parse(env.ALARME.data.get('hoefe:index')?.value || '[]');

test('parseHof: prüft Pflichtfelder, Links, Lage und übernimmt Tabellen-Kategorien', () => {
  assert.ok(parseHof({ ...HOF, name: 'x' }).error);
  assert.ok(parseHof({ ...HOF, zustimmung: false }).error);
  assert.ok(parseHof({ ...HOF, email: 'keine' }).error);
  assert.ok(parseHof({ ...HOF, lat: 40 }).error, 'außerhalb');
  assert.ok(parseHof({ ...HOF, beschreibung: 'Mehr auf www.spam.de' }).error);
  assert.ok(parseHof({ ...HOF, fax: 'bot' }).error);
  assert.ok(parseHof({ ...HOF, produkte: [], sortiment: [], mehr: '' }).error, 'ohne Produkte');
  assert.ok(parseHof({ ...HOF, sortiment: [{ produkt: 'Eier', preis: 'billig' }] }).error, 'Preis keine Zahl');
  const { value } = parseHof(HOF);
  assert.equal(value.email, 'hof@example.de');
  assert.deepEqual(value.daten.produkte, ['eier', 'kartoffeln']);
  assert.equal(value.daten.sortiment[0].preis, 4.5);
  assert.equal(value.daten.website, 'https://sonnenhof.de/');
  assert.equal(value.daten.email, undefined, 'E-Mail nicht in den öffentlichen Daten');
  assert.equal(safeWebsite('javascript:alert(1)'), null);
});

test('Produkt-Tabelle: Excel-CSV mit Semikolon, Anführungszeichen und Kommapreisen', () => {
  const csv = '\uFEFFProdukt;Kategorie;Preis in Euro;Einheit;Hinweis\r\n"Eier ""Freiland""";Eier;3,90;10 Stück;\r\nHonig;honig;1.234,50;;\r\nApfelsaft;Saft & Wein;2 €;1 l;Pfand 0,15\r\nKäse;Käse;teuer;;\r\n;;;;\r\n';
  const { sortiment, fehler } = sortimentAusCsv(csv);
  assert.equal(sortiment.length, 3);
  assert.deepEqual(sortiment[0], { produkt: 'Eier "Freiland"', kategorie: 'eier', preis: 3.9, einheit: '10 Stück', hinweis: '' });
  assert.equal(sortiment[1].preis, 1234.5);
  assert.equal(sortiment[2].kategorie, 'getraenke');
  assert.equal(fehler.length, 1);
  assert.match(fehler[0], /Zeile 5 \(Käse\)/);
  assert.equal(preisAus(''), null);
  assert.equal(leseCsv('a,b\nc,d').length, 2, 'Komma als Trenner');
  // Vorlage lässt sich wieder einlesen
  const wieder = sortimentAusCsv(vorlageCsv(sortiment));
  assert.deepEqual(wieder.sortiment, sortiment);
  assert.equal(sortimentAusCsv(vorlageCsv()).sortiment.length, 4);
});

test('Eingetragene Höfe ersetzen den OSM-Hof an derselben Stelle und erscheinen an der Route', () => {
  const eigen = { id: 'abc123', name: 'Sonnenhof', art: 'hofladen', lat: 51.43, lng: 7.15, produkte: ['eier'], sortiment: [], plz: '44879', ort: 'Bochum', bestaetigt: true };
  assert.equal(hoefeNahe([eigen], [[7.2, 51.43]], 3).length, 0, '3,5 km weg');
  assert.equal(hoefeNahe([eigen], [[7.16, 51.43]], 3).length, 1);
  const osm = [
    { type: 'node', id: 1, lat: 51.4305, lon: 7.1502, tags: { shop: 'farm', name: 'Sonnenhof' } },
    { type: 'node', id: 2, lat: 51.44, lon: 7.16, tags: { shop: 'farm', name: 'Anderer Hof' } },
  ];
  const els = zusammenfuehren(osm, [eigen]);
  assert.equal(els.length, 2);
  const hoefe = parseHoflaeden(els, [[7.14, 51.43], [7.17, 51.43]], [0, 2]);
  const s = hoefe.find((h) => h.eingetragen);
  assert.equal(s.id, 'hof-abc123');
  assert.deepEqual(s.produkte, [{ id: 'eier', sicher: true }]);
  assert.equal(s.ort, '44879 Bochum');
  assert.ok(s.detourKm >= 0);
});

test('Ablauf: eintragen, sofort öffentlich, selbst ändern, ausblenden bleibt ausgeblendet, löschen', async () => {
  const env = { ALARME: fakeKv(), WUENSCHE_ADMIN_KEY: 'geheim' };
  let res = await eintragen({ request: req('/api/hoefe', HOF), env });
  assert.equal(res.status, 201);
  const { schluessel, id, status } = await res.json();
  assert.equal(status, 'aktiv');
  assert.ok(parseSchluessel(schluessel));
  assert.ok(![...env.ALARME.data.values()].some((e) => e.value.includes(schluessel.split('.')[1])), 'Geheimnis nur als Hash gespeichert');
  assert.equal(index(env)[0].name, 'Hofladen Sonnenhof', 'ohne Freigabe sichtbar');
  assert.equal(index(env)[0].email, undefined, 'keine E-Mail im öffentlichen Index');

  // falscher Schlüssel
  res = await eigenGet({ request: req('/api/hoefe/eintrag', null, { 'x-hof-schluessel': `${id}.${'0'.repeat(32)}` }), env });
  assert.equal(res.status, 404);
  const meins = { 'x-hof-schluessel': schluessel };

  // Admin: Liste ohne persönliche Angaben, Einzelansicht mit allem außer dem Schlüssel
  assert.equal((await adminGet({ request: req('/api/hoefe/admin'), env })).status, 401);
  const [zeile] = (await (await adminGet({ request: req('/api/hoefe/admin', null, ADMIN), env })).json()).hoefe;
  assert.deepEqual([zeile.name, zeile.preise, zeile.email, zeile.scans.gesamt], ['Hofladen Sonnenhof', 1, undefined, 0]);
  assert.equal((await adminGet({ request: req(`/api/hoefe/admin?id=${id}`), env })).status, 401);
  const { hof: voll } = await (await adminGet({ request: req(`/api/hoefe/admin?id=${id}`, null, ADMIN), env })).json();
  assert.deepEqual([voll.email, voll.schluessel], ['hof@example.de', undefined]);
  assert.equal((await adminGet({ request: req('/api/hoefe/admin?id=gibtsnicht', null, ADMIN), env })).status, 404);

  // Änderung durch den Hof ist sofort sichtbar
  const speichern = (teil) => eigenPost({ request: req('/api/hoefe/eintrag', { ...HOF, ...teil }, meins), env });
  res = await speichern({ name: 'Sonnenhof NEU', sortiment: [{ produkt: 'Eier', preis: '3,20' }] });
  assert.equal((await res.json()).hof.entwurf, null);
  assert.deepEqual([index(env)[0].name, index(env)[0].sortiment[0].preis], ['Sonnenhof NEU', 3.2]);

  // Ausgeblendet: Speichern macht den Hof nicht wieder sichtbar, erst der Betreiber
  const admin = (aktion) => adminPost({ request: req('/api/hoefe/admin', { id, aktion }, ADMIN), env });
  await admin('sperren');
  assert.deepEqual(index(env), []);
  res = await speichern({ name: 'Sonnenhof NEU', sortiment: HOF.sortiment });
  assert.equal((await res.json()).hof.status, 'pruefung');
  await speichern({ name: 'Sonnenhof NEU', sortiment: HOF.sortiment });
  assert.deepEqual(index(env), []);
  await admin('freischalten');
  assert.equal(index(env).length, 1);

  // in der Einkaufstour (Umkreis) sichtbar
  globalThis.fetch = async () => Response.json({ elements: [] });
  res = await umkreis({ request: req('/api/hof-umkreis?lat=51.43&lon=7.15&km=10'), env });
  const body = await res.json();
  assert.equal(body.hoflaeden[0].name, 'Sonnenhof NEU');
  assert.equal(body.hoflaeden[0].sortiment[0].produkt, 'Kartoffeln 5 kg');

  // Hof löscht sich selbst
  res = await eigenPost({ request: req('/api/hoefe/eintrag', { loeschen: true }, meins), env });
  assert.equal((await res.json()).geloescht, true);
  assert.deepEqual(index(env), []);
  assert.equal(env.ALARME.data.has(`hof:${id}`), false);
});

test('Gleicher Name am gleichen Ort: neuer Hof und Umbenennung warten auf den Betreiber', async () => {
  const env = { ALARME: fakeKv(), WUENSCHE_ADMIN_KEY: 'geheim' };
  await eintragen({ request: req('/api/hoefe', HOF), env });
  const zweiter = await (await eintragen({ request: req('/api/hoefe', { ...HOF, name: 'hofladen  SONNENHOF' }), env })).json();
  assert.equal(zweiter.status, 'pruefung');
  const dritter = await (await eintragen({ request: req('/api/hoefe', { ...HOF, name: 'Hof Drei' }), env })).json();
  assert.equal(dritter.status, 'aktiv');
  const res = await eigenPost({ request: req('/api/hoefe/eintrag', HOF, { 'x-hof-schluessel': dritter.schluessel }), env });
  assert.equal((await res.json()).hof.entwurf.name, HOF.name);
  assert.deepEqual(index(env).map((h) => h.name).sort(), ['Hof Drei', 'Hofladen Sonnenhof']);
});

test('Tageslimit für neue Einträge', async () => {
  const env = { ALARME: fakeKv() };
  for (let i = 0; i < 3; i++) assert.equal((await eintragen({ request: req('/api/hoefe', HOF), env })).status, 201);
  assert.equal((await eintragen({ request: req('/api/hoefe', HOF), env })).status, 429);
});

test('Hof holt Druckvorlage, fragt Druck an, Betreiber erledigt sie', async () => {
  const env = { ALARME: fakeKv(), WUENSCHE_ADMIN_KEY: 'geheim' };
  const { id, schluessel } = await (await eintragen({ request: req('/api/hoefe', HOF), env })).json();
  const meins = { 'x-hof-schluessel': schluessel };
  let res = await eigenGet({ request: req('/api/hoefe/eintrag?druck=aufsteller', null, meins), env });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.ok((await res.text()).includes('?qr=t'));
  assert.equal((await eigenGet({ request: req('/api/hoefe/eintrag?druck=quatsch', null, meins), env })).status, 400);
  assert.equal((await eigenGet({ request: req('/api/hoefe/eintrag?druck=a4'), env })).status, 401);
  res = await eigenGet({ request: req('/api/hoefe/eintrag', null, meins), env });
  assert.deepEqual((await res.json()).scans, { gesamt: 0, dieserMonat: 0, letzterMonat: 0, arten: {} });

  res = await eigenPost({ request: req('/api/hoefe/eintrag', { druckanfrage: { was: 'aufsteller', anzahl: 0 } }, meins), env });
  assert.equal(res.status, 400);
  res = await eigenPost({ request: req('/api/hoefe/eintrag', { druckanfrage: { was: 'aufsteller', anzahl: 3, hinweis: 'für die Theke' } }, meins), env });
  assert.equal((await res.json()).hof.druckanfrage.anzahl, 3);
  const liste = (await (await adminGet({ request: req('/api/hoefe/admin', null, ADMIN), env })).json()).hoefe;
  assert.equal(liste.find((h) => h.id === id).druckanfrage.was, 'aufsteller');
  res = await adminPost({ request: req('/api/hoefe/admin', { id, aktion: 'druck-erledigt' }, ADMIN), env });
  assert.equal((await res.json()).hof.druckanfrage.offen, false);
});
