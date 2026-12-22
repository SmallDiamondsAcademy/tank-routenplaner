import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REGIONEN } from '../public/regionen.js';
import { GRUPPEN, NAH_KM, gruppeVon, regionalListe, hofAngebote, filterAngebote, filterRegional, hoefeZu } from '../public/spezial-core.js';
import { onRequestGet } from '../functions/api/spezialitaeten.js';

const DEZ = new Date('2026-12-22T10:00:00Z');
const MAI = new Date('2027-05-10T10:00:00Z');
const BOCHUM = { lat: 51.48, lng: 7.22 };

test('Gruppen: Spezialitäten landen richtig, ähnliche Wörter nicht', () => {
  const soll = {
    'Westfälischer Knochenschinken': 'schinken', 'Thüringer Rostbratwurst und Leberwurst vom Hofmetzger': 'schinken',
    'Allgäuer Bergkäse und Emmentaler aus Hofkäsereien': 'kaese', 'Milch und Käse vom Hof': 'kaese', Heumilch: 'kaese',
    'Aischgründer Spiegelkarpfen': 'fisch', Räucheraal: 'fisch', 'Wild aus der Region': 'fleisch', Rhönschaf: 'fleisch',
    'Fleisch vom Schwäbisch-Hällischen Landschwein': 'fleisch', Weinbergpfirsich: 'obst', 'Kirschwasser vom Hofbrenner': 'trinken',
    'Apfelsaft und Obstbrand': 'trinken', 'Wein vom Winzer': 'trinken', 'Limburger Apfelkraut (Stroop)': 'honig',
    'Leinöl aus der Ölmühle': 'brot', Hopfenspargel: 'gemuese', Alblinsen: 'gemuese', 'Brennholz': 'sonst',
    'Flammkuchen': 'brot', 'Weihnachtsgänse': 'fleisch', 'Glückstädter Matjes': 'fisch', 'Bamberger Hörnla': 'gemuese',
  };
  for (const [text, g] of Object.entries(soll)) assert.equal(gruppeVon(text), g, text);
  const ids = new Set(GRUPPEN.map((g) => g.id));
  for (const r of REGIONEN) for (const d of r.dinge) assert.ok(ids.has(gruppeVon(d.text)), d.text);
});

test('Muster ohne Lookbehind (alte iPhones)', () => {
  assert.ok(!/\(\?<[!=]/.test(readFileSync(new URL('../public/spezial-core.js', import.meta.url), 'utf8')));
});

test('regionalListe: nur was es jetzt gibt, nach Ort und Entfernung', () => {
  const dez = regionalListe(REGIONEN, { now: DEZ });
  assert.ok(!dez.some((x) => /spargel/i.test(x.text)));
  assert.ok(regionalListe(REGIONEN, { now: MAI }).some((x) => /spargel/i.test(x.text) && x.saison));
  const ml = regionalListe(REGIONEN, { ort: { region: 'muensterland' }, now: DEZ });
  assert.ok(ml.length && ml.every((x) => x.region.id === 'muensterland'));
  assert.equal(ml[0].text, 'Grünkohl'); // Saison zuerst
  const still = REGIONEN.find((r) => r.still && regionalListe(REGIONEN, { ort: { region: r.id }, now: DEZ }).length);
  assert.ok(still && !dez.some((x) => x.region.id === still.id), 'stille Gegenden nur auf Auswahl');
  const nah = regionalListe(REGIONEN, { ort: BOCHUM, now: DEZ });
  assert.ok(nah.length && nah.every((x, i) => x.km <= NAH_KM && (!i || nah[i - 1].km <= x.km)));
  assert.ok(filterRegional(dez, { gruppe: 'schinken' }).every((x) => /schinken|wurst|saumagen|grütze/i.test(x.text)));
  assert.ok(filterRegional(dez, { saison: true }).every((x) => x.saison));
});

const hof = (x) => ({ id: 'hof-abc123', name: 'Sonnenhof', lat: 51.96, lng: 7.55, produkte: [], ...x });

test('hofAngebote: Besonderes statt Alltag, Regionales zählt nur in seiner Gegend', () => {
  const sortiment = [{ produkt: 'Eier', kategorie: 'eier', preis: 3 }, { produkt: 'Ziegenkäse', kategorie: 'kaese', preis: 4.5 }, { produkt: 'Kartoffeln', kategorie: 'kartoffeln', preis: 2 }];
  const muenster = hofAngebote([hof({ sortiment, mehr: 'Brennholz, Knochenschinken' })], REGIONEN, { now: DEZ });
  assert.deepEqual(muenster[0].angebote.map((a) => a.titel), ['Ziegenkäse', 'Knochenschinken']);
  const heide = hofAngebote([hof({ sortiment, lat: 53.1, lng: 10.0 })], REGIONEN, { now: DEZ });
  assert.deepEqual(heide[0].angebote.map((a) => a.titel), ['Ziegenkäse', 'Kartoffeln']);
  assert.equal(hofAngebote([hof({ sortiment: sortiment.slice(0, 1) })], REGIONEN, { now: DEZ }).length, 0);
  assert.equal(hofAngebote([hof({ sortiment })], REGIONEN, { now: DEZ, ort: { lat: 48.1, lng: 11.5 } }).length, 0);
  assert.equal(hofAngebote([hof({ sortiment })], REGIONEN, { now: DEZ, ort: { region: 'muensterland' } }).length, 1);
});

test('hofAngebote: Saison-Specials zuerst, abgelaufene nicht', () => {
  const special = (bis) => [{ id: 'aaaa', titel: 'Weihnachtsgänse', text: '', preis: 14.9, einheit: 'kg', von: '2026-12-01', bis }];
  const liste = hofAngebote([
    hof({ id: 'hof-a', name: 'A', sortiment: [{ produkt: 'Bergkäse' }] }),
    hof({ id: 'hof-b', name: 'B', specials: special('2026-12-24') }),
    hof({ id: 'hof-c', name: 'C', specials: special('2026-12-20') }),
  ], REGIONEN, { now: DEZ });
  assert.deepEqual(liste.map((x) => x.hof.name), ['B', 'A']);
  assert.deepEqual(filterAngebote(liste, { saison: true }).map((x) => x.hof.name), ['B']);
  assert.deepEqual(filterAngebote(liste, { gruppe: 'kaese' }).map((x) => x.hof.name), ['A']);
});

test('hoefeZu: wörtlich genannt vor passender Warengruppe, Vermutetes zählt nicht', () => {
  const t = hoefeZu('Westfälischer Knochenschinken', [
    hof({ name: 'Fleisch laut Karte', produkte: [{ id: 'fleisch', sicher: true }] }),
    hof({ name: 'Nur vermutet', produkte: [{ id: 'fleisch', sicher: false }] }),
    hof({ name: 'Eierhof', produkte: [{ id: 'eier', sicher: true }] }),
    hof({ name: 'Schinkenhof' }),
  ]);
  assert.deepEqual(t.map((x) => [x.hof.name, x.genannt]), [['Schinkenhof', true], ['Fleisch laut Karte', false]]);
  assert.equal(hoefeZu('Wein vom Winzer', [hof({ name: 'Schweinehof' })]).length, 0);
  assert.equal(hoefeZu('Alblamm', [hof({ beschreibung: 'Flammkuchen in schöner Landschaft' })]).length, 0);
});

test('/api/spezialitaeten: nur Höfe mit Angebot, ohne Entfernung und private Angaben', async () => {
  const index = [
    { id: 'abc123', name: 'Sonnenhof', ort: 'Münster', lat: 51.96, lng: 7.55, produkte: ['kaese'], mehr: 'Ziegenkäse', specials: [], feste: [] },
    { id: 'def456', name: 'Leerhof', ort: 'Bochum', lat: 51.48, lng: 7.22, produkte: ['eier'], mehr: '', sortiment: [], specials: [] },
  ];
  const res = await onRequestGet({ env: { ALARME: { get: async () => index } } });
  const { hoefe } = await res.json();
  assert.deepEqual(hoefe.map((h) => h.id), ['hof-abc123']);
  assert.ok(!('detourKm' in hoefe[0]) && !('routeKm' in hoefe[0]));
  assert.deepEqual((await (await onRequestGet({ env: {} })).json()).hoefe, []);
});

test('Reiter ist eingebaut und offline dabei', () => {
  const lies = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
  assert.match(lies('index.html'), /data-tab="regional"/);
  assert.match(lies('index.html'), /id="tab-regional"[^>]*hidden/);
  for (const f of ['/spezial.js', '/spezial-core.js', '/spezial.css']) assert.ok(lies('sw.js').includes(`'${f}'`), f);
});
