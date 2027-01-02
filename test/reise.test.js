import { uhrText } from '../public/genuss-core.js';
// Reiseplan: Tage und Abende für Urlaub, Dienstreise und Feierabend.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { besteTanke, STOPPS_MAX, bedarf, entpacke, frischeAuf, ideen, packe, planeAlle, rechneTag, reiseTage, verplant, vorschlag } from '../public/reise-core.js';
import { auswahl, einkehrArt, kuechen, parseEinkehr, zeitenOffenesEnde } from '../lib/einkehr.js';

const lies = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const NOW = new Date(2027, 4, 1, 9); // Samstag, 1. Mai
const START = [7.22, 51.48];
const um = (i, r) => ({ lat: 51.48 + Math.sin(i) * r, lng: 7.22 + Math.cos(i) * r * 1.5 });
const ort = {
  hoefe: [...Array(8)].map((_, i) => ({ id: `h${i}`, name: `Hof ${i}`, art: i === 7 ? 'automat' : 'hofladen', ...um(i, 0.06), produkte: [{ id: 'eier' }], oeffnungszeiten: i === 7 ? '24/7' : 'Mo-Sa 09:00-18:00' })),
  ziele: [...Array(18)].map((_, i) => ({ id: `z${i}`, name: `Ziel ${i}`, art: ['aussicht', 'burg', 'museum', 'wasser', 'park', 'natur'][i % 6], ...um(i + 0.5, 0.07), bekannt: 2, ...(i % 6 === 2 ? { oeffnungszeiten: 'Tu-Su 10:00-17:00' } : {}) })),
  einkehr: [
    ...[...Array(14)].map((_, i) => ({ id: `e${i}`, name: `Gasthaus ${i}`, art: 'essen', was: 'Restaurant', kueche: [['Regionale Küche', 'Italienisch', 'Griechisch'][i % 3]], punkte: 3, ...um(i * 2, 0.03), oeffnungszeiten: 'Tu-Sa 11:30-22:00; Su 11:30-20:00' })),
    { id: 'th', name: 'Solebad', art: 'abend', was: 'Therme', ...um(1, 0.04), oeffnungszeiten: 'Mo-Su 09:00-23:00' },
    { id: 'ki', name: 'Casablanca', art: 'abend', was: 'Kino', ...um(2, 0.02), website: 'https://example.org/' },
  ],
  maerkte: [{ id: 'm1', name: 'Wochenmarkt', art: 'markt', ...um(4, 0.01), oeffnungszeiten: 'We 08:00-13:00' }],
};
const min = (u) => Number(u.slice(0, 2)) * 60 + Number(u.slice(3));

test('Tage: Urlaub ganze Tage, Dienstreise Abende, Wochenende und Feiertag frei, höchstens 14', () => {
  const d = reiseTage({ art: 'dienst', von: '2027-05-03', bis: '2027-05-09', now: NOW });
  assert.deepEqual(d.map((t) => t.modus), ['abend', 'abend', 'abend', 'tag', 'abend', 'tag', 'tag']); // 6. Mai: Himmelfahrt
  assert.equal(reiseTage({ art: 'urlaub', von: '2027-04-20', bis: '2027-07-01', now: NOW }).length, 14);
  assert.equal(reiseTage({ art: 'urlaub', von: '2027-04-20', bis: '2027-05-02', now: NOW })[0].datum, '2027-05-01');
  assert.equal(reiseTage({ art: 'urlaub', von: '2027-05-01', bis: '2027-05-02', now: new Date(2027, 4, 1, 17) })[0].modus, 'abend');
});

test('Urlaub: jeden Tag ein anderer, machbarer Plan mit Essen zur Essenszeit', () => {
  const tage = reiseTage({ art: 'urlaub', von: '2027-05-04', bis: '2027-05-08', now: NOW });
  const alle = planeAlle({ start: START, ort, tage, now: NOW });
  const ids = alle.flat().map((s) => s.item.id);
  assert.equal(new Set(ids).size, ids.length, 'nichts doppelt');
  alle.forEach((stopps, i) => {
    const p = rechneTag({ start: START, stopps, tag: tage[i], now: NOW });
    assert.ok(stopps.length >= 3 && stopps.length <= STOPPS_MAX, tage[i].datum);
    assert.equal(p.schlecht, 0);
    assert.equal(p.spaet, false);
    const essen = p.stopps.find((s) => s.typ === 'essen');
    assert.ok(essen, 'Essen dabei');
    const t = min(essen.ankunft);
    assert.ok((t >= 690 && t <= 825) || (t >= 1035 && t <= 1260), essen.ankunft);
    if (tage[i].datum !== '2027-05-06') assert.ok(stopps.some((s) => s.typ === 'hof'), 'Einkaufen dabei'); // Feiertag: Höfe zu
    else assert.equal(essen.offen, null, 'am Feiertag nicht als sicher offen ausgeben');
  });
});

test('Feierabend: beginnt nach der Arbeit, endet bis 23 Uhr, montags hat kein Gasthaus offen', () => {
  const tage = reiseTage({ art: 'dienst', von: '2027-05-03', bis: '2027-05-05', now: NOW }).map((t) => ({ ...t, ab: '18:00' }));
  const alle = planeAlle({ start: START, ort, tage, now: NOW });
  const p = alle.map((stopps, i) => rechneTag({ start: START, stopps, tag: tage[i], now: NOW }));
  for (const x of p) { assert.equal(x.startUhr, '18:00'); assert.ok(min(x.ende) <= 23 * 60); assert.equal(x.schlecht, 0); }
  assert.ok(!alle[0].some((s) => s.typ === 'essen'));
  assert.ok(alle[1].some((s) => s.typ === 'essen'));
});

test('Im Winter abends nichts im Dunkeln', () => {
  const tag = { datum: '2027-01-12', modus: 'abend', ab: '17:30' };
  const i = ideen({ start: START, ort, tag, now: new Date(2027, 0, 10) });
  assert.deepEqual(i.erleben.map((s) => s.typ), i.erleben.map(() => 'abend'));
  assert.deepEqual(i.einkaufen.map((s) => s.item.id), ['h7']);
});

test('Einstellungen: ohne Essen und Einkaufen nur Erlebnisse, Wochenmarkt nur am Markttag', () => {
  const tag = { datum: '2027-05-05', modus: 'tag' };
  const s = vorschlag({ start: START, ort, tag, lust: ['natur'], mit: { essen: false, einkaufen: false }, now: NOW });
  assert.ok(s.length && s.every((x) => x.typ === 'ziel'));
  const markt = (datum) => ideen({ start: START, ort, tag: { datum, modus: 'tag' }, now: NOW }).einkaufen.some((x) => x.item.id === 'm1');
  assert.ok(markt('2027-05-05'));
  assert.ok(!markt('2027-05-04'));
  assert.ok(vorschlag({ start: START, ort, tag, lust: [], mit: { essen: true, einkaufen: false }, now: NOW }).some((x) => x.typ === 'essen'));
  assert.deepEqual(vorschlag({ start: START, ort: {}, tag, now: NOW }), []);
});

test('Merken: ohne GPS-Standort, vergangene Tage fallen weg, Unsinn wird abgelehnt', () => {
  const tage = reiseTage({ art: 'urlaub', von: '2027-05-01', bis: '2027-05-03', now: NOW });
  const plan = { art: 'urlaub', ab: '17:30', lust: ['natur'], mit: { essen: true, einkaufen: false, tanken: true }, tage: tage.map((t, i) => ({ ...t, stopps: [{ typ: 'ziel', item: ort.ziele[i], punkte: 3 }] })) };
  const gps = packe({ ...plan, start: { label: 'Mein Standort', coord: [7.123456, 51.4], gps: true } });
  assert.ok(!JSON.stringify(gps).includes('7.123456'));
  const roh = JSON.parse(JSON.stringify(packe({ ...plan, start: { label: 'Bochum', coord: START } })));
  const g = entpacke(roh, new Date(2027, 4, 2, 9));
  assert.deepEqual(g.tage.map((t) => t.datum), ['2027-05-02', '2027-05-03']);
  assert.equal(g.mit.einkaufen, false);
  assert.equal(frischeAuf(g.tage, { ziele: [{ ...ort.ziele[1], name: 'Neu' }] })[0].stopps[0].item.name, 'Neu');
  assert.equal(entpacke(roh, new Date(2027, 5, 1)), null);
  for (const x of [null, {}, { art: 'urlaub', tage: [], ort: {} }, { ...roh, ort: { coord: ['x', 1] } }]) assert.equal(entpacke(x, NOW), null);
  assert.ok(verplant(g.tage, 0).weg.has('z2') && !verplant(g.tage, 0).weg.has('z1'));
});

test('Spritbedarf über alle Tage', () => {
  const b = bedarf([{ stopps: [1], plan: { km: 60 } }, { stopps: [1], route: { distanceKm: 40 }, plan: { km: 99 } }, { stopps: [] }], { consumption: 6 }, 1.5);
  assert.deepEqual(b, { km: 100, liter: 6, euro: 9 });
});

test('Gasthäuser: keine Ketten, kein Rotlicht, nur mit Zeiten; je Gegend die besten', () => {
  const r = { amenity: 'restaurant', name: 'Zur Post', opening_hours: 'Mo-Su 11:00-22:00' };
  assert.equal(einkehrArt(r).was, 'Restaurant');
  assert.equal(einkehrArt({ ...r, brand: 'Kette' }), null);
  assert.equal(einkehrArt({ ...r, opening_hours: undefined }), null);
  assert.equal(einkehrArt({ leisure: 'sauna', name: 'FKK Saunaclub', website: 'x.de' }), null);
  for (const name of ['Diva', 'Apollon-Sauna', 'Herrensauna am Hauptbahnhof']) assert.equal(einkehrArt({ leisure: 'sauna', name, website: 'https://x.de' }), null, name);
  assert.equal(einkehrArt({ leisure: 'sauna', name: 'Saunapark Siebengebirge', website: 'https://x.de' }).was, 'Sauna');
  assert.equal(einkehrArt({ amenity: 'cinema', name: 'Erotheek', website: 'https://x.de' }), null);
  assert.equal(einkehrArt({ amenity: 'cafe', name: 'Carmens Stadtcafé', opening_hours: 'Mo-Su 10:00-18:00' }).was, 'Café');
  assert.deepEqual(zeitenOffenesEnde('Tu-Su 17:00+; Mo off'), { oeffnungszeiten: 'Tu-Su 17:00-22:00; Mo off', offenesEnde: true });
  assert.deepEqual(zeitenOffenesEnde('Mo-Su 11:00-22:00+'), { oeffnungszeiten: 'Mo-Su 11:00-22:00' });
  assert.equal(einkehrArt({ leisure: 'water_park', name: 'Lippe-Therme', website: 'x.de' }).was, 'Therme');
  assert.equal(einkehrArt({ leisure: 'water_park', name: 'Spaßbad', website: 'x.de' }), null);
  assert.deepEqual(kuechen('german;pizza;xyz'), ['Deutsche Küche', 'Pizza']);
  const viele = [...Array(60)].map((_, i) => [`node-${i}`, 51.481, 7.221, { ...r, name: `G${i}`, cuisine: i === 59 ? 'regional' : 'kebab' }]);
  const gut = auswahl(viele);
  assert.equal(gut.length, 25);
  assert.ok(gut.some(([id]) => id === 'node-59'));
  const p = parseEinkehr([...viele, ['way-1', 51.5, 7.22, { leisure: 'sauna', name: 'Waldsauna', website: 'javascript:alert(1)', opening_hours: 'Mo-Su 10:00-22:00' }]], START, 12);
  assert.equal(p.filter((x) => x.art === 'abend').length, 1);
  assert.ok(!/javascript/.test(JSON.stringify(p.find((x) => x.art === 'abend').website || '')));
});

test('App: Dateien offline, Datenschutz genannt, Bereich da', () => {
  for (const f of ['reise.js', 'reise-core.js', 'reise.css']) assert.ok(lies('sw.js').includes(`'/${f}'`), f);
  assert.ok(lies('datenschutz.html').includes('tankplaner-reise'));
  assert.ok(lies('index.html').includes('id="reise"'));
});

test('Uhrzeit: kurz vor der vollen Stunde wird richtig aufgerundet', () => {
  assert.equal(uhrText(719.7), '12:00');
  assert.equal(uhrText(1439.8), '00:00');
});

test('Tanken: kein weiter Umweg für einen Euro Ersparnis', () => {
  const weit = { id: 'weit', price: 2.099, lat: 51, total: 97, detourKm: 21.4 };
  const nah = { id: 'nah', price: 2.179, lat: 51, total: 98.3, detourKm: 2.1 };
  assert.equal(besteTanke([weit, nah]).id, 'nah');
  assert.equal(besteTanke([weit]).id, 'weit');
  assert.equal(besteTanke([{ ...weit, id: 'x', detourKm: 3 }, nah]).id, 'x');
  assert.equal(besteTanke([]), null);
});
