// Seite „Dein Hof in der App“: Hofläden tragen sich selbst ein und pflegen ihren Eintrag.
// Bearbeitet wird über einen geheimen Link (…/hof-eintragen.html#b=<id>.<geheim>). Der Teil nach # geht nie an
// den Server und nicht in fremde Protokolle; die App schickt ihn nur im Header x-hof-schluessel mit.
// Dieses Gerät merkt sich den Link zusätzlich, damit der Hof ohne Suchen zurückkommt.
import { PRODUKTE } from './hof-produkte.js';
import { sortimentAusCsv, vorlageCsv, KATEGORIE_HILFE } from './hof-tabelle.js';
import { hofPfad, einbauCode } from './hof-seite-core.js';
import { SPECIALS_MAX, TITEL_MAX, TEXT_MAX, EINHEIT_MAX, heute } from './hof-specials.js';
import { TAGE, TAG_NAMEN, planAus, wocheAus } from './oeffnung-core.js';
import { FESTE_MAX, FEST_TITEL_MAX, FEST_TEXT_MAX, FEST_ZEIT_MAX, plusTage } from './hof-feste.js';

const KEY = 'tankplaner-hof-schluessel';
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const form = $('#hof-form');

let schluessel = null;
let sortiment = [];
let lage = null; // [lat, lng]
let map = null;
let marker = null;

const meldung = (text, fehler = false) => { $('#hof-meldung').textContent = text; $('#hof-meldung').className = fehler ? 'meta error' : 'meta'; };

function linkAusSchluessel(s) {
  return `${location.origin}/hof-eintragen.html#b=${s}`;
}

function gemerkt() {
  const ausLink = /(?:^|[#&])b=([0-9a-z]{6,20}\.[0-9a-f]{32})/.exec(location.hash)?.[1];
  if (ausLink) return ausLink;
  try { return localStorage.getItem(KEY); } catch { return null; }
}

function merken(s) {
  try { if (s) localStorage.setItem(KEY, s); else localStorage.removeItem(KEY); } catch { /* privater Modus */ }
}

async function api(path, body) {
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { ...(schluessel ? { 'x-hof-schluessel': schluessel } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Fehler ${res.status}`), { status: res.status });
  return data;
}

// ---------- Karte ----------

function karte() {
  if (map || !window.L) return;
  map = L.map('hof-karte', { scrollWheelZoom: false }).setView([51.3, 9.5], 5);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  map.on('click', (e) => setzeLage([e.latlng.lat, e.latlng.lng], false));
}

function setzeLage(ll, zoomen = true) {
  lage = [Math.round(ll[0] * 1e5) / 1e5, Math.round(ll[1] * 1e5) / 1e5];
  karte();
  if (!map) return;
  if (!marker) {
    marker = L.marker(lage, { draggable: true, title: 'Dein Hof' }).addTo(map);
    marker.on('dragend', () => { const p = marker.getLatLng(); setzeLage([p.lat, p.lng], false); });
  } else marker.setLatLng(lage);
  if (zoomen) map.setView(lage, 16);
  $('#hof-lage').textContent = `Lage gesetzt: ${lage[0].toFixed(5)}, ${lage[1].toFixed(5)}`;
}

async function adresseSuchen() {
  const f = form.elements;
  const q = [f.strasse.value, [f.plz.value, f.ort.value].filter(Boolean).join(' ')].filter((s) => s.trim()).join(', ');
  if (!f.ort.value.trim()) { meldung('Bitte zuerst den Ort eintragen.', true); return; }
  meldung('Suche die Adresse …');
  try {
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || 'Adresssuche fehlgeschlagen');
    if (!body.results?.length) throw new Error('Adresse nicht gefunden. Tipp einfach auf der Karte auf deinen Hof.');
    const [lon, lat] = body.results[0].coord;
    setzeLage([lat, lon]);
    meldung('Gefunden. Stimmt die Nadel? Sonst zieh sie an die richtige Stelle.');
  } catch (err) {
    karte();
    meldung(err.message, true);
  }
}

// ---------- Produkte und Tabelle ----------

function produkteZeigen(gewaehlt = []) {
  $('#hof-produkte').innerHTML = PRODUKTE.map((p) => `<label class="hof-check"><input type="checkbox" name="produkte" value="${p.id}" ${gewaehlt.includes(p.id) ? 'checked' : ''}>
    <span>${p.icon} ${esc(p.label)}</span></label>`).join('');
  $('#hof-kategorien').textContent = KATEGORIE_HILFE;
}

function tabelleZeigen(fehler = []) {
  $('#hof-tabelle-leeren').hidden = !sortiment.length;
  $('#hof-vorlage').textContent = sortiment.length ? '⬇ Meine Liste herunterladen' : '⬇ Vorlage herunterladen';
  const info = sortiment.length ? `${sortiment.length} Produkte in deiner Liste.` : 'Noch keine Liste hochgeladen.';
  $('#hof-tabelle-info').innerHTML = esc(info) + (fehler.length
    ? `<span class="error"><br>Nicht übernommen:<br>${fehler.slice(0, 6).map(esc).join('<br>')}${fehler.length > 6 ? `<br>… und ${fehler.length - 6} weitere` : ''}</span>` : '');
  const name = (id) => PRODUKTE.find((p) => p.id === id)?.label || '–';
  $('#hof-tabelle-vorschau').innerHTML = sortiment.length ? `<table class="hof-vorschau">
      <thead><tr><th>Produkt</th><th>Kategorie</th><th class="num">Preis</th><th>Einheit</th></tr></thead>
      <tbody>${sortiment.map((r) => `<tr><td>${esc(r.produkt)}${r.hinweis ? `<br><span class="meta small">${esc(r.hinweis)}</span>` : ''}</td>
        <td>${esc(name(r.kategorie))}</td><td class="num">${typeof r.preis === 'number' ? eur(r.preis) : ''}</td><td>${esc(r.einheit)}</td></tr>`).join('')}</tbody>
    </table>` : '';
}

function vorlageLaden() {
  const blob = new Blob([vorlageCsv(sortiment)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = sortiment.length ? 'meine-produktliste.csv' : 'produktliste-vorlage.csv';
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

async function dateiLesen(file) {
  if (!file) return;
  if (/\.(xlsx|xls|numbers|ods)$/i.test(file.name)) {
    tabelleZeigen([`„${file.name}“ ist eine Excel-/Tabellen-Datei. Bitte in Excel über „Datei → Speichern unter → CSV UTF-8“ speichern und die CSV-Datei hochladen.`]);
    return;
  }
  if (file.size > 200_000) { tabelleZeigen(['Die Datei ist zu groß (höchstens 200 KB).']); return; }
  const buf = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(buf); // ältere Excel-Versionen speichern so
  const { sortiment: neu, fehler } = sortimentAusCsv(text);
  if (!neu.length) { tabelleZeigen(fehler.length ? fehler : ['In der Datei steht kein Produkt. Die erste Spalte ist der Produktname.']); return; }
  sortiment = neu;
  // Kategorien aus der Tabelle als Produkte ankreuzen.
  for (const r of neu) {
    const cb = form.querySelector(`input[name="produkte"][value="${r.kategorie}"]`);
    if (cb) cb.checked = true;
  }
  tabelleZeigen(fehler);
}

// ---------- Saison-Specials ----------

// Schnellvorschläge: Titel und typischer Zeitraum (Monat-Tag), das Jahr setzt die Seite selbst.
const VORSCHLAEGE = [
  { icon: '🦢', titel: 'Weihnachtsgänse', von: '11-01', bis: '12-24', einheit: 'kg', text: 'Aus eigener Weidehaltung, bitte vorbestellen.' },
  { icon: '🎄', titel: 'Weihnachtsbäume', von: '12-01', bis: '12-24', einheit: 'Stück', text: '' },
  { icon: '🐣', titel: 'Osterlamm und Ostereier', von: '03-20', bis: '04-20', einheit: '', text: '' },
  { icon: '🌱', titel: 'Spargel', von: '04-10', bis: '06-24', einheit: 'kg', text: 'Frisch gestochen.' },
  { icon: '🍓', titel: 'Erdbeeren', von: '05-15', bis: '07-15', einheit: 'Schale', text: 'Auch zum Selberpflücken.' },
  { icon: '🎃', titel: 'Kürbisse', von: '09-01', bis: '10-31', einheit: 'Stück', text: '' },
];

let specials = [];

// Nächstes Vorkommen des Zeitraums: läuft er dieses Jahr noch, dieses Jahr, sonst nächstes.
function zeitraum(v) {
  const h = heute();
  const jahr = Number(h.slice(0, 4));
  const j = `${jahr}-${v.bis}` >= h ? jahr : jahr + 1;
  const bis = `${j}-${v.bis}`;
  let von = `${v.von > v.bis ? j - 1 : j}-${v.von}`;
  if (von < h) von = h;
  return { von, bis };
}

function specialsZeigen() {
  $('#hof-special-vorschlaege').innerHTML = VORSCHLAEGE.map((v, i) => `<button type="button" class="chip" data-vorschlag="${i}">${v.icon} ${esc(v.titel)}</button>`).join('');
  $('#hof-special-liste').innerHTML = specials.map((sp, i) => `<div class="hof-special" data-i="${i}">
      <div class="row">
        <label class="wide">Titel <input data-feld="titel" maxlength="${TITEL_MAX}" value="${esc(sp.titel)}" placeholder="z. B. Weihnachtsgänse"></label>
      </div>
      <label>Kurze Beschreibung (optional) <input data-feld="text" maxlength="${TEXT_MAX}" value="${esc(sp.text)}" placeholder="z. B. Aus Weidehaltung, bitte bis 15.12. vorbestellen"></label>
      <div class="row">
        <label>Preis (optional) <input data-feld="preis" inputmode="decimal" maxlength="10" value="${typeof sp.preis === 'number' ? String(sp.preis).replace('.', ',') : esc(sp.preis ?? '')}" placeholder="14,90"></label>
        <label>pro (optional) <input data-feld="einheit" maxlength="${EINHEIT_MAX}" value="${esc(sp.einheit)}" placeholder="kg, Stück, Schale"></label>
        <label>Von <input type="date" data-feld="von" value="${esc(sp.von)}"></label>
        <label>Bis <input type="date" data-feld="bis" value="${esc(sp.bis)}"></label>
      </div>
      <button type="button" class="ghost compact danger-text" data-special-weg="${i}">Special entfernen</button>
    </div>`).join('');
  $('#hof-special-neu').hidden = specials.length >= SPECIALS_MAX;
  $('#hof-special-vorschlaege').hidden = specials.length >= SPECIALS_MAX;
}

function specialNeu(v = null) {
  if (specials.length >= SPECIALS_MAX) return;
  const z = v ? zeitraum(v) : { von: heute(), bis: '' };
  specials.push({ titel: v?.titel || '', text: v?.text || '', preis: '', einheit: v?.einheit || '', ...z });
  specialsZeigen();
  const felder = $('#hof-special-liste').lastElementChild?.querySelector(v ? '[data-feld="preis"]' : '[data-feld="titel"]');
  felder?.focus();
}

function specialsBinden() {
  $('#hof-special-neu').addEventListener('click', () => specialNeu());
  $('#hof-special-vorschlaege').addEventListener('click', (e) => {
    const b = e.target.closest('[data-vorschlag]');
    if (b) specialNeu(VORSCHLAEGE[Number(b.dataset.vorschlag)]);
  });
  $('#hof-special-liste').addEventListener('input', (e) => {
    const feld = e.target.dataset.feld;
    const i = Number(e.target.closest('[data-i]')?.dataset.i);
    if (feld && specials[i]) specials[i][feld] = e.target.value;
  });
  $('#hof-special-liste').addEventListener('click', (e) => {
    const b = e.target.closest('[data-special-weg]');
    if (!b) return;
    specials.splice(Number(b.dataset.specialWeg), 1);
    specialsZeigen();
  });
}

// ---------- Hoffeste und Termine ----------

const FEST_VORSCHLAEGE = [
  { icon: '🎪', titel: 'Hoffest', zeit: '11–18 Uhr' },
  { icon: '🚜', titel: 'Tag des offenen Hofs', zeit: '10–16 Uhr' },
  { icon: '🥔', titel: 'Kartoffelfest', zeit: '11–17 Uhr' },
  { icon: '🎃', titel: 'Kürbisfest', zeit: '11–17 Uhr' },
  { icon: '🎄', titel: 'Adventsmarkt auf dem Hof', zeit: '14–20 Uhr' },
  { icon: '🍓', titel: 'Erdbeerfest', zeit: '10–17 Uhr' },
];

let feste = [];

// Nächster Samstag als Vorschlag für das Datum.
function naechsterSamstag() {
  const h = heute();
  const tag = new Date(`${h}T12:00:00Z`).getUTCDay();
  return plusTage(h, ((6 - tag + 7) % 7) || 7);
}

function festeZeigen() {
  $('#hof-fest-vorschlaege').innerHTML = FEST_VORSCHLAEGE.map((v, i) => `<button type="button" class="chip" data-fest-vorschlag="${i}">${v.icon} ${esc(v.titel)}</button>`).join('');
  $('#hof-fest-liste').innerHTML = feste.map((f, i) => `<div class="hof-special" data-i="${i}">
      <div class="row">
        <label class="wide">Titel <input data-feld="titel" maxlength="${FEST_TITEL_MAX}" value="${esc(f.titel)}" placeholder="z. B. Hoffest"></label>
      </div>
      <label>Was erwartet die Gäste? (optional) <input data-feld="text" maxlength="${FEST_TEXT_MAX}" value="${esc(f.text)}" placeholder="z. B. Treckerfahrten, Hofführung, Kaffee und Kuchen"></label>
      <div class="row">
        <label>Datum <input type="date" data-feld="datum" value="${esc(f.datum)}"></label>
        <label>bis (bei mehreren Tagen) <input type="date" data-feld="bis" value="${esc(f.bis && f.bis !== f.datum ? f.bis : '')}"></label>
        <label>Uhrzeit (optional) <input data-feld="zeit" maxlength="${FEST_ZEIT_MAX}" value="${esc(f.zeit)}" placeholder="11–17 Uhr"></label>
      </div>
      <button type="button" class="ghost compact danger-text" data-fest-weg="${i}">Termin entfernen</button>
    </div>`).join('');
  $('#hof-fest-neu').hidden = feste.length >= FESTE_MAX;
  $('#hof-fest-vorschlaege').hidden = feste.length >= FESTE_MAX;
}

function festNeu(v = null) {
  if (feste.length >= FESTE_MAX) return;
  feste.push({ titel: v?.titel || '', text: '', zeit: v?.zeit || '', datum: naechsterSamstag(), bis: '' });
  festeZeigen();
  $('#hof-fest-liste').lastElementChild?.querySelector(v ? '[data-feld="datum"]' : '[data-feld="titel"]')?.focus();
}

function festeBinden() {
  $('#hof-fest-neu').addEventListener('click', () => festNeu());
  $('#hof-fest-vorschlaege').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fest-vorschlag]');
    if (b) festNeu(FEST_VORSCHLAEGE[Number(b.dataset.festVorschlag)]);
  });
  $('#hof-fest-liste').addEventListener('input', (e) => {
    const feld = e.target.dataset.feld;
    const i = Number(e.target.closest('[data-i]')?.dataset.i);
    if (feld && feste[i]) feste[i][feld] = e.target.value;
  });
  $('#hof-fest-liste').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fest-weg]');
    if (!b) return;
    feste.splice(Number(b.dataset.festWeg), 1);
    festeZeigen();
  });
}

// ---------- Öffnungszeiten als Wochenplan ----------
// Pro Tag: Haken „offen“, ein Zeitfenster und auf Wunsch ein zweites (Mittagspause).

function zeitenZeigen(plan = '') {
  const w = wocheAus(plan) || wocheAus('');
  form.elements.rund.checked = w.rund;
  $('#hof-zeiten-tage').innerHTML = TAGE.map((t) => {
    const [a = ['', ''], b = null] = w.woche[t];
    const offen = w.woche[t].length > 0;
    return `<div class="hof-zeiten-tag${offen ? ' offen' : ''}" data-tag="${t}">
        <label class="hof-check"><input type="checkbox" data-z="offen" ${offen ? 'checked' : ''}> <span>${TAG_NAMEN[t]}</span></label>
        <span class="hof-zeiten-fenster">
          <input type="time" data-z="von1" value="${esc(a[0] || '09:00')}" aria-label="${TAG_NAMEN[t]} von">
          <span aria-hidden="true">–</span>
          <input type="time" data-z="bis1" value="${esc(a[1] || '18:00')}" aria-label="${TAG_NAMEN[t]} bis">
        </span>
        <span class="hof-zeiten-fenster zwei" ${b ? '' : 'hidden'}>
          <span class="meta">und</span>
          <input type="time" data-z="von2" value="${esc(b?.[0] || '14:00')}" aria-label="${TAG_NAMEN[t]} zweites Fenster von">
          <span aria-hidden="true">–</span>
          <input type="time" data-z="bis2" value="${esc(b?.[1] || '18:00')}" aria-label="${TAG_NAMEN[t]} zweites Fenster bis">
        </span>
        <button type="button" class="link-btn" data-z="pause">${b ? '− Pause entfernen' : '＋ Mittagspause'}</button>
      </div>`;
  }).join('');
  zeitenRund();
}

function zeitenRund() {
  $('#hof-zeiten-tage').hidden = form.elements.rund.checked;
  document.querySelector('.hof-zeiten-knoepfe').hidden = form.elements.rund.checked;
}

function zeitenPlan() {
  const woche = {};
  document.querySelectorAll('.hof-zeiten-tag').forEach((row) => {
    const v = (k) => row.querySelector(`[data-z="${k}"]`).value;
    if (!row.querySelector('[data-z="offen"]').checked) { woche[row.dataset.tag] = []; return; }
    const f = [[v('von1'), v('bis1')]];
    if (!row.querySelector('.zwei').hidden) f.push([v('von2'), v('bis2')]);
    woche[row.dataset.tag] = f;
  });
  return planAus(woche, { rund: form.elements.rund.checked });
}

function zeitenBinden() {
  zeitenZeigen();
  form.elements.rund.addEventListener('change', zeitenRund);
  const box = $('#hof-zeiten-tage');
  box.addEventListener('change', (e) => {
    if (e.target.dataset.z === 'offen') e.target.closest('.hof-zeiten-tag').classList.toggle('offen', e.target.checked);
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-z="pause"]');
    if (!b) return;
    const zwei = b.closest('.hof-zeiten-tag').querySelector('.zwei');
    zwei.hidden = !zwei.hidden;
    if (!zwei.hidden) {
      const row = b.closest('.hof-zeiten-tag');
      if (row.querySelector('[data-z="bis1"]').value === '18:00') row.querySelector('[data-z="bis1"]').value = '12:30';
    }
    b.textContent = zwei.hidden ? '＋ Mittagspause' : '− Pause entfernen';
  });
  document.querySelector('[data-zeiten="werktage"]').addEventListener('click', () => {
    const w = wocheAus(zeitenPlan());
    if (!w) return;
    for (const t of ['Tu', 'We', 'Th', 'Fr']) w.woche[t] = w.woche.Mo.map((f) => [...f]);
    zeitenZeigen(planAus(w.woche));
  });
  document.querySelector('[data-zeiten="leeren"]').addEventListener('click', () => zeitenZeigen(''));
}

// ---------- Formular ----------

function formularDaten() {
  const f = form.elements;
  return {
    name: f.name.value, art: f.art.value, bio: f.bio.checked,
    strasse: f.strasse.value, plz: f.plz.value, ort: f.ort.value,
    lat: lage?.[0], lng: lage?.[1],
    produkte: [...form.querySelectorAll('input[name="produkte"]:checked')].map((c) => c.value),
    mehr: f.mehr.value, sortiment, specials, feste,
    oeffnungszeiten: f.oeffnungszeiten.value, oeffnungsplan: zeitenPlan(), website: f.website.value, telefon: f.telefon.value, kontaktmail: f.kontaktmail.value,
    beschreibung: f.beschreibung.value, email: f.email.value, zustimmung: f.zustimmung.checked, fax: f.fax.value,
  };
}

function formularFuellen(d, email) {
  const f = form.elements;
  for (const k of ['name', 'art', 'strasse', 'plz', 'ort', 'mehr', 'oeffnungszeiten', 'website', 'telefon', 'kontaktmail', 'beschreibung']) f[k].value = d[k] || '';
  f.bio.checked = Boolean(d.bio);
  f.email.value = email || '';
  f.zustimmung.checked = true;
  produkteZeigen(d.produkte || []);
  zeitenZeigen(d.oeffnungsplan || '');
  sortiment = d.sortiment || [];
  tabelleZeigen();
  specialsZeigen();
  festeZeigen();
  if (typeof d.lat === 'number') setzeLage([d.lat, d.lng]);
}

const STATUS = {
  pruefung: ['In Prüfung', 'Dein Eintrag wird geprüft. Meist dauert das nicht länger als ein, zwei Tage. Du kannst ihn bis dahin noch ändern.'],
  aktiv: ['Freigeschaltet', 'Dein Hof ist in der App für alle sichtbar.'],
  abgelehnt: ['Nicht freigeschaltet', 'Dein Eintrag ist zurzeit nicht sichtbar.'],
};

let hofAktuell = null;

function statusZeigen(hof) {
  hofAktuell = hof;
  const [titel, text] = STATUS[hof.status] || ['', ''];
  const el = $('#hof-status');
  el.hidden = false;
  el.innerHTML = `<p class="eyebrow">Dein Eintrag</p>
    <h3><span class="badge badge-${hof.status === 'aktiv' ? 'umgesetzt' : hof.status}">${esc(titel)}</span> ${esc(hof.daten.name)}</h3>
    <p>${esc(text)}</p>
    ${hof.grund ? `<p class="meta"><strong>Hinweis vom Betreiber:</strong> ${esc(hof.grund)}</p>` : ''}
    ${hof.entwurf ? '<p class="meta">Deine letzte Änderung wartet auf Freigabe. Bis dahin sehen Nutzer die vorige Fassung. Saison-Specials sind davon ausgenommen und sofort sichtbar.</p>' : ''}
    ${hof.status === 'aktiv' && hof.sofortPause ? '<p class="meta"><strong>Deine Specials und Termine werden gerade geprüft</strong> und sind solange nicht zu sehen. Dein Hof selbst bleibt sichtbar.</p>' : ''}
    ${hof.status === 'aktiv' && !hof.sofortPause && hof.specials?.length ? `<p class="meta">🎁 ${hof.specials.length} ${hof.specials.length === 1 ? 'Special ist' : 'Specials sind'} eingetragen.</p>` : ''}
    <p class="meta small">Zuletzt geändert: ${new Date(hof.updatedAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</p>
    ${hofSeiteBox(hof)}`;
  hofSeiteBinden(el);
  $('#hof-titel').textContent = 'Deinen Hof verwalten';
  $('#hof-intro').textContent = 'Hier änderst du deinen Eintrag: Produkte, Preisliste, Saison-Specials, Öffnungszeiten und Kontakt. Speichern genügt.';
  document.querySelector('.hof-schritte').hidden = true;
  $('#hof-senden').textContent = 'Änderungen speichern';
  $('#hof-loeschen').hidden = false;
}

// Eigene Hof-Seite und Druckvorlagen. Die Druckvorlagen gibt es sofort nach dem Eintragen, die Seite ab der Freischaltung.
const DRUCK_WAS = { aufsteller: 'Tischaufsteller', aufkleber: 'Aufkleber', schild: 'Wetterfestes Schild (A4)', paket: 'Starterpaket (Schild, Aufsteller, Aufkleber)' };
let scans = null;

function scansText() {
  if (!scans) return '';
  if (!scans.gesamt) return '<p class="meta small">📊 Sobald jemand deinen gedruckten QR-Code scannt, siehst du hier, wie oft. Gezählt wird nur die Zahl, nichts über die Person.</p>';
  return `<p class="hof-scans">📊 Dein QR-Code wurde <strong>diesen Monat ${scans.dieserMonat}-mal</strong> gescannt${scans.letzterMonat ? `, im Vormonat ${scans.letzterMonat}-mal` : ''}, insgesamt ${scans.gesamt}-mal.
    <span class="meta small">Anonym gezählt: nur die Zahl, nichts über die Person.</span></p>`;
}

function druckAnfrageHtml(hof) {
  const d = hof.druckanfrage;
  return `<details class="hof-einbau" id="drucken-lassen" ${location.hash.includes('drucken-lassen') ? 'open' : ''}>
      <summary>Lieber professionell drucken lassen?</summary>
      ${d?.offen ? `<p class="meta">✓ Deine Anfrage vom ${new Date(d.am).toLocaleDateString('de-DE')} ist angekommen: ${esc(String(d.anzahl))} × ${esc(DRUCK_WAS[d.was] || d.was)}. Wir melden uns per E-Mail mit einem Angebot.</p>` : ''}
      <p class="meta">Stabile Tischaufsteller, wetterfeste Schilder oder Aufkleberbögen mit deinem QR-Code, fertig gedruckt zu dir geschickt.
        Schick uns eine unverbindliche Anfrage, wir melden uns per E-Mail mit Preis und Lieferzeit.</p>
      <div class="row">
        <label class="wide">Was? <select name="druck-was">${Object.entries(DRUCK_WAS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
        <label>Stück <input name="druck-anzahl" type="number" min="1" max="500" value="${d?.anzahl || 2}" inputmode="numeric"></label>
      </div>
      <label>Hinweis (optional) <input name="druck-hinweis" maxlength="300" placeholder="z. B. Schild für den Eierautomaten, bis Ostern"></label>
      <button type="button" class="primary compact" data-druck-anfrage>${d?.offen ? 'Anfrage ändern' : 'Unverbindlich anfragen'}</button>
      <p class="meta small" data-druck-meldung role="status" aria-live="polite"></p>
    </details>`;
}

function hofSeiteBox(hof) {
  if (hof.status === 'abgelehnt') return '';
  const url = `${location.origin}${hofPfad({ id: hof.id, name: hof.daten.name })}`;
  const druck = `<h4>🖨 Dein QR-Code zum Ausdrucken</h4>
      <p class="meta">Fertige Vorlagen mit deinem eigenen QR-Code. Kunden scannen ihn und sehen deine aktuellen Preise und Specials.
        Öffnen, dann „Drucken“ oder „Als PDF sichern“.${hof.status === 'pruefung' ? ' Du kannst schon jetzt drucken: Bis zur Freischaltung zeigt der Code „Hier entsteht gerade eine Hof-Seite“.' : ''}</p>
      <div class="row">
        <button type="button" class="ghost compact" data-druck="a4">Aushang A4</button>
        <button type="button" class="ghost compact" data-druck="aufsteller">Tischaufsteller</button>
        <button type="button" class="ghost compact" data-druck="aufkleber">Aufkleber „Wir sind dabei“</button>
      </div>
      ${scansText()}
      ${druckAnfrageHtml(hof)}`;
  if (hof.status !== 'aktiv') {
    return `<div class="hof-seite-box">${druck}
      <p class="meta">🌐 Sobald dein Hof freigeschaltet ist, bekommst du hier außerdem deine <strong>eigene Hof-Seite</strong> und einen Einbau-Code für deine Webseite, kostenlos.</p></div>`;
  }
  return `<div class="hof-seite-box">
      <h4>🌐 Deine eigene Hof-Seite</h4>
      <p class="meta">Deine Produkte, Preise, Specials, Öffnungszeiten und eine Karte mit Route, immer auf dem Stand deines Eintrags.
        Zum Weitergeben, für Social Media oder Visitenkarten.</p>
      <input class="hof-link" readonly value="${esc(url)}" aria-label="Adresse deiner Hof-Seite">
      <div class="row">
        <a class="primary compact button" href="${esc(url)}" target="_blank" rel="noopener">Seite ansehen</a>
        <button type="button" class="ghost compact" data-seite-kopieren>Link kopieren</button>
        <a class="ghost compact button" href="${esc(url)}/qr.svg" download>QR-Code als Bild</a>
      </div>
      <details class="hof-einbau">
        <summary>Auf deiner eigenen Webseite einbauen</summary>
        <p class="meta">Hast du schon eine Webseite? Kopier diesen Code dorthin, wo deine Produkte stehen sollen (bei WordPress, Jimdo, Wix & Co. als „HTML“- oder „Code“-Baustein).
          Dann zeigt deine Webseite immer deine aktuelle Preisliste und deine Specials. Pflegen musst du nur noch hier.</p>
        <textarea class="hof-einbau-code" readonly rows="5" aria-label="Einbau-Code">${esc(einbauCode(location.origin, { id: hof.id, name: hof.daten.name }))}</textarea>
        <div class="row">
          <button type="button" class="ghost compact" data-einbau-kopieren>Code kopieren</button>
          <a class="ghost compact button" href="${esc(url)}/einbetten" target="_blank" rel="noopener">Vorschau</a>
        </div>
      </details>
      ${hof.entwurf ? '<p class="meta small">Die Seite zeigt die freigegebene Fassung. Deine letzte Änderung erscheint dort nach der Freigabe.</p>' : ''}
    </div>
    <div class="hof-seite-box">${druck}</div>`;
}

// Druckvorlage holen (mit dem Bearbeitungsschlüssel, geht also schon vor der Freischaltung) und in einem neuen Fenster zeigen.
async function druckOeffnen(format) {
  const w = window.open('', '_blank');
  try {
    const res = await fetch(`/api/hoefe/eintrag?druck=${encodeURIComponent(format)}`, { headers: { 'x-hof-schluessel': schluessel } });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Die Vorlage konnte nicht geladen werden.');
    const html = (await res.text()).replace('<head>', `<head><base href="${location.origin}/">`);
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
    } else {
      location.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    }
  } catch (err) {
    w?.close();
    meldung(err.message, true);
  }
}

async function druckAnfragen(el, knopf) {
  const box = el.querySelector('#drucken-lassen');
  const ausgabe = box.querySelector('[data-druck-meldung]');
  knopf.disabled = true;
  try {
    const { hof } = await api('/api/hoefe/eintrag', { druckanfrage: {
      was: box.querySelector('[name=druck-was]').value,
      anzahl: Number(box.querySelector('[name=druck-anzahl]').value),
      hinweis: box.querySelector('[name=druck-hinweis]').value,
    } });
    statusZeigen(hof);
    $('#drucken-lassen').open = true;
    $('#drucken-lassen [data-druck-meldung]').textContent = 'Danke! Deine Anfrage ist angekommen. Wir melden uns per E-Mail.';
  } catch (err) {
    ausgabe.textContent = err.message;
    ausgabe.classList.add('error');
    knopf.disabled = false;
  }
}

function hofSeiteBinden(el) {
  const kopieren = (knopf, text, feld) => knopf?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text); knopf.textContent = 'Kopiert ✓'; } catch { feld?.select(); }
  });
  const link = el.querySelector('.hof-seite-box .hof-link');
  const code = el.querySelector('.hof-einbau-code');
  if (link) kopieren(el.querySelector('[data-seite-kopieren]'), link.value, link);
  if (code) kopieren(el.querySelector('[data-einbau-kopieren]'), code.value, code);
  el.querySelectorAll('[data-druck]').forEach((b) => b.addEventListener('click', () => druckOeffnen(b.dataset.druck)));
  el.querySelector('[data-druck-anfrage]')?.addEventListener('click', (e) => druckAnfragen(el, e.currentTarget));
  const was = el.querySelector('[name=druck-was]');
  if (was && (hofAktuell?.druckanfrage?.was)) was.value = hofAktuell.druckanfrage.was;
  if (location.hash.includes('drucken-lassen')) el.querySelector('#drucken-lassen')?.scrollIntoView({ block: 'center' });
}

function fertigZeigen(s, neu) {
  const link = linkAusSchluessel(s);
  const email = form.elements.email.value.trim();
  const mail = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Mein Bearbeitungslink für die Goldroute')}&body=${encodeURIComponent(`Mit diesem Link kann ich meinen Hof-Eintrag ändern oder löschen. Nicht weitergeben!\n\n${link}`)}`;
  const el = $('#hof-fertig');
  el.hidden = false;
  el.innerHTML = `<p class="eyebrow">${neu ? 'Geschafft' : 'Gespeichert'}</p>
    <h3>${neu ? 'Danke! Dein Hof ist eingetragen.' : 'Deine Änderung ist gespeichert.'}</h3>
    <p>${neu ? 'Nach einer kurzen Prüfung ist er in der App für alle sichtbar.' : 'Bei einem freigeschalteten Hof sind Saison-Specials sofort sichtbar, andere Änderungen nach einer kurzen Prüfung.'}</p>
    <p><strong>Dein persönlicher Bearbeitungslink.</strong> Damit änderst du später alles selbst. Bitte gut aufheben und nicht weitergeben.
      Dieses Gerät merkt ihn sich, aber auf anderen Geräten brauchst du den Link.</p>
    <input class="hof-link" readonly value="${esc(link)}" aria-label="Bearbeitungslink">
    <div class="row">
      <button type="button" class="primary compact" data-kopieren>Link kopieren</button>
      <a class="ghost compact button" href="${esc(mail)}">Link an mich mailen</a>
      ${navigator.share ? '<button type="button" class="ghost compact" data-teilen>Teilen …</button>' : ''}
    </div>`;
  el.querySelector('[data-kopieren]').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(link); e.target.textContent = 'Kopiert ✓'; } catch { el.querySelector('.hof-link').select(); }
  });
  el.querySelector('[data-teilen]')?.addEventListener('click', () => navigator.share({ title: 'Mein Hof in der Goldroute', url: link }).catch(() => {}));
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function absenden(e) {
  e.preventDefault();
  const daten = formularDaten();
  if (!daten.zustimmung) { meldung('Bitte bestätige die Bedingungen für Höfe.', true); return; }
  if (!lage) { meldung('Bitte zeig uns auf der Karte, wo dein Hof liegt.', true); karte(); return; }
  const button = $('#hof-senden');
  button.disabled = true;
  meldung('Speichere …');
  try {
    if (schluessel) {
      const { hof } = await api('/api/hoefe/eintrag', daten);
      specials = (hof.specials || []).map((sp) => ({ ...sp }));
      specialsZeigen();
      feste = (hof.feste || []).map((f) => ({ ...f, bis: f.bis === f.datum ? '' : f.bis }));
      festeZeigen();
      statusZeigen(hof);
      meldung('');
      fertigZeigen(schluessel, false);
    } else {
      const res = await api('/api/hoefe', daten);
      schluessel = res.schluessel;
      merken(schluessel);
      history.replaceState(null, '', `#b=${schluessel}`);
      meldung('');
      fertigZeigen(schluessel, true);
      await laden();
    }
  } catch (err) {
    meldung(err.message, true);
  } finally {
    button.disabled = false;
  }
}

async function loeschen() {
  if (!confirm('Deinen Hof wirklich aus der App löschen? Das lässt sich nicht rückgängig machen.')) return;
  try {
    await api('/api/hoefe/eintrag', { loeschen: true });
    merken(null);
    schluessel = null;
    history.replaceState(null, '', location.pathname);
    form.hidden = true;
    $('#hof-status').hidden = false;
    $('#hof-status').innerHTML = '<h3>Gelöscht</h3><p>Dein Hof ist aus der App entfernt. Du kannst dich jederzeit neu eintragen.</p><p><a href="/hof-eintragen.html">Neu eintragen</a></p>';
  } catch (err) {
    meldung(err.message, true);
  }
}

async function laden() {
  try {
    const { hof, scans: zahlen } = await api('/api/hoefe/eintrag');
    scans = zahlen || null;
    merken(schluessel);
    specials = (hof.specials || []).map((sp) => ({ ...sp }));
    feste = (hof.feste || []).map((f) => ({ ...f, bis: f.bis === f.datum ? '' : f.bis }));
    formularFuellen(hof.entwurf || hof.daten, hof.email);
    statusZeigen(hof);
  } catch (err) {
    if (err.status === 404 || err.status === 401) {
      merken(null);
      schluessel = null;
      meldung('Dieser Bearbeitungslink gilt nicht (mehr). Du kannst deinen Hof neu eintragen.', true);
    } else meldung(err.message, true);
  }
}

function init() {
  produkteZeigen();
  tabelleZeigen();
  specialsZeigen();
  specialsBinden();
  festeZeigen();
  festeBinden();
  zeitenBinden();
  karte();
  $('#hof-suchen').addEventListener('click', adresseSuchen);
  $('#hof-vorlage').addEventListener('click', vorlageLaden);
  $('#hof-datei').addEventListener('change', (e) => { dateiLesen(e.target.files[0]); e.target.value = ''; });
  $('#hof-tabelle-leeren').addEventListener('click', () => { sortiment = []; tabelleZeigen(); });
  $('#hof-loeschen').addEventListener('click', loeschen);
  form.addEventListener('submit', absenden);
  schluessel = gemerkt();
  if (schluessel) laden();
}

init();
