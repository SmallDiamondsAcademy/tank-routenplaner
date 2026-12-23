import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hofSlug, hofPfad, ausPfad, einbauCode, routeLink } from '../public/hof-seite-core.js';
import { parseShareParams, zielAus } from '../public/share.js';
import { qrSvg, hofSeiteHtml } from '../lib/hof-seite.js';
import { onRequestGet as seite } from '../functions/hof/[[pfad]].js';

function fakeKv(eintraege = {}) {
  const data = new Map(Object.entries(eintraege).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    data,
    async get(k, type) { const v = data.get(k); return v == null ? null : type === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { data.set(k, v); },
    async delete(k) { data.delete(k); },
  };
}

const heute = new Date().toISOString().slice(0, 10);
const bald = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
const HOF = {
  id: 'mkx3a9b2c', status: 'aktiv', email: 'geheim@example.de', schluessel: 'hash', updatedAt: '2026-12-20T10:00:00Z',
  daten: {
    name: 'Hofladen Sönnenhof & Söhne', art: 'hofladen', bio: true, strasse: 'Feldweg 3', plz: '44879', ort: 'Bochum',
    lat: 51.43, lng: 7.15, produkte: ['eier'], mehr: 'Brennholz', beschreibung: 'Familienhof <seit 1890>',
    oeffnungszeiten: 'Di–Sa 9–18 Uhr', website: 'https://sonnenhof.de/', telefon: '0234 12345',
    sortiment: [
      { produkt: 'Kartoffeln festkochend', kategorie: 'kartoffeln', preis: 4.5, einheit: '5 kg', hinweis: '' },
      { produkt: 'Eier Freiland', kategorie: 'eier', preis: 3.9, einheit: '10 Stück', hinweis: 'täglich frisch' },
    ],
  },
  specials: [{ id: 'gans1', titel: 'Weihnachtsgänse', text: 'Bitte vorbestellen', preis: 14.9, einheit: 'kg', von: heute, bis: bald }],
};
const PFAD = '/hof/hofladen-soennenhof-soehne-mkx3a9b2c';
const call = (pfad, env) => seite({ request: new Request(`https://tank.example${pfad}`), env, params: { pfad: pfad.split('?')[0].split('/').slice(2) } });

test('Adresse der Hof-Seite: lesbarer Name plus ID', () => {
  assert.equal(hofSlug('Hofladen Sönnenhof & Söhne'), 'hofladen-soennenhof-soehne');
  assert.equal(hofSlug('Ferme Élise'), 'ferme-elise');
  assert.equal(hofPfad({ id: HOF.id, name: HOF.daten.name }), PFAD);
  assert.equal(hofPfad({ id: `hof-${HOF.id}`, name: HOF.daten.name }), PFAD, 'ID aus der Hofladen-Suche');
  assert.equal(hofPfad({ id: HOF.id, name: '!!!' }), `/hof/${HOF.id}`);
  assert.deepEqual(ausPfad('hofladen-soennenhof-soehne-mkx3a9b2c'), { id: 'mkx3a9b2c', slug: 'hofladen-soennenhof-soehne' });
  assert.deepEqual(ausPfad('mkx3a9b2c'), { id: 'mkx3a9b2c', slug: '' });
  assert.equal(ausPfad('hof-<x>'), null);
});

test('Hof-Seite zeigt Angebot, Specials und Route, aber nie die E-Mail', async () => {
  const env = { ALARME: fakeKv({ [`hof:${HOF.id}`]: HOF }) };
  const res = await call(PFAD, env);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('cache-control'), /max-age=60/);
  assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  const html = (await res.text()).replace(/\u00a0/g, ' ');
  for (const s of ['Hofladen Sönnenhof &amp; Söhne', 'Weihnachtsgänse', '14,90 € / kg', 'Kartoffeln festkochend', '4,50 €', 'Di–Sa 9–18 Uhr', 'Brennholz', 'application/ld+json', 'Route hierher planen']) {
    assert.ok(html.includes(s), s);
  }
  assert.ok(html.includes('Familienhof &lt;seit 1890&gt;'), 'Text wird maskiert');
  assert.ok(!html.includes('geheim@example.de'));
  const main = html.slice(html.indexOf('<main'));
  assert.ok(main.indexOf('Eier Freiland') < main.indexOf('Kartoffeln festkochend'), 'Reihenfolge wie die Einkaufsliste');
  assert.ok(!/google-analytics|gtag|plausible|matomo|document\.cookie/i.test(html));
});

test('Hof in Prüfung: Platzhalter ohne Hofdaten; abgelehnt, unbekannt oder ohne Speicher: 404', async () => {
  const pruef = await call(PFAD, { ALARME: fakeKv({ [`hof:${HOF.id}`]: { ...HOF, status: 'pruefung' } }) });
  assert.equal(pruef.status, 200);
  const text = await pruef.text();
  assert.ok(text.includes('Hier entsteht gerade eine Erzeuger-Seite') && !text.includes('Sönnenhof'));
  assert.equal((await call(`${PFAD}/aushang`, { ALARME: fakeKv({ [`hof:${HOF.id}`]: { ...HOF, status: 'pruefung' } }) })).status, 404);
  assert.equal((await call(PFAD, { ALARME: fakeKv({ [`hof:${HOF.id}`]: { ...HOF, status: 'abgelehnt' } }) })).status, 404);
  assert.equal((await call('/hof/gibts-nicht-abcdef12', { ALARME: fakeKv() })).status, 404);
  assert.equal((await call(PFAD, {})).status, 404);
  assert.equal((await call(`${PFAD}/quatsch`, { ALARME: fakeKv({ [`hof:${HOF.id}`]: HOF }) })).status, 404);
});

test('alter Name im Pfad leitet auf die aktuelle Adresse weiter (QR-Codes bleiben gültig)', async () => {
  const env = { ALARME: fakeKv({ [`hof:${HOF.id}`]: HOF }) };
  const res = await call(`/hof/alter-name-${HOF.id}/aushang`, env);
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), `https://tank.example${PFAD}/aushang`);
});

test('Aushang, QR-Code und Einbau-Ansicht', async () => {
  const env = { ALARME: fakeKv({ [`hof:${HOF.id}`]: HOF }) };
  const aushang = await (await call(`${PFAD}/aushang`, env)).text();
  assert.ok(aushang.includes('<svg') && aushang.includes('data-drucken'));
  const qr = await call(`${PFAD}/qr.svg`, env);
  assert.match(qr.headers.get('content-type'), /image\/svg\+xml/);
  assert.match(await qr.text(), /^<svg[^>]+viewBox="0 0 \d+ \d+"/);
  const einbau = await call(`${PFAD}/einbetten`, env);
  assert.match(einbau.headers.get('content-security-policy'), /frame-ancestors \*/);
  const html = await einbau.text();
  assert.ok(html.includes('Weihnachtsgänse') && html.includes('Kartoffeln festkochend'));
  assert.ok(!html.includes('tile.openstreetmap') && !html.includes('leaflet'), 'Einbau lädt nichts von Dritten');
});

test('QR-Code ist ein quadratisches Raster', () => {
  const svg = qrSvg('https://tank-routenplaner.pages.dev/hof/hofladen-sonnenhof-mkx3a9b2c');
  const [, n] = /viewBox="0 0 (\d+) \1"/.exec(svg);
  assert.ok((Number(n) - 8 - 21) % 4 === 0, 'Modulzahl 21 + 4k plus Rand');
  assert.ok((svg.match(/h1v1h-1z/g) || []).length > 200);
});

test('Einbau-Code und Route-Link', () => {
  const code = einbauCode('https://tank-routenplaner.pages.dev', { id: HOF.id, name: HOF.daten.name });
  assert.ok(code.includes(`https://tank-routenplaner.pages.dev${PFAD}/einbetten`));
  assert.ok(code.includes('e.origin!=="https://tank-routenplaner.pages.dev"'));
  const link = routeLink({ ...HOF.daten });
  const trip = parseShareParams(link.slice(1));
  assert.equal(trip.end, 'Hofladen Sönnenhof & Söhne, Bochum');
  assert.deepEqual(trip.zielCoord, [7.15, 51.43]);
  assert.equal(trip.start, '');
  assert.equal(zielAus('abc'), null);
  assert.equal(zielAus('99,7'), null);
});

test('Hof ohne Preisliste zeigt Produkt-Kacheln', () => {
  const html = hofSeiteHtml({ id: HOF.id, ...HOF.daten, sortiment: [], specials: [] }, { origin: 'https://x' });
  assert.ok(html.includes('hs-kacheln') && html.includes('Eier'));
  assert.ok(!html.includes('hs-specials'));
});

test('gescannter QR-Code wird anonym gezählt und leitet auf die saubere Adresse', async () => {
  const env = { ALARME: fakeKv({ [`hof:${HOF.id}`]: HOF }) };
  let res = await call(`${PFAD}?qr=t`, env);
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), PFAD);
  await call(`${PFAD}?qr=a`, env);
  await call(`${PFAD}?qr=quatsch`, env);
  const z = JSON.parse(env.ALARME.data.get(`qrzahl:${HOF.id}`));
  assert.equal(z.gesamt, 2);
  assert.deepEqual(z.arten, { t: 1, a: 1 });
  assert.deepEqual(Object.keys(z).sort(), ['arten', 'gesamt', 'monate'], 'nur Zahlen, nichts über Besucher');
  // auch in Prüfung wird gezählt
  const env2 = { ALARME: fakeKv({ [`hof:${HOF.id}`]: { ...HOF, status: 'pruefung' } }) };
  assert.equal((await call(`${PFAD}?qr=k`, env2)).status, 302);
  assert.ok(env2.ALARME.data.has(`qrzahl:${HOF.id}`));
});

test('Druckvorlagen: Aushang, Tischaufsteller, Aufkleber mit eigener QR-Kennung', async () => {
  const env = { ALARME: fakeKv({ [`hof:${HOF.id}`]: HOF }) };
  for (const [format, merkmal] of [['a4', 'hs-format-a4'], ['aufsteller', 'hs-zelt'], ['aufkleber', 'hs-kleberbogen']]) {
    const html = await (await call(`${PFAD}/aushang?format=${format}`, env)).text();
    assert.ok(html.includes(merkmal), format);
    assert.ok(html.includes('Wir sind dabei'), format);
  }
  const kleber = await (await call(`${PFAD}/aushang?format=aufkleber`, env)).text();
  assert.equal((kleber.match(/class="hs-kleber"/g) || []).length, 8);
});
