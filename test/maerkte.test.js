import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { marktPlan, marktTermin, terminText, istFeiertag, marktOffenUm, tageText, pruefeMaerkte, maerkteOrdnen, marktVoraus, marktZeile } from '../public/hof-maerkte.js';
import { artAus, kachel, kachelnFuer } from '../lib/orte.js';
import { orteInBoxen } from '../lib/orte-daten.js';
import { parseHoflaeden, parseMaerkte } from '../lib/hoflaeden.js';
import { produkteAus } from '../public/hof-produkte.js';
import { parseHof, oeffentlich, neuerHof } from '../lib/hoefe.js';
import { hofSeiteHtml } from '../lib/hof-seite.js';
import { onRequestPost } from '../functions/api/hoflaeden.js';
import { onRequestGet as umkreis } from '../functions/api/hof-umkreis.js';
import { onRequestGet as genuss } from '../functions/api/genuss.js';
import { clearMemoryCache } from '../lib/cache.js';

globalThis.window ??= { addEventListener() {} };
const { popupHtml } = await import('../public/live-hof.js');
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });

test('marktPlan: Karten-Angaben mit Feiertagsregel, Leerzeichen und Jahreszeiten', () => {
  const juli = new Date(2026, 6, 1);
  const januar = new Date(2026, 0, 10);
  assert.equal(marktPlan('We, Sa 8:00-13:00; PH off', juli), 'We 08:00-13:00; Sa 08:00-13:00');
  assert.equal(marktPlan('Apr-Oct: Sa 07:00-13:00; Nov-Mar: Sa 08:00-13:00', juli), 'Sa 07:00-13:00');
  assert.equal(marktPlan('Apr-Oct Sa 07:00-13:00; Nov-Mar Sa 08:00-13:00', januar), 'Sa 08:00-13:00');
  assert.equal(marktPlan('Sa[1] 08:00-13:00', juli), ''); // „jeden ersten Samstag“ lieber nur als Text zeigen
  assert.equal(marktPlan('Tu 08:00-13:00, Fr 08:30-17:30+; PH off', juli), 'Tu 08:00-13:00; Fr 08:30-17:30');
  assert.equal(marktPlan('24/7', juli), ''); // Platz, kein Markttag
  assert.equal(marktPlan('', juli), '');
});

test('Feiertage: bewegliche und feste', () => {
  for (const [m, d] of [[4, 3], [4, 6], [5, 14], [5, 25], [10, 3], [12, 26]]) assert.ok(istFeiertag(new Date(2026, m - 1, d)), `${d}.${m}.`);
  assert.ok(istFeiertag(new Date(2027, 2, 26))); // Karfreitag 2027
  assert.equal(istFeiertag(new Date(2026, 3, 4)), false);
});

test('marktTermin: läuft, heute, nächster Tag, Feiertag übersprungen', () => {
  const plan = 'We,Sa 08:00-13:00';
  const mi = (h, m = 0) => new Date(2026, 11, 23, h, m); // Mittwoch
  assert.equal(terminText(marktTermin(plan, mi(10)), mi(10)), 'Jetzt Markt · bis 13 Uhr');
  assert.equal(terminText(marktTermin(plan, mi(6)), mi(6)), 'Heute 8–13 Uhr');
  // Samstag ist der 26.12.: der nächste echte Markttag ist Mittwoch, der 30.12.
  assert.equal(terminText(marktTermin(plan, mi(15)), mi(15)), 'Mi, 30.12., 8–13 Uhr');
  assert.equal(terminText(marktTermin('Th 14:00-18:30', mi(15)), mi(15)), 'Morgen 14–18:30 Uhr');
  assert.equal(marktTermin('nach Aushang', mi(10)), null);
  assert.equal(marktOffenUm(plan, mi(12, 30)), true);
  assert.equal(marktOffenUm(plan, mi(12, 50)), false); // nur noch 10 Minuten
  assert.equal(tageText('We 08:00-13:00; Sa 08:00-13:00; Th 14:00-18:30'), 'Mi + Sa 8–13 Uhr, Do 14–18:30 Uhr');
});

test('maerkteOrdnen und marktVoraus', () => {
  const now = new Date(2026, 11, 23, 10);
  const m = [
    { id: 'ohne', oeffnungszeiten: null, routeKm: 1, detourKm: 1 },
    { id: 'do', oeffnungszeiten: 'Th 08:00-13:00', routeKm: 2, detourKm: 1 },
    { id: 'jetzt', oeffnungszeiten: 'We 08:00-13:00', routeKm: 8, detourKm: 1, detourMin: 4 },
  ];
  assert.deepEqual(maerkteOrdnen(m, now).map((x) => x.id), ['jetzt', 'do', 'ohne']);
  assert.equal(marktVoraus(m, 0, { now }), null); // noch zu weit
  assert.equal(marktVoraus(m, 4, { now }).id, 'jetzt');
  assert.equal(marktVoraus(m, 4, { now, gezeigt: new Set(['jetzt']) }), null);
  assert.equal(marktVoraus(m, 4, { now: new Date(2026, 11, 23, 12, 45) }), null); // schließt gleich
});

test('artAus: Imkereien, Manufakturen und Märkte, ohne Ketten, Bedarf und Trödel', () => {
  assert.equal(artAus({ craft: 'beekeeper', name: 'Imkerei Summ' }), 'imkerei');
  assert.equal(artAus({ craft: 'beekeeper' }), null); // ohne Namen: vermutlich ein privater Bienenstand
  assert.equal(artAus({ shop: 'honey', name: 'Honighaus' }), 'imkerei');
  assert.equal(artAus({ shop: 'farm', name: 'Imkerei Blüte' }), 'imkerei');
  assert.equal(artAus({ shop: 'beekeeping', name: 'Imkerbedarf Müller' }), null);
  assert.equal(artAus({ craft: 'beekeeper', name: 'Imkerverein Bochum' }), null);
  assert.equal(artAus({ shop: 'deli', name: 'Schwerter Senfmühle' }), 'manufaktur');
  assert.equal(artAus({ craft: 'oil_mill', name: 'Mühle Meyer' }), 'manufaktur');
  assert.equal(artAus({ craft: 'beekeeper;distillery', name: 'Geiger' }), 'imkerei');
  assert.equal(artAus({ shop: 'bicycle', name: 'Honig Fahrräder' }), null);
  assert.equal(artAus({ shop: 'bakery', name: 'Konditorei Senf' }), null);
  assert.equal(artAus({ shop: 'deli', name: 'Zum Senf' }), 'manufaktur');
  assert.equal(artAus({ shop: 'jewelry', name: 'Schmuckmanufaktur' }), null);
  assert.equal(artAus({ highway: 'residential', name: 'An der Senfmühle' }), null);
  assert.equal(artAus({ shop: 'vacant', name: 'Senfmühle' }), null);
  assert.equal(artAus({ amenity: 'restaurant', name: 'Zur Ölmühle' }), null);
  assert.equal(artAus({ shop: 'supermarket', brand: 'Penny', name: 'Penny' }), null);
  assert.equal(artAus({ amenity: 'marketplace', name: 'Wochenmarkt' }), 'markt');
  assert.equal(artAus({ amenity: 'marketplace', name: 'Flohmarkt am Ring' }), null);
  assert.equal(artAus({ amenity: 'vending_machine', vending: 'cigarettes' }), null);
});

test('Produkte: Imkerei hat Honig, Senfmühle hat Senf', () => {
  assert.deepEqual(produkteAus({ craft: 'beekeeper', name: 'Summ' }, 'imkerei'), [{ id: 'honig', sicher: true }]);
  assert.deepEqual(produkteAus({ shop: 'farm', name: 'Imkerei Blüte' }, 'imkerei'), [{ id: 'honig', sicher: false }]);
  assert.deepEqual(produkteAus({ shop: 'deli', name: 'Schwerter Senfmühle' }, 'manufaktur').map((p) => p.id), ['senf']);
});

const coords = [[7.0, 51.5], [7.2, 51.5]];
const cum = [0, 15];
const orte = [
  ['node-1', 51.505, 7.05, { craft: 'beekeeper', name: 'Imkerei Summ', phone: '0234 123456', email: 'summ@example.de', nahe: 'Bochum' }],
  ['node-2', 51.501, 7.1, { amenity: 'marketplace', name: 'Wochenmarkt Mitte', opening_hours: 'We,Sa 08:00-13:00', 'addr:city': 'Bochum' }],
  ['way-3', 51.501, 7.12, { amenity: 'marketplace', name: 'Rathausplatz' }],
  ['node-4', 51.6, 7.1, { shop: 'farm', name: 'Zu weit weg' }],
];
const assets = { fetch: async (url) => {
  const p = new URL(url).pathname;
  if (p === '/orte/index.json') return Response.json({ kacheln: { '7_51.5': 4, '6.5_51.5': 0, '7_51': 0, '6.5_51': 0 } });
  if (p === '/orte/7_51.5.json') return Response.json(orte);
  return new Response('<html>', { status: 404 });
} };
const hof = { id: 'abc123', name: 'Hof Grün', ort: 'Witten', art: 'hofladen', lat: 51.44, lng: 7.33, bestaetigt: true, produkte: ['eier'], maerkte: [{ name: 'Wochenmarkt Mitte', ort: 'Bochum', osm: 'node-2', plan: 'Sa 08:00-13:00' }] };
const kv = { get: async (k) => (k === 'hoefe:index' ? [hof] : null) };

test('Kacheln decken ein Rechteck lückenlos ab', () => {
  assert.equal(kachel(51.48, 7.22), '7_51');
  assert.equal(kachel(51.5, 7), '7_51.5');
  assert.deepEqual(kachelnFuer([51.4, 6.9, 51.6, 7.1]).sort(), ['6.5_51', '6.5_51.5', '7_51', '7_51.5']);
});

test('/api/hoflaeden nutzt die eigenen Kartendaten, ohne Overpass', async () => {
  globalThis.fetch = async () => { throw new Error('darf nicht gefragt werden'); };
  const request = new Request('https://x/api/hoflaeden', { method: 'POST', body: JSON.stringify({ coords, distanceKm: 15 }) });
  const body = await (await onRequestPost({ request, env: { ASSETS: assets, ALARME: kv } })).json();
  assert.deepEqual(body.hoflaeden.map((h) => [h.name, h.art, h.telefon, h.email, h.nahe]), [['Imkerei Summ', 'imkerei', '0234 123456', 'summ@example.de', 'Bochum']]);
  assert.equal(body.unvollstaendig, false);
  // „Rathausplatz“ ohne Markttage und ohne Anbieter ist nur ein Platz.
  assert.deepEqual(body.maerkte.map((m) => m.name), ['Wochenmarkt Mitte']);
  assert.deepEqual(body.maerkte[0].haendler, [{ id: 'abc123', name: 'Hof Grün', ort: 'Witten', art: 'hofladen', bestaetigt: true, produkte: ['eier'], plan: 'Sa 08:00-13:00' }]);
});

test('/api/hof-umkreis und /api/genuss: gleiche Daten im Umkreis', async () => {
  globalThis.fetch = async () => new Response('', { status: 503 });
  const env = { ASSETS: assets, ALARME: kv };
  const u = await (await umkreis({ request: new Request('https://x/api/hof-umkreis?lat=51.55&lon=7.1&km=10'), env })).json();
  assert.deepEqual(u.hoflaeden.map((h) => h.name).sort(), ['Imkerei Summ', 'Zu weit weg']);
  assert.equal(u.maerkte.length, 1);
  const g = await (await genuss({ request: new Request('https://x/api/genuss?lat=51.55&lon=7.1&km=10'), env })).json();
  assert.equal(g.hoflaeden.length, 2);
  assert.deepEqual(g.fehlt, ['kultur', 'natur', 'erlebnis', 'kinder']);
});

test('ohne eigene Daten oder außerhalb: diese Rechtecke gehen an Overpass', async () => {
  const b = [[51.51, 7.01, 51.6, 7.2], [40, 2, 40.2, 2.3]];
  assert.deepEqual((await orteInBoxen(b, { env: { ASSETS: assets }, request: { url: 'https://x/' } })).offen, [b[1]]);
  assert.deepEqual((await orteInBoxen(b, {})).offen, b);
  assert.deepEqual((await orteInBoxen(b, { env: { ASSETS: { fetch: async () => new Response('<html>') } }, request: { url: 'https://x/' } })).offen, b);
});

test('parseMaerkte: Anbieter von sehr weit weg zählen nicht; parseHoflaeden lässt Märkte weg', () => {
  const els = orte.map(([id, lat, lon, tags]) => ({ type: id.split('-')[0], id: Number(id.split('-')[1]), lat, lon, tags }));
  assert.equal(parseMaerkte(els, coords, cum, { index: [{ ...hof, lat: 48 }] })[0].haendler.length, 0);
  assert.ok(parseHoflaeden(els, coords, cum).every((h) => h.art !== 'markt'));
});

const form = { name: 'Imkerei Test', art: 'imkerei', ort: 'Bochum', lat: 51.5, lng: 7, produkte: ['honig'], email: 'a@example.de', zustimmung: true };

test('Eintragen: Imkerei mit Wochenmarkt', async () => {
  const markt = { name: 'Wochenmarkt Mitte', ort: 'Bochum', plan: 'We 08:00-13:00', osm: 'node-2' };
  const { value } = parseHof({ ...form, maerkte: [markt, { name: '', ort: '', plan: '' }] });
  assert.equal(value.daten.art, 'imkerei');
  assert.deepEqual(value.daten.maerkte, [markt]);
  const o = oeffentlich((await neuerHof(value)).hof);
  assert.equal(marktZeile(o.maerkte[0]), 'Wochenmarkt Mitte, Bochum: Mi 8–13 Uhr');
  const html = hofSeiteHtml(o, { origin: 'https://x' });
  assert.match(html, /Imkerei in Bochum/);
  assert.match(html, /Auf dem Markt<\/dt><dd>Wochenmarkt Mitte, Bochum: Mi 8–13 Uhr/);
  assert.equal(parseHof({ ...form, art: 'markt' }).value.daten.art, 'hofladen');
});

test('pruefeMaerkte: Fehler werden erklärt', () => {
  assert.match(pruefeMaerkte([{ name: 'Markt A', plan: '' }]).error, /Markttag/);
  assert.match(pruefeMaerkte([{ name: '', plan: 'We 08:00-13:00' }]).error, /Namen/);
  assert.match(pruefeMaerkte([{ name: 'mehr auf www.example.de', plan: 'We 08:00-13:00' }]).error, /Links/);
  assert.match(pruefeMaerkte(Array.from({ length: 7 }, (_, i) => ({ name: `Markt ${i}`, plan: 'We 08:00-13:00' }))).error, /Höchstens/);
  assert.equal(pruefeMaerkte([{ name: 'Markt A', plan: 'We 08:00-13:00', osm: '<script>' }]).maerkte[0].osm, undefined);
});

test('Live-Popup eines Marktes: Termin, Anbieter und „Hinfahren“, Texte entschärft', () => {
  const m = { id: 'osm-node-2', art: 'markt', name: 'Markt <b>', ort: 'Bochum', oeffnungszeiten: 'We 08:00-13:00', haendler: [{ id: 'abc123', name: 'Hof Grün', art: 'hofladen', bestaetigt: false, produkte: ['eier'], plan: 'We 08:00-13:00' }], produkte: [], detourMin: 3, detourKm: 1.2 };
  const html = popupHtml(m, new Set(), new Date(2026, 11, 23, 10));
  assert.match(html, /Jetzt Markt · bis 13 Uhr/);
  assert.match(html, /Hof Grün.*noch nicht bestätigt/s);
  assert.match(html, /data-hof-stopp/);
  assert.doesNotMatch(html, /Markt <b>/);
});
