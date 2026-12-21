import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { erstelleSicherung, lies, zuCode, spieleEin, inhalt, geheimeKeys, ADMIN_KEY, ZULETZT_KEY } from '../public/sicherung-core.js';
import { sollNeuLaden, formularGueltig } from '../public/update-core.js';
import { normalizeAuto } from '../public/auto.js';

function speicher(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    map: m,
  };
}

const ALT = {
  'tankplaner-settings': JSON.stringify({ name: 'Golf', fuel: 'diesel', liters: 55, consumption: 5.8 }), // altes Format
  'tankplaner-name': 'Spritbaron 🚗',
  'tankplaner-tankvorgaenge': JSON.stringify([{ id: 'a', at: '2026-12-01T10:00:00Z', savedEur: 4.2 }]),
  'tankplaner-einkaufsliste': JSON.stringify(['kaese']),
  'tankplaner-hof-schluessel': 'abc123.0123456789abcdef0123456789abcdef',
  'tankplaner-live-ton': 'aus',
  [ADMIN_KEY]: 'geheim',
  'fremd-key': 'x',
  [ZULETZT_KEY]: '2026-12-01T00:00:00Z',
};

test('Sicherung enthält alle tankplaner-Daten, Admin-Schlüssel nur auf Wunsch', () => {
  const s = erstelleSicherung(speicher(ALT), { version: 31, jetzt: new Date('2026-12-21T12:00:00Z') });
  assert.equal(s.app, 'tankplaner');
  assert.equal(s.daten['tankplaner-name'], 'Spritbaron 🚗');
  assert.equal(s.daten[ADMIN_KEY], undefined);
  assert.equal(s.daten['fremd-key'], undefined);
  assert.equal(s.daten[ZULETZT_KEY], undefined);
  assert.ok(s.daten['tankplaner-hof-schluessel']);
  assert.equal(erstelleSicherung(speicher(ALT), { mitAdmin: true }).daten[ADMIN_KEY], 'geheim');
  assert.deepEqual(geheimeKeys(speicher(ALT)), [ADMIN_KEY, 'tankplaner-hof-schluessel']);
});

test('Datei und Code lassen sich wieder lesen (auch Umlaute und Emoji)', () => {
  const s = erstelleSicherung(speicher(ALT));
  assert.deepEqual(lies(JSON.stringify(s)).sicherung.daten, s.daten);
  assert.deepEqual(lies(zuCode(s)).sicherung.daten, s.daten);
  assert.ok(lies('quatsch').fehler);
  assert.ok(lies('').fehler);
  assert.ok(lies(JSON.stringify({ app: 'tankplaner', format: 99, daten: { 'tankplaner-name': 'x' } })).fehler);
  // Fremde Schlüssel werden beim Einlesen verworfen.
  const r = lies(JSON.stringify({ app: 'tankplaner', format: 1, daten: { 'tankplaner-name': 'x', 'evil': 'y', 'tankplaner-x': 5 } }));
  assert.deepEqual(Object.keys(r.sicherung.daten), ['tankplaner-name']);
});

test('Einspielen auf neuem Gerät: alles wieder da, alte Formate bleiben lesbar', () => {
  const s = lies(JSON.stringify(erstelleSicherung(speicher(ALT)))).sicherung;
  const neu = speicher();
  spieleEin(s, neu);
  assert.equal(neu.getItem('tankplaner-name'), 'Spritbaron 🚗');
  assert.equal(normalizeAuto(JSON.parse(neu.getItem('tankplaner-settings'))).tankL, 55);
  assert.equal(neu.getItem('tankplaner-live-ton'), 'aus');
  assert.equal(neu.getItem(ADMIN_KEY), null);
  assert.match(inhalt(s).join(', '), /Auto „Golf“.*1 Tankvorgang/);
});

test('Einspielen führt Tankvorgänge und Listen zusammen statt zu überschreiben', () => {
  const s = lies(JSON.stringify(erstelleSicherung(speicher(ALT)))).sicherung;
  const da = speicher({
    'tankplaner-tankvorgaenge': JSON.stringify([{ id: 'b', at: '2026-12-20T10:00:00Z' }, { id: 'a', at: '2026-12-01T10:00:00Z' }]),
    'tankplaner-einkaufsliste': JSON.stringify(['wein']),
    'tankplaner-standort': 'an',
  });
  const z = spieleEin(s, da);
  const log = JSON.parse(da.getItem('tankplaner-tankvorgaenge'));
  assert.deepEqual(log.map((e) => e.id), ['a', 'b']);
  assert.equal(z.tankvorgaenge, 2);
  assert.deepEqual(JSON.parse(da.getItem('tankplaner-einkaufsliste')).sort(), ['kaese', 'wein']);
  assert.equal(da.getItem('tankplaner-standort'), 'an');
});

test('Auto-Update: nur bei neuerer Version, keine Neulade-Schleife', () => {
  assert.equal(sollNeuLaden({ geladen: 30, server: 31 }), true);
  assert.equal(sollNeuLaden({ geladen: 31, server: 31 }), false);
  assert.equal(sollNeuLaden({ geladen: null, server: 31 }), false);
  assert.equal(sollNeuLaden({ geladen: 30, server: 31, versucht: { nach: 31, at: 1000 }, jetzt: 2000 }), false);
  assert.equal(sollNeuLaden({ geladen: 30, server: 32, versucht: { nach: 31, at: 1000 }, jetzt: 2000 }), true);
  assert.equal(formularGueltig({ start: 'Bochum', at: 1000 }, 2000), true);
  assert.equal(formularGueltig({ start: 'Bochum', at: 0 }, 60 * 60 * 1000), false);
});

test('Service Worker löscht beim Update nur alte App-Caches, nie gespeicherte Nutzerdaten', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.doesNotMatch(sw, /localStorage|indexedDB|clients\.matchAll\([^)]*\)\.then\([^)]*navigate/);
  assert.match(sw, /caches\.delete/);
  for (const f of ['/sicherung.js', '/sicherung-core.js', '/update.js', '/update-core.js']) assert.match(sw, new RegExp(`'${f.replace('.', '\\.')}'`));
  const app = readFileSync(new URL('../public/', import.meta.url).pathname + 'app.js', 'utf8');
  assert.doesNotMatch(app, /localStorage\.clear/);
});
