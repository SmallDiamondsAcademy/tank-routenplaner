import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { istBestaetigt, bestaetigung, DATENSCHUTZ_STAND, beispielName, BEISPIEL_NAMEN } from '../public/datenschutz-zustimmung.js';
import { bereinigeName, begruessung, NAME_MAX } from '../public/spitzname.js';
import { parseWunsch, toMeta, fromMeta } from '../lib/wuensche.js';

const VOTER = 'a'.repeat(32);

test('Datenschutz: erst nach Bestätigung des aktuellen Stands frei', () => {
  assert.equal(istBestaetigt(null), false);
  assert.equal(istBestaetigt('quatsch'), false);
  assert.equal(istBestaetigt(JSON.stringify({ stand: DATENSCHUTZ_STAND - 1 })), false);
  assert.equal(istBestaetigt(bestaetigung(new Date('2026-12-21T09:00:00Z'))), true);
  assert.deepEqual(JSON.parse(bestaetigung(new Date('2026-12-21T09:00:00Z'))), { stand: DATENSCHUTZ_STAND, am: '2026-12-21' });
});

test('Datenschutzerklärung nennt die Fassung, die abgefragt wird', () => {
  const html = readFileSync(new URL('../public/datenschutz.html', import.meta.url), 'utf8');
  assert.match(html, new RegExp(`Fassung ${DATENSCHUTZ_STAND}\\)`));
});

test('Spitzname wird bereinigt und gekürzt', () => {
  assert.equal(bereinigeName('  Tank  <b>fuchs</b> '), 'Tank bfuchs/b');
  assert.equal(bereinigeName('x'.repeat(40)).length, NAME_MAX);
  assert.equal(bereinigeName(null), '');
  assert.equal(begruessung('Sam', 8), 'Guten Morgen, Sam');
  assert.equal(begruessung('', 8), '');
});

test('Wunschbox: Spitzname nur, wenn mitgeschickt, ohne E-Mail oder Nummer', () => {
  assert.equal(parseWunsch({ titel: 'Waschanlagen anzeigen', voter: VOTER }).value.name, undefined);
  assert.equal(parseWunsch({ titel: 'Waschanlagen anzeigen', voter: VOTER, name: ' Goldjäger ' }).value.name, 'Goldjäger');
  assert.ok(parseWunsch({ titel: 'Waschanlagen anzeigen', voter: VOTER, name: 'a@b.de' }).error);
  assert.ok(parseWunsch({ titel: 'Waschanlagen anzeigen', voter: VOTER, name: '0170123456' }).error);
  const w = { titel: 'T', text: '', kategorie: 'sonstiges', status: 'neu', stimmen: [], createdAt: 'x', name: 'Goldjäger' };
  assert.equal(fromMeta('id', toMeta(w)).name, 'Goldjäger');
  assert.equal(fromMeta('id', toMeta({ ...w, name: undefined })).name, '');
});

test('Beispielnamen wechseln und passen ins Feld', () => {
  assert.equal(beispielName(0), 'Goldjäger');
  assert.equal(beispielName(0.999), BEISPIEL_NAMEN.at(-1));
  for (const n of BEISPIEL_NAMEN) assert.ok(n.length <= 24, n);
  assert.equal(new Set(BEISPIEL_NAMEN).size, BEISPIEL_NAMEN.length);
});
