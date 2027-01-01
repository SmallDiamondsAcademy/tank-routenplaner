import test from 'node:test';
import assert from 'node:assert/strict';
import { pruefeFeste, kommendeFeste, festZeile, festeNichtVorbei, hoefeMitFesten, festeAnTagen } from '../public/hof-feste.js';
import { planeStopps, sonnenuntergang, planeTag, planeGenussroute, ausflugTage, amTagZu, einfuegen, stoppsEinordnen, regionenBei, DAUER } from '../public/genuss-core.js';
import { parseZiele, ausflugQuery, umkreisBox, istZiel, zieleImUmkreis } from '../lib/ausflug.js';
import { parseHof } from '../lib/hoefe.js';
import { buildTrack, locate } from '../public/live-core.js';
import { readFileSync } from 'node:fs';

const NOW = new Date('2026-12-21T10:00:00Z'); // Montag

test('Hoffeste: Prüfung, Ablauf, Zeile', () => {
  const ok = pruefeFeste([{ titel: 'Hoffest', datum: '2026-12-26', zeit: '11–17 Uhr', text: 'Treckerfahrten' }], NOW);
  assert.equal(ok.feste.length, 1);
  assert.equal(ok.feste[0].bis, '2026-12-26');
  assert.match(pruefeFeste([{ titel: 'Ho', datum: '2026-12-26' }], NOW).error, /Titel/);
  assert.match(pruefeFeste([{ titel: 'Hoffest', datum: '2026-12-26', bis: '2026-12-30' }], NOW).error, /höchstens 3 Tage/);
  assert.match(pruefeFeste([{ titel: 'Hoffest', datum: '2026-12-26', text: 'mehr auf www.hof.de' }], NOW).error, /Links/);
  assert.equal(pruefeFeste([{ titel: 'Altes Fest', datum: '2026-12-01' }], NOW).feste.length, 0);
  assert.equal(pruefeFeste([{}, { titel: '', datum: '' }], NOW).feste.length, 0);
  const h = { feste: [{ id: 'a', titel: 'Hoffest', datum: '2026-12-26', bis: '2026-12-26', zeit: '11–17 Uhr' }, { id: 'b', titel: 'Sommerfest', datum: '2027-07-01', bis: '2027-07-01' }] };
  const kommend = kommendeFeste(h, NOW);
  assert.deepEqual(kommend.map((f) => f.id), ['a']); // Sommerfest liegt außerhalb der 45 Tage
  assert.equal(festZeile(kommend[0], NOW), 'Hoffest · am Samstag · 11–17 Uhr');
  assert.equal(festeNichtVorbei([{ bis: '2026-12-20' }, { bis: '2026-12-21' }], NOW).length, 1);
  assert.equal(festeAnTagen(h, ['2026-12-26']).length, 1);
  assert.equal(hoefeMitFesten([{ id: 1, ...h }, { id: 2 }], { now: NOW }).length, 1);
});

test('Hof-Formular nimmt Hoffeste an', () => {
  const body = {
    name: 'Sonnenhof', ort: 'Bochum', lat: 51.48, lng: 7.22, produkte: ['eier'], email: 'a@b.de', zustimmung: true,
    feste: [{ titel: 'Hoffest', datum: new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10) }],
  };
  const r = parseHof(body);
  assert.equal(r.value.feste.length, 1);
  assert.match(parseHof({ ...body, feste: 'x' }).error, /Format/);
});

const START = [7.22, 51.48];
const hof = (i, extra = {}) => ({ id: `h${i}`, name: `Hof ${i}`, art: 'hofladen', lat: 51.48 + Math.sin(i) * 0.1, lng: 7.22 + Math.cos(i) * 0.14, produkte: [{ id: 'eier', sicher: true }], oeffnungszeiten: 'Mo-Su,PH 08:00-20:00', ...extra });
const ziel = (i, art) => ({ id: `z${i}`, name: `Ziel ${i}`, art, lat: 51.48 + Math.sin(i + 2) * 0.08, lng: 7.22 + Math.cos(i + 2) * 0.1, bekannt: 2 });

test('Genussroute: Höfe und Ziele, Hoffest bevorzugt, Wochenende ohne Doppelte', () => {
  const hoefe = [...Array(10)].map((_, i) => hof(i, i === 7 ? { feste: [{ id: 'f', titel: 'Hoffest', datum: '2026-12-26', bis: '2026-12-26' }] } : {}));
  const ziele = [ziel(1, 'burg'), ziel(2, 'aussicht'), ziel(3, 'museum'), ziel(4, 'wasser')];
  const tag = planeTag({ start: START, hoefe, ziele, datum: '2026-12-26', now: NOW, dauer: 'tag' });
  assert.equal(tag.stopps.filter((s) => s.typ === 'hof').length, DAUER.tag.hoefe);
  assert.equal(tag.stopps.filter((s) => s.typ === 'ziel').length, DAUER.tag.ziele);
  assert.ok(tag.stopps.some((s) => s.item.id === 'h7' && s.fest), 'Hof mit Hoffest ist dabei');
  assert.ok(tag.gesamtMin <= DAUER.tag.minuten);
  assert.match(tag.stopps[0].ankunft, /^\d\d:\d\d$/);
  const arten = tag.stopps.filter((s) => s.typ === 'ziel').map((s) => s.item.art);
  assert.equal(new Set(arten).size, arten.length, 'verschiedene Arten');

  const nurBurg = planeTag({ start: START, hoefe, ziele, datum: '2026-12-26', now: NOW, dauer: 'tag', interessen: new Set(['burg']) });
  assert.deepEqual(nurBurg.stopps.filter((s) => s.typ === 'ziel').map((s) => s.item.art), ['burg']);

  const we = planeGenussroute({ start: START, hoefe, ziele, dauer: 'wochenende', now: NOW });
  assert.deepEqual(we.map((t) => t.datum), ['2026-12-26', '2026-12-27']);
  const ids = we.flatMap((t) => t.stopps.map((s) => s.item.id));
  assert.equal(new Set(ids).size, ids.length);

  assert.equal(planeTag({ start: START, hoefe: [], ziele: [], datum: '2026-12-26', now: NOW }).leer, true);
});

const tagPlan = (o) => planeTag({ start: START, hoefe: [], ziele: [], datum: '2027-01-09', dauer: 'tag', now: NOW, ...o });
test('Genussroute: Feiertage, Ankunftszeit, Automaten', () => {
  const ohnePH = [1, 2, 3].map((i) => hof(i, { oeffnungszeiten: 'Mo-Sa 09:00-18:00' }));
  assert.equal(tagPlan({ hoefe: ohnePH, datum: '2026-12-26' }).leer, true, 'Feiertag ohne Angabe: nicht hinschicken');
  assert.equal(tagPlan({ hoefe: ohnePH.map((h) => ({ ...h, oeffnungszeiten: null })), datum: '2026-12-25' }).leer, true);
  assert.equal(tagPlan({ hoefe: ohnePH }).stopps.length, 3);
  // Samstags nur bis 12 Uhr offen: kommt früh dran oder gar nicht, aber nie, wenn schon zu ist
  const kurz = [1, 2, 3, 4].map((i) => hof(i, { oeffnungszeiten: 'Sa 09:00-12:00' }));
  for (const s of tagPlan({ hoefe: kurz, ziele: [ziel(1, 'burg'), ziel(2, 'aussicht')] }).stopps) {
    if (s.typ === 'hof') assert.ok(s.ankunft < '12:00' && s.offen === true, s.ankunft);
  }
  const automaten = [1, 2, 3, 4].map((i) => hof(i, { art: 'automat', oeffnungszeiten: '24/7' }));
  const t = tagPlan({ hoefe: [...automaten, hof(5)] });
  assert.equal(t.stopps.filter((s) => s.item.art === 'automat').length, 1);
  assert.equal(t.stopps.find((s) => s.item.art === 'automat').bleibMin, 10);
});

test('Genussroute: Tageslicht, Mittagspause, heute nicht in der Vergangenheit', () => {
  const unter = sonnenuntergang('2026-12-26', START);
  assert.ok(Math.abs(unter - (16 * 60 + 24 + new Date(2026, 11, 26).getTimezoneOffset() * -1 - 60)) < 6, String(unter));
  const t = tagPlan({ hoefe: [1, 2, 3].map((i) => hof(i)), ziele: [ziel(1, 'burg'), ziel(2, 'aussicht')] });
  assert.equal(t.stopps.filter((s) => s.pauseUm).length, 1);
  const jetzt = new Date(2027, 0, 9, 14, 5);
  const spaet = tagPlan({ hoefe: [1, 2, 3].map((i) => hof(i)), ziele: [ziel(2, 'aussicht')], now: jetzt });
  assert.equal(spaet.startUhr, '14:30');
  assert.ok(spaet.ende <= '21:00');
  assert.equal(tagPlan({ hoefe: [hof(1)], now: new Date(2027, 0, 9, 21, 0) }).leer, true);
});

test('Geschenkter Ausflug: alle Stopps bleiben, Geschlossenes ist gekennzeichnet', () => {
  const stopps = [hof(1), hof(2, { oeffnungszeiten: 'Mo-Fr 09:00-18:00' })].map((item) => ({ typ: 'hof', item }));
  const p = planeStopps({ start: START, stopps, datum: '2027-01-09', now: NOW });
  assert.deepEqual(Object.fromEntries(p.stopps.map((s) => [s.item.id, s.offen])), { h1: true, h2: false });
});

test('Genussroute: geschlossene Höfe fallen weg, Tage, Einfügen', () => {
  const zu = hof(1, { oeffnungszeiten: 'Mo-Fr 08:00-18:00' });
  assert.equal(amTagZu(zu.oeffnungszeiten, '2026-12-26'), true);
  assert.equal(amTagZu(zu.oeffnungszeiten, '2026-12-28'), false);
  const tag = planeTag({ start: START, hoefe: [zu, hof(2), hof(3)], ziele: [], datum: '2026-12-26', now: NOW, dauer: 'tag' });
  assert.ok(!tag.stopps.some((s) => s.item.id === 'h1'));
  assert.deepEqual(ausflugTage('samstag', NOW), ['2026-12-26']);
  assert.deepEqual(ausflugTage('sonntag', NOW), ['2026-12-27']);
  assert.deepEqual(ausflugTage('heute', NOW), ['2026-12-21']);
  assert.equal(einfuegen(START, [], [7.3, 51.5]).index, 0);
  assert.ok(regionenBei([6.35, 51.62], 10, { now: NOW }).some((r) => r.region.id === 'niederrhein'));
});

test('Genussroute: Stopps auf einer Rundfahrt der Reihe nach einordnen', () => {
  const coords = [[7, 51], [7.1, 51], [7.2, 51], [7.1, 51.001], [7, 51.001]]; // hin und fast gleich zurück
  const track = buildTrack(coords, 0);
  const stopps = stoppsEinordnen([{ id: 'a', lng: 7.2, lat: 51 }, { id: 'b', lng: 7.1, lat: 51.001 }], track, locate);
  assert.ok(stopps[1].routeKm > stopps[0].routeKm, 'zweiter Stopp liegt auf dem Rückweg');
});

test('Ausflugsziele: nur Natur und Kultur, keine Marken, Bekanntes zuerst', () => {
  const box = umkreisBox(START, 25);
  assert.equal(box.length, 4);
  assert.match(ausflugQuery(box), /tourism"="viewpoint/);
  assert.match(ausflugQuery(box), /theme_park|water_park/);
  const ziele = parseZiele([
    { type: 'node', id: 1, lat: 51.5, lon: 7.25, tags: { name: 'Burg Blankenstein', historic: 'castle', wikipedia: 'de:Burg Blankenstein' } },
    { type: 'way', id: 2, center: { lat: 51.43, lon: 7.17 }, tags: { name: 'Kemnader See', natural: 'water', water: 'reservoir', wikidata: 'Q1' } },
    { type: 'way', id: 3, center: { lat: 51.431, lon: 7.171 }, tags: { name: 'Kemnader See', natural: 'water', water: 'reservoir', wikidata: 'Q1' } },
    { type: 'node', id: 4, lat: 51.49, lon: 7.2, tags: { name: 'Erlebnis-Museum', tourism: 'museum', brand: 'Kette' } },
    { type: 'node', id: 5, lat: 51.49, lon: 7.2, tags: { tourism: 'viewpoint' } },
    { type: 'node', id: 6, lat: 53.5, lon: 7.2, tags: { name: 'Weit weg', tourism: 'viewpoint' } },
  ], START, 25);
  assert.deepEqual(ziele.map((z) => z.name), ['Burg Blankenstein', 'Kemnader See']);
  assert.equal(ziele[0].art, 'burg');
  assert.equal(ziele[1].art, 'wasser');
  const schwach = [{ name: 'Sandentnahmestelle Neustadtgödens', leisure: 'nature_reserve', wikidata: 'Q1' }, { name: 'Zugspitze', natural: 'peak', wikidata: 'Q2' }]
    .map((tags, id) => ({ type: 'node', id, lat: 51.5, lon: 7.25, tags }));
  assert.deepEqual(parseZiele(schwach, START, 25), []);
});

test('Genussroute ist eingebunden: Seite, Cache, Anleitung, Datenschutz', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html, /id="genuss"/);
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  for (const f of ['/genuss.js', '/genuss-core.js', '/hof-feste.js']) assert.ok(sw.includes(`'${f}'`), f);
  assert.match(readFileSync(new URL('../public/anleitung.html', import.meta.url), 'utf8'), /id="genuss"/);
  assert.match(readFileSync(new URL('../public/datenschutz.html', import.meta.url), 'utf8'), /tankplaner-genuss/);
});

test('istZiel wählt dasselbe wie die Overpass-Abfrage', () => {
  assert.equal(istZiel({ name: 'Burg X', historic: 'castle' }), true);
  assert.equal(istZiel({ name: 'Ruine', historic: 'ruins' }), false);
  assert.equal(istZiel({ name: 'Ruine', historic: 'ruins', ruins: 'castle' }), true);
  assert.equal(istZiel({ historic: 'castle' }), false);
  assert.equal(istZiel({ name: 'Privat', historic: 'castle', access: 'private' }), false);
  assert.equal(istZiel({ name: 'See', natural: 'water', water: 'lake' }), false);
  assert.equal(istZiel({ name: 'See', natural: 'water', water: 'lake', wikidata: 'Q1' }), true);
  assert.equal(istZiel({ name: 'Gipfel', natural: 'peak', wikidata: 'Q1' }, true), true);
  assert.equal(istZiel({ name: 'Laden', shop: 'farm' }, true), false);
});

test('Ausflugsziele kommen aus den eigenen Kartendaten, ohne fremden Server', async () => {
  const dateien = {
    '/ziele/index.json': { kacheln: { '7_51': 1, '7_51.5': 0 } },
    '/ziele/7_51.json': [['way-5', 51.48, 7.2, { name: 'Burg X', historic: 'castle' }], ['node-6', 51.01, 7.4, { name: 'weit weg', tourism: 'museum' }]],
  };
  const env = { ASSETS: { fetch: async (u) => new Response(JSON.stringify(dateien[u.pathname]), { status: dateien[u.pathname] ? 200 : 404 }) } };
  const ctx = { env, request: { url: 'https://x.test/api/genuss' } };
  const nie = async () => { throw new Error('Overpass aus'); };
  const r = await zieleImUmkreis([51.4, 7.1, 51.6, 7.3], ctx, { hole: nie });
  assert.deepEqual(r.fehlt, []);
  assert.deepEqual(r.elements.map((e) => `${e.type}-${e.id}`), ['way-5']);
  const draussen = await zieleImUmkreis([45, 2, 45.2, 2.2], ctx, { hole: nie });
  assert.deepEqual(draussen.fehlt, ['kultur', 'natur', 'erlebnis', 'kinder']);
});

test('Geschlossene Ziele werden nicht vorgeschlagen', () => {
  const mit = (oh, i) => ({ type: 'node', id: i, lat: 51.48, lon: 7.22, tags: { name: `M${i}`, tourism: 'museum', opening_hours: oh } });
  const zu = ['closed', 'off', 'closed "Umbau"', '24/7 closed', 'Mo-Su off', 'Temporär geschlossen; Temporarily closed', 'vorübergehen geschlossen'];
  const auf = ['Tu-Su 10:00-17:00', 'Nov-Apr closed', 'Mo off; Tu-Su 10:00-17:00', 'off; Sa 10:00-12:00'];
  assert.deepEqual(parseZiele([...zu, ...auf].map(mit), START, 10).map((z) => z.oeffnungszeiten), auf);
  const text = (description, i) => ({ type: 'node', id: i, lat: 51.48, lon: 7.22, tags: { name: `T${i}`, tourism: 'museum', description } });
  const bleibt = ['Montags geschlossen, außer an Feiertagen', 'Generalsanierung wurde 2016 abgeschlossen.'];
  assert.deepEqual(parseZiele(['Dauerhaft geschlossen', 'Wegen Sanierung geschlossen', 'Bis auf weiteres geschlossen!', ...bleibt].map(text), START, 10).map((z) => z.beschreibung), bleibt);
  const museum = { ...ziel(1, 'museum'), oeffnungszeiten: 'Tu-Fr 10:00-17:00' };
  assert.equal(planeTag({ start: START, ziele: [museum], datum: '2027-01-02', now: NOW }).leer, true); // Samstag
  assert.equal(planeTag({ start: START, ziele: [museum], datum: '2027-01-05', now: NOW }).stopps.length, 1); // Dienstag
});

test('Fehlt eine Kartendatei nur kurz, fasst die App einmal nach', async () => {
  let n = 0;
  const env = { ASSETS: { fetch: async (u) => (n++ === 1 ? new Response('', { status: 500 })
    : new Response(JSON.stringify(u.pathname.endsWith('index.json') ? { kacheln: { '7_51': 1 } } : [['way-5', 51.4, 7.2, { name: 'Burg X', historic: 'castle' }]]))) } };
  const r = await zieleImUmkreis([51.3, 7.1, 51.45, 7.3], { env, request: { url: 'https://x.test/' } }, { hole: async () => { throw new Error('Overpass aus'); } });
  assert.equal(r.elements.length, 1);
  assert.equal(n, 3);
});

test('Strecke: nicht erreichbarer Stopp wird mit seiner Nummer gemeldet', async () => {
  const { route, NichtErreichbarError } = await import('../lib/ors.js');
  const antwort = (message) => async (_, init) => { antwort.body = JSON.parse(init.body); return new Response(JSON.stringify({ error: { code: 2010, message } }), { status: 404 }); };
  const fahre = (message) => route([7, 51], [7, 51], 'k', antwort(message), { via: [[7.1, 51], [7.2, 51]], umkreisM: 1500 });
  for (const m of ['Could not find routable point within a radius of 1500.0 meters of specified coordinate 2: 7.2000000 51.0000000.',
    'Route could not be found - Unable to find a route between points 1 (7.1000000 51.0000000) and 2 (7.2000000 51.0000000).']) {
    await assert.rejects(fahre(m), (e) => e instanceof NichtErreichbarError && e.punkt === 2);
  }
  assert.deepEqual(antwort.body.radiuses, [6000, 1500, 1500, 6000]);
  await assert.rejects(fahre('etwas anderes'), (e) => !(e instanceof NichtErreichbarError));
});
