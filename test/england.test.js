import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { pruefsumme, schuetze } from '../lib/england-zugang.js';
import { lage, stationsFrom, titel } from '../public/england/fuel-csv.js';
import { placeKind, shopKind } from '../lib/england.js';
import { bankHoliday, isoDay, nearestFuel, rankFuel } from '../public/england/core.js';
import { midnight, phase } from '../public/england/newyear.js';
import { check, decrypt, encrypt, pack, unpack } from '../public/england/surprise-core.js';
import { onRequestGet, onRequestPut } from '../functions/england/media.js';

import { deviceOf, fullUrl, stepsHtml } from '../public/england/install.js';
import { at, BEAT, FINALE, LENGTH, SCENES, sceneAt, score } from '../public/england/score.js';
import { distText, nextTurn, offRoute, sayDist, sayTurn, turnText } from '../public/england/nav-core.js';
import { CARRY, carryClip, distKey, needed, roadOf, turnClips } from '../public/england/voice-core.js';
import { blurFor, eve } from '../public/england/eve.js';
import { light, scene } from '../public/england/scene.js';
import { wish } from '../public/england/core.js';
import { bingo, BINGO, calendar, checkLines, dayNo, daysUntil, lineOf, quietSpots, reminderDue, shuffle } from '../public/england/extras-core.js';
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
test('England: Kopfbilder für jede Tageszeit, nur mit Code, im Browser gemerkt', async () => {
  for (const [stunde, erwartet] of [[3, 'night'], [7, 'dawn'], [12, 'day'], [18, 'dusk'], [23, 'night']]) {
    const am = light(new Date(2027, 5, 1, stunde));
    assert.equal(am, erwartet);
    const bilder = scene({ tall: true, at: am }).match(/\/england\/img\/[^"]+\.webp/g);
    assert.equal(bilder.length, 2);
    for (const b of bilder) {
      assert.ok((await readFile(new URL(`../public${b}`, import.meta.url))).length < 420_000, b);
      assert.equal((await ruf(b)).status, 404);
      assert.match((await ruf(b, G)).headers.get('cache-control'), /^private, max-age=/);
    }
  }
  assert.equal((await ruf('/england/app.js', G)).headers.get('cache-control'), 'private, no-cache');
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
test('England: Navigation spricht Englisch, in Yards und Meilen, und zählt Ausfahrten', () => {
  assert.equal(turnText({ type: 7, exit: 2, name: 'Portway, A509' }), 'At the roundabout, take the 2nd exit onto Portway, A509');
  assert.equal(turnText({ type: 7, exit: 1, name: '' }), 'At the roundabout, take the 1st exit');
  assert.equal(turnText({ type: 12, name: 'M6' }), 'Keep left for M6');
  assert.equal(distText(0.4572), '500 yds'); assert.equal(distText(1.609344), '1.0 mi'); assert.equal(distText(48.3), '30 mi');
  assert.deepEqual([0.09, 0.46, 0.8, 1.6, 2.4, 40].map(sayDist), ['100 yards', '500 yards', 'half a mile', '1 mile', '1 and a half miles', '25 miles']);
  assert.equal(sayTurn({ type: 0, name: 'H6 Childs Way, A4146' }, { stage: 'demnaechst', distKm: 0.46 }), 'In 500 yards, turn left onto H6 Childs Way, the A 4 1 4 6.');
  assert.equal(sayTurn({ type: 0, name: 'High Street' }), 'Turn left now.');
  const steps = [{ type: 11, km: 0 }, { type: 7, km: 1, exit: 2 }, { type: 6, km: 1.1 }, { type: 1, km: 2 }, { type: 10, km: 3 }];
  assert.equal(nextTurn(steps, 1.08).type, 7); // noch im Kreisverkehr
  assert.equal(nextTurn(steps, 1.2).type, 1);
  assert.equal(nextTurn(steps, 2.9).type, 10);
  assert.ok(offRoute(0.12, 10) && !offRoute(0.05, 10) && !offRoute(0.12, 90));
});
test('England: Dank nur an Silvester, nach britischer Zeit; 2027 wird bis Mitternacht klarer', () => {
  assert.equal(wish(new Date('2026-12-31T16:00:00Z')), 'Thanks for 2026.\nNot long, but important.');
  assert.equal(wish(new Date('2027-01-01T00:10:00Z')), '');
  assert.equal(wish(new Date('2026-12-30T20:00:00Z')), '');
  assert.ok(blurFor(7 * 3600000) > blurFor(3600000) && blurFor(3600000) > blurFor(0) && blurFor(0) > 1);
  assert.match(eve(2027), />2026</); assert.match(eve(2027), /until 2027/);
});
test('England: Datenschutz und Impressum auf Englisch, überall verlinkt, nichts Persönliches der Empfängerin', async () => {
  const lies = (f) => readFile(new URL(`../public/england/${f}`, import.meta.url), 'utf8');
  const [seite, start, app] = await Promise.all(['privacy.html', 'index.html', 'app.js'].map(lies));
  assert.match(seite, /noindex/); assert.match(seite, /id="legal"/);
  for (const w of ['gr_england', 'gr_name', 'openrouteservice', 'Cloudflare', 'OpenStreetMap Foundation', 'Google Maps', '92 days', 'ico.org.uk']) assert.ok(seite.includes(w), w);
  for (const s of [start, app]) { assert.match(s, /href="\/england\/privacy"/); assert.doesNotMatch(s, /datenschutz\.html|impressum\.html/); }
  assert.equal((await ruf('/england/privacy')).status, 404);
  assert.equal((await ruf('/england/privacy', G)).status, 200);
});
test('England: Zu jeder Ansage gibt es eine Aufnahme', async () => {
  const ordner = new URL('../public/england/voice/', import.meta.url);
  const dateien = new Set(await readdir(ordner));
  const pakete = {};
  const da = async ([p, k]) => (p === 'road' ? dateien.has(`${k}.mp3`) : Boolean((pakete[p] ||= JSON.parse(await readFile(new URL(`${p}.json`, ordner), 'utf8')))[k]));
  const schritte = [0, 1, 2, 3, 4, 5, 9, 10, 12, 13].map((type) => ({ type, name: 'Portway, A38' })).concat([undefined, 1, 5, 10, 14].map((exit) => ({ type: 7, exit, name: 'M6' })));
  for (const s of schritte) for (const single of [true, false]) for (const [stage, distKm] of [['jetzt', 0.05], ...[0.01, 0.1, 0.2, 0.3, 0.45, 0.594, 0.6, 0.9, 1.5, 3].map((d) => ['demnaechst', d])]) {
    for (const c of turnClips(s, { stage, distKm, single })) assert.ok(await da(c), `${c}`);
  }
  for (const v of CARRY) assert.ok(await da(['talk', `c${v}`]));
  for (const k of ['go', 'end', 'stop']) assert.ok(await da(['talk', k]));
  assert.deepEqual(['Portway, A509', 'Portway, A38', 'A38(M)', 'M6', 'A4146', 'High Street', 'B4100'].map(roadOf), ['', 'A38', 'A38M', 'M6', '', '', '']);
  assert.deepEqual([0.0914, 0.4572, 0.8047, 1.6].map(distKey), ['y100', 'y500', 'm2', 'm4']);
  assert.deepEqual(carryClip(19.4), [['talk', 'c48']]);
  assert.deepEqual(turnClips({ type: 7, exit: 2, name: 'M6' }, { stage: 'frueh', distKm: 0.8 }), [['7-2', 'm2+'], ['road', 'M6']]);
  assert.deepEqual(needed([{ type: 11, name: 'A38' }, { type: 0, name: 'A38' }, { type: 10 }]), { packs: ['talk', '0', '10'], roads: ['A38'] });
});

test('Kinderziele England: Anlagenteile, Hotelbecken und Figuren sind kein Ausflug', async () => {
  const { placeKind: art } = await import('../lib/england.js');
  assert.equal(art({ name: 'Training Pool', leisure: 'swimming_pool' }), null);
  assert.equal(art({ name: 'Amwell Rise Tunnel', railway: 'miniature' }), null);
  assert.equal(art({ name: 'Barefoot Clinic' }), null);
  assert.equal(art({ name: 'Olympia Arcade', tourism: 'theme_park' }), null);
  assert.equal(art({ name: 'Tipton Leisure Centre', leisure: 'sports_centre', sport: 'swimming' }).what, 'Swimming pool');
  assert.equal(art({ name: 'Brockwell Park Miniature Railway', railway: 'miniature' }).what, 'Miniature railway');
  assert.equal(art({ name: 'The Gruffalo Trail' }).what, 'Family trail');
});
test('England: Satz des Tages erst nach Freigabe, der Reihe nach, Wechsel um Mitternacht britischer Zeit', async () => {
  const d = new Date('2027-07-01T22:30:00Z'); // in London 23:30
  const l = checkLines({ ok: true, from: dayNo(d), lines: [{ t: ' Eins\n' }, { t: '' }, { t: 'Zwei', de: 'x' }] });
  assert.deepEqual(l.lines.map((x) => x.t), ['Eins', 'Zwei']);
  assert.equal(lineOf(l, d), 'Eins');
  assert.equal(lineOf(l, new Date('2027-07-01T23:30:00Z')), 'Zwei');
  assert.equal(lineOf(l, new Date('2027-07-02T23:30:00Z')), 'Eins');
  assert.equal(daysUntil(1, l, d), 1); assert.equal(daysUntil(0, l, d), 0);
  assert.equal(lineOf({ ...l, ok: false }, d), ''); assert.equal(lineOf(null, d), '');
  assert.equal(checkLines({ ok: true, lines: [] }).ok, false); assert.equal(checkLines('x'), null);
  const put = (wer, name, typ) => onRequestPut({ env: { ALARME: { put: async () => {} } }, data: { wer }, request: new Request(`https://x.test/england/media?name=${name}`, { method: 'PUT', headers: { 'x-typ': typ }, body: new Uint8Array(200) }) });
  assert.equal((await put('absender', 'lines', 'application/json')).status, 200);
  assert.equal((await put('gast', 'lines', 'application/json')).status, 404);
  assert.equal((await put('absender', 'lines', 'image/png')).status, 400);
  assert.equal((await put('absender', 'photo', 'application/json')).status, 400);
});
test('England: Erinnerung nur wenn eingeschaltet, einmal am Tag, Kalendereintrag zur Ortszeit', () => {
  const um = (h, m = 0) => new Date(2027, 0, 5, h, m);
  const t = { on: true, at: '15:00' };
  assert.ok(reminderDue(t, um(15))); assert.ok(reminderDue(t, um(17, 59)));
  for (const [x, d] of [[t, um(14, 59)], [t, um(18)], [{ ...t, on: false }, um(15)], [{ on: true, at: '' }, um(15)], [{ ...t, done: dayNo(um(15)) }, um(15)], [undefined, um(15)]]) assert.ok(!reminderDue(x, d));
  const c = calendar('20:30', new Date('2027-01-05T10:00:00Z'));
  assert.match(c, /DTSTART:20270105T203000\r\nDTEND:20270105T204000\r\nRRULE:FREQ=DAILY/);
  assert.match(c, /DTSTAMP:20270105T100000Z/);
  for (const x of ['', null, '25:00', 'toString']) assert.equal(calendar(x), null);
});
test('England: Bingo erkennt Reihen, ruhige Orte sind nah', () => {
  assert.ok(bingo([4, 5, 6, 7])); assert.ok(bingo([1, 5, 9, 13])); assert.ok(bingo([3, 6, 9, 12])); assert.ok(!bingo([3, 4, 5, 6]));
  assert.deepEqual([...shuffle(BINGO)].sort(), [...BINGO].sort()); assert.equal(new Set(BINGO).size, BINGO.length);
  assert.deepEqual(quietSpots([{ name: 'weit', kind: 'park', lat: 53, lng: -1.9 }, { name: 'B', kind: 'park', lat: 52.5, lng: -1.9 }, { name: 'A', kind: 'wasser', lat: 52.49, lng: -1.9 }, { name: 'Zoo', kind: 'tiere', lat: 52.48, lng: -1.9 }], [-1.9, 52.48]).map((p) => p.name), ['A', 'B']);
});
