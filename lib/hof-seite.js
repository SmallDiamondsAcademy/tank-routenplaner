// Baut die öffentlichen Seiten eines Hofs: Hof-Seite, Aushang mit QR-Code zum Ausdrucken, Einbau-Ansicht für
// die eigene Webseite und den QR-Code als SVG. Alles wird auf dem Server fertig gebaut (schnell, auch für
// Suchmaschinen lesbar). Keine Cookies, kein Zähler, keine fremden Skripte; nur die Karte auf der Hof-Seite
// lädt Kartenbilder von OpenStreetMap, wie in der App.
import qrcode from './vendor/qrcode.mjs';
import { PRODUKTE } from '../public/hof-produkte.js';
import { aktuelleSpecials, zeitraumText, preisText } from '../public/hof-specials.js';
import { kommendeFeste, wannText } from '../public/hof-feste.js';
import { hofPfad, routeLink } from '../public/hof-seite-core.js';
import { oeffnungDeutsch, RUND_ANGENOMMEN } from '../public/hof-core.js';
import { ausnahmeZeile, nichtVorbei } from '../public/ausnahmen.js';
import { zahlungText, zahlungVomHof } from '../public/zahlung.js';
import { artName, hatAlkohol, ALKOHOL_TEXT, hatHolz, HOLZ_TEXT } from '../public/hof-arten.js';
import { marktZeile } from '../public/hof-maerkte.js';
import { telHref, profilName } from '../public/hof-kontakt.js';
import { hauptadresse } from './adresse.js';

const BY_ID = new Map(PRODUKTE.map((p) => [p.id, p]));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const adresse = (h) => [h.strasse, [h.plz, h.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ');

// ---------- QR-Code ----------

// QR-Code als SVG (Fehlerkorrektur M: hält Kratzer und Knicke auf einem Aushang aus).
export function qrSvg(text, { rand = 4, farbe = '#0e1412', hintergrund = '#ffffff' } = {}) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const groesse = n + rand * 2;
  let pfad = '';
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (qr.isDark(r, c)) pfad += `M${c + rand} ${r + rand}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${groesse} ${groesse}" shape-rendering="crispEdges" role="img" aria-label="QR-Code: ${esc(text)}">`
    + `<rect width="${groesse}" height="${groesse}" fill="${hintergrund}"/><path fill="${farbe}" d="${pfad}"/></svg>`;
}

// ---------- Bausteine ----------

function kopf({ titel, beschreibung, kanonisch, extra = '', robots = '' }) {
  return `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <script src="/groesse.js"></script>
  <title>${esc(titel)}</title>
  <meta name="description" content="${esc(beschreibung)}">
  ${robots ? `<meta name="robots" content="${robots}">` : ''}
  ${kanonisch ? `<link rel="canonical" href="${esc(kanonisch)}">` : ''}
  <meta name="theme-color" content="#0f3d2e">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/hof-seite.css">
  ${extra}
</head>`;
}

function specialsHtml(h, now) {
  const liste = aktuelleSpecials(h, now);
  if (!liste.length) return '';
  return `<section class="hs-specials" aria-label="Saison-Specials">
    ${liste.map((s) => `<article class="hs-special${s.laeuft ? '' : ' hs-bald'}">
      <p class="hs-special-zeit">🎁 ${esc(s.laeuft ? 'Jetzt' : 'Bald')} · ${esc(zeitraumText(s, now))}</p>
      <h3>${esc(s.titel)}</h3>
      ${s.text ? `<p>${esc(s.text)}</p>` : ''}
      ${preisText(s) ? `<p class="hs-preis">${esc(preisText(s))}</p>` : ''}
    </article>`).join('')}
  </section>`;
}

// Hoffeste und Termine: alle kommenden (auf der eigenen Seite auch weit im Voraus).
function festeHtml(h, now) {
  const liste = kommendeFeste(h, now, { tage: 366 });
  if (!liste.length) return '';
  return `<section class="hs-specials hs-feste" aria-label="Hoffeste und Termine">
    ${liste.map((f) => `<article class="hs-special${f.laeuft ? '' : ' hs-bald'}">
      <p class="hs-special-zeit">🎪 ${esc(wannText(f, now).replace(/^am /, ''))}${f.zeit ? ` · ${esc(f.zeit)}` : ''}</p>
      <h3>${esc(f.titel)}</h3>
      ${f.text ? `<p>${esc(f.text)}</p>` : ''}
    </article>`).join('')}
  </section>`;
}

// Preisliste nach Kategorien der App gruppiert; ohne Liste die angekreuzten Produkte als Kacheln.
function sortimentHtml(h) {
  const sortiment = Array.isArray(h.sortiment) ? h.sortiment : [];
  if (sortiment.length) {
    const gruppen = new Map();
    for (const r of sortiment) {
      const k = BY_ID.has(r.kategorie) ? r.kategorie : '';
      if (!gruppen.has(k)) gruppen.set(k, []);
      gruppen.get(k).push(r);
    }
    const reihenfolge = [...PRODUKTE.map((p) => p.id).filter((id) => gruppen.has(id)), ...(gruppen.has('') ? [''] : [])];
    return `<div class="hs-liste">${reihenfolge.map((k) => {
      const p = BY_ID.get(k);
      return `<div class="hs-gruppe">
        <h3>${p ? `<span aria-hidden="true">${p.icon}</span> ${esc(p.label)}` : 'Weitere Produkte'}</h3>
        <ul>${gruppen.get(k).map((r) => `<li>
          <span class="hs-produkt">${esc(r.produkt)}${r.hinweis ? `<small>${esc(r.hinweis)}</small>` : ''}</span>
          <span class="hs-punkte" aria-hidden="true"></span>
          <span class="hs-betrag">${typeof r.preis === 'number' ? `${esc(eur(r.preis))}${r.einheit ? `<small>/ ${esc(r.einheit)}</small>` : ''}` : r.einheit ? `<small>${esc(r.einheit)}</small>` : ''}</span>
        </li>`).join('')}</ul>
      </div>`;
    }).join('')}</div>`;
  }
  const kacheln = (h.produkte || []).map((id) => BY_ID.get(id)).filter(Boolean);
  if (!kacheln.length) return '';
  return `<ul class="hs-kacheln">${kacheln.map((p) => `<li><span aria-hidden="true">${p.icon}</span>${esc(p.label)}</li>`).join('')}</ul>`;
}

function angebotHtml(h) {
  const liste = sortimentHtml(h);
  if (!liste && !h.mehr) return '';
  return `<section class="hs-karte-box" aria-labelledby="hs-angebot">
      <h2 id="hs-angebot">${h.sortiment?.length ? 'Produkte &amp; Preise' : 'Das gibt es hier'}</h2>
      ${liste}
      ${h.mehr ? `<p class="hs-mehr"><strong>Außerdem:</strong> ${esc(h.mehr)}</p>` : ''}
      ${hatAlkohol(h) ? `<p class="hs-klein">${ALKOHOL_TEXT}</p>` : ''}
      ${hatHolz(h) ? `<p class="hs-klein">${HOLZ_TEXT}</p>` : ''}
      ${h.sortiment?.some((r) => typeof r.preis === 'number') ? '<p class="hs-klein">Preise vom Hof selbst eingetragen. Saison und Ernte können sie ändern.</p>' : ''}
    </section>`;
}

function stand(h) {
  const d = h.updatedAt ? new Date(h.updatedAt) : null;
  return d && !Number.isNaN(d.getTime())
    ? `Stand: ${d.toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', day: 'numeric', month: 'long', year: 'numeric' })}` : '';
}

// Öffnungszeiten: Wochenplan lesbar plus Hinweis des Hofs. „Jetzt offen“ rechnet der Browser aus
// (data-plan, siehe hof-seite.js), weil die Seite zwischengespeichert wird und der Server in UTC läuft.
function zeitenHtml(h) {
  if (h.oeffnungsplan) {
    const text = [oeffnungDeutsch(h.oeffnungsplan), h.oeffnungszeiten].filter(Boolean).join(' · ');
    return `${esc(text)} ${statusPlatz(h)}`;
  }
  const text = esc(h.oeffnungszeiten || (h.art === 'automat' ? RUND_ANGENOMMEN : ''));
  return text && h.ausnahmen?.length ? `${text} ${statusPlatz(h)}` : text;
}
const statusPlatz = (h) => `<span class="hs-status" data-plan="${esc(h.oeffnungsplan || '')}"${h.ausnahmen?.length ? ` data-ausnahmen="${esc(JSON.stringify(h.ausnahmen))}"` : ''}></span>`;

// Betriebsferien und Sonderzeiten: auf der eigenen Seite alle, auch weit im Voraus.
const ausnahmenHtml = (h, now) => nichtVorbei(h.ausnahmen, now).map((a) => esc(ausnahmeZeile(a))).join('<br>');
const zahlungZeile = (h) => esc(zahlungText({ zahlung: zahlungVomHof(h) }));

// Strukturierte Daten, damit Suchmaschinen Adresse, Lage und Telefon des Hofs richtig verstehen.
function jsonLd(h, url) {
  const daten = {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: h.name,
    url,
    ...(h.beschreibung ? { description: h.beschreibung } : {}),
    address: { '@type': 'PostalAddress', ...(h.strasse ? { streetAddress: h.strasse } : {}), ...(h.plz ? { postalCode: h.plz } : {}), addressLocality: h.ort },
    geo: { '@type': 'GeoCoordinates', latitude: h.lat, longitude: h.lng },
    ...(h.telefon ? { telephone: h.telefon } : {}),
    ...(h.kontaktmail ? { email: h.kontaktmail } : {}),
    ...(h.oeffnungsplan ? { openingHours: h.oeffnungsplan.split(';').map((r) => r.trim()) } : {}),
    ...(h.ausnahmen?.length ? { specialOpeningHoursSpecification: h.ausnahmen.map((a) => ({
      '@type': 'OpeningHoursSpecification', validFrom: a.von, validThrough: a.bis, opens: a.zeiten?.[0] || '00:00', closes: a.zeiten ? (a.zeiten[1] === '00:00' ? '23:59' : a.zeiten[1]) : '00:00',
    })) } : {}),
    ...(h.zahlung?.length ? { paymentAccepted: zahlungText({ zahlung: { arten: h.zahlung, ohne: [], hinweis: '' } }) } : {}),
    ...(h.website || h.facebook || h.instagram ? { sameAs: [h.website, h.facebook, h.instagram].filter(Boolean) } : {}),
  };
  return `<script type="application/ld+json">${JSON.stringify(daten).replace(/</g, '\\u003c')}</script>`;
}

function kurzbeschreibung(h) {
  const produkte = h.sortiment?.length
    ? h.sortiment.slice(0, 4).map((r) => r.produkt)
    : (h.produkte || []).map((id) => BY_ID.get(id)?.label).filter(Boolean).slice(0, 4);
  return `${artName(h)} in ${h.ort}${produkte.length ? `: ${produkte.join(', ')}` : ''}. Produkte, Preise, Öffnungszeiten und Route.`.slice(0, 160);
}

// ---------- Hof-Seite ----------

export function hofSeiteHtml(h, { origin, now = new Date() }) {
  const pfad = hofPfad(h);
  const url = `${hauptadresse(origin)}${pfad}`;
  const adr = adresse(h);
  return `${kopf({
    titel: `${h.name} · ${artName(h)} in ${h.ort}`,
    beschreibung: kurzbeschreibung(h),
    kanonisch: url,
    extra: `<meta property="og:type" content="website">
  <meta property="og:title" content="${esc(h.name)}">
  <meta property="og:description" content="${esc(kurzbeschreibung(h))}">
  <meta property="og:url" content="${esc(url)}">
  <meta property="og:site_name" content="Goldroute">
  <meta property="og:locale" content="de_DE">
  <meta property="og:image" content="${esc(hauptadresse(origin))}/vorschau/v1/hof-sommer.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="/hof-melden.css">
  <link rel="stylesheet" href="/vendor/leaflet/leaflet.css">
  ${jsonLd(h, url)}`,
  })}
<body class="hs">
  <header class="hs-kopf">
    <div class="hs-innen">
      <a class="hs-marke" href="/"><img src="/icons/icon.svg" alt="" width="28" height="28"> Goldroute</a>
      <p class="hs-eyebrow">${esc(artName(h))}${h.bio ? ' · <span class="hs-bio">Bio</span>' : ''} · ${esc(h.ort)}</p>
      <h1>${esc(h.name)}</h1>
      ${h.bestaetigt ? '<p class="hs-bestaetigt">✓ Bestätigter Erzeuger</p>' : '<p class="hs-unbestaetigt">Noch nicht bestätigt</p>'}
      ${h.beschreibung ? `<p class="hs-lead">${esc(h.beschreibung)}</p>` : ''}
      <div class="hs-knoepfe">
        <a class="hs-knopf hs-gold" href="${esc(routeLink(h))}">Route hierher planen</a>
        ${h.telefon ? `<a class="hs-knopf" href="${esc(telHref(h.telefon))}">Anrufen</a>` : ''}
        <button type="button" class="hs-knopf" data-teilen data-url="${esc(url)}" data-titel="${esc(h.name)}">Teilen</button>
      </div>
    </div>
  </header>
  <main class="hs-innen hs-haupt">
    ${specialsHtml(h, now)}
    ${festeHtml(h, now)}
    ${angebotHtml(h)}
    <section class="hs-karte-box hs-info" aria-labelledby="hs-besuch">
      <h2 id="hs-besuch">Besuch</h2>
      <dl>
        ${zeitenHtml(h) ? `<dt>Geöffnet</dt><dd>${zeitenHtml(h)}</dd>` : ''}
        ${ausnahmenHtml(h, now) ? `<dt>Abweichend</dt><dd>${ausnahmenHtml(h, now)}</dd>` : ''}
        ${zahlungZeile(h) ? `<dt>Bezahlen</dt><dd>${zahlungZeile(h)}</dd>` : ''}
        ${h.maerkte?.length ? `<dt>Auf dem Markt</dt><dd>${h.maerkte.map((m) => esc(marktZeile(m))).join('<br>')}</dd>` : ''}
        ${adr ? `<dt>Adresse</dt><dd>${esc(adr)}</dd>` : ''}
        ${h.telefon ? `<dt>Telefon</dt><dd><a href="${esc(telHref(h.telefon))}">${esc(h.telefon)}</a></dd>` : ''}
        ${h.kontaktmail ? `<dt>E-Mail</dt><dd><a href="mailto:${esc(h.kontaktmail)}">${esc(h.kontaktmail)}</a></dd>` : ''}
        ${h.website ? `<dt>Webseite</dt><dd><a href="${esc(h.website)}" rel="noopener nofollow" target="_blank">${esc(h.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a></dd>` : ''}
        ${['facebook', 'instagram'].filter((n) => h[n]).map((n) => `<dt>${n === 'facebook' ? 'Facebook' : 'Instagram'}</dt><dd><a href="${esc(h[n])}" rel="noopener nofollow" target="_blank">${esc(profilName(n, h[n]))}</a></dd>`).join('')}
      </dl>
      <div id="hs-karte" class="hs-map" data-lat="${h.lat}" data-lng="${h.lng}" data-name="${esc(h.name)}" aria-label="Karte: Lage von ${esc(h.name)}"></div>
      <a class="hs-knopf hs-gruen" href="${esc(routeLink(h))}">Mit der Goldroute hinfahren</a>
      <p class="hs-klein">Die Goldroute plant die Route, sucht unterwegs günstigen Sprit und navigiert dich bis vor die Tür.</p>
    </section>
  </main>
  <footer class="hs-innen hs-fuss">
    <p>${h.bestaetigt ? `Diese Seite pflegt ${esc(h.name)} selbst.` : 'Dieser Eintrag wurde über die Goldroute angelegt. Wir haben noch nicht geprüft, ob er wirklich vom Erzeuger kommt.'} ${esc(stand(h))}</p>
    <p>Keine Cookies, kein Tracking.</p>
    <p><a href="/hof-eintragen.html">Ihr Betrieb? Eintrag bearbeiten</a> · <a href="/hof-eintragen.html">Erzeuger kostenlos eintragen</a> · <a href="/impressum.html">Impressum</a> · <a href="/datenschutz.html#hof-seiten">Datenschutz</a>
      · <button type="button" class="hof-melden" data-hof-melden="${esc(h.id)}" data-hof-name="${esc(h.name)}">Eintrag melden</button></p>
  </footer>
  <script src="/vendor/leaflet/leaflet.js"></script>
  <script type="module" src="/hof-seite.js"></script>
</body>
</html>`;
}

// ---------- Druckvorlagen: Aushang, Tischaufsteller, Aufkleber ----------
// Jede Vorlage hat ihren eigenen QR-Code (…?qr=a|t|k), damit der Hof anonym sieht, was wie oft gescannt wird.
export const DRUCK_FORMATE = ['a4', 'aufsteller', 'aufkleber'];
const QR_KENNUNG = { a4: 'a', aufsteller: 't', aufkleber: 'k' };
export const qrZiel = (h, origin, art) => `${hauptadresse(origin)}${hofPfad(h)}?qr=${art}`;

function aufstellerHaelfte(h, url, kurz) {
  return `<div class="hs-zelt-seite">
      <p class="hs-dabei">✓ Wir sind dabei</p>
      <h2>${esc(h.name)}</h2>
      <p class="hs-zelt-ruf">Preise, Specials &amp; Öffnungszeiten aufs Handy</p>
      <div class="hs-qr">${qrSvg(url)}</div>
      <p class="hs-blatt-url">${esc(kurz)}</p>
      <p class="hs-werte">Goldroute · Anonym · Nur Erzeuger · Gratis</p>
    </div>`;
}

function aufkleber(h, url) {
  return `<div class="hs-kleber">
      <div class="hs-qr">${qrSvg(url, { rand: 2 })}</div>
      <div><p class="hs-dabei">✓ Wir sind dabei</p><p class="hs-kleber-name">${esc(h.name)}</p><p class="hs-kleber-text">Scannen: Preise &amp; Specials</p>
      <p class="hs-kleber-marke"><img src="/icons/icon.svg" alt="" width="14" height="14"> Goldroute</p></div>
    </div>`;
}

export function druckHtml(h, { origin, format = 'a4' }) {
  const f = DRUCK_FORMATE.includes(format) ? format : 'a4';
  const url = qrZiel(h, origin, QR_KENNUNG[f]);
  const kurz = `${hauptadresse(origin)}${hofPfad(h)}`.replace(/^https?:\/\//, '');
  const titel = { a4: 'Aushang A4', aufsteller: 'Tischaufsteller', aufkleber: 'Aufkleber' }[f];
  const tipp = {
    a4: 'A4 Hochformat. Für Ladentür, Kasse oder Hofautomat.',
    aufsteller: 'A4 auf festes Papier drucken (ab 160 g), quer in der Mitte falten, fertig ist der Aufsteller für Theke oder Automat.',
    aufkleber: 'A4 auf Etikettenpapier oder normales Papier drucken und an den gestrichelten Linien ausschneiden. Acht Aufkleber pro Blatt.',
  }[f];
  const inhalt = {
    a4: `<article class="hs-blatt">
    <p class="hs-eyebrow">✓ Wir sind dabei · ${esc(artName(h))}${h.bio ? ' · Bio' : ''}</p>
    <h1>${esc(h.name)}</h1>
    <p class="hs-blatt-ruf">Unsere Produkte &amp; Preise<br>immer aktuell auf dem Handy</p>
    <div class="hs-qr">${qrSvg(url)}</div>
    <p class="hs-blatt-anl">Handykamera auf den Code halten und den Link antippen.</p>
    <p class="hs-blatt-url">${esc(kurz)}</p>
    <p class="hs-blatt-fuss"><img src="/icons/icon.svg" alt="" width="22" height="22"> Goldroute · Tanken · Route · Hofläden</p>
    <p class="hs-werte">Anonym · Nur Erzeuger · Gratis</p>
  </article>`,
    aufsteller: `<article class="hs-blatt hs-zelt">
    <div class="hs-zelt-oben">${aufstellerHaelfte(h, url, kurz)}</div>
    <div class="hs-zelt-falz" aria-hidden="true"></div>
    ${aufstellerHaelfte(h, url, kurz)}
  </article>`,
    aufkleber: `<article class="hs-blatt hs-kleberbogen">${Array.from({ length: 8 }, () => aufkleber(h, url)).join('')}</article>`,
  }[f];
  return `${kopf({ titel: `${titel} · ${h.name}`, beschreibung: `${titel} mit QR-Code für ${h.name}`, robots: 'noindex' })}
<body class="hs hs-druck hs-format-${f}">
  <div class="hs-druck-leiste">
    <button type="button" class="hs-knopf hs-gold" data-drucken>Drucken oder als PDF speichern</button>
    <a class="hs-knopf" href="/hof-eintragen.html#drucken-lassen">Lieber professionell drucken lassen</a>
    <a class="hs-knopf" href="/hof-anleitung.html" target="_blank">Anleitung für Erzeuger</a>
    <p>${esc(tipp)} Im Druckfenster kannst du auch „Als PDF sichern“ wählen. Der Code führt immer auf deine aktuelle Erzeuger-Seite, auch wenn du Preise änderst.</p>
  </div>
  ${inhalt}
  <script type="module" src="/hof-seite.js"></script>
</body>
</html>`;
}

// Hof-Seite eines Hofs, den der Betreiber sich gerade anschaut: Wer den gedruckten Code scannt, landet nicht im Leeren.
export function kommtBaldHtml() {
  return `${kopf({ titel: 'Erzeuger-Seite kommt gleich · Goldroute', beschreibung: 'Diese Erzeuger-Seite kommt in Kürze.', robots: 'noindex' })}
<body class="hs">
  <header class="hs-kopf"><div class="hs-innen">
    <a class="hs-marke" href="/"><img src="/icons/icon.svg" alt="" width="28" height="28"> Goldroute</a>
    <p class="hs-eyebrow">✓ Neu dabei</p>
    <h1>Hier entsteht gerade eine Erzeuger-Seite</h1>
    <p class="hs-lead">Der Betrieb hat sich eben eingetragen. In Kürze stehen hier seine Produkte, Preise und Öffnungszeiten. Schau bald wieder vorbei.</p>
    <div class="hs-knoepfe"><a class="hs-knopf hs-gold" href="/">Hofläden an deiner Route suchen</a></div>
  </div></header>
</body>
</html>`;
}

// ---------- Einbau-Ansicht für die Webseite des Hofs ----------

export function einbettenHtml(h, { origin, now = new Date() }) {
  const url = `${hauptadresse(origin)}${hofPfad(h)}`;
  return `${kopf({ titel: `${h.name} · Produkte`, beschreibung: kurzbeschreibung(h), kanonisch: url, robots: 'noindex' })}
<body class="hs hs-einbau">
  <main>
    ${specialsHtml(h, now)}
    ${festeHtml(h, now)}
    ${angebotHtml(h) || `<section class="hs-karte-box"><p>Unser aktuelles Angebot findest du auf <a href="${esc(url)}" target="_blank" rel="noopener">unserer Erzeuger-Seite</a>.</p></section>`}
    ${zeitenHtml(h) ? `<p class="hs-einbau-zeiten"><strong>Geöffnet:</strong> ${zeitenHtml(h)}</p>` : ''}
    ${ausnahmenHtml(h, now) ? `<p class="hs-einbau-zeiten"><strong>Abweichend:</strong> ${ausnahmenHtml(h, now)}</p>` : ''}
    ${zahlungZeile(h) ? `<p class="hs-einbau-zeiten"><strong>Bezahlen:</strong> ${zahlungZeile(h)}</p>` : ''}
    <p class="hs-einbau-fuss">
      <a href="${esc(hauptadresse(origin))}${esc(routeLink(h))}" target="_blank" rel="noopener">Route hierher planen ↗</a>
      <span>${esc(stand(h))} · <a href="${esc(url)}" target="_blank" rel="noopener">Goldroute</a></span>
    </p>
  </main>
  <script type="module" src="/hof-seite.js"></script>
</body>
</html>`;
}

// ---------- Nicht gefunden ----------

export function nichtGefundenHtml() {
  return `${kopf({ titel: 'Erzeuger nicht gefunden · Goldroute', beschreibung: 'Diese Erzeuger-Seite gibt es nicht (mehr).', robots: 'noindex' })}
<body class="hs">
  <header class="hs-kopf"><div class="hs-innen">
    <a class="hs-marke" href="/"><img src="/icons/icon.svg" alt="" width="28" height="28"> Goldroute</a>
    <h1>Diesen Erzeuger finden wir nicht</h1>
    <p class="hs-lead">Vielleicht hat er seinen Eintrag gelöscht.</p>
    <div class="hs-knoepfe"><a class="hs-knopf hs-gold" href="/">Hofläden an deiner Route suchen</a><a class="hs-knopf" href="/hof-eintragen.html">Erzeuger eintragen</a></div>
  </div></header>
</body>
</html>`;
}
