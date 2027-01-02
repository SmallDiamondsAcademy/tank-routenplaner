import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/wetter.js';
import { ausVorhersage, kurzWarnung, fasseZusammen, warnungenAn } from '../lib/wetter.js';
import { wetterPunkte, punktBei, woWann, tempText, faelligeWarnungen, wetterAnsage, MAX_PUNKTE } from '../public/wetter-core.js';
import { speaks } from '../public/live-core.js';
import { clearMemoryCache } from '../lib/cache.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });

const H = 3600000;
const lage = (over) => ({ tempMin: 10, tempMax: 11, regen: 0, vorherNass: 0, boeen: 20, sicht: 20000, feuchte: 70, lagen: ['dry'], ...over });
const arten = (over) => ausVorhersage(lage(over)).map((w) => `${w.art}:${w.stufe}`);

test('Vorhersage: Glätte, Schnee und Frost je nach Temperatur und Nässe', () => {
  assert.deepEqual(arten({}), []);
  assert.deepEqual(arten({ tempMin: -1, regen: 0.5, lagen: ['rain'] }), ['glaette:gefahr']);
  assert.deepEqual(arten({ tempMin: 2, vorherNass: 1 }), ['glaette:warnung']);
  assert.deepEqual(arten({ tempMin: 0, feuchte: 97 }), ['glaette:warnung']);
  assert.deepEqual(arten({ tempMin: 2 }), ['frostnah:info']);
  assert.deepEqual(arten({ tempMin: 0, regen: 2, lagen: ['snow'] }), ['schnee:gefahr']);
  assert.deepEqual(arten({ tempMin: 6, regen: 3, lagen: ['rain'] }), ['naesse:warnung']);
});

test('Vorhersage: Nebel, Sturm, Starkregen, Hitze', () => {
  assert.deepEqual(arten({ sicht: 150 }), ['nebel:gefahr']);
  assert.deepEqual(arten({ sicht: 700 }), ['nebel:warnung']);
  assert.deepEqual(arten({ boeen: 70 }), ['sturm:warnung']);
  assert.deepEqual(arten({ boeen: 100 }), ['sturm:gefahr']);
  assert.deepEqual(arten({ regen: 6, lagen: ['rain'] }), ['regen:warnung']);
  assert.deepEqual(arten({ tempMin: 34, tempMax: 36 }), ['hitze:warnung']);
  assert.deepEqual(arten({ tempMin: null, tempMax: null, boeen: null, sicht: null, feuchte: null, lagen: [] }), []);
});

test('Amtliche Warnungen: Art und Stufe, Unwichtiges fällt weg', () => {
  const k = (event_de, severity, over = {}) => kurzWarnung({ event_de, severity, effective: '2026-12-25T00:00:00Z', ...over });
  assert.equal(k('GLÄTTE', 'minor').stufe, 'warnung');
  assert.equal(k('GLATTEIS', 'moderate').stufe, 'gefahr');
  assert.equal(k('SCHWERE STURMBÖEN', 'severe').art, 'sturm');
  assert.equal(k('SCHWERES GEWITTER mit ORKANBÖEN', 'severe').art, 'gewitter');
  assert.equal(k('FROST', 'minor'), null);
  assert.equal(k('UV-INDEX', 'minor'), null);
  assert.equal(k('GLÄTTE', 'minor', { status: 'test' }), null);
});

test('Amtliche Warnung zählt nur zur Ankunftszeit', () => {
  const w = { stunden: [], amtlich: [{ art: 'nebel', stufe: 'warnung', von: 10 * H, bis: 12 * H, text: '' }] };
  assert.equal(warnungenAn(w, 11 * H).length, 1);
  assert.equal(warnungenAn(w, 14 * H).length, 0);
  assert.equal(warnungenAn(w, 8 * H).length, 0);
});

test('Nachbarpunkte werden ein Abschnitt, Lücken trennen', () => {
  const g = (stufe) => [{ art: 'glaette', stufe, text: stufe, amtlich: false }];
  const r = fasseZusammen([
    { km: 0, ms: 0, warnungen: [] }, { km: 30, ms: H, ort: 'A', warnungen: g('warnung') }, { km: 60, ms: 2 * H, ort: 'B', warnungen: g('gefahr') },
    { km: 90, ms: 3 * H, warnungen: [] }, { km: 120, ms: 4 * H, warnungen: g('warnung') },
  ]);
  assert.equal(r.length, 2);
  assert.deepEqual([r[0].vonKm, r[0].bisKm, r[0].stufe, r[0].ort, r[0].bisOrt], [15, 75, 'gefahr', 'A', 'B']);
  assert.deepEqual([r[1].vonKm, r[1].bisKm], [105, 120]);
});

test('Punkte: höchstens 10, gerundet, mit Fahrzeit', () => {
  const coords = [[7.2162, 51.4818], [13.405, 52.52]];
  const p = wetterPunkte(coords, 500, 300, 20);
  assert.equal(p.length, MAX_PUNKTE);
  assert.deepEqual(p[0], { lon: 7.2, lat: 51.5, km: 20, min: 0 });
  assert.deepEqual([p[9].km, p[9].min], [520, 300]);
  assert.equal(wetterPunkte(coords, 5, 10).length, 2);
  assert.deepEqual(wetterPunkte([], 5, 10), []);
  assert.deepEqual(punktBei([[0, 0], [2, 0]], 0.5), [1, 0]);
});

test('Texte und Ansage', () => {
  const w = { art: 'glaette', stufe: 'gefahr', vonKm: 40, bisKm: 90, von: '2026-12-25T10:00:00Z', bis: '2026-12-25T10:00:00Z', ort: 'Kassel', bisOrt: 'Kassel' };
  assert.match(woWann(w, 200), /^km 40 bis 90, etwa \d\d:00 Uhr, Raum Kassel$/);
  assert.match(woWann({ ...w, vonKm: 0, bisKm: 200 }, 200), /^auf der ganzen Strecke/);
  assert.equal(tempText({ min: -2.2, max: 3 }), '−2 bis 3 °C');
  assert.equal(wetterAnsage(w, 19), 'Achtung, Glätte möglich in etwa 20 Kilometern. Unsere Empfehlung: entspannt fahren und mehr Abstand lassen.');
  assert.match(wetterAnsage(w, 50), /auf den nächsten Kilometern/);
});

test('Live: Meldung ab 40 km, nur einmal, außer es wird gefährlicher', () => {
  const w = { art: 'nebel', stufe: 'warnung', vonKm: 60, bisKm: 90 };
  const g = new Map();
  assert.equal(faelligeWarnungen([w], 10, g, 0).length, 0);
  assert.equal(faelligeWarnungen([w], 25, g, 0).length, 1);
  g.set('nebel', { stufe: 'warnung', at: 0 });
  assert.equal(faelligeWarnungen([w], 25, g, 1000).length, 0);
  assert.equal(faelligeWarnungen([{ ...w, stufe: 'gefahr' }], 25, g, 1000).length, 1);
  assert.equal(faelligeWarnungen([{ ...w, stufe: 'info' }], 25, new Map(), 0).length, 0);
  assert.equal(faelligeWarnungen([w], 95, new Map(), 0).length, 0);
  assert.equal(speaks('wichtig', 'wetter'), false);
  assert.equal(speaks('wichtig', 'wetter-gefahr'), true);
  assert.equal(speaks('aus', 'wetter-gefahr'), false);
});

const ruf = async (body) => {
  const res = await onRequestPost({ request: new Request('https://x/api/wetter', { method: 'POST', body: JSON.stringify(body) }) });
  return { status: res.status, body: await res.json() };
};
const punkte = [{ lon: 7.2, lat: 51.5, km: 0, min: 0 }, { lon: 6.2, lat: 51.4, km: 80, min: 60 }];

// Bright Sky nachgestellt: `wetter(lat)` liefert Felder je Stunde, `alerts(lat)` die Warnungen oder einen Status.
function brightsky({ wetter = () => ({}), alerts = () => [] }) {
  const urls = [];
  globalThis.fetch = async (u) => {
    const url = new URL(u);
    urls.push(url);
    const lat = Number(url.searchParams.get('lat'));
    if (url.pathname === '/alerts') {
      const a = alerts(lat);
      return typeof a === 'number' ? new Response('{}', { status: a }) : Response.json({ alerts: a, location: { name_short: 'Bochum' } });
    }
    const out = [];
    for (let t = Date.parse(url.searchParams.get('date')); t <= Date.parse(url.searchParams.get('last_date')); t += H) {
      out.push({ timestamp: new Date(t).toISOString(), temperature: 8, precipitation: 0, condition: 'dry', visibility: 20000, wind_gust_speed: 20, relative_humidity: 70, ...wetter(lat) });
    }
    return Response.json({ weather: out });
  };
  return urls;
}

test('API: warnt am richtigen Abschnitt, Ausland ohne amtliche Warnungen ist kein Ausfall', async () => {
  const urls = brightsky({ wetter: (lat) => (lat === 51.4 ? { temperature: -1, precipitation: 0.4, condition: 'rain' } : {}), alerts: (lat) => (lat === 51.4 ? 404 : []) });
  const { body } = await ruf({ punkte });
  assert.equal(body.partial, false);
  assert.deepEqual(body.temp, { min: -1, max: 8 });
  assert.deepEqual(body.warnungen.map((w) => [w.art, w.stufe, w.vonKm, w.bisKm]), [['glaette', 'gefahr', 40, 80]]);
  assert.equal(urls.length, 4);
  await ruf({ punkte });
  assert.equal(urls.length, 4, 'zweiter Aufruf kommt aus dem Speicher');
});

test('API: spätere Abfahrt fragt die spätere Stunde ab', async () => {
  const urls = brightsky({});
  const abfahrt = Date.now() + 48 * H;
  await ruf({ punkte: punkte.slice(0, 1), abfahrt: new Date(abfahrt).toISOString() });
  const u = urls.find((x) => x.pathname === '/weather');
  assert.ok(Date.parse(u.searchParams.get('date')) > abfahrt - 5 * H);
  assert.equal((await ruf({ punkte, abfahrt: new Date(Date.now() + 20 * 24 * H).toISOString() })).status, 400);
});

test('API: Ausfall wird nie als „keine Warnungen“ ausgegeben', async () => {
  globalThis.fetch = async () => new Response('kaputt', { status: 500 });
  assert.equal((await ruf({ punkte })).body.unavailable, true);
  clearMemoryCache();
  brightsky({ alerts: () => 500 });
  assert.equal((await ruf({ punkte })).body.partial, true);
  assert.equal((await ruf({ punkte: [] })).status, 400);
  assert.equal((await ruf({ punkte: [{ lon: 'x', lat: 1, km: 0, min: 0 }] })).status, 400);
});

test('API: spätere Abfahrten nur auf Wunsch und nur mit vollständigen Daten', async () => {
  brightsky({ wetter: () => ({ temperature: -1, precipitation: 0.4, condition: 'rain' }) });
  assert.equal((await ruf({ punkte })).body.spaeter, undefined);
  const { body } = await ruf({ punkte, spaeter: true });
  assert.equal(body.spaeter.length, 10);
  assert.equal(body.spaeter[0].warnungen[0].art, 'glaette');
  assert.equal(body.spaeter[0].warnungen[0].text, undefined);
  clearMemoryCache();
  brightsky({ alerts: () => 500 });
  assert.equal((await ruf({ punkte, spaeter: true })).body.spaeter, undefined);
});
