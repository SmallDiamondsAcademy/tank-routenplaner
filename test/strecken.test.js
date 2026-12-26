import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STRECKEN_KEY, STRECKEN_MAX, NAME_MAX, normalisiereStrecke, ladeStrecken, speichereStrecken, schonGemerkt, setzeStrecke, rueckweg, findeStrecke, fuehreZusammen,
} from '../public/strecken-core.js';
import { erstelleSicherung, spieleEin, inhalt } from '../public/sicherung-core.js';
import { verstehe } from '../public/sprache-core.js';

const lies = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
function speicher(init = {}) {
  const m = new Map(Object.entries(init));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
}
const ARBEIT = { id: 'a', name: 'Zur Arbeit', hier: false, von: 'Bochum', nach: 'Essen' };
const HEIM = { id: 'h', name: 'Nach Hause', hier: true, von: '', nach: 'Bochum' };
const VENLO = { id: 'v', name: 'Venlo', hier: false, von: 'Bochum', nach: 'Venlo' };

test('Strecken werden geprüft, gespeichert und wieder gelesen', () => {
  const s = speicher();
  assert.deepEqual(ladeStrecken(s), []);
  assert.ok(speichereStrecken([ARBEIT, HEIM, ARBEIT, { id: 'x', von: 'nur Start' }], s));
  assert.deepEqual(ladeStrecken(s), [ARBEIT, HEIM]);
  assert.deepEqual(ladeStrecken(speicher({ [STRECKEN_KEY]: 'kaputt' })), []);
  assert.equal(speichereStrecken([], { setItem() { throw new Error('voll'); } }), false);
  assert.equal(normalisiereStrecke({ ...ARBEIT, name: '' }).name, 'Essen');
  assert.equal(normalisiereStrecke({ ...ARBEIT, name: 'x'.repeat(99) }).name.length, NAME_MAX);
});

test('Ab Standort: weder Ort noch Koordinaten des Starts werden gespeichert', () => {
  const s = normalisiereStrecke({ ...HEIM, von: 'Musterstraße 1, Bochum', vonCoord: [7.2, 51.4] });
  assert.equal(s.von, '');
  assert.deepEqual(Object.keys(s), ['id', 'name', 'hier', 'von', 'nach']);
});

test('Anlegen, ändern, nach vorn, Obergrenze', () => {
  let l = setzeStrecke(setzeStrecke([], ARBEIT), HEIM);
  l = setzeStrecke(l, { ...ARBEIT, name: 'Büro' });
  assert.deepEqual(l.map((x) => x.name), ['Büro', 'Nach Hause']);
  assert.deepEqual(setzeStrecke(l, HEIM, { nachVorn: true }).map((x) => x.id), ['h', 'a']);
  const voll = Array.from({ length: STRECKEN_MAX }, (_, i) => ({ ...ARBEIT, id: `n${i}` }));
  assert.equal(setzeStrecke(voll, HEIM).length, STRECKEN_MAX);
  assert.equal(schonGemerkt(l, { von: ' bochum', nach: 'ESSEN' }).id, 'a');
  assert.equal(schonGemerkt(l, { von: 'Bochum', nach: 'Bochum' }), null);
});

test('Rückweg tauscht Start und Ziel samt Lage', () => {
  const r = rueckweg({ ...ARBEIT, nachCoord: [7, 51] });
  assert.deepEqual([r.von, r.nach, r.vonCoord, r.nachCoord], ['Essen', 'Bochum', [7, 51], undefined]);
  assert.equal(rueckweg(HEIM), null);
});

test('Sprache findet Strecken beim Namen, normale Ziele bleiben normale Ziele', () => {
  const l = [ARBEIT, HEIM, VENLO];
  const sag = (t) => findeStrecke(l, verstehe(t).ziel)?.id ?? null;
  assert.equal(sag('Zur Arbeit'), 'a');
  assert.equal(sag('Nach Hause'), 'h');
  assert.equal(sag('Strecke Arbeit'), 'a');
  assert.equal(sag('Strecke Venlo'), 'v');
  assert.equal(sag('Nach Venlo'), null);
  assert.equal(sag('Nach Köln'), null);
  assert.equal(findeStrecke(l, undefined), null);
});

test('Sicherung nimmt Strecken mit und führt sie zusammen', () => {
  const s = erstelleSicherung(speicher({ [STRECKEN_KEY]: JSON.stringify([ARBEIT, HEIM]) }));
  assert.match(inhalt(s).join(), /2 gemerkte Strecken/);
  const da = speicher({ [STRECKEN_KEY]: JSON.stringify([VENLO, { ...ARBEIT, id: 'z', name: 'Büro' }]) });
  spieleEin(s, da);
  assert.deepEqual(ladeStrecken(da).map((x) => x.name), ['Venlo', 'Büro', 'Nach Hause']);
  assert.deepEqual(fuehreZusammen(null, null), []);
});

test('Offline-Speicher, Datenschutz und Anleitung kennen die Strecken', () => {
  for (const f of ['strecken.js', 'strecken-core.js', 'strecken.css']) assert.ok(lies('sw.js').includes(`'/${f}'`), f);
  assert.ok(lies('datenschutz.html').includes(STRECKEN_KEY));
  assert.ok(lies('anleitung.html').includes('id="strecken"'));
});
