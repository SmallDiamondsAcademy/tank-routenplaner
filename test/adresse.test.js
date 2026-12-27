import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { HAUPTADRESSE, FRUEHERE, hauptadresse } from '../public/adresse.js';
import { qrZiel, druckHtml, einbettenHtml } from '../lib/hof-seite.js';

const PUBLIC = new URL('../public/', import.meta.url);
const lies = (f) => readFileSync(new URL(f, PUBLIC), 'utf8');

test('Links nach außen nehmen die Hauptadresse, Vorschauen bleiben bei sich', () => {
  for (const a of [HAUPTADRESSE, ...FRUEHERE]) assert.equal(hauptadresse(a), HAUPTADRESSE);
  assert.equal(hauptadresse('https://vorschau.tank-routenplaner.pages.dev'), 'https://vorschau.tank-routenplaner.pages.dev');
});

test('Teilen, Verschenken und Hof-Links gehen nicht an der Hauptadresse vorbei', () => {
  assert.ok(lies('app.js').includes('buildShareUrl(hauptadresse(location.origin)'));
  assert.ok(lies('geschenk.js').includes('kartenLink(hauptadresse(location.origin)'));
  assert.ok(!/\$\{location\.origin\}(?:\$\{hofPfad|\/hof)|einbauCode\(location\.origin/.test(lies('hof-eintragen.js')));
});

test('Gedruckte QR-Codes und die eingebettete Hof-Seite führen zur Hauptadresse', () => {
  const h = { id: 'mkx3a9b2c', name: 'Hof Söhne', ort: 'Bochum', lat: 51.5, lng: 7.2, sortiment: [] };
  for (const alt of FRUEHERE) {
    assert.ok(qrZiel(h, alt, 'a').startsWith(`${HAUPTADRESSE}/hof/`));
    assert.ok(!druckHtml(h, { origin: alt }).includes(new URL(alt).host));
    assert.ok(!einbettenHtml(h, { origin: alt }).includes(new URL(alt).host));
  }
});

test('Feste Adressen in den Seiten zeigen auf die Hauptadresse', () => {
  const muster = /(?:rel="canonical" href|property="og:(?:url|image)" content)="(https?:\/\/[^/"]+)/g;
  for (const f of readdirSync(PUBLIC).filter((n) => n.endsWith('.html'))) {
    const html = lies(f);
    for (const [, origin] of html.matchAll(muster)) assert.equal(origin, HAUPTADRESSE, f);
    for (const alt of FRUEHERE) assert.ok(!html.includes(alt), `${f}: ${alt}`);
  }
});
