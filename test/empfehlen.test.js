import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_URL, whatsappLink, mailLink, nachricht } from '../public/empfehlen-core.js';
import { qrSvg } from '../lib/hof-seite.js';

const lies = (pfad) => readFileSync(new URL(`../public${pfad}`, import.meta.url), 'utf8');

test('QR-Datei gehört zur Adresse', () => {
  assert.equal(lies(APP_URL.qr).trim(), qrSvg(APP_URL.url));
});

test('WhatsApp- und Mail-Link enthalten Text und Adresse ohne Kennung', () => {
  const wa = new URL(whatsappLink(APP_URL.url));
  assert.equal(wa.searchParams.get('text'), nachricht(APP_URL.url));
  assert.ok(decodeURIComponent(mailLink(APP_URL.url)).endsWith(APP_URL.url));
  assert.equal(new URL(APP_URL.url).search, '');
});

test('Skripte und QR-Codes sind offline verfügbar', () => {
  const sw = lies('/sw.js');
  for (const f of ['/empfehlen.js', '/empfehlen-core.js', APP_URL.qr]) assert.ok(sw.includes(`'${f}'`), f);
});

test('Teilen-Fenster führt auch zu „Zeit verschenken“', () => {
  const html = lies('/index.html');
  const fenster = html.slice(html.indexOf('<dialog id="empfehlen"'), html.indexOf('</dialog>'));
  assert.ok(fenster.includes('id="empfehlen-verschenken"'));
  // Dieselbe Adresse, auf die genuss.js hört
  assert.ok(lies('/empfehlen.js').includes("'#verschenken-los'") && lies('/genuss.js').includes("'#verschenken-los'"));
});
