import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { HAUPTADRESSE } from '../lib/adresse.js';
import { hofSeiteHtml } from '../lib/hof-seite.js';
import { onRequestGet as sitemap } from '../functions/sitemap.xml.js';

const lies = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const hof = { id: 'mkx3a9b2c', name: 'Hof Söhne', art: 'hofladen', ort: 'Bochum', lat: 51.4, lng: 7.1, produkte: ['eier'] };

test('Sitemap: feste Seiten und alle sichtbaren Höfe', async () => {
  const env = { ALARME: { get: async () => [hof] } };
  const res = await sitemap({ env });
  assert.match(res.headers.get('content-type'), /application\/xml/);
  const xml = await res.text();
  assert.ok(xml.includes(`<loc>${HAUPTADRESSE}/</loc>`));
  assert.ok(xml.includes(`<loc>${HAUPTADRESSE}/hof-eintragen</loc>`));
  assert.ok(xml.includes(`<loc>${HAUPTADRESSE}/hof/hof-soehne-mkx3a9b2c</loc>`));
});

test('Sitemap geht auch ohne Speicher', async () => {
  const xml = await (await sitemap({ env: {} })).text();
  assert.equal(xml.match(/<loc>/g).length, 4);
});

test('robots.txt nennt die Sitemap', () => {
  assert.ok(lies('robots.txt').includes(`Sitemap: ${HAUPTADRESSE}/sitemap.xml`));
});

test('Seiten haben Hauptadresse und ein vorhandenes Vorschaubild', () => {
  for (const [datei, pfad] of [['index', '/'], ['anleitung', '/anleitung'], ['hof-eintragen', '/hof-eintragen'], ['hof-anleitung', '/hof-anleitung']]) {
    const html = lies(`${datei}.html`);
    assert.ok(html.includes(`<link rel="canonical" href="${HAUPTADRESSE}${pfad}">`), datei);
    const bild = /og:image" content="https:\/\/[^/]+(\/[^"]+)"/.exec(html)[1];
    assert.ok(existsSync(new URL(`../public${bild}`, import.meta.url)), datei);
  }
});

test('Hof-Seite unter pages.dev verweist auf die Hauptadresse', () => {
  const html = hofSeiteHtml(hof, { origin: 'https://tank-routenplaner.pages.dev' });
  assert.ok(html.includes(`<link rel="canonical" href="${HAUPTADRESSE}/hof/hof-soehne-mkx3a9b2c">`));
  assert.ok(!html.includes('tank-routenplaner.pages.dev'));
});

test('Erzeuger eintragen: neue Adresse führt zum Formular, die alte bleibt', () => {
  assert.match(lies('_redirects'), /^\/erzeuger-eintragen \/hof-eintragen 200$/m);
  assert.ok(existsSync(new URL('../public/hof-eintragen.html', import.meta.url)));
  assert.match(lies('hof-eintragen.html'), /<h2 id="hof-titel">Erzeuger eintragen<\/h2>/);
});
