import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { sollAutomatischZeigen, EINFUEHRUNG_STAND } from '../public/einfuehrung.js';
import { BEREICHE, GRUPPEN, plattformVon, sichtbareGruppen, schritteVon, hilfeKnopf } from '../public/hilfe-inhalt.js';
import { BILD_IDS, bild, strasse } from '../public/hilfe-bilder.js';

const lies = (datei) => readFileSync(new URL(`../public/${datei}`, import.meta.url), 'utf8');

test('jeder Bereich steht genau einmal in der Übersicht und hat Text, Schritte und Bild', () => {
  const alle = GRUPPEN.flatMap((g) => g.bereiche);
  assert.deepEqual([...alle].sort(), Object.keys(BEREICHE).sort());
  for (const [id, b] of Object.entries(BEREICHE)) {
    assert.ok(b.titel && b.kurz && b.satz && b.tipp, id);
    assert.equal(schritteVon(id).length, 3, id);
    assert.ok(BILD_IDS.includes(id), id);
    assert.ok(!/NaN|undefined/.test(bild(id)), id);
  }
});

test('jeder Bereich verweist auf eine vorhandene Stelle in App und Anleitung', () => {
  const anleitung = lies('anleitung.html');
  const seite = lies('index.html');
  for (const [id, b] of Object.entries(BEREICHE)) {
    assert.ok(anleitung.includes(`id="${b.anker}"`), `${id}: Anleitung #${b.anker}`);
    for (const sel of [b.braucht, b.los?.ziel].filter(Boolean)) assert.ok(seite.includes(`id="${sel.slice(1)}"`), `${id}: ${sel}`);
    if (b.los?.tab) assert.ok(seite.includes(`data-tab="${b.los.tab}"`), id);
  }
});

test('jeder Bereich hat einen eigenen Knopf in der App', () => {
  const quellen = readdirSync(new URL('../public/', import.meta.url))
    .filter((f) => f === 'index.html' || (f.endsWith('.js') && !f.startsWith('hilfe-'))).map(lies).join('\n');
  // Zum Installieren gibt es den Knopf „App installieren“, die Erklärung steht in der Übersicht.
  for (const id of Object.keys(BEREICHE).filter((x) => x !== 'app')) {
    assert.ok(quellen.includes(`data-hilfe="${id}"`) || quellen.includes(`hilfeKnopf('${id}')`), id);
  }
  for (const [, id] of quellen.matchAll(/data-hilfe="([a-z]+)"/g)) assert.ok(BEREICHE[id], id);
  assert.match(hilfeKnopf('markt'), /data-hilfe="markt".*So geht’s: Wochenmarkt finden/);
});

test('fehlende Bereiche werden ausgeblendet, „Als App“ fehlt in der installierten App', () => {
  const ids = (hat, o) => sichtbareGruppen(hat, o).flatMap((g) => g.bereiche);
  assert.ok(!ids(() => false).includes('markt'));
  assert.ok(ids(() => false).includes('tanken'));
  assert.equal(ids(() => true).length, Object.keys(BEREICHE).length);
  assert.ok(!ids(() => true, { alsApp: true }).includes('app'));
});

test('erscheint beim ersten Besuch, nicht bei geteilten Links, nicht nach dem Ansehen', () => {
  assert.equal(sollAutomatischZeigen(null, ''), true);
  assert.equal(sollAutomatischZeigen(String(EINFUEHRUNG_STAND), ''), false);
  assert.equal(sollAutomatischZeigen(null, '?von=Bochum&nach=Venlo'), false);
  assert.equal(sollAutomatischZeigen(String(EINFUEHRUNG_STAND), '?einfuehrung'), true);
  assert.equal(sollAutomatischZeigen('0', ''), true);
});

test('Anleitung zum Installieren passt zum Gerät', () => {
  assert.equal(plattformVon('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'), 'ios');
  assert.equal(plattformVon('Mozilla/5.0 (Linux; Android 15)'), 'android');
  assert.equal(plattformVon('Mozilla/5.0 (Macintosh)', true), 'ios');
  assert.equal(plattformVon('Mozilla/5.0 (Windows NT 10.0)'), 'sonst');
  assert.ok(schritteVon('app', 'ios').some((p) => p.includes('Zum Home-Bildschirm')));
  assert.ok(schritteVon('app', 'android').some((p) => p.includes('App installieren')));
});

test('die goldene Straße ergibt gültige Pfade', () => {
  assert.ok(!/NaN|undefined/.test(strasse([[0, 0, 10], [50, 20, 6], [90, 90, 2]])));
});
