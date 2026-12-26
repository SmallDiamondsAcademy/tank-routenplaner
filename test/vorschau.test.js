import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { THEMEN, WOCHE, bildPfad, vorschau, mitVorschau } from '../lib/vorschau.js';
import { BEREICHE, bereichAus, teilenAdresse } from '../public/teilen-bereiche.js';
import { VORHABEN } from '../public/start.js';
import { onRequestGet } from '../functions/index.js';

const lies = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const A = 'https://goldroute.smalldiamonds.de/';
const v = (pfad, wann = '2026-07-01T12:00:00Z') => vorschau(new URL(pfad, A), new Date(wann));

test('Jedes Bild gibt es, klein genug für WhatsApp (unter 600 KB)', () => {
  for (const thema of Object.keys(THEMEN)) for (const winter of [true, false]) {
    assert.ok(statSync(new URL(`../public${bildPfad(thema, winter)}`, import.meta.url)).size < 400_000, thema);
  }
});

test('Startseite: Bild wechselt mit Wochentag und Jahreszeit, nach deutscher Uhr', () => {
  assert.match(v('/', '2026-07-03T12:00:00Z').bild, /\/markt\.jpg$/); // Freitag
  assert.match(v('/', '2026-07-03T22:30:00Z').bild, /\/ausflug-sommer\.jpg$/); // in Berlin schon Samstag
  assert.match(v('/', '2026-12-26T12:00:00Z').bild, /\/ausflug-winter\.jpg$/);
  assert.match(v('/', '2027-01-06T22:00:00Z').bild, /-winter\.jpg$/);
  assert.match(v('/', '2027-01-06T23:30:00Z').bild, /-sommer\.jpg$/);
  assert.equal(v('/').url, A);
  assert.equal(WOCHE.length, 7);
});

test('Bereich im Link: eigenes Bild, eigene Adresse, und die App öffnet ihn', () => {
  for (const [id, b] of Object.entries(BEREICHE)) {
    const x = v(`/?zeige=${id}&fbclid=abc`);
    assert.ok(x.bild.includes(`/${id}`), id);
    assert.equal(x.url, `${A}?zeige=${id}`);
    assert.ok(VORHABEN[b.wunsch] && THEMEN[id], id);
  }
  assert.equal(bereichAus('?zeige=constructor'), null);
  assert.equal(v('/?zeige=quatsch').url, A);
});

test('Geteilte Fahrt: Orte in der Überschrift, Links und grobe Wörter nicht', () => {
  const x = v('/?von=Bochum&nach=Venlo');
  assert.equal(x.titel, 'Fahrt: Bochum → Venlo');
  assert.equal(x.url, `${A}?von=Bochum&nach=Venlo`);
  assert.match(x.bild, /fahrt-sommer/);
  assert.equal(v('/?nach=Venlo').titel, 'Fahrt nach Venlo');
  for (const q of ['nach=www.boese.de', 'nach=Hurensohn', `nach=${'x'.repeat(80)}`, 'von=boese.com&nach=Venlo']) assert.equal(v(`/?${q}`).titel, THEMEN.fahrt.titel);
});

test('Teilen-Fenster hängt nur den Bereich an', () => {
  assert.equal(teilenAdresse(A, 'einkauf'), `${A}?zeige=hof`);
  assert.equal(teilenAdresse(A, 'start'), A);
  assert.equal(teilenAdresse(A, undefined), A);
  assert.ok(lies('sw.js').includes("'/teilen-bereiche.js'"));
});

test('Seite: Angaben werden ersetzt, alles andere bleibt, Sonderzeichen sind sicher', async () => {
  const html = lies('index.html');
  const antwort = async (pfad, res) => (await onRequestGet({ request: new Request(new URL(pfad, A)), next: async () => res }));
  const seite = () => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', etag: '"x"' } });
  const r = await (await antwort(`/?nach=${encodeURIComponent('"><script>x</script>$&')}`, seite())).text();
  assert.ok(!r.includes('<script>x'));
  assert.ok(r.includes('Fahrt nach &quot;&gt;&lt;script&gt;x&lt;/script&gt;$&amp;"'));
  assert.ok(r.endsWith(html.slice(html.indexOf('<body'))));
  for (const name of ['og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt']) {
    assert.ok(mitVorschau(html, { titel: 'NEU', text: 'NEU', url: 'NEU', bild: 'NEU' }).includes(`property="${name}" content="NEU"`), name);
  }
  const nicht = new Response(null, { status: 304 });
  assert.equal(await antwort('/', nicht), nicht);
});
