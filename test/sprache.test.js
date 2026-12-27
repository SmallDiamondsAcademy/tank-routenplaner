import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verstehe, bestaetigung, normalisiere, ortName, sprachFehlerText } from '../public/sprache-core.js';

test('versteht Start und Ziel in verschiedenen Formen', () => {
  assert.deepEqual(verstehe('Von Bochum nach Venlo.'), { typ: 'route', start: 'Bochum', ziel: 'Venlo', planen: true });
  assert.deepEqual(verstehe('Route nach Venlo'), { typ: 'route', ziel: 'Venlo', planen: true });
  assert.deepEqual(verstehe('bitte fahr nach Mönchengladbach'), { typ: 'route', ziel: 'Mönchengladbach', planen: true });
  assert.deepEqual(verstehe('von hier nach Venlo'), { typ: 'route', startHier: true, ziel: 'Venlo', planen: true });
  assert.deepEqual(verstehe('Ziel ist Venlo'), { typ: 'route', ziel: 'Venlo', planen: false });
  assert.deepEqual(verstehe('Start Bochum'), { typ: 'route', start: 'Bochum', planen: false });
  assert.deepEqual(verstehe('Venlo'), { typ: 'route', ziel: 'Venlo', planen: false });
  assert.equal(verstehe('fahre nach Bad Neuenahr-Ahrweiler').ziel, 'Bad Neuenahr-Ahrweiler');
});

test('versteht Reichweite, auch zusammen mit der Route', () => {
  assert.deepEqual(verstehe('Reichweite 180'), { typ: 'reichweite', km: 180 });
  assert.deepEqual(verstehe('noch 180 Kilometer'), { typ: 'reichweite', km: 180 });
  assert.deepEqual(verstehe('Reichweite zweihundert'), { typ: 'reichweite', km: 200 });
  assert.deepEqual(verstehe('von Bochum bis Kaldenkirchen mit 200 km Reichweite'),
    { typ: 'route', start: 'Bochum', ziel: 'Kaldenkirchen', planen: true, reichweite: 200 });
});

test('versteht Befehle', () => {
  assert.deepEqual(verstehe('Fahrt starten'), { typ: 'fahrt' });
  assert.deepEqual(verstehe('Starte die Navigation'), { typ: 'fahrt' });
  assert.deepEqual(verstehe('Probefahrt'), { typ: 'probe' });
  assert.deepEqual(verstehe('Route planen'), { typ: 'planen' });
  assert.deepEqual(verstehe('Start und Ziel tauschen'), { typ: 'tauschen' });
  assert.deepEqual(verstehe('alles löschen'), { typ: 'leeren' });
  assert.deepEqual(verstehe('Ziel löschen'), { typ: 'leeren', feld: 'end' });
  assert.deepEqual(verstehe('lösche den Start'), { typ: 'leeren', feld: 'start' });
  assert.deepEqual(verstehe('Reichweite löschen'), { typ: 'leeren', feld: 'rangeKm' });
  assert.deepEqual(verstehe('Was kann ich sagen?'), { typ: 'hilfe' });
  assert.equal(verstehe('Hallo wie geht es dir heute so mein Freund').typ, 'unbekannt');
});

test('Hilfsfunktionen', () => {
  assert.equal(normalisiere('  Okay, bitte Route planen!  '), 'route planen');
  assert.equal(normalisiere('Hey Goldroute, Tanken'), 'tanken');
  assert.equal(ortName('den haag'), 'Den Haag');
  assert.equal(ortName('sankt augustin'), 'Sankt Augustin');
  assert.match(bestaetigung(verstehe('von Bochum nach Venlo')), /von Bochum nach Venlo/);
  assert.match(sprachFehlerText('service-not-allowed', 'ios', true), /Tastatur/);
  assert.match(sprachFehlerText('not-allowed', 'android'), /Mikrofon erlauben/);
});

test('Seite hat Kreuze, Mikrofon und Datenschutzabschnitt; Service Worker kennt die Dateien', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  for (const n of ['start', 'end', 'rangeKm']) assert.match(html, new RegExp(`name="${n}" data-loeschbar`));
  assert.match(html, /data-sprache="mikro"/);
  const ds = readFileSync(new URL('../public/datenschutz.html', import.meta.url), 'utf8');
  assert.match(ds, /id="sprache"/);
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  for (const f of ['loeschen.js', 'sprache.js', 'sprache-core.js']) assert.match(sw, new RegExp(`'/${f}'`));
});

test('versteht „getankt“ mit und ohne neue Reichweite', () => {
  assert.deepEqual(verstehe('Getankt, Reichweite 600'), { typ: 'reichweite', km: 600, getankt: true });
  assert.deepEqual(verstehe('ich habe getankt 600 Kilometer'), { typ: 'reichweite', km: 600, getankt: true });
  assert.deepEqual(verstehe('getankt noch sechshundert Kilometer'), { typ: 'reichweite', km: 600, getankt: true });
  assert.deepEqual(verstehe('voll getankt'), { typ: 'getankt', voll: true });
  assert.deepEqual(verstehe('habe getankt'), { typ: 'getankt', voll: true });
  assert.equal(bestaetigung({ typ: 'reichweite', km: 600, getankt: true }), 'Getankt. Restreichweite 600 Kilometer.');
});

test('versteht „tanken“ als Wunsch, eine Tankstelle zu suchen', () => {
  for (const t of ['Tanken', 'ich will tanken', 'jetzt tanken', 'Tankstelle suchen', 'wo kann ich günstig tanken', 'nachtanken']) {
    assert.deepEqual(verstehe(t), { typ: 'tanken' }, t);
  }
  assert.equal(verstehe('Getankt, Reichweite 600').typ, 'reichweite');
});

test('versteht Befehle für die Live-Fahrt', () => {
  assert.deepEqual(verstehe('Fahrt beenden'), { typ: 'beenden' });
  assert.deepEqual(verstehe('Stumm'), { typ: 'ansagen', stufe: 'aus' });
  assert.deepEqual(verstehe('Ansagen leiser'), { typ: 'ansagen', stufe: 'wichtig' });
  assert.deepEqual(verstehe('Nur Wichtiges'), { typ: 'ansagen', stufe: 'wichtig' });
  assert.deepEqual(verstehe('Ansagen an'), { typ: 'ansagen', stufe: 'normal' });
  assert.deepEqual(verstehe('Preise prüfen'), { typ: 'preise' });
  assert.deepEqual(verstehe('Hinfahren'), { typ: 'ja' });
  assert.deepEqual(verstehe('Ja bitte'), { typ: 'ja' });
  assert.deepEqual(verstehe('Ausweichen'), { typ: 'ja', was: 'stau' });
  assert.deepEqual(verstehe('Nein danke'), { typ: 'nein' });
  assert.equal(bestaetigung(verstehe('Stumm')), 'Ansagen aus.');
});

test('Live-Fahrt hat einen Mikrofon-Knopf', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html, /id="live-sprechen"/);
  assert.match(html, /id="live-sprache-text"/);
});
