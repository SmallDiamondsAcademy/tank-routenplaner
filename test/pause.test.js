import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  neueMuedigkeit, muedigkeitTick, tageszeitFaktor, verkehrsFaktor, gruendeText, pauseTitel, dauerText, dauerGesprochen,
  neueLenkzeit, lenkTick, lenkzeitLaden, lenkText, pauseVorschlaege, ortZeile, ortGesprochen, PAUSE_AB_MIN,
} from '../public/pause-core.js';
import { istKette, parsePauseOrte, pauseQuery, pauseBoxes, lage } from '../lib/pause.js';
import { cumulativeKm } from '../lib/route-pos.js';
import { onRequestPost } from '../functions/api/pause.js';
import { clearMemoryCache } from '../lib/cache.js';
import { verstehe, bestaetigung } from '../public/sprache-core.js';
import { speaks } from '../public/live-core.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });

const MIN = 60000;
const tag = (h, m = 0) => new Date(2026, 11, 21, h, m);

// Fährt `minuten` lang mit `kmh` (Schritte à 1 Minute) ab `start`.
function fahre(p, { start, minuten, kmh = 120, schritt = 1 }) {
  let ev = [];
  let t = start.getTime();
  for (let i = 0; i < minuten; i += schritt) {
    t += schritt * MIN;
    const r = muedigkeitTick(p, { now: t, kmDelta: (kmh * schritt) / 60, kmh, date: new Date(t) });
    p = r.p;
    if (r.ereignis) ev.push([i + schritt, r.ereignis]);
  }
  return { p, ev, t };
}

test('Tageszeit: Nachttief zählt am stärksten, Mittagstief etwas', () => {
  assert.equal(tageszeitFaktor(tag(3)).f, 1.6);
  assert.equal(tageszeitFaktor(tag(23)).f, 1.3);
  assert.equal(tageszeitFaktor(tag(14)).f, 1.2);
  assert.equal(tageszeitFaktor(tag(10)).f, 1);
});

test('Verkehr: Stop-and-go und lange Monotonie zählen mehr', () => {
  assert.equal(verkehrsFaktor(15, 0).grund, 'stau');
  assert.equal(verkehrsFaktor(120, 50).grund, 'monoton');
  assert.equal(verkehrsFaktor(120, 10).f, 1);
  assert.equal(verkehrsFaktor(80, 90).f, 1);
});

test('Müdigkeit: tagsüber bei 90 km/h Vorschlag nach 2 Std. bzw. 200 km', () => {
  const start = tag(9);
  const r = fahre(neueMuedigkeit(start.getTime()), { start, minuten: 130, kmh: 90 });
  assert.deepEqual(r.ev[0], [PAUSE_AB_MIN, 'pause']);
  // Schnell auf der Autobahn: die 200 km kommen vor den 2 Stunden.
  const r2 = fahre(neueMuedigkeit(start.getTime()), { start, minuten: 130, kmh: 130 });
  assert.ok(r2.ev[0][0] < 100, `bei 130 km/h nach ${r2.ev[0][0]} Min.`);
});

test('Müdigkeit: nachts und im Stau kommt der Vorschlag deutlich früher', () => {
  const nacht = tag(2);
  const r = fahre(neueMuedigkeit(nacht.getTime()), { start: nacht, minuten: 120, kmh: 90 });
  assert.ok(r.ev[0][0] <= 80, `nachts nach ${r.ev[0][0]} Min.`);
  assert.match(gruendeText(r.p), /^Nachts ermüdet man schneller/);
  const stau = tag(10);
  const r2 = fahre(neueMuedigkeit(stau.getTime()), { start: stau, minuten: 120, kmh: 15 });
  assert.ok(r2.ev[0][0] <= 95 && r2.ev[0][0] >= 85, `im Stau nach ${r2.ev[0][0]} Min.`);
  assert.match(gruendeText(r2.p), /Stop-and-go/);
});

test('Müdigkeit: 15 Min. Stillstand gilt als Pause, kurzer Halt nicht', () => {
  const start = tag(9);
  let { p, t } = fahre(neueMuedigkeit(start.getTime()), { start, minuten: 100, kmh: 100 });
  const vorher = p.belastung;
  // 10 Minuten an der Ampel/Tankstelle: zählt weiter.
  for (let i = 0; i < 10; i++) { t += MIN; ({ p } = muedigkeitTick(p, { now: t, kmh: 0 })); }
  assert.ok(p.belastung > vorher);
  // Insgesamt 15 Minuten Stillstand: erholt.
  let ev = null;
  for (let i = 0; i < 6 && !ev; i++) { t += MIN; ({ p, ereignis: ev } = muedigkeitTick(p, { now: t, kmh: 0 })); }
  assert.equal(ev, 'erholt');
  assert.equal(p.belastung, 0);
  // App 20 Minuten zu, nicht bewegt: ebenfalls erholt.
  ({ p } = fahre(p, { start: new Date(t), minuten: 30 }));
  const r = muedigkeitTick(p, { now: t + 50 * MIN, kmDelta: 0, kmh: 0 });
  assert.equal(r.ereignis, 'erholt');
});

test('Müdigkeit: nach dem Vorschlag erst 30 Min. später wieder, dann dringlicher', () => {
  const start = tag(9);
  const r = fahre(neueMuedigkeit(start.getTime()), { start, minuten: 160, kmh: 80 });
  assert.equal(r.ev.length, 2);
  assert.equal(r.ev[1][0] - r.ev[0][0], 30);
  assert.match(pauseTitel(r.p), /Bitte jetzt eine Pause/);
});

test('Texte: Dauer geschrieben und gesprochen', () => {
  assert.equal(dauerText(125), '2 Std. 5 Min.');
  assert.equal(dauerText(45), '45 Min.');
  assert.equal(dauerGesprochen(122, true), '2 Stunden');
  assert.equal(dauerGesprochen(62, true), 'einer Stunde');
  assert.equal(dauerGesprochen(30), '30 Minuten');
});

test('Lenkzeit: Hinweis bei 4 Std., Pflichtpause bei 4,5 Std.', () => {
  let l = neueLenkzeit(0);
  const ev = [];
  for (let i = 1; i <= 280; i++) {
    const r = lenkTick(l, { now: i * MIN, kmh: 80, kmDelta: 1.3 });
    l = r.l;
    if (r.ereignis) ev.push([i, r.ereignis]);
  }
  assert.deepEqual(ev, [[240, 'lenk-bald'], [270, 'lenk-max']]);
  assert.match(lenkText('lenk-max', l).titel, /45 Min\. Pause/);
});

test('Lenkzeit: 45 Min. Pause oder 15 + 30 setzen zurück, 30 allein nicht', () => {
  const fahr = (l, t0, min) => { for (let i = 1; i <= min; i++) lenkTick(l, { now: t0 + i * MIN, kmh: 80, kmDelta: 1.3 }); return t0 + min * MIN; };
  const steh = (l, t0, min) => { let ev = null; for (let i = 1; i <= min; i++) ev = lenkTick(l, { now: t0 + i * MIN, kmh: 0 }).ereignis || ev; return [t0 + min * MIN, ev]; };
  let l = neueLenkzeit(0);
  let t = fahr(l, 0, 120);
  let ev;
  [t, ev] = steh(l, t, 30);
  t = fahr(l, t, 1);
  assert.ok(l.lenkMin > 120, '30 Min. allein reichen nicht');
  [t, ev] = steh(l, t, 15);
  t = fahr(l, t, 60);
  assert.equal(l.teil15, true);
  [t, ev] = steh(l, t, 30);
  assert.equal(ev, 'pause-erfuellt');
  assert.equal(l.lenkMin, 0);
  assert.ok(l.tagMin > 180, 'Tageslenkzeit bleibt');
  l = neueLenkzeit(0);
  t = fahr(l, 0, 200);
  [t, ev] = steh(l, t, 45);
  assert.equal(ev, 'pause-erfuellt');
});

test('Lenkzeit: gespeicherter Stand, Ruhezeit und Pause zwischen Fahrten', () => {
  const gestern = { lenkMin: 200, tagMin: 500, teil15: false, letzt: 0, gewarnt: ['tag-bald'] };
  assert.equal(lenkzeitLaden(gestern, 10 * 60 * MIN).tagMin, 0); // 10 Std. Ruhe
  const nachPause = lenkzeitLaden(gestern, 50 * MIN);
  assert.equal(nachPause.lenkMin, 0);
  assert.equal(nachPause.tagMin, 500);
  assert.deepEqual(nachPause.gewarnt, ['tag-bald']);
  assert.equal(lenkzeitLaden(gestern, 5 * MIN).lenkMin, 200);
});

test('Lenkzeit: Tageslenkzeit 9 und 10 Std.', () => {
  const l = { ...neueLenkzeit(0), tagMin: 505, lenkMin: 10 };
  const ev = [];
  for (let i = 1; i <= 100; i++) { const r = lenkTick(l, { now: i * MIN, kmh: 80, kmDelta: 1.3 }); if (r.ereignis) ev.push(r.ereignis); }
  assert.deepEqual(ev, ['tag-bald', 'tag-max', 'tag-lang']);
});

test('Ketten bleiben draußen', () => {
  assert.equal(istKette({ name: 'Café Sonnenschein' }), false);
  assert.equal(istKette({ name: 'Bäckerei Kamps' }), true);
  assert.equal(istKette({ name: 'Irgendwas', brand: 'Starbucks' }), true);
  assert.equal(istKette({ name: 'McDonald\'s' }), true);
  assert.equal(istKette({ name: 'Backstube Meier' }, 3), true); // dreimal in der Gegend
});

// Gerade Autobahn nach Osten bei 51,5° N, 50 km.
const coords = Array.from({ length: 51 }, (_, i) => [7 + i * 0.0144, 51.5]);
const cum = cumulativeKm(coords, 50);

test('Lage: Rastplatz rechts (südlich bei Fahrt nach Osten) gilt, links nicht', () => {
  assert.equal(lage([7.1, 51.4985], coords, cum).rechts, true);
  assert.equal(lage([7.1, 51.5015], coords, cum).rechts, false);
});

test('parsePauseOrte: Ausfahrt zählt, Ketten und Gegenfahrbahn fallen raus', () => {
  const els = [
    { type: 'node', id: 1, lat: 51.5, lon: 7.144, tags: { highway: 'motorway_junction', ref: '34', name: 'Bochum-Stahlhausen' } },
    { type: 'node', id: 2, lat: 51.51, lon: 7.15, tags: { amenity: 'cafe', name: 'Hofcafé Lindenhof', opening_hours: 'Mo-Su 08:00-18:00' } },
    { type: 'node', id: 3, lat: 51.505, lon: 7.146, tags: { amenity: 'fast_food', name: 'McDonald\'s', brand: 'McDonald\'s' } },
    { type: 'node', id: 4, lat: 51.505, lon: 7.146, tags: { shop: 'bakery', name: 'Kamps' } },
    { type: 'way', id: 5, center: { lat: 51.4985, lon: 7.3 }, tags: { highway: 'rest_area', name: 'Rastplatz Ost', toilets: 'yes' } },
    { type: 'way', id: 6, center: { lat: 51.5015, lon: 7.3 }, tags: { highway: 'rest_area', name: 'Gegenrichtung' } },
    { type: 'node', id: 7, lat: 51.56, lon: 7.15, tags: { amenity: 'cafe', name: 'Zu weit weg' } },
    { type: 'node', id: 8, lat: 51.51, lon: 7.16, tags: { amenity: 'cafe', name: 'Coffeeshop Groen' } },
  ].map((e) => ({ ...e, lat: e.lat ?? e.center.lat, lon: e.lon ?? e.center.lon }));
  const orte = parsePauseOrte(els, coords, cum);
  assert.deepEqual(orte.map((o) => o.name), ['Hofcafé Lindenhof', 'Rastplatz Ost']);
  const [hof, rast] = orte;
  assert.equal(hof.art, 'hofcafe');
  assert.equal(hof.ausfahrt, 'Ausfahrt 34 Bochum-Stahlhausen');
  assert.deepEqual(hof.bei, [7.144, 51.5]);
  assert.ok(hof.umwegMin >= 2 && hof.umwegMin <= 6);
  assert.equal(rast.umwegKm, 0);
  assert.equal(rast.toiletten, true);
});

test('pauseVorschlaege: Cafés vor Bäckerei, geschlossene raus, Rastplatz dabei; Berufsfahrer zuerst Rastplätze', () => {
  const orte = [
    { id: 'a', art: 'cafe', name: 'A', routeKm: 12, umwegMin: 4, oeffnungszeiten: 'x' },
    { id: 'b', art: 'baeckerei', name: 'B', routeKm: 10, umwegMin: 4, oeffnungszeiten: 'x' },
    { id: 'c', art: 'cafe', name: 'C zu', routeKm: 8, umwegMin: 2, oeffnungszeiten: 'zu' },
    { id: 'd', art: 'hofcafe', name: 'D', routeKm: 20, umwegMin: 6, oeffnungszeiten: 'x' },
    { id: 'e', art: 'cafe', name: 'E hinter mir', routeKm: 2, umwegMin: 1 },
    { id: 'r1', art: 'rastplatz', name: 'R1', routeKm: 15, umwegMin: 0 },
    { id: 'r2', art: 'rastplatz', name: 'R2', routeKm: 30, umwegMin: 0, lkw: true },
    { id: 'f', art: 'cafe', name: 'F weit', routeKm: 60, umwegMin: 1 },
  ];
  const offen = (oh) => (oh === 'zu' ? false : oh === 'x' ? true : null);
  const l = pauseVorschlaege(orte, { progressKm: 5, avgKmh: 100, offen });
  assert.deepEqual(l.map((o) => o.id), ['b', 'a', 'r1', 'd']);
  const b = pauseVorschlaege(orte, { progressKm: 5, avgKmh: 100, offen, beruf: true });
  assert.deepEqual(b.map((o) => o.id), ['a', 'r1', 'r2']);
  assert.match(ortZeile({ ...orte[0], ausfahrt: 'Ausfahrt 12 Venlo', offenJetzt: true }, 5), /Café · Ausfahrt 12 Venlo in 7 km · Umweg ca. 4 Min. · jetzt offen/);
  assert.match(ortGesprochen({ ...orte[0], ausfahrt: 'Ausfahrt 12 Venlo' }, 5), /bei A, Ausfahrt 12 Venlo, in 7 Kilometern/);
});

test('/api/pause: fragt Overpass in wenigen Rechtecken und liefert Orte', async () => {
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.match(decodeURIComponent(String(init.body)), /rest_area/);
    return new Response(JSON.stringify({ elements: [
      { type: 'node', id: 9, lat: 51.501, lon: 7.2, tags: { amenity: 'cafe', name: 'Café am Markt' } },
    ] }), { status: 200 });
  };
  const res = await onRequestPost({ request: new Request('https://x/api/pause', { method: 'POST', body: JSON.stringify({ coords, distanceKm: 50 }) }) });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.ok(calls >= 1 && calls <= 6);
  assert.equal(body.orte[0].name, 'Café am Markt');
  assert.ok(pauseBoxes(coords).length <= 6);
  assert.match(pauseQuery([51, 7, 52, 8]), /motorway_junction/);
});

test('Sprache: „Pause“, „Ich bin müde“, „Kaffee“', () => {
  for (const t of ['Pause', 'Pause machen', 'ich brauche eine Pause', 'Ich bin müde', 'Kaffee', 'Rastplatz', 'wo gibt es Kaffee']) {
    assert.equal(verstehe(t).typ, 'pause', t);
  }
  assert.match(bestaetigung({ typ: 'pause' }), /Pause/);
  assert.equal(verstehe('nach Pausenhausen').typ, 'route');
});

test('Ansagen: Pause und Lenkzeit auch bei „Nur Wichtiges“, nicht bei „Stumm“', () => {
  assert.equal(speaks('wichtig', 'pause'), true);
  assert.equal(speaks('wichtig', 'lenkzeit'), true);
  assert.equal(speaks('aus', 'pause'), false);
});
