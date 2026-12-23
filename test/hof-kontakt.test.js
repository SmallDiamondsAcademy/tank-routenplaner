import test from 'node:test';
import assert from 'node:assert/strict';
import { telefonAus, emailAus, telHref, kontaktHtml, profilUrl } from '../public/hof-kontakt.js';
import { parseHoflaeden } from '../lib/hoflaeden.js';
import { parseHof, alsElement } from '../lib/hoefe.js';
import { hofSeiteHtml } from '../lib/hof-seite.js';
import { oeffnungDeutsch, zeitenText, statusZeile, offenJetzt } from '../public/hof-core.js';

const parse = (...els) => parseHoflaeden(els, [[7, 51.5]], [0]);
const el = (id, tags) => ({ type: 'node', id, lat: 51.5, lon: 7, tags });

test('Telefon und E-Mail: erste brauchbare Angabe, Unsinn fällt weg', () => {
  assert.equal(telefonAus('n/a; +49 234 123456; +49 171 999999'), '+49 234 123456');
  assert.equal(telefonAus('auf Anfrage'), null);
  assert.equal(telefonAus(undefined), null);
  assert.equal(emailAus('mailto:Info@Hof.de; b@hof.de'), 'info@hof.de');
  assert.equal(emailAus('a@b.de?bcc=x@y.de'), null);
  assert.equal(telHref('+49 (0)234 / 12-34'), 'tel:+492341234');
  assert.equal(telHref('0234 1234'), 'tel:02341234');
});

test('OSM-Hof: Kontakt aus beiden Tag-Varianten', () => {
  const [a, b] = parse(
    el(1, { shop: 'farm', phone: '+49 234 111111;+49 234 222222', email: 'a@hof.de', opening_hours: 'Mo-Fr 09:00-18:00' }),
    el(2, { shop: 'farm', 'contact:mobile': '0171 1234567', 'contact:email': 'b@hof.de' }),
  );
  assert.deepEqual([a.telefon, a.email, a.rundAngenommen], ['+49 234 111111', 'a@hof.de', false]);
  assert.deepEqual([b.telefon, b.email], ['0171 1234567', 'b@hof.de']);
  assert.equal(zeitenText(b), '', 'Hofladen ohne Zeiten bekommt keine Annahme');
});

test('Automat: 24/7 nur angenommen, wenn nichts eingetragen ist', () => {
  const [ohne, rund, zeiten] = parse(
    el(1, { amenity: 'vending_machine', vending: 'milk' }),
    el(2, { amenity: 'vending_machine', vending: 'milk', opening_hours: '24/7' }),
    el(3, { amenity: 'vending_machine', vending: 'milk', opening_hours: 'Mo-Su 06:00-22:00' }),
  );
  assert.match(zeitenText(ohne), /^24\/7 .*nicht bestätigt/);
  assert.equal(offenJetzt(ohne.oeffnungszeiten), null, 'Annahme zählt nicht als „jetzt offen“');
  assert.equal(zeitenText(rund), '24/7, rund um die Uhr');
  assert.match(statusZeile(rund), /Jetzt offen/);
  assert.equal(zeitenText(zeiten), 'Mo–So 06:00–22:00');
});

test('Eingetragener Hof: öffentliche E-Mail freiwillig, Rückfragen-Adresse bleibt geheim', () => {
  const form = { name: 'Hof Test', art: 'automat', ort: 'Bochum', lat: 51.5, lng: 7, produkte: ['eier'], telefon: '0234 12345', email: 'geheim@example.de', zustimmung: true };
  assert.ok(parseHof({ ...form, kontaktmail: 'quatsch' }).error);
  assert.equal('kontaktmail' in parseHof(form).value.daten, false);
  const { daten } = parseHof({ ...form, kontaktmail: 'Info@hof.de' }).value;
  const [h] = parse(alsElement({ id: 'abc123', ...daten }));
  assert.equal(h.email, 'info@hof.de');
  assert.equal(h.rundAngenommen, true);
  const html = hofSeiteHtml({ id: 'abc123', ...daten }, { origin: 'https://x' });
  assert.match(html, /mailto:info@hof\.de/);
  assert.match(html, /24\/7/);
  assert.ok(!(html + JSON.stringify(h)).includes('geheim@'));
});

test('Kontaktzeile: Links zum Anrufen und Schreiben, Text maskiert', () => {
  const [h] = parse(el(1, { shop: 'farm', name: 'Hof', phone: '0234 12345', email: 'a@hof.de', website: 'www.hof.de/laden' }));
  const html = kontaktHtml(h);
  for (const s of ['href="tel:023412345"', 'href="mailto:a@hof.de"', '> hof.de</a>']) assert.ok(html.includes(s), s);
  assert.equal(kontaktHtml({}), '');
  assert.ok(!kontaktHtml({ telefon: '1"><b>' }).includes('<b>'));
});

test('Öffnungszeiten aus OSM auf Deutsch: Monate, Bemerkungen, offen', () => {
  assert.equal(oeffnungDeutsch('Mar-Oct: Mo-Su 07:00-18:00; PH off'), 'Mär–Okt: Mo–So 07:00–18:00 · Feiertag zu');
  assert.equal(oeffnungDeutsch('"nach Vereinbarung"'), 'nach Vereinbarung');
  assert.equal(oeffnungDeutsch('Jul-Apr open "Selbstbedienung"'), 'Jul–Apr offen Selbstbedienung');
});

test('Facebook und Instagram: Name, @Name und kopierte Links werden zur sauberen Adresse', () => {
  const fb = (s) => profilUrl('facebook', s);
  const ig = (s) => profilUrl('instagram', s);
  assert.equal(fb(''), '');
  for (const s of ['hof.mueller', '@hof.mueller', 'facebook.com/hof.mueller', 'https://m.facebook.com/hof.mueller/?ref=share', 'https://de-de.facebook.com/hof.mueller/posts/123', 'fb.com/hof.mueller']) {
    assert.equal(fb(s), 'https://www.facebook.com/hof.mueller', s);
  }
  assert.equal(fb('https://www.facebook.com/profile.php?id=61550000000000&sk=about'), 'https://www.facebook.com/profile.php?id=61550000000000');
  assert.equal(fb('https://www.facebook.com/share/1AbCdEfGh/?mibextid=x'), 'https://www.facebook.com/share/1AbCdEfGh/');
  assert.equal(fb('https://www.facebook.com/p/Hof-M%C3%BCller-61550000000000/'), 'https://www.facebook.com/p/Hof-M%C3%BCller-61550000000000/');
  for (const s of ['@hof_mueller', 'hof_mueller', 'instagram.com/hof_mueller', 'https://www.instagram.com/hof_mueller?igsh=abc%3D']) assert.equal(ig(s), 'https://www.instagram.com/hof_mueller', s);
  for (const s of ['https://boese.de/hof', 'https://facebook.com.boese.de/hof', 'https://facebook.com@boese.de/x', 'https://www.facebook.com/l.php?u=https://boese.de', 'https://facebook.com/', 'javascript:alert(1)', 'Hof Müller', 'www.hof.de', 'hof.de', '"><b>', 'https://facebook.com/%']) assert.equal(fb(s), null, s);
  for (const s of ['https://www.instagram.com/p/Abc123/', 'https://facebook.com/hof', 'hof.de', 'https://www.instagram.com/']) assert.equal(ig(s), null, s);
});

test('Eingetragener Hof: Facebook und Instagram erscheinen in Liste und Hof-Seite', () => {
  const form = { name: 'Imkerei Test', art: 'imkerei', ort: 'Bochum', lat: 51.5, lng: 7, produkte: ['honig'], email: 'geheim@example.de', zustimmung: true };
  assert.equal('facebook' in parseHof(form).value.daten, false);
  assert.match(parseHof({ ...form, facebook: 'https://boese.de/x' }).error, /Facebook/);
  assert.match(parseHof({ ...form, instagram: 'https://boese.de/x' }).error, /Instagram/);
  assert.ok(parseHof({ ...form, instagram: '@hurensohn' }).error, 'Wortfilter gilt auch hier');
  assert.match(parseHof({ ...form, beschreibung: 'www.instagram.com/x' }).error, /Felder/);
  const { daten } = parseHof({ ...form, website: 'imkerei.de', facebook: 'imkerei.test', instagram: '@imkerei_test' }).value;
  const [h] = parse(alsElement({ id: 'abc123', ...daten }));
  const seite = hofSeiteHtml({ id: 'abc123', ...daten }, { origin: 'https://x' });
  for (const html of [kontaktHtml(h), seite]) {
    assert.ok(html.includes('href="https://www.facebook.com/imkerei.test"'));
    assert.ok(html.includes('href="https://www.instagram.com/imkerei_test"'));
  }
  assert.ok(seite.includes('"sameAs":["https://imkerei.de/","https://www.facebook.com/imkerei.test","https://www.instagram.com/imkerei_test"]'));
});
