import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../public/live-core.js';
import { anDerStrecke, ladeMinuten, planeLadestopps } from '../public/ladeplan-core.js';
import { fullRangeKm, normalizeAuto } from '../public/auto.js';
import { aktuelleTipps } from '../public/wichtig-core.js';
import { bestaetigung, verstehe } from '../public/sprache-core.js';
import { shareText } from '../public/share.js';

const auto = { akkuKwh: 60, kwh100: 20, ladeKw: 150 }; // voll 300 km, Reserve 30 km
// Strecke genau nach Osten auf 51° Nord, 600 km Straße.
const track = buildTrack(Array.from({ length: 601 }, (_, i) => [6 + i / 70, 51]), 600);
const bei = (km, kw = 300, { nord = 0, punkte = 6, name = `S${km}` } = {}) => [51 + nord, 6 + km / 70, kw, punkte, name];
const plane = (saeulen, mehr = {}) => planeLadestopps({ kandidaten: anDerStrecke(saeulen, track), totalKm: 600, auto, ...mehr });
const alle = [50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550].map((km) => bei(km));

test('Mein Auto: Elektro mit eigenen Werten, Liter bleiben erhalten', () => {
  const a = normalizeAuto({ fuel: 'elektro', tankL: 40, consumption: 5, akkuKwh: '77', kwh100: '19,3' });
  assert.deepEqual(a, { name: '', fuel: 'elektro', tankL: 40, consumption: 5, akkuKwh: 77, kwh100: 19.3, ladeKw: 120 });
  assert.equal(fullRangeKm({ fuel: 'elektro', ...auto }), 300);
  assert.equal(normalizeAuto({ ...a, fuel: 'diesel' }).akkuKwh, 77);
  assert.equal('akkuKwh' in normalizeAuto({ fuel: 'diesel' }), false);
});

test('Nur Schnelllader an der Strecke, ohne Handelsketten', () => {
  const k = anDerStrecke([bei(100), bei(120, 22), bei(140, 0), bei(160, 300, { nord: 0.1 }), bei(180, 300, { name: 'Lidl Dienstleistung' }), bei(90)], track);
  assert.deepEqual(k.map((x) => x.brand), ['S90', 'S100']);
  assert.ok(Math.abs(k[1].routeKm - 100) < 1);
});

test('Rastanlage dicht links der Strecke gilt als Gegenrichtung', () => {
  const [l, r] = [0.001, -0.001].map((nord) => anDerStrecke([bei(100, 300, { nord })], track)[0]);
  assert.equal(l.gegenueber, true);
  assert.equal(r.gegenueber, false);
});

test('Reicht die Reichweite mit Reserve, gibt es keinen Stopp', () => {
  const p = planeLadestopps({ kandidaten: [], totalKm: 200, reichweiteKm: 240, auto });
  assert.equal(p.reicht, true);
  assert.equal(p.ankunftProzent, 13);
  assert.equal(planeLadestopps({ kandidaten: [], totalKm: 200, reichweiteKm: 220, auto }).reicht, false);
});

test('Plan hält überall die Reserve ein und kommt an', () => {
  for (const rw of [90, 150, 230, 300]) {
    const p = plane(alle, { reichweiteKm: rw });
    assert.equal(p.luecke, false, `Reichweite ${rw}`);
    let km = 0; let da = rw;
    for (const s of p.stopps) {
      da -= s.routeKm - km;
      assert.ok(da >= 29, `${rw}: an bei km ${s.routeKm} mit ${da}`);
      assert.ok(s.bisProzent <= 80 && s.bisProzent > s.vonProzent);
      da = s.reichweiteAb; km = s.routeKm;
    }
    assert.ok(da - (600 - km) >= 28, `${rw}: am Ziel ${da - (600 - km)}`);
    assert.ok(p.ankunftProzent >= 9);
  }
});

test('Schnellere Säule geht vor, gemiedene und schon passierte fallen weg', () => {
  const s = [bei(150, 50), bei(160, 300)];
  const kurz = (mehr) => planeLadestopps({ kandidaten: anDerStrecke(s, track), totalKm: 300, reichweiteKm: 220, auto, ...mehr }).stopps[0]?.brand;
  assert.equal(kurz(), 'S160');
  assert.equal(kurz({ ohne: new Set([anDerStrecke([s[1]], track)[0].id]) }), 'S150');
  assert.equal(kurz({ abKm: 155, reichweiteKm: 60 }), 'S160');
});

test('Weite Lücke: erst voller laden, sonst ehrlich sagen, dass es nicht reicht', () => {
  const voller = plane([bei(200), bei(440)], { reichweiteKm: 290 });
  assert.equal(voller.luecke, false);
  assert.ok(voller.stopps[0].bisProzent > 80);
  const luecke = plane([bei(200)], { reichweiteKm: 290 });
  assert.equal(luecke.luecke, true);
  assert.equal(luecke.stopps.length, 1);
  assert.deepEqual(plane([], { reichweiteKm: 100 }).stopps, []);
});

test('Ladezeit: über 80 % deutlich langsamer, Säule oder Auto begrenzt', () => {
  assert.ok(ladeMinuten(0.8, 0.9, 300, auto) > 2 * ladeMinuten(0.7, 0.8, 300, auto));
  assert.ok(ladeMinuten(0.1, 0.8, 50, auto) > ladeMinuten(0.1, 0.8, 150, auto));
  assert.equal(ladeMinuten(0.1, 0.8, 300, auto), ladeMinuten(0.1, 0.8, 400, auto));
});

test('E-Auto: keine Spartipps zum Tanken, Sprache und Teilen reden vom Laden', () => {
  assert.deepEqual(aktuelleTipps(Date.now(), { fuel: 'elektro' }), []);
  assert.deepEqual(verstehe('Ich habe geladen, Reichweite 300'), { typ: 'reichweite', km: 300, getankt: true });
  assert.equal(verstehe('Voll geladen').typ, 'getankt');
  assert.equal(verstehe('Laden').typ, 'tanken');
  assert.equal(verstehe('Verbrauch 18,5').l, 18.5);
  assert.match(bestaetigung({ typ: 'tanken' }, { elektro: true }), /Schnelllader/);
  assert.match(bestaetigung({ typ: 'tanken' }), /Tankstelle/);
  const t = shareText({ startLabel: 'A', endLabel: 'B', distanceKm: 600, fuelName: 'Elektro', prices: { elektro: true, ladeplan: plane(alle, { reichweiteKm: 230 }) } });
  assert.match(t, /Laden: bei km/);
  assert.doesNotMatch(t, /Preis|Tank/);
});
