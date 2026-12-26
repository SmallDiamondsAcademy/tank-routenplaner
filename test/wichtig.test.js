import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TIPPS, aktuelleTipps, fristText } from '../public/wichtig-core.js';

const lies = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const um = (iso, auto) => aktuelleTipps(Date.parse(iso), auto);
const ids = (iso, auto) => um(iso, auto).map((t) => t.id);

test('Jeder Tipp erscheint und verschwindet zur richtigen Zeit', () => {
  const diesel = { fuel: 'diesel' };
  assert.deepEqual(ids('2026-12-26T01:00:00+01:00', diesel), ['rabatt-ende', 'vor-zwoelf']);
  assert.deepEqual(ids('2026-12-31T11:59:00+01:00', diesel), ['rabatt-ende', 'vor-zwoelf']);
  assert.deepEqual(ids('2026-12-31T12:00:00+01:00', diesel), ['rabatt-letzter-abend']);
  assert.deepEqual(ids('2027-01-01T00:00:00+01:00', diesel), ['luecke', 'holland']);
  assert.deepEqual(ids('2027-01-06T00:00:00+01:00', diesel), ['deckel', 'deckel-sorten', 'holland']);
  assert.deepEqual(ids('2027-02-01T00:00:00+01:00', diesel), ['deckel', 'deckel-sorten']);
  assert.deepEqual(ids('2027-05-01T00:00:00+02:00', diesel), []);
});

test('E10-Tipp nur, wenn er passen kann', () => {
  const tag = '2027-06-01T12:00:00+02:00';
  assert.deepEqual([null, 'e5', 'e10', 'diesel'].map((fuel) => ids(tag, { fuel }).length), [1, 1, 0, 0]);
});

test('Ersparnis richtet sich nach dem eigenen Tank', () => {
  const tag = '2026-12-26T01:00:00+01:00';
  assert.match(um(tag, { fuel: 'diesel', liter: 60 })[0].text, /deinem 60-Liter-Tank geht es um bis zu 10,20 €/);
  assert.match(um(tag)[0].text, /Bei 50 Litern geht es um bis zu 8,50 €/);
});

test('Frist zählt nach deutscher Uhrzeit', () => {
  const f = (iso) => fristText('2026-12-31', Date.parse(iso));
  assert.equal(f('2026-12-26T00:10:00+01:00'), 'Noch 5 Tage');
  assert.equal(f('2026-12-30T23:59:00+01:00'), 'Nur noch bis morgen');
  assert.equal(f('2026-12-31T00:01:00+01:00'), 'Nur noch heute');
  assert.equal(f('2027-01-01T00:01:00+01:00'), '');
});

test('Jeder Tipp nennt eine Quelle, und der Bereich ist eingebaut', () => {
  for (const t of TIPPS) assert.match(t.quelle.url, /^https:\/\//, t.id);
  assert.ok(lies('index.html').includes('id="wichtig"') && lies('index.html').includes('src="/wichtig.js"'));
  for (const f of ['wichtig.js', 'wichtig-core.js']) assert.ok(lies('sw.js').includes(`'/${f}'`), f);
});
