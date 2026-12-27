import test from 'node:test';
import assert from 'node:assert/strict';
import { holePreise, holeUmgebung, klarerPreis, zuordnen } from '../lib/ladepreise.js';
import { onRequestPost } from '../functions/api/ladepreise.js';
import { clearMemoryCache } from '../lib/cache.js';
import { infoHtml, nichtsFrei, statusText } from '../public/ladepreise.js';

const JETZT = Date.parse('2026-12-27T06:00:00Z');
const tarif = (elements, mehr = {}) => ({ source: 'datex2_enbw', original_id: 'a', currency: 'EUR', last_updated: '2026-12-26T23:59:01Z', tax_included: 'NO', elements, ...mehr });
const teil = (type, price, restrictions, mehr = {}) => ({ price_components: [{ type, price, taxes: [{ name: 'VAT', percentage: '19' }], ...mehr }], ...(restrictions && { restrictions }) });
const klar = (...a) => klarerPreis(tarif(...a), JETZT);

test('Netto wird brutto, Standgebühr je Minute (echter EnBW-Tarif)', () => {
  assert.deepEqual(klar([teil('ENERGY', 0.64705882), teil('TIME', 12.10084034, { min_duration: 1800 })]),
    { ct: 77, start: 0, gebuehr: { abMin: 30, ct: 24 }, am: '2026-12-26' });
  assert.equal(klar([teil('ENERGY', 0.6639, null, { taxes: [{ name: 'VAT', percentage: 0.19 }] })]).ct, 79);
});

test('Brutto bleibt brutto, Startgebühr und Nullen', () => {
  assert.equal(klar([teil('ENERGY', 0.85, null, { tax_included: true })], { tax_included: 'YES' }).ct, 85);
  assert.equal(klar([teil('ENERGY', 0.411), teil('FLAT', 0.832), teil('TIME', 0)]).start, 99);
});

test('Unklares ergibt keinen Preis', () => {
  assert.equal(klar([teil('ENERGY', 0.55)], { tax_included: undefined }), null, 'Steuer unbekannt');
  assert.equal(klar([teil('ENERGY', 0.55), teil('ENERGY', 0.47)]), null, 'mehrere Preise ohne Erklärung');
  assert.equal(klar([teil('ENERGY', 0)]), null, '0 Euro');
  assert.equal(klar([teil('ENERGY', 0.5, { start_time: '08:00' })]), null, 'nur zu Uhrzeiten');
  assert.equal(klar([teil('ENERGY', 0.5), teil(undefined, 2)]), null, 'unbekannte Art');
  assert.equal(klar([teil('ENERGY', 0.5)], { last_updated: '2024-01-01T00:00:00Z' }), null, 'uralt');
  assert.equal(klar([teil('ENERGY', 0.5)], { currency: 'CHF' }), null);
});

const ort = (lat, lon, name, status, { w = 150000, t = ['a'], source = 'datex2_enbw', seit = '2026-12-27T05:00:00Z' } = {}) => ({
  source, coordinates: { latitude: lat, longitude: lon }, operator: { name },
  charging_pool: [{ evses: status.map((st, i) => ({ evse_id: `DE*${name}*${lat}*${i}`, status: st, status_last_updated: seit, connectors: [{ max_electric_power: w, tariff_ids: t }] })) }],
});
const umgebung = (...items) => holeUmgebung(49, 8, async () => Response.json({ items }), JETZT);
const saeule = { id: 's', lat: 49.01436, lng: 8.39681, kw: 150, brand: 'EnBW mobility+ AG und Co.KG' };
const preise = { a: { ct: 77, start: 0, gebuehr: null, am: '2026-12-26' }, b: { ct: 60, start: 0, gebuehr: null, am: '2026-12-26' } };

test('Säule wird über Lage und Namen gefunden', async () => {
  const u = await umgebung(ort(49.014362, 8.396806, 'ENBW', ['AVAILABLE', 'CHARGING']), ort(49.0144, 8.3969, 'Andere Firma', ['AVAILABLE'], { t: ['b'] }));
  const i = zuordnen(saeule, u, preise);
  assert.deepEqual(i.status, { frei: 1, belegt: 1, gestoert: 0, gesamt: 2 });
  assert.equal(i.preis.ct, 77);
});

test('Fremder Name nur, wenn eindeutig; AC und gesperrte Quellen zählen nicht', async () => {
  const s = { ...saeule, brand: 'Muster Verwaltung' };
  const einer = await umgebung(ort(49.0144, 8.3969, 'Marke X', ['AVAILABLE']), ort(49.0144, 8.3969, 'Langsam', ['AVAILABLE'], { w: 22000 }), ort(49.0144, 8.3969, 'Ohne Lizenz', ['AVAILABLE'], { source: 'eaaze_pbw' }));
  assert.equal(zuordnen(s, einer, preise).name, 'Marke X');
  const zwei = await umgebung(ort(49.0144, 8.3969, 'Marke X', ['AVAILABLE']), ort(49.0144, 8.3969, 'Marke Y', ['AVAILABLE']));
  assert.equal(zuordnen(s, zwei, preise), null);
  assert.equal(zuordnen({ ...s, kw: 300 }, einer, preise), null, 'Leistung passt nicht');
  const aral = await umgebung(ort(49.0144, 8.3969, 'Aral pulse', ['AVAILABLE']), ort(49.0144, 8.3969, 'Marke Y', ['AVAILABLE']));
  assert.equal(zuordnen({ ...s, brand: 'BP Europa SE' }, aral, preise).name, 'Aral pulse');
});

test('Gegenüberliegende Rastanlage, verschiedene Preise, veralteter Status', async () => {
  const u = await umgebung(ort(49.01436, 8.39681, 'ENBW', ['CHARGING']), ort(49.01436, 8.39815, 'ENBW', ['AVAILABLE']));
  assert.equal(zuordnen(saeule, u, preise).status.gesamt, 1);
  const misch = await umgebung(ort(49.01436, 8.39681, 'ENBW', ['AVAILABLE']), ort(49.0144, 8.39681, 'ENBW', ['AVAILABLE'], { t: ['b'] }));
  assert.equal(zuordnen(saeule, misch, preise).preis, null);
  const alt = await umgebung(ort(49.01436, 8.39681, 'ENBW', ['CHARGING'], { seit: '2026-12-01T00:00:00Z' }));
  assert.equal(zuordnen(saeule, alt, preise).status, null);
});

test('API: liefert Zuordnung, prüft Eingaben, übersteht Ausfall der Preisliste', async (t) => {
  clearMemoryCache();
  const frisch = new Date().toISOString();
  let preisAus = false;
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (String(url).includes('/tariffs')) {
      if (preisAus) return new Response('', { status: 503 });
      return Response.json({ items: [tarif([teil('ENERGY', 0.64705882)], { last_updated: frisch })] });
    }
    return Response.json({ items: [ort(49.014362, 8.396806, 'ENBW', ['AVAILABLE'], { seit: frisch })] });
  });
  const frage = (body) => onRequestPost({ request: new Request('https://x/api', { method: 'POST', body: JSON.stringify(body) }) });
  const r = await (await frage({ saeulen: [saeule] })).json();
  assert.equal(r.saeulen.s.preis.ct, 77);
  assert.equal(r.saeulen.s.status.frei, 1);
  assert.equal((await frage({ saeulen: [{ ...saeule, lat: 52, lng: 4.5 }] })).status, 400, 'nur Deutschland');
  clearMemoryCache();
  preisAus = true;
  const r2 = await (await frage({ saeulen: [saeule] })).json();
  assert.equal(r2.preiseFehlen, true);
  assert.equal(r2.saeulen.s.preis, null);
  assert.equal(r2.saeulen.s.status.frei, 1);
});

test('Preisliste über mehrere Seiten', async () => {
  const urls = [];
  const p = await holePreise(async (u) => {
    urls.push(u);
    const zweite = u.includes('offset=1000');
    return Response.json({ items: [tarif([teil('ENERGY', 0.5)], { original_id: zweite ? 'y' : 'x', last_updated: new Date().toISOString() })], ...(!zweite && { next_offset: 1000 }) });
  });
  assert.deepEqual(Object.keys(p), ['x', 'y']);
  assert.equal(urls.length, 2);
});

test('Anzeige: Preis mit Datum, Summe und „ohne Vertrag“; Unbekanntes ehrlich', () => {
  const stand = new Date().toISOString();
  const info = { name: 'ENBW', stand, status: { frei: 0, belegt: 2, gestoert: 0, gesamt: 2 }, preis: { ct: 77, start: 0, gebuehr: { abMin: 30, ct: 24 }, am: '2026-12-26' } };
  const html = infoHtml({ info, kwh: 40, brand: 'EnBW' }, String);
  for (const teilText of ['0,77 € je kWh', 'ohne Vertrag', 'etwa 31 €', '26.12.2026', 'alle 2 belegt', 'Ab 30 Minuten']) assert.ok(html.includes(teilText), teilText);
  assert.equal(nichtsFrei(info), true);
  assert.match(infoHtml({ info: null, kwh: 40 }, String), /Preis nicht bekannt/);
  assert.equal(statusText(info, Date.now() + 3600000), null, 'alter Status verschwindet');
});
