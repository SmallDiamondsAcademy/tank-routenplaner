import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { packe, entpacke, ausHash, ausTour, kartenLink, planLink, nachricht, whatsappLink, mitFrischenDaten, umkreis, gegendVon, skizze, linie, GRUSS_MAX, NAME_MAX, GRUESSE } from '../public/geschenk-core.js';
import { geschenkAnlass } from '../public/datenschutz-zustimmung.js';
import { karteHtml } from '../public/geschenk-bild.js';

const lies = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const stopp = (i, extra = {}) => ({ id: `osm-node-${i}`, name: `Hof Müller ${i}`, art: 'hof', lat: 51.5 + i / 100, lng: 7.2 + i / 50, ...extra });
const G = { von: 'Oma Käthe', fuer: 'Jürgen', gruss: 'Frohes Fest!\nDeine Oma 🎄', anlass: 'weihnachten', dauer: 'tag', gegend: 'Münsterland', tage: [[stopp(1), stopp(2, { art: 'burg', name: 'Burg Ä' })]] };

test('Geschenk: hin und zurück durch den Link, auch mit Umlauten und Emoji', () => {
  assert.deepEqual(entpacke(packe(G)), G);
  assert.match(packe(G), /^[\w-]+0$/);
  const link = new URL(kartenLink('https://goldroute.smalldiamonds.de', G));
  assert.equal(link.pathname, '/geschenk');
  assert.equal(link.search, '', 'nichts Persönliches in dem Teil, der an den Server geht');
  assert.deepEqual(entpacke(link.hash.slice(1)), G);
  assert.deepEqual(ausHash(new URL(planLink(G), 'https://x.test').hash), G);
  assert.equal(ausHash('#einkauf'), null);
});

test('Geschenk: kaputte und fremde Links richten nichts an', () => {
  for (const c of ['', 'abc0', packe(G).slice(0, -5), `${packe(G)}x`, 'x'.repeat(9000), null]) assert.equal(entpacke(c), null);
  const pack = (x) => `${Buffer.from(JSON.stringify(x)).toString('base64url')}0`;
  assert.equal(entpacke(pack({ von: 'x' })), null);
  assert.equal(entpacke(pack([1, 'a', 'b', 'c', 'x', 'y', '', [[['id', 'Hof', 'hof', null, null]]]])), null);
  const boese = entpacke(pack([1, 'v'.repeat(500), '<img src=x onerror=alert(1)>', 'g'.repeat(1000), '__proto__', 'constructor', '', [[['" onclick="', '<b>Hof</b>', 'toString', 51, 7]]]]));
  assert.equal(boese.von.length, NAME_MAX);
  assert.equal(boese.gruss.length, GRUSS_MAX);
  assert.equal(boese.anlass, 'einfachso');
  assert.equal(boese.dauer, 'tag');
  assert.deepEqual(boese.tage[0][0], { id: '', name: '<b>Hof</b>', art: 'hof', lat: 51, lng: 7 });
  assert.doesNotMatch(karteHtml(boese), /<img|<b>Hof/);
});

test('Geschenk aus einer Tour: Startort bleibt draußen', () => {
  const tour = { start: { label: 'Kortumstraße 1, Bochum', coord: [7.21, 51.48] }, dauer: 'tag', tage: [{ stopps: [{ typ: 'hof', item: { ...stopp(1), art: 'automat' } }, { typ: 'ziel', item: stopp(2, { art: 'museum' }) }] }] };
  const g = ausTour(tour, { von: 'A', fuer: 'B', gruss: 'C', anlass: 'geburtstag' });
  assert.doesNotMatch(JSON.stringify(g), /Kortum|7\.21\b|51\.48\b/);
  assert.deepEqual(g.tage[0].map((s) => s.art), ['hof', 'museum']);
  assert.equal(ausTour({ ...tour, start: { label: 'Harz', region: true } }).gegend, 'Harz');
  assert.equal(ausTour({ ...tour, tage: [{ stopps: [] }] }), null);
  assert.equal(gegendVon([{ lat: 0, lng: 0 }]), '');
});

test('Nachricht: Überraschung bleibt, Link klappt in WhatsApp auch bei vollem Wochenende', () => {
  const voll = { ...G, gruss: 'ä'.repeat(GRUSS_MAX), tage: [0, 10].map((n) => [...Array(8)].map((_, i) => stopp(n + i, { name: 'Ü'.repeat(80) }))) };
  assert.ok(entpacke(packe(voll)), 'auch das größte Geschenk lässt sich öffnen');
  const t = nachricht(G, 'https://x.test/geschenk#abc0');
  assert.doesNotMatch(t, /Hof Müller|Münsterland/);
  assert.match(whatsappLink(t), /geschenk%23abc0/);
  for (const g of Object.values(GRUESSE)) assert.ok(g.length <= GRUSS_MAX);
});

test('Einlösen: frische Daten zu den Stopps, sonst die von der Karte', () => {
  const r = mitFrischenDaten(G.tage[0], { hoflaeden: [{ id: 'osm-node-1', name: 'Hof Müller neu', art: 'hofladen', oeffnungszeiten: '24/7', lat: 51.51, lng: 7.22 }] });
  assert.equal(r[0].item.oeffnungszeiten, '24/7');
  assert.deepEqual([r[1].typ, r[1].item.name, r[1].item.art], ['ziel', 'Burg Ä', 'burg']);
  const u = umkreis(G.tage[0]);
  assert.ok(u.km >= 5 && u.km <= 40);
});

test('Karte endet mit dem Schlusssatz', () => {
  assert.match(karteHtml(G), /Ich schenke dir Zeit, Geld und Nachhaltiges\.<\/p>\s*<\/article>$/);
});

test('Skizze: alle Punkte im Bild, auch bei nur einem Stopp', () => {
  for (const st of [G.tage[0], [stopp(1)], [stopp(1), stopp(1)]]) {
    const p = skizze(st);
    assert.ok(p.every((q) => q.x >= 0 && q.x <= 320 && q.y >= 0 && q.y <= 190));
    assert.doesNotMatch(linie(p), /NaN|undefined/);
  }
});

test('Geschenk ist eingebunden: Seite, Vorschaubild, Cache, Anleitung, Datenschutz', () => {
  const html = lies('geschenk.html');
  const bild = /og:image" content="https:\/\/[^/]+(\/[^"]+)"/.exec(html)[1];
  assert.ok(existsSync(new URL(`../public${bild}`, import.meta.url)));
  assert.doesNotMatch(html, /leaflet|googleapis/);
  for (const f of ['geschenk.js', 'geschenk-core.js', 'geschenk-bild.js', 'geschenk-karte.js', 'geschenk.css']) assert.ok(lies('sw.js').includes(`'/${f}'`), f);
  assert.match(lies('anleitung.html'), /id="verschenken"/);
  assert.match(lies('datenschutz.html'), /id="geschenk"/);
});

test('Öffentlicher Link /#verschenken: neue Nutzer sehen die Erklärseite, ihr Knopf führt ohne Schleife in die App', () => {
  const html = lies('verschenken.html');
  assert.match(html, /href="\/#verschenken-los"/);
  assert.doesNotMatch(html, /href="\/#verschenken"/);
  assert.ok(existsSync(new URL(`../public${/og:image" content="https:\/\/[^/]+(\/[^"]+)"/.exec(html)[1]}`, import.meta.url)));
  assert.match(lies('datenschutz-zustimmung.js'), /hash === '#verschenken'\) \{ location\.replace\('\/verschenken'\)/);
  assert.ok(geschenkAnlass('#verschenken-los') && geschenkAnlass('#geschenk=abc0'));
  assert.equal(geschenkAnlass('#einkauf'), '');
  assert.ok(lies('sw.js').includes("'/verschenken.html'"));
});
