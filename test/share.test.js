import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildShareUrl, parseShareParams, shareText } from '../public/share.js';

test('Link enthält Orte, Reichweite und Kraftstoff, aber keine Koordinaten', () => {
  const url = buildShareUrl('https://tank-routenplaner.pages.dev', { start: 'Bochum', end: 'Venlo, Limburg', rangeKm: '180', fuel: 'diesel' });
  assert.equal(url, 'https://tank-routenplaner.pages.dev/?von=Bochum&nach=Venlo%2C+Limburg&reichweite=180&sprit=diesel');
  assert.deepEqual(parseShareParams(new URL(url).search), { start: 'Bochum', end: 'Venlo, Limburg', rangeKm: 180, fuel: 'diesel' });
});

test('ohne Start und ohne Reichweite bleibt nur das Ziel', () => {
  const url = buildShareUrl('https://x.dev', { start: '', end: 'Venlo', rangeKm: '', fuel: 'kerosin' });
  assert.equal(url, 'https://x.dev/?nach=Venlo');
  assert.deepEqual(parseShareParams('?nach=Venlo'), { start: '', end: 'Venlo', rangeKm: null, fuel: null });
});

test('ungültige Werte werden verworfen', () => {
  assert.equal(parseShareParams('?von=Bochum'), null);
  const t = parseShareParams(`?nach=${'a'.repeat(500)}&reichweite=-5&sprit=<script>`);
  assert.equal(t.end.length, 120);
  assert.equal(t.rangeKm, null);
  assert.equal(t.fuel, null);
});

test('Teilen-Text nennt Strecke und Tankplan', () => {
  const station = { brand: 'Tango', place: 'Venlo', routeKm: 70, price: 1.599, estimated: true };
  const text = shareText({
    startLabel: 'Bochum', endLabel: 'Venlo', distanceKm: 75, fuelName: 'Diesel',
    prices: { plan: { type: 'single', stops: [{ station, liters: 50 }] }, verdict: { winner: 'NL', diff: 4.5 } },
  });
  assert.match(text, /Bochum → Venlo, 75 km \(Diesel\)/);
  assert.match(text, /bei km 70 bei Tango \(Venlo\) volltanken, ca\. 1,599 €\/l/);
  assert.match(text, /Niederlanden spart etwa 4,50\s€/u);
});
