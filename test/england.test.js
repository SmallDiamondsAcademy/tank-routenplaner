import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pruefsumme, schuetze } from '../lib/england-zugang.js';
import { lage, stationsFrom, titel } from '../public/england/fuel-csv.js';
import { placeKind, shopKind } from '../lib/england.js';
import { bankHoliday, isoDay, nearestFuel, rankFuel } from '../public/england/core.js';
import { midnight, phase } from '../public/england/newyear.js';
import { check, decrypt, encrypt, pack, unpack } from '../public/england/surprise-core.js';
import { onRequestGet, onRequestPut } from '../functions/england/media.js';

import { deviceOf, fullUrl, stepsHtml } from '../public/england/install.js';
import { at, BEAT, FINALE, LENGTH, SCENES, sceneAt, score } from '../public/england/score.js';
import { manifest } from '../lib/england-zugang.js';

const G = 'a'.repeat(20);
const A = 'b'.repeat(20);
const codes = { gast: [await pruefsumme(G)], absender: [await pruefsumme(A)] };
const ruf = (pfad, cookie = '') => schuetze(new Request(`https://x.test${pfad}`, { headers: cookie ? { cookie: `gr_england=${cookie}` } : {} }), () => new Response('ok'), codes);

test('England: ohne Code gibt es die Seite nicht, mit Code nie für Suchmaschinen', async () => {
  for (const p of ['/england/', '/england/app.js', '/england/media', '/england/send', `/england/?k=${'c'.repeat(20)}`, '/england/?k=kurz']) {
    const r = await ruf(p);
    assert.equal(r.status, 404, p);
    assert.match(r.headers.get('x-robots-tag'), /noindex/);
  }
  const r = await ruf(`/england/?k=${G}`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('set-cookie'), /gr_england=a+; Path=\/england/);
  assert.match(r.headers.get('x-robots-tag'), /noindex/);
  assert.equal((await ruf('/england/app.js', G)).status, 200);
});
test('England: verschicken darf nur der Absender', async () => {
  assert.equal((await ruf(`/england/send?k=${G}`)).status, 404);
  assert.equal((await ruf('/england/send.js', G)).status, 404);
  assert.equal((await ruf(`/england/send?k=${A}`)).status, 200);
});
test('England: Beilagen ablegen darf nur der Absender, lesen nur unter gültiger Kennung', async () => {
  const kv = new Map();
  const env = { ALARME: { put: async (k, v, o) => kv.set(k, [v, o.metadata]), getWithMetadata: async (k) => (kv.has(k) ? { value: new Response(kv.get(k)[0]).body, metadata: kv.get(k)[1] } : { value: null, metadata: null }) } };
  const id = `g-${'z'.repeat(20)}`;
  const put = (wer, name) => onRequestPut({ env, data: { wer }, request: new Request(`https://x.test/england/media?name=${name}`, { method: 'PUT', headers: { 'x-typ': 'image/jpeg' }, body: new Uint8Array(200) }) });
  assert.equal((await put('gast', id)).status, 404);
  assert.equal((await put('absender', '../alarm')).status, 400);
  assert.equal((await put('absender', id)).status, 200);
  const r = await onRequestGet({ env, request: new Request(`https://x.test/england/media?name=${id}`) });
  assert.equal(r.headers.get('x-typ'), 'image/jpeg');
  assert.equal((await r.arrayBuffer()).byteLength, 200);
  assert.deepEqual(await (await onRequestGet({ env, request: new Request('https://x.test/england/media') })).json(), {});
});
test('England: Überraschung bleibt mit Bildern und Musik erhalten, Fremdes fällt heraus', async () => {
  const pic = `g-${'1'.repeat(20)}`;
  const g = check({ to: 'Kim', msg: 'Hi', pics: [pic, 'https://boese.test/x', '<b>'], music: 'song', stops: [{ name: 'Zoo', kind: 'tiere', lat: 52.4, lng: -1.9 }, { name: 'X', lat: 10, lng: 10 }] });
  assert.deepEqual(g.pics, [pic]);
  assert.equal(g.music, 'song');
  assert.equal(g.stops.length, 1);
  assert.deepEqual(unpack(pack(g)), g);
  assert.deepEqual(await decrypt('code', await encrypt('code', g)), g);
  assert.equal(await decrypt('falsch', await encrypt('code', g)), null);
  assert.equal(check({ msg: ' ' }), null);
  assert.ok(check({ pics: [pic] }));
});
test('England: Mitternacht gilt in London', () => {
  assert.equal(midnight(new Date('2026-12-31T23:30:00+01:00')).toISOString(), '2027-01-01T00:00:00.000Z');
  assert.equal(phase(new Date('2026-12-31T23:59:59Z')), 'before');
  assert.equal(phase(new Date('2027-01-01T00:00:00Z')), 'after');
  assert.ok(!phase(new Date('2026-11-01T12:00:00Z')));
  assert.equal(phase(new Date('2027-01-20T12:00:00Z')), 'late');
  assert.equal(midnight(new Date('2027-01-20T12:00:00Z')).getUTCFullYear(), 2027);
  assert.ok(!phase(new Date('2027-02-01T12:00:00Z')));
});
test('England: Spritpreise lesen, auch in Pfund oder Zehntelpence und mit vertauschter Lage', () => {
  const kopf = 'forecourts.node_id,forecourts.trading_name,forecourts.brand_name,forecourts.temporary_closure,forecourts.location.postcode,forecourts.location.latitude,forecourts.location.longitude,forecourts.fuel_price.E5,forecourts.fuel_price.E10,forecourts.fuel_price.B7S';
  const z = (id, lat, lng, e5, e10, b7, zu = 'false') => `${id},"SHELL, HIGH ST",SHELL,${zu},B15 2TT,${lat},${lng},${e5},${e10},${b7}`;
  const alle = stationsFrom([kopf, z('a', 52.47, -1.92, 160, 149.4, 182.9), z('b', -1.93, 52.46, '', 1.499, 1829), z('c', 52.4, -1.9, 160, 150, 180, 'true'), z('d', 0, 0, 1, 1, 1)].join('\r\n'));
  assert.equal(alle.length, 2);
  assert.deepEqual(alle.find((s) => s.id === 'b').prices, { E10: 149.9, B7: 182.9 });
  assert.equal(nearestFuel([{ name: 'BP', offKm: 0.5 }, { name: 'Tesco', offKm: 1 }])[0].name, 'Tesco');
  const mitZeit = (tag) => stationsFrom(`node_id,trading_name,postcode,latitude,longitude,fuel_price.E10,price_change_effective_timestamp.E10,fuel_price.B7S\nx,A,B1 1AA,52.4,-1.9,128.9,"${tag} 2026 13:36:09 GMT+0000 (Coordinated Universal Time)",170`, Date.UTC(2026, 11, 30))[0].prices;
  assert.deepEqual(mitZeit('Wed Dec 16'), { E10: 128.9, B7: 170 });
  assert.deepEqual(mitZeit('Tue Mar 03'), { B7: 170 });
  assert.equal(titel('TESCO EXTRA'), 'Tesco Extra');
  assert.equal(lage(1, 1), null);
  assert.throws(() => stationsFrom('a,b\n1,2'), /fehlt/);
});
test('England: günstigste Tankstelle zählt den Umweg mit', () => {
  const s = (id, preis, offKm) => ({ id, name: id, prices: { E10: preis }, offKm, alongKm: 1 });
  const { list } = rankFuel([s('nah', 150, 0.1), s('weit', 149.8, 3)], { fuel: 'E10', litres: 40, mpg: 45 });
  assert.equal(list[0].id, 'nah');
  assert.equal(rankFuel([s('Costco Leeds', 130, 0), s('nah', 150, 0)]).list.length, 1);
});
test('England: Ketten, Privates und Geschlossenes bleiben draußen', () => {
  assert.equal(shopKind({ shop: 'farm', name: 'Hill Farm' }), 'farm');
  assert.equal(shopKind({ shop: 'greengrocer', name: 'X', brand: 'X' }), null);
  assert.equal(shopKind({ amenity: 'marketplace', name: 'Antiques Market' }), null);
  assert.equal(placeKind({ tourism: 'museum', name: 'M' }).kind, 'museum');
  assert.equal(placeKind({ historic: 'manor', name: 'Privat' }), null);
  assert.equal(bankHoliday(new Date(2027, 0, 1, 12)) !== '', true);
  assert.equal(isoDay(new Date(2027, 0, 1, 12)), '2027-01-01');
});
test('England: Das Symbol auf dem Startbildschirm öffnet den Bereich mit Zugang und Namen', () => {
  const m = manifest(G, encodeURIComponent('Kim~Alex'));
  const u = new URL(m.start_url, 'https://x.test');
  assert.equal(u.pathname + u.search, `/england/?k=${G}`);
  assert.equal(decodeURIComponent(u.hash), '#Kim~Alex');
  assert.equal(m.scope, '/england/');
  assert.equal(new URL(fullUrl(G, { name: 'Kim', from: 'Alex' }), 'https://x.test').href, u.href);
  assert.equal(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Version/26.0 Mobile/15E148 Safari/604.1'), 'iphone');
  assert.equal(deviceOf('Mozilla/5.0 (Macintosh)', true), 'ipad');
  assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 16) Chrome'), 'android');
  assert.equal(deviceOf('iPhone Instagram 300'), 'embedded');
  assert.equal(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'), 'embedded');
  assert.equal(deviceOf('Mozilla/5.0 (iPhone) CriOS/140 Mobile/15E148 Safari/604.1'), 'iphone-other');
  for (const a of ['iphone', 'iphone-other', 'ipad', 'embedded']) assert.match(stepsHtml(a), /data-copy/);
  assert.match(stepsHtml('iphone'), /Add to Home Screen/);
});
test('England: Die Raketen folgen dem Takt, die Bilder kommen in der richtigen Reihenfolge, das Finale ist am dichtesten', () => {
  const s = score();
  const dichte = (a, b) => s.filter((x) => x.t >= a && x.t < b).length / (b - a);
  assert.deepEqual(SCENES.map((x) => x[0]), ['title', 'his', 'hers', 'both', 'finale', 'end']);
  assert.ok(dichte(at(2), at(16)) < dichte(at(16), at(32)) && dichte(at(16), at(32)) < dichte(at(56), at(72)) && dichte(at(56), at(72)) < dichte(at(76), at(88)));
  assert.ok(s.every((x) => x.x > 0 && x.x < 1 && x.y > 0 && x.y < 0.7 && x.t < LENGTH));
  for (const x of s.filter((y) => y.t > at(16) && y.t < at(86))) assert.ok(Math.abs(x.t / (BEAT / 2) - Math.round(x.t / (BEAT / 2))) < 1e-6);
  assert.ok(s.filter((x) => x.t >= FINALE && x.t < FINALE + 0.3).length >= 9);
  assert.equal(sceneAt(at(27)), '');
});
