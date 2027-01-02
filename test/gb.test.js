import test from 'node:test';
import assert from 'node:assert/strict';
import { inGb, flagge, penceText } from '../public/gb-core.js';
import { csvLink, ezbKurs, gbAverage, inEuro, letzteWoche, FALLBACK } from '../lib/gb-price.js';
import { geschaetzt, liveAus } from '../lib/gb-stations.js';
import { gbPreiseFuer, lage, stationsFrom } from '../public/gb-sprit.js';
import { kinderZielGb, keinMarktGb } from '../lib/gb.js';
import { istZiel, parseZiele } from '../lib/ausflug.js';
import { onRequestPost as stations } from '../functions/api/stations.js';
import { onRequestGet as gbPreise } from '../functions/api/gb-preise.js';
import { anhaengerLimit, laenderNahe } from '../public/gespann-core.js';
import { GB_UMRISS } from '../public/gb-core.js';
import { clearMemoryCache } from '../lib/cache.js';
import { targetsFrom } from '../public/live-core.js';

const CSV = `"Date","ULSP","ULSD","d","d","v","v"\n14/12/2026,149.10,182.40,52.95,52.95,20,20\n28/12/2026,147.00,180.00,52.95,52.95,20,20\n`;
const SCHNITT = { date: '2026-12-28', kurs: 0.8, pence: { diesel: 180, e10: 147, e5: 166.2 } };

test('Großbritannien: Umriss trennt von Frankreich, Irland und den Niederlanden', () => {
  for (const p of [[-0.12, 51.5], [1.31, 51.13], [-5.7, 50.06], [-3.19, 55.95], [1.75, 52.6], [-4.48, 54.15], [-5.1, 51.9], [-4.2, 57.48], [-1.15, 60.15], [0.98, 50.92]]) assert.ok(inGb(p), p);
  for (const p of [[1.85, 50.95], [1.58, 50.87], [1.08, 49.93], [-1.62, 49.64], [-6.26, 53.35], [-5.93, 54.6], [4.3, 52.07], [7.2, 51.5], [2.35, 48.85]]) assert.ok(!inGb(p), p);
  assert.equal(flagge('GB'), '🇬🇧');
  assert.equal(flagge(undefined), '🇩🇪');
  assert.equal(penceText({ pence: 181.7 }), '181,7 p');
});

test('Großbritannien: Durchschnitt von gov.uk, Kurs der EZB, sonst Rückfallwerte', async () => {
  assert.deepEqual(letzteWoche(CSV), { date: '2026-12-28', e10: 147, diesel: 180 });
  assert.deepEqual(ezbKurs("<Cube time='2026-12-31'><Cube currency='GBP' rate='0.8000'/></Cube>"), { kurs: 0.8, date: '2026-12-31' });
  const u = 'https://assets.publishing.service.gov.uk/media/x/';
  const inhalt = { details: { attachments: [{ title: 'Weekly road fuel prices (CSV) 2003 to 2017', url: `${u}a.csv` }, { title: 'Weekly road fuel prices (CSV) 2018 to 2026', url: `${u}b.csv` }] } };
  assert.equal(csvLink(inhalt), `${u}b.csv`);
  const gut = await gbAverage(async (url) => new Response(/gov\.uk\/api/.test(url) ? JSON.stringify(inhalt) : /b\.csv/.test(url) ? CSV : "<Cube time='2026-12-31'><Cube currency='GBP' rate='0.8000'/></Cube>"));
  assert.deepEqual([gut.pence.diesel, gut.kurs, gut.date, gut.grund], [180, 0.8, '2026-12-28', undefined]);
  const aus = await gbAverage(async () => new Response('', { status: 500 }));
  assert.equal(aus.pence.diesel, FALLBACK.diesel);
  assert.match(aus.grund, /gov\.uk.*ecb/s);
  assert.equal(inEuro(180, 0.8), 2.25);
});

test('Großbritannien: Schätzung und mitgeschickte echte Preise', () => {
  const p = (name, autobahn) => geschaetzt(['node-1', 51.5, -0.1, name, '', autobahn], SCHNITT, 'diesel').pence;
  assert.ok(p('Tesco', 0) < p('Shell', 0) && p('Shell', 0) < p('Tesco', 1));
  const live = liveAus([['a', 51.5, -0.1, 'BP', 'SW1', 0, 160], ['b', 51.5, 7, 'Falsch', '', 0, 160], ['c', 51.5, -0.1, 'x', '', 0, 9], null, 'x'], SCHNITT);
  assert.deepEqual(live.map((s) => [s.id, s.price, s.estimated]), [['gb-a', 2, undefined]]);
  assert.deepEqual(liveAus('kaputt', SCHNITT), []);
});

test('Großbritannien: amtliche Liste lesen und auf die Strecke beschränken', async () => {
  const jetzt = Date.parse('2027-01-02T12:00:00Z');
  const text = `node_id,trading_name,brand_name,postcode,latitude,longitude,is_motorway_service_station,temporary_closure,permanent_closure,fuel_price.e10,fuel_price.b7s
eins,"TESCO, DOVER",TESCO,CT16 1AA,51.13,1.30,false,false,false,145.9,175.9
zu,X,X,CT16,51.13,1.30,false,true,false,100,100
weit,Y,Y,YO1,53.96,-1.08,false,false,false,140,170
`;
  assert.equal(stationsFrom(text, jetzt).length, 2);
  assert.deepEqual(lage('-0.1', '51.5'), [51.5, -0.1]);
  let rufe = 0;
  const fetchImpl = async () => { rufe++; return new Response(text); };
  assert.deepEqual(await gbPreiseFuer([[7, 51], [7.1, 51]], 'diesel', { fetchImpl }), {});
  assert.equal(rufe, 0, 'ohne Strecke in Großbritannien wird nichts geladen');
  const r = await gbPreiseFuer([[7, 51], [1.29, 51.12], [1.1, 51.28]], 'diesel', { now: jetzt, fetchImpl });
  assert.deepEqual(r.gbPreise.map((z) => [z[0], z[6]]), [['eins', 175.9]]);
});

test('Großbritannien: die amtliche Quelle wird nur aus dem Land gefragt', async () => {
  const echt = globalThis.fetch;
  let n = 0;
  globalThis.fetch = async () => { n++; return new Response('a,b'); };
  try {
    assert.equal((await gbPreise({ request: { cf: { country: 'DE' } } })).status, 204);
    assert.equal(n, 0);
    assert.equal((await gbPreise({ request: { cf: { country: 'GB' } } })).status, 200);
    globalThis.fetch = async () => new Response('', { status: 403 });
    assert.equal((await gbPreise({ request: { cf: { country: 'GB' } } })).status, 204);
  } finally { globalThis.fetch = echt; }
});

test('/api/stations: Strecke in Großbritannien ohne Tankerkönig, von Deutschland aus mit Vergleich', async () => {
  const echt = globalThis.fetch;
  clearMemoryCache();
  const gefragt = [];
  globalThis.fetch = async (url) => {
    const h = new URL(url).hostname;
    gefragt.push(h);
    if (h === 'creativecommons.tankerkoenig.de') return Response.json({ ok: true, stations: [{ id: 'de', name: 'D', brand: 'Aral', lat: 51.48, lng: 7.22, diesel: 1.7, isOpen: true }] });
    throw new Error('aus');
  };
  const dateien = { '/tanken/index.json': { kacheln: { '1_51': 2 } }, '/tanken/1_51.json': [['node-1', 51.13, 1.3, 'Shell', 'Dover', 0], ['node-2', 51.28, 1.08, 'Tesco', 'Canterbury', 0]] };
  const env = { TANKERKOENIG_API_KEY: 'x', ASSETS: { fetch: async (u) => { const d = dateien[new URL(u).pathname]; return d ? Response.json(d) : new Response('', { status: 404 }); } } };
  const ruf = async (coords) => (await stations({ env, request: new Request('https://x/api/stations', { method: 'POST', body: JSON.stringify({ coords, fuel: 'diesel', liters: 50, consumption: 6 }) }) })).json();
  try {
    const drueben = await ruf([[1.3, 51.13], [1.2, 51.2], [1.08, 51.28]]);
    assert.ok(!gefragt.includes('creativecommons.tankerkoenig.de'));
    assert.equal(drueben.nurGb, true);
    assert.deepEqual(drueben.gbStations.map((s) => s.brand), ['Tesco', 'Shell']);
    assert.ok(drueben.gbStations.every((s) => s.estimated && s.pence > 100 && s.country === 'GB'));
    assert.equal(drueben.plan.stops[0].station.brand, 'Tesco');
    assert.equal(drueben.gb.live, false);
    const hin = await ruf([[7.2, 51.48], [7.1, 51.4], [1.3, 51.13], [1.08, 51.28]]);
    assert.equal(hin.nurGb, false);
    assert.equal(hin.stations[0].id, 'de');
    assert.equal(hin.gbVerdict.winner, 'sonst');
    const daheim = await ruf([[7.2, 51.48], [7.25, 51.48]]);
    assert.ok(!('gb' in daheim) && !('gbStations' in daheim));
  } finally { globalThis.fetch = echt; clearMemoryCache(); }
});

test('Großbritannien: englische Namen bei Zielen, auf dem Festland ändert sich nichts', () => {
  assert.equal(kinderZielGb({ leisure: 'playground', name: 'Holland Park Adventure Playground' }).was, 'Abenteuerspielplatz');
  assert.equal(kinderZielGb({ leisure: 'swimming_pool', name: 'Swimming Pool' }), null);
  assert.ok(keinMarktGb({ amenity: 'marketplace', name: 'Cattle Market' }) && !keinMarktGb({ amenity: 'marketplace', name: 'Borough Market' }));
  const haus = { name: 'Chartwell', historic: 'manor', operator: 'National Trust', tourism: 'attraction' };
  assert.ok(istZiel(haus, false, true) && !istZiel(haus));
  const el = (lon, tags) => [{ type: 'way', id: 1, lat: 51.25, lon, tags }];
  const strand = { name: 'Botany Bay', natural: 'beach', wikidata: 'Q1' };
  assert.deepEqual(parseZiele(el(0.1, strand), [0.1, 51.25], 5).map((z) => [z.art, z.was]), [['wasser', 'Strand']]);
  assert.equal(parseZiele(el(0.1, haus), [0.1, 51.25], 5)[0].art, 'burg');
  assert.equal(parseZiele(el(0.1, { leisure: 'playground', name: 'Adventure Playground' }), [0.1, 51.25], 5)[0].was, 'Abenteuerspielplatz');
});

test('Großbritannien: Tempo mit Anhänger und Tankziel in der Live-Fahrt', () => {
  assert.equal(anhaengerLimit('GB', { anhaenger: 'mittel' }, { schnell: true }), 97);
  assert.equal(anhaengerLimit('GB', { anhaenger: 'mittel' }, {}), 80);
  assert.deepEqual(laenderNahe({ GB: [GB_UMRISS] }, [-0.1, 51.5]), ['GB']);
  assert.equal(targetsFrom({ gbStations: [{ id: 'a', total: 90, routeKm: 5 }], liters: 40 })[0].id, 'a');
});
