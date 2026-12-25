import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_URL, ERSATZ_URL, waehleAdresse, whatsappLink, mailLink, nachricht } from '../public/empfehlen-core.js';
import { qrSvg } from '../lib/hof-seite.js';

const lies = (pfad) => readFileSync(new URL(`../public${pfad}`, import.meta.url), 'utf8');

test('Eigene Adresse wird geteilt, sobald sie lädt, sonst die Ersatz-Adresse', async () => {
  const ersatz = 'https://tank-routenplaner.pages.dev';
  assert.equal(await waehleAdresse(ersatz, async () => true), APP_URL);
  assert.equal(await waehleAdresse(ersatz, async () => false), ERSATZ_URL);
  assert.equal(await waehleAdresse(ersatz, async () => { throw new Error('offline'); }), ERSATZ_URL);
  assert.equal(await waehleAdresse('https://goldroute.smalldiamonds.de', async () => assert.fail('keine Prüfung nötig')), APP_URL);
});

test('QR-Dateien gehören zu den Adressen', () => {
  for (const a of [APP_URL, ERSATZ_URL]) assert.equal(lies(a.qr).trim(), qrSvg(a.url));
});

test('WhatsApp- und Mail-Link enthalten Text und Adresse ohne Kennung', () => {
  const wa = new URL(whatsappLink(APP_URL.url));
  assert.equal(wa.searchParams.get('text'), nachricht(APP_URL.url));
  assert.ok(decodeURIComponent(mailLink(APP_URL.url)).endsWith(APP_URL.url));
  assert.equal(new URL(APP_URL.url).search, '');
});

test('Skripte und QR-Codes sind offline verfügbar', () => {
  const sw = lies('/sw.js');
  for (const f of ['/empfehlen.js', '/empfehlen-core.js', APP_URL.qr, ERSATZ_URL.qr]) assert.ok(sw.includes(`'${f}'`), f);
});

test('Teilen-Fenster führt auch zu „Zeit verschenken“', () => {
  const html = lies('/index.html');
  const fenster = html.slice(html.indexOf('<dialog id="empfehlen"'), html.indexOf('</dialog>'));
  assert.ok(fenster.includes('id="empfehlen-verschenken"'));
  // Dieselbe Adresse, auf die genuss.js hört
  assert.ok(lies('/empfehlen.js').includes("'#verschenken-los'") && lies('/genuss.js').includes("'#verschenken-los'"));
});
