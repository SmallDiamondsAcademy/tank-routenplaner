import test from 'node:test';
import assert from 'node:assert/strict';
import { ankunftStand, naeherungKm, naeherungText, abseitsText, seiteAn, ersatzHoefe } from '../public/ankunft-core.js';
import { buildTrack, locate, speaks } from '../public/live-core.js';
import { verstehe } from '../public/sprache-core.js';

test('Ankündigung: Landstraße 500 m, im Ort 250 m', () => {
  assert.equal(naeherungKm(80), 0.5);
  assert.equal(naeherungKm(50), 0.25);
  assert.equal(ankunftStand({ restKm: 0.45, luftKm: 0.4, speedKmh: 80 }), 'nah');
  assert.equal(ankunftStand({ restKm: 0.45, luftKm: 0.4, speedKmh: 45 }), null);
  assert.equal(ankunftStand({ restKm: 0.24, luftKm: 0.2, speedKmh: 45 }), 'nah');
});

test('erst abbiegen, dann ankündigen', () => {
  assert.equal(ankunftStand({ restKm: 0.24, luftKm: 0.2, speedKmh: 45, abbiegenKm: 0.1 }), null);
  assert.equal(ankunftStand({ restKm: 0.24, luftKm: 0.2, speedKmh: 45, abbiegenKm: 0.9 }), 'nah');
});

test('angekommen: am Hof, an der Zufahrt oder geparkt, aber nicht beim Vorbeifahren auf der alten Route', () => {
  assert.equal(ankunftStand({ restKm: 0.2, luftKm: 0.05, speedKmh: 30 }), 'da');
  assert.equal(ankunftStand({ restKm: 0.02, luftKm: 0.35, speedKmh: 30 }), 'da');
  assert.equal(ankunftStand({ restKm: 0.1, luftKm: 0.1, speedKmh: 0 }), 'da');
  assert.equal(ankunftStand({ restKm: 0, luftKm: 3, speedKmh: 80 }), null);
  assert.equal(ankunftStand({ restKm: 0, luftKm: 0.4, speedKmh: 80, aufRoute: false }), null);
});

test('Straßenseite und Texte', () => {
  const nord = buildTrack([[7, 51], [7, 51.01]], 1.1); // Fahrt nach Norden
  assert.equal(seiteAn(nord, 0.55, [7.001, 51.005]), 'rechts');
  assert.equal(seiteAn(nord, 0.55, [6.999, 51.005]), 'links');
  assert.equal(seiteAn(nord, 0.55, [7, 51.007]), null, 'geradeaus: keine Seite');
  assert.equal(naeherungText('Hof Müller', 0.25, 'rechts'), 'In 250 Metern bist du da: Hof Müller, auf der rechten Seite.');
  assert.equal(naeherungText('', 0.5), 'In 500 Metern hast du dein Ziel erreicht.');
  assert.equal(abseitsText(0.05), '');
  assert.match(abseitsText(0.6), /600 m/);
  assert.ok(speaks('wichtig', 'ankunft') && speaks('normal', 'ankunft') && !speaks('aus', 'ankunft'));
});

const mittag = new Date(2026, 11, 29, 12, 0); // Dienstag
const hof = (id, lng, produkte, mehr = {}) => ({ id, name: id, art: 'hofladen', lng, lat: 51.5, produkte: produkte.map((p) => ({ id: p, sicher: true })), oeffnungszeiten: 'Mo-Sa 08:00-18:00', ...mehr });
const lage = { point: [7, 51.5], weiter: [7.3, 51.5], now: mittag };

test('Ersatz: passendes Angebot, offen, ohne schon besuchte Höfe', () => {
  const hoefe = [
    hof('hier', 7, ['eier']), hof('doppelt', 7.0005, ['eier']), hof('zu', 7.02, ['eier'], { oeffnungszeiten: 'Fr 08:00-18:00' }),
    hof('honig', 7.03, ['honig']), hof('nah', 7.05, ['eier']), hof('weit', 7.25, ['eier']), hof('zurueck', 6.8, ['eier']),
  ];
  const r = ersatzHoefe(hoefe, { ...lage, wunsch: new Set(['eier']), weg: new Set(['hier']), hier: { lng: 7, lat: 51.5 } });
  assert.deepEqual(r.map((x) => x.hof.id), ['nah', 'weit', 'zurueck']);
  assert.ok(r[0].offen && r[0].umwegKm < 0.1);
});

test('Ersatz: sicher offen schlägt unbekannt, mehr Treffer zählen, unsichere bleiben drin', () => {
  const r = ersatzHoefe([hof('unklar', 7.04, ['eier'], { oeffnungszeiten: null }), hof('offen', 7.06, ['eier']), hof('beides', 7.1, ['eier', 'milch'])],
    { ...lage, wunsch: new Set(['eier', 'milch']) });
  assert.deepEqual(r.map((x) => x.hof.id), ['beides', 'offen', 'unklar']);
  assert.equal(r[2].offen, false);
});

test('Ersatz: schließt gleich nach der Ankunft → nicht vorschlagen; ohne Wunsch keine Winzer und Märkte', () => {
  assert.equal(ersatzHoefe([hof('knapp', 7.01, ['eier'], { oeffnungszeiten: 'Mo-Sa 08:00-12:05' })], { ...lage, wunsch: new Set(['eier']) }).length, 0);
  const r = ersatzHoefe([hof('Weingut X', 7.01, ['getraenke'], { art: 'getraenke' }), hof('markt', 7.01, [], { art: 'markt' }), hof('hof', 7.02, ['obst'])], lage);
  assert.deepEqual(r.map((x) => x.hof.id), ['hof']);
});

test('Ersatz: Höfe ohne eingetragenes Angebot nur als Auffüller, nah und als unbekannt gekennzeichnet', () => {
  const r = ersatzHoefe([hof('leer', 7.01, []), hof('weitleer', 7.29, []), hof('eier', 7.1, ['eier'])], { ...lage, wunsch: new Set(['eier']) });
  assert.deepEqual(r.map((x) => [x.hof.id, x.unbekannt]), [['eier', false], ['leer', true]]);
});

test('Sprache: nicht bekommen', () => {
  for (const t of ['Nicht bekommen', 'Ich habe nichts bekommen', 'Ich habe es nicht bekommen', 'Der Hof hat zu', 'Betriebsferien', 'Hat geschlossen', 'Ist ausverkauft', 'Anderen Hof suchen']) {
    assert.equal(verstehe(t).typ, 'nicht-bekommen', t);
  }
  assert.equal(verstehe('Zu Hof Müller').typ, 'route');
});

test('Abstecher hin und zurück auf derselben Straße: der Fortschritt springt nicht am Hof vorbei', () => {
  // 1 km nach Norden zum Hof, wenden, zurück. Das GPS weicht mal links, mal rechts ab.
  const hin = Array.from({ length: 21 }, (_, i) => [7, 51 + i * 0.00045]);
  const track = buildTrack([...hin, ...hin.slice(0, -1).reverse().map(([x, y]) => [x + 0.00003, y])], 0);
  const halb = track.totalKm / 2;
  let idx = 0; let km = 0;
  const fahre = (y, soll) => {
    const r = locate([7 + (Math.round(y * 1e5) % 2 ? 0.00008 : -0.00008), y], track, idx, km);
    idx = r.idx; km = Math.max(km, r.routeKm);
    assert.ok(Math.abs(km - soll) < 0.03, `${km} statt ${soll}`);
  };
  for (let i = 0; i <= 40; i++) fahre(51 + i * 0.000225, (halb * i) / 40);
  for (let i = 39; i >= 0; i--) fahre(51 + i * 0.000225, halb + (halb * (40 - i)) / 40);
});
