import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THEMEN, andeutung, auswahlTage, einpacken, merkeGesehen, mische, ohneTreffer, ueberraschung, GESEHEN_MAX } from '../public/ueberraschung-core.js';
import { ARTEN, HOF_ARTEN, planeTag } from '../public/genuss-core.js';
import { baldAnlass, anlassHeute, festtage, packe, entpacke, themenText, ANLAESSE, GRUESSE, GRUSS_MAX } from '../public/geschenk-core.js';
import { karteHtml } from '../public/geschenk-bild.js';
import { erlebnis, istZiel, parseZiele } from '../lib/ausflug.js';
import { artikel, kurz, wissen } from '../lib/wissen.js';
import { clearMemoryCache } from '../lib/cache.js';

const START = [7.22, 51.48];
const NOW = new Date(2027, 0, 5, 9);
const SA = '2027-01-09';
const an = (i, r = 0.09) => ({ lat: 51.48 + Math.sin(i) * r, lng: 7.22 + Math.cos(i) * r * 1.5 });
const hoefe = [1, 2, 3, 4, 5].map((i) => ({ id: `h${i}`, name: `Hof ${i}`, art: 'hofladen', produkte: [], oeffnungszeiten: 'Mo-Sa 09:00-18:00', ...an(i) }));
const ziele = Object.keys(ARTEN).flatMap((art, a) => [0, 1, 2, 3].map((n) => ({ id: `${art}${n}`, name: `${art} ${n}`, art, bekannt: 2, ...an(a * 4 + n + 0.5), oeffnungszeiten: ['museum', 'tiere', 'action'].includes(art) ? 'Mo-Su 09:00-18:00' : null })));
const zufall = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const plane = (o = {}) => ueberraschung({ start: START, hoefe, ziele, datum: SA, dauer: 'tag', now: NOW, rng: zufall(7), ...o });

test('Themen: nur bekannte Arten, jedes Thema ist im Tag vertreten', () => {
  for (const [id, t] of Object.entries(THEMEN)) {
    for (const a of Object.keys(t.vorliebe)) assert.ok(ARTEN[a], `${id}: ${a}`);
    for (const a of t.kern) assert.ok(a === 'hof' || a in t.vorliebe, `${id}: ${a}`);
    for (const a of t.hofArten || []) assert.ok(HOF_ARTEN.includes(a));
    for (const dauer of ['halb', 'tag']) {
      const p = plane({ themen: [id], dauer }).planen(1);
      assert.ok(p.stopps.length, id);
      assert.deepEqual(ohneTreffer([id], p.stopps), [], `${id} ${dauer}`);
      for (const s of p.stopps) if (s.typ === 'ziel') assert.ok(s.item.art in t.vorliebe, `${id}: ${s.item.art}`);
    }
  }
  assert.deepEqual(ohneTreffer(['romantik', 'genuss'], plane({ themen: ['romantik', 'genuss'] }).planen(1).stopps), []);
});

test('Ohne Thema: von allem etwas, aber Action und Tierpark nur auf Wunsch', () => {
  assert.ok(!mische([]).interessen.has('action') && !mische(['quatsch', '__proto__']).interessen.has('tiere'));
  const p = planeTag({ start: START, ziele: ziele.filter((z) => ['action', 'tiere'].includes(z.art)), datum: SA, now: NOW });
  assert.equal(p.leer, true);
});

test('Jedes Mal anders, schon Gezeigtes kommt zuletzt, gleicher Wurf bei neuem Faktor', () => {
  const ids = (p) => p.stopps.map((s) => s.item.id).sort();
  const wurf = plane();
  const eins = ids(wurf.planen(1));
  assert.deepEqual(ids(wurf.planen(1)), eins);
  const zwei = ids(plane({ gesehen: eins }).planen(1));
  assert.ok(!zwei.some((x) => eins.includes(x)), `${eins} / ${zwei}`);
  assert.equal(merkeGesehen([...Array(100)].map((_, i) => `a${i}`), ['neu', 'a3']).length, GESEHEN_MAX);
  assert.deepEqual(merkeGesehen(['a', 'b'], ['b']), ['b', 'a']);
});

test('Erst sicher Offenes, Unbekanntes nur, wenn das Thema sonst fehlt', () => {
  const action = (oh, extra = {}) => ({ id: `k${oh}`, name: `Kart ${oh}`, art: 'action', bekannt: 0, ...an(1), oeffnungszeiten: oh, ...extra });
  const mit = (z, o) => plane({ themen: ['action'], ziele: z, ...o }).planen(1).stopps.filter((s) => s.item.art === 'action').map((s) => s.item.oeffnungszeiten);
  assert.deepEqual(mit([action(null), { ...action('Sa 09:00-18:00'), ...an(3) }]).includes('Sa 09:00-18:00'), true);
  assert.deepEqual(mit([action(null)]), [null]);
  assert.deepEqual(mit([action('Mo-Fr 09:00-18:00')]), []);
  assert.deepEqual(mit([action(null, { saison: true })]), [], 'Kletterwald im Januar nicht auf Verdacht');
});

test('Passt das Thema neben Hof und Aussicht nicht in die Zeit, hat das Thema Vorrang', () => {
  // Eisbahn weit draußen: mit Hof und Aussicht in der Nähe wäre der halbe Tag zu lang.
  const eis = { id: 'x/eis', art: 'action', was: 'Eisbahn', name: 'Eishalle', lat: START[1] + 0.15, lng: START[0], oeffnungszeiten: 'Mo-Su 10:00-20:00', bekannt: 0 };
  const nah = ziele.filter((z) => z.art === 'aussicht');
  for (let i = 1; i <= 10; i++) {
    const p = plane({ ziele: [...nah, eis], dauer: 'halb', themen: ['action'], rng: zufall(i) }).planen(1.6);
    assert.deepEqual(ohneTreffer(['action'], p.stopps), [], `Wurf ${i}`);
  }
});

test('Andeutung verrät keinen Namen, bleibt gleich; Einpackliste und Tage passen', () => {
  const s = { typ: 'ziel', item: { id: 'x', name: 'Burg Blankenstein', art: 'burg' } };
  assert.equal(andeutung(s), andeutung(s));
  assert.doesNotMatch(andeutung(s), /Blankenstein/);
  assert.ok(einpacken([{ typ: 'hof', item: {} }]).some((x) => /Bargeld/.test(x)));
  assert.deepEqual(auswahlTage(new Date(2026, 11, 26, 13)).map((t) => t.label), ['Heute', 'Morgen', 'Samstag', 'Sonntag']);
  assert.deepEqual(auswahlTage(new Date(2026, 11, 23, 20)).map((t) => t.datum), ['2026-12-24', '2026-12-26', '2026-12-27']);
});

test('Anlässe: Valentinstag, Muttertag, Vatertag drei Wochen vorher', () => {
  const iso = (d) => [d.getMonth() + 1, d.getDate()].join('.');
  const t = festtage(2027);
  assert.deepEqual([iso(t.valentinstag), iso(t.muttertag), iso(t.vatertag)], ['2.14', '5.9', '5.6']);
  assert.equal(anlassHeute(new Date(2027, 1, 1)), 'valentinstag');
  assert.equal(baldAnlass(new Date(2027, 1, 14, 20)).tage, 0);
  assert.equal(baldAnlass(new Date(2027, 1, 15)), null);
  assert.deepEqual(Object.keys(GRUESSE).sort(), Object.keys(ANLAESSE).sort());
  for (const g of Object.values(GRUESSE)) assert.ok(g.length <= GRUSS_MAX);
});

test('Geheimes Geschenk: Ziele stehen nicht auf der Karte, Themen schon', () => {
  const g = { von: 'A', fuer: 'B', gruss: 'C', anlass: 'valentinstag', dauer: 'tag', gegend: 'Sauerland', themen: ['romantik', 'genuss'], geheim: true, tage: [[{ id: 'osm-way-1', name: 'Schloss Geheim', art: 'burg', lat: 51.5, lng: 7.2 }]] };
  assert.deepEqual(entpacke(packe(g)), g);
  assert.equal(themenText(g), 'Romantik und Genuss');
  const html = karteHtml(g);
  assert.doesNotMatch(html, /Schloss Geheim|Sauerland|gk-skizze/);
  assert.match(html, /Überraschung 1/);
  assert.match(html, /Romantik und Genuss/);
});

test('Kartendaten: Besonderes wird erkannt, Freizeitparks und Fahrgeschäfte nicht', () => {
  const art = (t) => erlebnis({ name: 'X', ...t })?.art ?? null;
  for (const name of ['Bahn 1 (rot)', 'Halle 2', 'Kanuverein Hansa']) assert.equal(art({ name, leisure: 'miniature_golf' }), null, name);
  assert.equal(art({ name: 'Bahnhof-Minigolf', leisure: 'miniature_golf' }), 'action');
  assert.equal(art({ man_made: 'lighthouse' }), 'kurios');
  assert.equal(art({ man_made: 'windmill' }), null);
  assert.equal(art({ man_made: 'windmill', wikidata: 'Q1' }), 'kurios');
  assert.equal(art({ man_made: 'tower', 'tower:type': 'communication' }), null);
  assert.equal(art({ man_made: 'tower', 'tower:type': 'observation' }), 'aussicht');
  assert.equal(art({ leisure: 'park' }), null);
  assert.equal(art({ leisure: 'park', wikipedia: 'de:X' }), 'park');
  assert.equal(art({ sport: 'climbing;climbing_adventure' }), 'action');
  assert.equal(art({ attraction: 'carousel', tourism: 'attraction', wikipedia: 'de:X' }), null);
  assert.equal(art({ name: 'Freizeitpark Y', tourism: 'attraction', wikipedia: 'de:X' }), null);
  assert.equal(istZiel({ name: 'Kette', leisure: 'trampoline_park', brand: 'K' }), false);
  const [z] = parseZiele([{ type: 'node', id: 1, lat: 51.48, lon: 7.22, tags: { name: 'Kletterwald', sport: 'climbing_adventure' } }], START, 10);
  assert.deepEqual([z.art, z.was, z.saison], ['action', 'Kletterwald', true]);
});

test('Wikipedia-Kurztext: ganze Sätze, nur deutsche Artikel, Ausfall stört nicht', async () => {
  assert.equal(artikel('de:Burg X'), 'Burg X');
  assert.equal(artikel('nl:Kasteel'), null);
  assert.equal(artikel('https://boese.test'), null);
  const t = 'Die Burg (auch Schloss) stammt aus dem 12. Jahrhundert. Sie steht auf einem Felsen. '.repeat(5);
  assert.match(kurz(t, 100), /^Die Burg stammt aus dem 12\. Jahrhundert\. Sie steht auf einem Felsen\.$/);
  assert.ok(kurz('ä'.repeat(20).concat(' ').repeat(40)).endsWith('…'));
  clearMemoryCache();
  const fetchImpl = async (u) => (u.includes('Kaputt') ? new Response('', { status: 503 }) : Response.json({ type: u.includes('Mehr') ? 'disambiguation' : 'standard', extract: 'Kurz.' }));
  const r = await wissen(['de:Gut', 'de:Kaputt', 'de:Mehr', 'nl:Nein'], { fetchImpl });
  assert.deepEqual(r.texte, { 'de:Gut': 'Kurz.' });
  assert.equal(r.fehler.length, 1);
});

test('Eingebunden: Startseite, Offline-Speicher, Datenschutz, Live-Fahrt verdeckt Namen', () => {
  const lies = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
  for (const f of ['ueberraschung.js', 'ueberraschung-core.js', 'ueberraschung.css']) assert.ok(lies('sw.js').includes(`'/${f}'`), f);
  assert.ok(lies('datenschutz.html').includes('tankplaner-ueberraschung'));
  assert.match(lies('live.js'), /g\.name = geheim\.name/);
});
