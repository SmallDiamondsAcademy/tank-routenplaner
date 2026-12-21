import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { slim, roadsFromNames, directionTarget, matchRoute, prepareRoute, sameDirection } from '../lib/verkehr.js';
import { avoidPolygons } from '../lib/ors.js';
import { onRequestPost as verkehr } from '../functions/api/verkehr.js';
import { onRequestPost as routeApi } from '../functions/api/route.js';
import { clearMemoryCache } from '../lib/cache.js';
import {
  significant, avoidPoints, compareRoutes, spokenMessage, dueMessages, shortLine, roadNames, delaySum,
} from '../public/verkehr-core.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });

// Route von West nach Ost auf Breite 51,45 (ca. 28 km).
const ROUTE = Array.from({ length: 41 }, (_, i) => [7.0 + i * 0.01, 51.45]);

const warning = (over) => ({
  identifier: 'w1',
  title: 'A40 | AS Bochum-Stahlhausen (32) - AS Bochum-Zentrum (33)',
  subtitle: 'Duisburg -> Dortmund',
  coordinate: { lat: '51.450000', long: '7.200000' },
  description: ['Beginn: 21.12.26 um 06:22 Uhr', 'A40 Duisburg Richtung Dortmund', 'zwischen Stahlhausen und Zentrum', 'Stau, 4 km'],
  isBlocked: 'false',
  display_type: 'WARNING',
  future: false,
  delayTimeValue: '18',
  averageSpeed: '12',
  abnormalTrafficType: 'STATIONARY_TRAFFIC',
  geometry: { type: 'LineString', coordinates: [[7.18, 51.4501], [7.2, 51.4501], [7.22, 51.4501]] },
  routeRecommendation: [],
  ...over,
});

test('slim: übernimmt Verzögerung, Tempo, Linie und Sperrstatus', () => {
  const w = slim(warning());
  assert.equal(w.delayMin, 18);
  assert.equal(w.speedKmh, 12);
  assert.equal(w.traffic, 'STATIONARY_TRAFFIC');
  assert.deepEqual(w.point, [7.2, 51.45]);
  assert.equal(w.line.length, 3);
  assert.equal(w.blocked, false);
  assert.equal(slim(warning({ impact: { symbols: ['BORDER', 'CLOSED', 'CLOSED', 'BORDER'] } })).blocked, true);
  assert.equal(slim(warning({ coordinate: {}, point: '' })), null, 'ohne Position unbrauchbar');
});

test('roadsFromNames: erkennt Autobahnen in Straßennamen', () => {
  assert.deepEqual(roadsFromNames(['A 40, E 34', 'Ruhrschnellweg', 'A1', 'Kortumstraße', 'A 40', 'B 1', 'BAB A 43']), ['A40', 'A1', 'A43']);
  assert.deepEqual(roadsFromNames(['Hauptstraße 140', 'L 551']), []);
});

test('directionTarget: Zielort aus dem Untertitel', () => {
  assert.equal(directionTarget('Braunschweig -> Dortmund'), 'Dortmund');
  assert.equal(directionTarget('Bremen Richtung Osnabrück'), 'Osnabrück');
  assert.equal(directionTarget('beide Richtungen'), null);
  assert.equal(directionTarget(''), null);
});

test('sameDirection: nur klar entgegengesetzte Meldungen fallen weg', () => {
  assert.equal(sameDirection(90, [7.2, 51.45], [7.46, 51.51]), true); // nach Osten, Dortmund liegt östlich
  assert.equal(sameDirection(90, [7.2, 51.45], [6.76, 51.43]), false); // Duisburg liegt westlich
  assert.equal(sameDirection(90, [7.2, 51.45], null), true);
});

test('matchRoute: nur Meldungen auf der Strecke und in Fahrtrichtung, mit Straßenkilometer', () => {
  const route = prepareRoute(ROUTE, 30);
  const items = [
    slim(warning()),
    slim(warning({ identifier: 'gegen', subtitle: 'Dortmund -> Duisburg', coordinate: { lat: '51.4502', long: '7.25' }, geometry: null })),
    slim(warning({ identifier: 'weit', coordinate: { lat: '51.6', long: '7.2' }, geometry: null })),
    slim({ ...warning({ identifier: 's1', display_type: 'CLOSURE', delayTimeValue: null, abnormalTrafficType: null, subtitle: 'beide Richtungen', coordinate: { lat: '51.45', long: '7.3' }, geometry: null }) }),
  ];
  const places = { Dortmund: [7.46, 51.51], Duisburg: [6.76, 51.43] };
  const out = matchRoute(items, route, places);
  assert.deepEqual(out.map((m) => m.id), ['w1', 's1']);
  const [stau, sperrung] = out;
  assert.equal(stau.kind, 'stau');
  assert.equal(stau.road, 'A40');
  assert.equal(stau.what, 'Stehender Verkehr');
  assert.equal(stau.delayMin, 18);
  assert.equal(stau.direction, 'Dortmund');
  assert.ok(stau.km > 12 && stau.km < 14, `km ${stau.km}`);
  assert.ok(stau.lengthKm > 2, 'Länge aus der Linie');
  assert.ok(!/Beginn/.test(stau.text), 'Datumszeilen weggelassen');
  assert.equal(sperrung.kind, 'sperrung');
  // Ohne bekannte Zielorte bleibt auch die Gegenrichtung drin (lieber einmal zu viel).
  assert.equal(matchRoute(items, route).length, 3);
});

test('/api/verkehr: holt nur die Autobahnen der Route, schlägt Zielorte nach, filtert Gegenrichtung', async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    calls.push(u.hostname + u.pathname);
    if (u.hostname === 'verkehr.autobahn.de') {
      if (u.pathname === '/o/autobahn/A40/services/warning') {
        return Response.json({ warning: [warning(), warning({ identifier: 'gegen', subtitle: 'Dortmund -> Duisburg', coordinate: { lat: '51.4502', long: '7.25' }, geometry: null })] });
      }
      if (u.pathname === '/o/autobahn/A40/services/closure') {
        return Response.json({ closure: [
          warning({ identifier: 'rampe', display_type: 'CLOSURE_ENTRY_EXIT', coordinate: { lat: '51.45', long: '7.3' }, geometry: null }),
          warning({ identifier: 'lkw', display_type: 'WEIGHT_LIMIT_35', coordinate: { lat: '51.45', long: '7.31' }, geometry: null }),
        ] });
      }
      throw new Error('unerwartet ' + url);
    }
    if (u.hostname === 'api.heigit.org' && u.pathname === '/photon/v1/api') {
      const q = u.searchParams.get('q');
      const coord = { Dortmund: [7.46, 51.51], Duisburg: [6.76, 51.43] }[q];
      return Response.json({ features: [{ geometry: { coordinates: coord }, properties: { name: q, countrycode: 'DE', country: 'Deutschland' } }] });
    }
    throw new Error('unerwartet ' + url);
  };
  const req = new Request('https://x/api/verkehr', { method: 'POST', body: JSON.stringify({ coords: ROUTE, distanceKm: 30, names: ['Kortumstraße', 'A 40, E 34'] }) });
  const res = await verkehr({ request: req, env: { ORS_API_KEY: 'ors' } });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.roads, ['A40']);
  assert.deepEqual(body.messages.map((m) => m.id), ['w1']);
  assert.equal(body.partial, false);
  assert.ok(!calls.some((c) => c.includes('/A1/')), 'keine fremden Autobahnen');

  // Zweiter Aufruf kommt aus dem Zwischenspeicher.
  const before = calls.length;
  await verkehr({ request: new Request('https://x/api/verkehr', { method: 'POST', body: JSON.stringify({ coords: ROUTE, roads: ['A40'] }) }), env: { ORS_API_KEY: 'ors' } });
  assert.equal(calls.length, before);
});

test('/api/verkehr: ohne Autobahn keine Abfrage, bei Ausfall Hinweis statt Fehler', async () => {
  globalThis.fetch = async () => { throw new Error('offline'); };
  const none = await verkehr({ request: new Request('https://x/api/verkehr', { method: 'POST', body: JSON.stringify({ coords: ROUTE, names: ['Hauptstraße'] }) }), env: {} });
  assert.deepEqual((await none.json()).messages, []);
  const down = await verkehr({ request: new Request('https://x/api/verkehr', { method: 'POST', body: JSON.stringify({ coords: ROUTE, roads: ['A40', 'evil/../x'] }) }), env: {} });
  const body = await down.json();
  assert.equal(down.status, 200);
  assert.equal(body.unavailable, true);
  assert.deepEqual(body.roads, ['A40'], 'ungültige Straßennamen werden verworfen');
});

test('/api/route: Umfahrung geht als avoid_polygons an openrouteservice', async () => {
  let sent;
  globalThis.fetch = async (url, init) => {
    sent = JSON.parse(init.body);
    return Response.json({ features: [{ geometry: { coordinates: [[7, 51], [7.1, 51]] }, properties: { summary: { distance: 12000, duration: 900 }, segments: [] } }] });
  };
  const res = await routeApi({ request: new Request('https://x/api/route', { method: 'POST', body: JSON.stringify({ start: [7, 51], end: [7.1, 51], avoid: [[7.05, 51.0]] }) }), env: { ORS_API_KEY: 'k' } });
  assert.equal(res.status, 200);
  assert.equal(sent.options.avoid_polygons.type, 'MultiPolygon');
  assert.equal(sent.options.avoid_polygons.coordinates.length, 1);
  const ring = avoidPolygons([[7, 51]]).coordinates[0][0];
  assert.deepEqual(ring[0], ring[4], 'Ring ist geschlossen');
  assert.ok(Math.abs(ring[2][1] - ring[0][1] - 1 / 110.57) < 1e-4, 'ca. 1 km hoch');
});

test('verkehr-core: was bremst, was umfahren wird, und ob es sich lohnt', () => {
  const stau = { id: 'a', kind: 'stau', what: 'Stau', delayMin: 20, km: 30, at: [7.2, 51.45], road: 'A40', lengthKm: 4 };
  const klein = { id: 'b', kind: 'stau', what: 'Stockender Verkehr', delayMin: 2, km: 40, at: [7.3, 51.45] };
  const warn = { id: 'c', kind: 'warnung', what: 'Gegenstände auf der Fahrbahn', km: 50, at: [7.4, 51.45] };
  const sperr = { id: 'd', kind: 'sperrung', what: 'Sperrung', km: 60, at: [7.5, 51.45] };
  assert.deepEqual([stau, klein, warn, sperr].map(significant), [true, false, false, true]);
  assert.equal(significant({ kind: 'stau', what: 'Stehender Verkehr', delayMin: null }), true);
  assert.deepEqual(avoidPoints([stau, klein, warn, sperr], [[7.5, 51.451]]), [[7.2, 51.45]], 'nicht direkt am Ziel');
  assert.equal(delaySum([stau, klein, sperr]), 20);

  assert.deepEqual(compareRoutes({ baseMin: 60, altMin: 70, delayMin: 20 }), { saveMin: 10, worth: true, unknown: false });
  assert.equal(compareRoutes({ baseMin: 60, altMin: 85, delayMin: 20 }).worth, false);
  assert.equal(compareRoutes({ baseMin: 60, altMin: 90, closed: true }).worth, true);
  assert.equal(compareRoutes({ baseMin: 60, altMin: 70, delayMin: 0 }).unknown, true);

  assert.equal(shortLine(stau), 'Stau · A 40 · 4 km lang · +20 min');
  assert.equal(spokenMessage(stau, 12.3), 'Achtung, Stau auf der A 40 in 12 Kilometern. Etwa 20 Minuten Verzögerung.');
  assert.deepEqual(dueMessages([stau, klein, sperr], 0, new Set(['a'])).map((m) => m.id), ['b', 'd']);
  assert.deepEqual(dueMessages([stau, sperr], 0, new Set(), 45).map((m) => m.id), ['a']);
  assert.deepEqual(roadNames([{ name: 'A 40' }, { name: '' }, { name: 'A 40' }, { name: 'A 43' }]), ['A 40', 'A 43']);
});

import { voiceKind } from '../public/verkehr-core.js';

test('voiceKind: was angesagt wird und was nur auf dem Bildschirm steht', () => {
  assert.equal(voiceKind({ kind: 'sperrung' }), 'stau-gross');
  assert.equal(voiceKind({ kind: 'stau', delayMin: 20 }), 'stau-gross');
  assert.equal(voiceKind({ kind: 'stau', delayMin: 8 }), 'stau');
  assert.equal(voiceKind({ kind: 'stau', delayMin: 3 }), null);
  assert.equal(voiceKind({ kind: 'stau', what: 'Stehender Verkehr' }), 'stau-gross');
  assert.equal(voiceKind({ kind: 'warnung', what: 'Baustelle' }), null);
});
