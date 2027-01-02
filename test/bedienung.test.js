// Einfache Bedienung: erst das Fahrzeug, im Beutezug ein Teil zur Zeit, Seltenes zugeklappt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { werteFuer, sollFragen, GROESSEN } from '../public/fahrzeug.js';
import { TEILE } from '../public/beutezug.js';
import { normalizeAuto } from '../public/auto.js';

const lies = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

test('Fahrzeug: jede Auswahl ergibt ein gültiges „Mein Auto“', () => {
  for (const fuel of ['diesel', 'e10', 'e5', 'elektro']) {
    for (const g of Object.keys(GROESSEN)) {
      const w = werteFuer(fuel, g);
      const auto = normalizeAuto(w);
      for (const k of Object.keys(w)) assert.equal(auto[k], w[k], `${fuel} ${g} ${k}`);
    }
  }
  assert.ok(werteFuer('e10', 'mittel').consumption > werteFuer('diesel', 'mittel').consumption);
});

test('Fahrzeug: fragt nur ohne gespeichertes Auto und nie bei geteilten Links', () => {
  assert.equal(sollFragen({ gespeichert: false, ansicht: 'start' }), true);
  assert.equal(sollFragen({ gespeichert: true, ansicht: 'start' }), false);
  assert.equal(sollFragen({ gespeichert: false, ansicht: 'start', uebersprungen: true }), false);
  assert.equal(sollFragen({ gespeichert: false, ansicht: 'route', uebersprungen: true }), true);
  assert.equal(sollFragen({ gespeichert: false, ansicht: 'einkauf' }), false);
  assert.equal(sollFragen({ gespeichert: false, ansicht: 'route', suche: '?von=Bochum&nach=Venlo' }), false);
  assert.equal(sollFragen({ gespeichert: false, ansicht: 'start', hash: '#geschenk=abc' }), false);
});

test('Beutezug: jeder Teil hat Knopf und Bereich, genau einer ist offen', () => {
  const html = lies('index.html');
  for (const t of TEILE) {
    assert.ok(html.includes(`data-teil="${t}"`), t);
    assert.ok(html.includes(`id="${t}"`), t);
  }
  assert.equal(html.match(/teil-zu"/g).length, TEILE.length - 1);
});

test('Neue Dateien liegen im Offline-Speicher', () => {
  for (const f of ['beutezug.js', 'fahrzeug.js', 'fahrzeug.css']) assert.ok(lies('sw.js').includes(`'/${f}'`), f);
});
