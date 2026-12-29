// Seite „Erzeuger eintragen“: Erzeuger tragen sich selbst ein und pflegen ihren Eintrag.
// Bearbeitet wird über einen geheimen Link (…/hof-eintragen.html#b=<id>.<geheim>). Der Teil nach # geht nie an
// den Server und nicht in fremde Protokolle; die App schickt ihn nur im Header x-hof-schluessel mit.
// Dieses Gerät merkt sich den Link zusätzlich, damit der Hof ohne Suchen zurückkommt.
import { PRODUKTE } from './hof-produkte.js';
import { sortimentAusCsv, vorlageCsv, pruefeSortiment, KATEGORIE_HILFE, MAX_ZEILEN } from './hof-tabelle.js';
import { hauptadresse } from './adresse.js';
import { hofPfad, einbauCode } from './hof-seite-core.js';
import { SPECIALS_MAX, TITEL_MAX, TEXT_MAX, EINHEIT_MAX, heute } from './hof-specials.js';
import { TAGE, TAG_NAMEN, planAus, wocheAus } from './oeffnung-core.js';
import { alsFormular, osmAus, vorhandeneHoefe } from './hof-vorhanden.js';
import { FESTE_MAX, FEST_TITEL_MAX, FEST_TEXT_MAX, FEST_ZEIT_MAX, plusTage } from './hof-feste.js';
import { AUSNAHMEN_MAX, GRUND_MAX, nichtVorbei } from './ausnahmen.js';
import { ZAHLARTEN, zahlartenAus } from './zahlung.js';

import { holeStandortGenau, standortFehlerText } from './geo-hilfe.js';
import { MAERKTE_MAX, MARKT_NAME_MAX, marktPlan, tageText } from './hof-maerkte.js';
import { EINTRAG_ARTEN, artName, ortText } from './hof-arten.js';

const KEY = 'tankplaner-hof-schluessel';
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const form = $('#hof-form');

let schluessel = null;
let sortiment = [];
let lage = null; // [lat, lng]
let lageSuche = 0; // zählt hoch, sobald die Nadel neu gesetzt oder gesucht wird; ältere Antworten gelten dann nicht mehr
let map = null;
let marker = null;
let osm = ''; // verknüpfter Karteneintrag aus OpenStreetMap, z. B. „node-123“

const meldung = (text, fehler = false) => { $('#hof-meldung').textContent = text; $('#hof-meldung').className = fehler ? 'meta error' : 'meta'; };

// Meldungen zur Nadel stehen direkt über der Karte, nicht unten am Speichern-Knopf.
// Am Handy liegt die Karte unterhalb der Knöpfe, darum holt jede Meldung sie ins Bild.
const lageMeldung = (text, fehler = false) => {
  $('#hof-lage-status').textContent = text;
  $('#hof-lage-status').className = fehler ? 'meta error' : 'meta';
  if (text) $('#hof-karte').scrollIntoView({ behavior: 'smooth', block: 'center' });
};

function linkAusSchluessel(s) {
  return `${hauptadresse(location.origin)}/hof-eintragen.html#b=${s}`;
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
  map.on('click', (e) => { setzeLage([e.latlng.lat, e.latlng.lng], false); lageMeldung(''); });
}

function setzeLage(ll, zoomen = true) {
  lageSuche += 1;
  lage = [Math.round(ll[0] * 1e5) / 1e5, Math.round(ll[1] * 1e5) / 1e5];
  karte();
  if (!map) return;
  if (!marker) {
    marker = L.marker(lage, { draggable: true, title: 'Dein Betrieb' }).addTo(map);
    marker.on('dragend', () => { const p = marker.getLatLng(); setzeLage([p.lat, p.lng], false); lageMeldung(''); });
  } else marker.setLatLng(lage);
  if (zoomen) map.setView(lage, 16);
  $('#hof-lage').textContent = `Lage gesetzt: ${lage[0].toFixed(5)}, ${lage[1].toFixed(5)}`;
  nachbarnSuchen();
}

async function adresseSuchen() {
  const f = form.elements;
  const q = [f.strasse.value, [f.plz.value, f.ort.value].filter(Boolean).join(' ')].filter((s) => s.trim()).join(', ');
  if (!f.ort.value.trim()) { lageMeldung('Bitte zuerst den Ort eintragen.', true); return; }
  const lauf = ++lageSuche;
  lageMeldung('Suche die Adresse …');
  try {
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
    const body = await res.json();
    if (lauf !== lageSuche) return;
    if (!res.ok) throw new Error(body.error || 'Adresssuche fehlgeschlagen');
    if (!body.results?.length) throw new Error('Adresse nicht gefunden. Tipp einfach auf der Karte auf deinen Betrieb.');
    const [lon, lat] = body.results[0].coord;
    setzeLage([lat, lon]);
    lageMeldung('Gefunden. Stimmt die Nadel? Sonst zieh sie an die richtige Stelle.');
  } catch (err) {
    if (lauf !== lageSuche) return;
    karte();
    lageMeldung(err.message, true);
  }
}

const UNGENAU_M = 50; // ab hier deutlich zum Nachschieben auffordern
const ZU_UNGENAU_M = 1000; // ab hier (z. B. PC ohne GPS) nur den Kartenausschnitt zeigen, keine Nadel setzen

// Nadel auf den aktuellen Standort. Der Punkt wird öffentlich, darum immer zum Prüfen auffordern.
// Die Koordinaten bleiben im Formular, es gibt keine Umkehrsuche; Adresse und Ort trägt der Erzeuger selbst ein.
async function standortNehmen() {
  const knopf = $('#hof-standort');
  const lauf = ++lageSuche;
  knopf.disabled = true;
  lageMeldung('Bestimme deinen Standort …');
  try {
    const { coords } = await holeStandortGenau();
    if (lauf !== lageSuche) return;
    const punkt = [coords.latitude, coords.longitude];
    if (coords.accuracy > ZU_UNGENAU_M) {
      karte();
      map?.setView(punkt, 12);
      lageMeldung('Dein Gerät kennt den Standort nur ungefähr. Tipp auf der Karte genau auf deinen Betrieb oder nutz die Adresse.', true);
      return;
    }
    setzeLage(punkt);
    const ungenau = coords.accuracy > UNGENAU_M ? ` Der Standort ist nur auf etwa ${Math.round(coords.accuracy / 10) * 10} m genau.` : '';
    lageMeldung(`Nadel gesetzt.${ungenau} Bitte prüf sie und zieh sie genau auf deinen Betrieb: Dieser Punkt ist öffentlich zu sehen.`);
  } catch (err) {
    if (lauf !== lageSuche) return;
    karte();
    lageMeldung(standortFehlerText(err), true);
  } finally {
    knopf.disabled = false;
  }
}

// ---------- „Ist das dein Hof?“ ----------

const SUCH_KM = 10;
const NACHBAR_KM = 1;
let gefunden = []; // Erzeuger aus beiden Listen, zum Übernehmen
let nachbarTimer = null;

function trefferHtml(h) {
  const nr = gefunden.push(h) - 1;
  const wo = [h.adresse, h.ort].filter(Boolean).join(', ');
  const km = h.km.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  return `<li><div><strong>${esc(h.name)}</strong><span class="meta small">${h.art !== 'hofladen' ? `${artName(h)} · ` : ''}${wo ? `${esc(wo)} · ` : ''}${km} km entfernt</span></div>
    ${h.eingetragen ? '<span class="meta small">Schon selbst eingetragen. Nutze den Bearbeitungslink.</span>'
    : `<button type="button" class="ghost compact" data-mein-hof="${nr}">Das ist mein Betrieb</button>`}</li>`;
}

function verknuepfungZeigen() {
  $('#hof-suche-box').hidden = Boolean(osm);
  $('#hof-verknuepft').hidden = !osm;
  if (osm) $('#hof-nachbarn').hidden = true;
}

const eigenerEintrag = (h) => Boolean(schluessel) && h.id === `hof-${schluessel.split('.')[0]}`;

async function ortSuchen() {
  const ort = $('#hof-ort-suche').value.trim();
  const status = $('#hof-ort-status');
  if (ort.length < 2) { status.textContent = 'Bitte gib deinen Ort oder deine Postleitzahl ein.'; return; }
  const knopf = $('#hof-ort-knopf');
  knopf.disabled = true;
  status.textContent = 'Suche Betriebe …';
  $('#hof-treffer').innerHTML = '';
  try {
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(ort)}`);
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || 'Ortssuche fehlgeschlagen.');
    if (!body.results?.length) throw new Error('Den Ort haben wir nicht gefunden.');
    const [lon, lat] = body.results[0].coord;
    const hoefe = (await vorhandeneHoefe([lat, lon], SUCH_KM)).filter((h) => !eigenerEintrag(h));
    status.textContent = hoefe.length ? `${hoefe.length} im Umkreis von ${SUCH_KM} km um ${body.results[0].label}. Nicht dabei? Dann füll einfach das Formular aus.`
      : 'Hier kennt die App noch keinen Betrieb. Füll einfach das Formular aus.';
    $('#hof-treffer').innerHTML = hoefe.map(trefferHtml).join('');
  } catch (err) {
    status.textContent = `${err.message} Du kannst das Formular trotzdem ausfüllen.`;
  } finally {
    knopf.disabled = false;
  }
}

// Sobald die Nadel sitzt: Gibt es dort schon einen Karteneintrag? Fehler bleiben still, es ist nur eine Hilfe.
function nachbarnSuchen() {
  clearTimeout(nachbarTimer);
  if (osm) return;
  nachbarTimer = setTimeout(async () => {
    const punkt = lage;
    const hoefe = await vorhandeneHoefe(punkt, NACHBAR_KM).catch(() => []);
    if (osm || punkt !== lage) return;
    const liste = hoefe.filter((h) => !eigenerEintrag(h)).slice(0, 5);
    $('#hof-nachbarn').hidden = !liste.length;
    $('#hof-nachbarn-liste').innerHTML = liste.map(trefferHtml).join('');
  }, 700);
}

// Karteneintrag übernehmen: verknüpfen und nur leere Felder füllen. Was der Hof schon eingetippt hat, bleibt.
function uebernehmen(h) {
  const d = alsFormular(h);
  osm = d.osm;
  verknuepfungZeigen();
  const f = form.elements;
  for (const k of ['name', 'strasse', 'ort', 'oeffnungszeiten', 'website', 'telefon', 'kontaktmail', 'zahlungHinweis']) if (!f[k].value.trim()) f[k].value = d[k];
  if (!schluessel) {
    f.art.value = d.art;
    artGewaehlt(false);
    if (d.bio) f.bio.checked = true;
  }
  for (const id of schluessel ? [] : d.produkte) kategorieAnkreuzen(id);
  if (d.zahlung.length && !zahlungGewaehlt().length) zahlungZeigen(d.zahlung);
  if (d.oeffnungsplan && !zeitenPlan()) zeitenZeigen(d.oeffnungsplan);
  if (!lage) setzeLage([d.lat, d.lng]);
  meldung(schluessel ? 'Verknüpft. Bitte noch speichern. Der alte Eintrag verschwindet, sobald dein Betrieb bestätigt ist.' : 'Übernommen. Bitte prüf die Angaben und ergänze, was fehlt.');
  $('#hof-vorhanden').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function vorhandenBinden() {
  $('#hof-ort-knopf').addEventListener('click', ortSuchen);
  $('#hof-ort-suche').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ortSuchen(); } });
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mein-hof]');
    if (b) uebernehmen(gefunden[Number(b.dataset.meinHof)]);
  });
  $('#hof-loesen').addEventListener('click', () => { osm = ''; verknuepfungZeigen(); });
}

// ---------- Produkte und Tabelle ----------

// Bei Getränken und Kaminholz: Hinweis (Jugendschutz, Maße) zeigen und die passende Kategorie gleich ankreuzen.
function artGewaehlt(ankreuzen) {
  const getraenke = form.elements.art.value === 'getraenke';
  $('#hof-getraenke-hinweis').hidden = !getraenke;
  if (getraenke && ankreuzen) kategorieAnkreuzen('getraenke');
  const holz = form.elements.art.value === 'holz';
  $('#hof-holz-hinweis').hidden = !holz;
  if (holz && ankreuzen) kategorieAnkreuzen('kaminholz');
}

function produkteZeigen(gewaehlt = []) {
  $('#hof-produkte').innerHTML = PRODUKTE.map((p) => `<label class="hof-check"><input type="checkbox" name="produkte" value="${p.id}" ${gewaehlt.includes(p.id) ? 'checked' : ''}>
    <span>${p.icon} ${esc(p.label)}</span></label>`).join('');
  $('#hof-kategorien').textContent = KATEGORIE_HILFE;
}

// Die Preisliste zum direkten Bearbeiten, auch am Handy. `sortiment` enthält beim Tippen Texte, geprüft wird beim Speichern.
function tabelleZeigen(fehler = []) {
  $('#hof-tabelle-leeren').hidden = !sortiment.length;
  $('#hof-vorlage').textContent = sortiment.length ? '⬇ Meine Liste herunterladen' : '⬇ Vorlage herunterladen';
  $('#hof-tabelle-info').innerHTML = fehler.length
    ? `<span class="error">Nicht übernommen:<br>${fehler.slice(0, 6).map(esc).join('<br>')}${fehler.length > 6 ? `<br>… und ${fehler.length - 6} weitere` : ''}</span>` : '';
  const preis = (p) => (typeof p === 'number' ? p.toFixed(2).replace('.', ',') : p ?? '');
  $('#hof-preise').innerHTML = sortiment.map((r, i) => `<div class="hof-preis" data-i="${i}" role="group" aria-label="Produkt ${i + 1}">
      <input class="p-name" data-feld="produkt" maxlength="60" value="${esc(r.produkt)}" placeholder="Produkt, z. B. Eier Freiland" aria-label="Produkt">
      <input class="p-preis" data-feld="preis" inputmode="decimal" maxlength="12" value="${esc(preis(r.preis))}" placeholder="Preis €" aria-label="Preis in Euro">
      <input class="p-einheit" data-feld="einheit" maxlength="20" value="${esc(r.einheit)}" placeholder="je, z. B. 10 Stück" aria-label="Einheit">
      <select class="p-kat" data-feld="kategorie" aria-label="Kategorie"><option value="">Kategorie …</option>${PRODUKTE.map((p) => `<option value="${p.id}"${p.id === r.kategorie ? ' selected' : ''}>${p.icon} ${esc(p.label)}</option>`).join('')}</select>
      <input class="p-hinweis" data-feld="hinweis" maxlength="80" value="${esc(r.hinweis)}" placeholder="Hinweis (optional)" aria-label="Hinweis">
      <button type="button" class="ghost p-weg" data-preis-weg aria-label="Produkt entfernen" title="Produkt entfernen">✕</button>
    </div>`).join('');
  preiseZahl();
}

function preiseZahl() {
  const n = sortiment.filter((r) => String(r.produkt).trim()).length;
  $('#hof-preise-zahl').textContent = n ? `${n} ${n === 1 ? 'Produkt' : 'Produkte'} in deiner Liste.` : 'Noch keine Produkte in deiner Liste.';
  $('#hof-preis-neu').hidden = sortiment.length >= MAX_ZEILEN;
  $('#hof-preise-speichern').hidden = !schluessel;
}

function kategorieAnkreuzen(id) {
  const cb = form.querySelector(`input[name="produkte"][value="${id}"]`);
  if (cb) cb.checked = true;
}

function preiseBinden() {
  const box = $('#hof-preise');
  const aendern = (e) => {
    const i = Number(e.target.closest('[data-i]')?.dataset.i);
    const feld = e.target.dataset.feld;
    if (!feld || !sortiment[i]) return;
    sortiment[i][feld] = e.target.value;
    if (feld === 'kategorie' && e.type === 'change') kategorieAnkreuzen(e.target.value);
    if (feld === 'produkt') preiseZahl();
  };
  box.addEventListener('input', aendern);
  box.addEventListener('change', aendern);
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-preis-weg]');
    if (!b) return;
    sortiment.splice(Number(b.closest('[data-i]').dataset.i), 1);
    tabelleZeigen();
  });
  $('#hof-preis-neu').addEventListener('click', () => {
    sortiment.push({ produkt: '', preis: '', einheit: '', kategorie: '', hinweis: '' });
    tabelleZeigen();
    box.lastElementChild.querySelector('.p-name').focus();
  });
}

function vorlageLaden() {
  const { sortiment: liste, fehler } = pruefeSortiment(sortiment);
  if (fehler.length) { tabelleZeigen(fehler); return; }
  const blob = new Blob([vorlageCsv(liste)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = liste.length ? 'meine-produktliste.csv' : 'produktliste-vorlage.csv';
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
  for (const r of neu) if (r.kategorie) kategorieAnkreuzen(r.kategorie);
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

// ---------- Wochenmärkte ----------
// Je Markt: Name, Ort, Markttage und eine Uhrzeit für alle Tage. Aus der Karte gewählte Märkte bringen Tage und Zeit mit;
// haben sie je Tag andere Zeiten, bleibt der ganze Plan erhalten, solange niemand etwas ändert.

const MARKT_KM = 30;
let maerkte = [];
let marktTreffer = [];

function marktZumBearbeiten(m) {
  const w = wocheAus(m.plan || '')?.woche || {};
  const tage = TAGE.filter((t) => w[t]?.length);
  const [von, bis] = tage.length ? w[tage[0]][0] : ['08:00', '13:00'];
  return { name: m.name || '', ort: m.ort || '', osm: m.osm || '', plan: m.plan || '', tage, von, bis };
}
const planVon = (m) => m.plan || planAus(Object.fromEntries(TAGE.map((t) => [t, m.tage.includes(t) ? [[m.von, m.bis]] : []])));
const maerkteDaten = () => maerkte.map((m) => ({ name: m.name, ort: m.ort, osm: m.osm, plan: planVon(m) }));

function maerkteZeigen() {
  $('#hof-markt-liste').innerHTML = maerkte.map((m, i) => `<div class="hof-special" data-i="${i}">
      ${m.osm ? '<p class="meta small">✓ Mit dem Markt auf der Karte verknüpft</p>' : ''}
      <div class="row">
        <label class="wide">Name des Markts <input data-feld="name" maxlength="${MARKT_NAME_MAX}" value="${esc(m.name)}" placeholder="z. B. Wochenmarkt Rathausplatz"></label>
        <label class="wide">Ort <input data-feld="ort" maxlength="60" value="${esc(m.ort)}"></label>
      </div>
      <div class="hof-checks" role="group" aria-label="Markttage">${TAGE.map((t) => `<label class="hof-check"><input type="checkbox" data-tag="${t}" ${m.tage.includes(t) ? 'checked' : ''}> <span>${TAG_NAMEN[t]}</span></label>`).join('')}</div>
      <div class="row">
        <label>Von <input type="time" data-feld="von" value="${esc(m.von)}"></label>
        <label>Bis <input type="time" data-feld="bis" value="${esc(m.bis)}"></label>
      </div>
      <p class="meta small" data-markt-plan>${esc(tageText(planVon(m)))}</p>
      <button type="button" class="ghost compact danger-text" data-markt-weg="${i}">Markt entfernen</button>
    </div>`).join('');
  $('#hof-markt-neu').hidden = maerkte.length >= MAERKTE_MAX;
}

async function maerkteSuchen() {
  const status = $('#hof-maerkte-status');
  if (!lage) { status.textContent = 'Setz bitte zuerst oben die Nadel auf deinen Betrieb, dann suchen wir drumherum.'; return; }
  const knopf = $('#hof-maerkte-suchen');
  knopf.disabled = true;
  status.textContent = 'Suche Wochenmärkte …';
  try {
    const res = await fetch(`/api/hof-umkreis?lat=${lage[0]}&lon=${lage[1]}&km=${MARKT_KM}`);
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || 'Die Karte antwortet gerade nicht.');
    marktTreffer = body.maerkte || [];
    status.textContent = marktTreffer.length ? `${marktTreffer.length} Märkte im Umkreis von ${MARKT_KM} km. Tipp an, wo du stehst.` : 'Hier kennt die Karte noch keinen Wochenmarkt. Trag ihn unten selbst ein.';
    marktTrefferZeigen();
  } catch (err) {
    status.textContent = err.message;
  } finally {
    knopf.disabled = false;
  }
}

function marktTrefferZeigen() {
  const drin = new Set(maerkte.map((m) => m.osm));
  $('#hof-maerkte-treffer').innerHTML = marktTreffer.map((m, i) => (drin.has(osmAus(m.id)) ? '' : `<li><div><strong>${esc(m.name)}</strong><span class="meta small">${[ortText(m), tageText(marktPlan(m.oeffnungszeiten)), `${m.entfernungKm.toLocaleString('de-DE')} km`].filter(Boolean).map(esc).join(' · ')}</span></div>
    ${maerkte.length < MAERKTE_MAX ? `<button type="button" class="ghost compact" data-markt-dazu="${i}">Hier stehe ich</button>` : ''}</li>`)).join('');
}

function maerkteBinden() {
  $('#hof-maerkte-suchen').addEventListener('click', maerkteSuchen);
  $('#hof-markt-neu').addEventListener('click', () => {
    maerkte.push(marktZumBearbeiten({}));
    maerkteZeigen();
    $('#hof-markt-liste').lastElementChild.querySelector('[data-feld="name"]').focus();
  });
  $('#hof-maerkte-treffer').addEventListener('click', (e) => {
    const b = e.target.closest('[data-markt-dazu]');
    if (!b) return;
    const m = marktTreffer[Number(b.dataset.marktDazu)];
    maerkte.push(marktZumBearbeiten({ name: m.name, ort: m.ort || m.nahe || '', osm: osmAus(m.id), plan: marktPlan(m.oeffnungszeiten) }));
    maerkteZeigen();
    marktTrefferZeigen();
  });
  const box = $('#hof-markt-liste');
  box.addEventListener('input', (e) => {
    const zeile = e.target.closest('[data-i]');
    const m = maerkte[Number(zeile?.dataset.i)];
    if (!m) return;
    const { feld, tag } = e.target.dataset;
    if (feld) m[feld] = e.target.value;
    if (tag) m.tage = TAGE.filter((t) => (t === tag ? e.target.checked : m.tage.includes(t)));
    if (tag || feld === 'von' || feld === 'bis') m.plan = '';
    zeile.querySelector('[data-markt-plan]').textContent = tageText(planVon(m));
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-markt-weg]');
    if (!b) return;
    maerkte.splice(Number(b.dataset.marktWeg), 1);
    maerkteZeigen();
    marktTrefferZeigen();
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

// ---------- Betriebsferien und Sonderzeiten ----------

const AUSNAHME_VORSCHLAEGE = [
  { icon: '🏖', text: 'Betriebsferien', grund: 'Betriebsferien', tage: 13 },
  { icon: '❄️', text: 'Winterpause', grund: 'Winterpause', tage: 60 },
  { icon: '🚪', text: 'Tag geschlossen', grund: '', tage: 0 },
  { icon: '🕘', text: 'Andere Uhrzeiten', grund: '', tage: 0, zeiten: ['09:00', '12:00'] },
];
let ausnahmen = [];

function ausnahmenLaden(d) {
  ausnahmen = nichtVorbei(d.ausnahmen).map((a) => ({ ...a, ...(a.zeiten ? { zeiten: [...a.zeiten] } : {}) }));
  ausnahmenZeigen();
}

function ausnahmenZeigen() {
  const box = $('#hof-ausnahme-vorschlaege');
  box.innerHTML = AUSNAHME_VORSCHLAEGE.map((v, i) => `<button type="button" class="chip" data-ausnahme="${i}">${v.icon} ＋ ${esc(v.text)}</button>`).join('');
  box.hidden = ausnahmen.length >= AUSNAHMEN_MAX;
  $('#hof-ausnahme-liste').innerHTML = ausnahmen.map((a, i) => `<div class="hof-special" data-i="${i}" role="group" aria-label="Abweichung ${i + 1}">
      <div class="row">
        <label class="wide">Anlass (optional) <input data-feld="grund" maxlength="${GRUND_MAX}" value="${esc(a.grund)}" placeholder="z. B. Betriebsferien, Silvester"></label>
        <label>Dann ist <select data-feld="art"><option value="zu"${a.zeiten ? '' : ' selected'}>geschlossen</option><option value="offen"${a.zeiten ? ' selected' : ''}>zu anderen Zeiten offen</option></select></label>
      </div>
      <div class="row">
        <label>Erster Tag <input type="date" data-feld="von" value="${esc(a.von)}"></label>
        <label>Letzter Tag <input type="date" data-feld="bis" value="${esc(a.bis)}"></label>
        ${a.zeiten ? `<label>Offen von <input type="time" data-feld="ab" value="${esc(a.zeiten[0])}"></label>
        <label>bis <input type="time" data-feld="ende" value="${esc(a.zeiten[1])}"></label>` : ''}
      </div>
      <button type="button" class="ghost compact danger-text" data-ausnahme-weg>Entfernen</button>
    </div>`).join('');
}

function ausnahmenBinden() {
  $('#hof-ausnahme-vorschlaege').addEventListener('click', (e) => {
    const v = AUSNAHME_VORSCHLAEGE[Number(e.target.closest('[data-ausnahme]')?.dataset.ausnahme)];
    if (!v || ausnahmen.length >= AUSNAHMEN_MAX) return;
    const von = heute();
    ausnahmen.push({ grund: v.grund, von, bis: plusTage(von, v.tage), ...(v.zeiten ? { zeiten: [...v.zeiten] } : {}) });
    ausnahmenZeigen();
    $('#hof-ausnahme-liste').lastElementChild.querySelector('[data-feld="von"]').focus();
  });
  const box = $('#hof-ausnahme-liste');
  const von = (e) => ausnahmen[Number(e.target.closest('[data-i]')?.dataset.i)];
  box.addEventListener('input', (e) => {
    const a = von(e);
    const { feld } = e.target.dataset;
    if (!a || !feld || feld === 'art') return;
    if (feld === 'ab' || feld === 'ende') a.zeiten[feld === 'ab' ? 0 : 1] = e.target.value;
    else a[feld] = e.target.value;
  });
  box.addEventListener('change', (e) => {
    const a = von(e);
    const { feld } = e.target.dataset;
    if (!a) return;
    if (feld === 'art') {
      if (e.target.value === 'offen') a.zeiten = ['09:00', '12:00']; else delete a.zeiten;
      const i = e.target.closest('[data-i]').dataset.i;
      ausnahmenZeigen();
      box.querySelector(`[data-i="${i}"] [data-feld="art"]`).focus();
    }
    // Der letzte Tag rückt mit, wenn der erste dahinter liegt.
    if (feld === 'von' && a.von && a.bis < a.von) {
      a.bis = a.von;
      e.target.closest('[data-i]').querySelector('[data-feld="bis"]').value = a.bis;
    }
  });
  box.addEventListener('click', (e) => {
    if (!e.target.closest('[data-ausnahme-weg]')) return;
    ausnahmen.splice(Number(e.target.closest('[data-i]').dataset.i), 1);
    ausnahmenZeigen();
  });
}

// ---------- Bezahlen ----------

function zahlungZeigen(gewaehlt = []) {
  const an = zahlartenAus(gewaehlt);
  $('#hof-zahlung').innerHTML = ZAHLARTEN.map((z) => `<label class="hof-check"><input type="checkbox" name="zahlung" value="${z.id}" ${an.includes(z.id) ? 'checked' : ''}>
    <span>${z.icon} ${esc(z.name)}</span></label>`).join('');
}
const zahlungGewaehlt = () => [...form.querySelectorAll('input[name="zahlung"]:checked')].map((c) => c.value);

// ---------- Formular ----------

function formularDaten() {
  const f = form.elements;
  return {
    name: f.name.value, art: f.art.value, bio: f.bio.checked,
    strasse: f.strasse.value, plz: f.plz.value, ort: f.ort.value,
    lat: lage?.[0], lng: lage?.[1], osm,
    produkte: [...form.querySelectorAll('input[name="produkte"]:checked')].map((c) => c.value),
    mehr: f.mehr.value, sortiment, specials, feste, ausnahmen, maerkte: maerkteDaten(), zahlung: zahlungGewaehlt(), zahlungHinweis: f.zahlungHinweis.value,
    oeffnungszeiten: f.oeffnungszeiten.value, oeffnungsplan: zeitenPlan(), website: f.website.value, facebook: f.facebook.value, instagram: f.instagram.value, telefon: f.telefon.value, kontaktmail: f.kontaktmail.value,
    beschreibung: f.beschreibung.value, email: f.email.value, zustimmung: f.zustimmung.checked, fax: f.fax.value,
  };
}

function formularFuellen(d, email) {
  const f = form.elements;
  for (const k of ['name', 'art', 'strasse', 'plz', 'ort', 'mehr', 'oeffnungszeiten', 'website', 'facebook', 'instagram', 'telefon', 'kontaktmail', 'beschreibung', 'zahlungHinweis']) f[k].value = d[k] || '';
  f.bio.checked = Boolean(d.bio);
  osm = osmAus(d.osm);
  verknuepfungZeigen();
  f.email.value = email || '';
  f.zustimmung.checked = true;
  produkteZeigen(d.produkte || []);
  artGewaehlt(false);
  zeitenZeigen(d.oeffnungsplan || '');
  ausnahmenLaden(d);
  zahlungZeigen(d.zahlung);
  sortiment = (d.sortiment || []).map((r) => ({ ...r }));
  tabelleZeigen();
  specialsZeigen();
  festeZeigen();
  maerkte = (d.maerkte || []).map(marktZumBearbeiten);
  maerkteZeigen();
  if (typeof d.lat === 'number') setzeLage([d.lat, d.lng]);
}

const STATUS = {
  pruefung: ['Wird angeschaut', 'Wir schauen uns deinen Eintrag kurz an, solange ist er nicht zu sehen. Ändern kannst du ihn trotzdem.'],
  aktiv: ['Sichtbar', 'Dein Betrieb ist in der App für alle sichtbar. Änderungen erscheinen sofort nach dem Speichern.'],
  abgelehnt: ['Ausgeblendet', 'Dein Eintrag ist zurzeit nicht sichtbar. Hast du ihn überarbeitet und gespeichert, schauen wir ihn uns noch einmal an.'],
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
    ${hof.entwurf ? '<p class="meta">Diesen Betrieb hat hier anscheinend schon jemand eingetragen. Wir schauen kurz nach, bis dahin sehen Nutzer die vorige Fassung.</p>' : ''}
    ${hof.status === 'aktiv' && hof.sofortPause ? '<p class="meta"><strong>Deine Specials und Termine werden gerade geprüft</strong> und sind solange nicht zu sehen. Dein Betrieb selbst bleibt sichtbar.</p>' : ''}
    ${hof.status === 'aktiv' && !hof.sofortPause && hof.specials?.length ? `<p class="meta">🎁 ${hof.specials.length} ${hof.specials.length === 1 ? 'Special ist' : 'Specials sind'} eingetragen.</p>` : ''}
    <p class="meta small">Zuletzt geändert: ${new Date(hof.updatedAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</p>
    ${bestaetigungBox(hof)}
    ${hofSeiteBox(hof)}`;
  hofSeiteBinden(el);
  bestaetigungBinden(el);
  $('#hof-titel').textContent = 'Deinen Eintrag verwalten';
  $('#hof-intro').textContent = 'Hier änderst du deinen Eintrag: Produkte, Preise, Saison-Specials, Öffnungszeiten, Betriebsferien, Zahlungsarten und Kontakt. Speichern genügt, dann sehen es alle.';
  document.querySelector('.hof-schritte').hidden = true;
  $('#hof-senden').textContent = 'Änderungen speichern';
  $('#hof-loeschen').hidden = false;
}

// „Bestätigter Erzeuger“: Link auf die eigene Webseite setzen und prüfen lassen. Ohne Webseite ruft der Betreiber an.
function bestaetigungBox(hof) {
  if (hof.status === 'abgelehnt') return '';
  if (hof.bestaetigt) {
    return `<div class="hof-seite-box"><h4>✓ Bestätigter Erzeuger</h4>
      <p class="meta">Alle sehen das Häkchen an deinem Eintrag. Änderst du den Namen, den Ort, den Karteneintrag oder die Lage um mehr als einen Kilometer, musst du dich neu bestätigen.</p></div>`;
  }
  const code = `<a href="${hauptadresse(location.origin)}${hofPfad({ id: hof.id, name: hof.daten.name })}">Finde uns auf Goldroute</a>`;
  return `<div class="hof-seite-box" id="bestaetigen">
      <h4>Hol dir das Häkchen „Bestätigter Erzeuger“</h4>
      <p class="meta">Bis dahin steht an deinem Eintrag „noch nicht bestätigt“${hof.daten.osm ? ', und der alte Karteneintrag bleibt daneben stehen' : ''}. So kann sich niemand als dein Betrieb ausgeben.</p>
      ${hof.webFund ? '<p class="meta"><strong>Wir haben den Link auf deiner Webseite gefunden</strong> und vergleichen sie noch kurz mit deinem Betrieb. Du musst nichts mehr tun.</p>' : `
      <p class="meta"><strong>Mit eigener Webseite:</strong> Setz diesen Link auf deine Startseite, oder bitte den, der sie betreut. Dann tipp auf „Jetzt prüfen“.
        Hast du die Preisliste mit dem Einbau-Code schon auf der Startseite, genügt das auch.</p>
      <textarea class="hof-einbau-code" readonly rows="5" aria-label="Link für deine Webseite">${esc(code)}</textarea>
      <div class="row">
        <button type="button" class="ghost compact" data-bestaetigung-kopieren>Link kopieren</button>
        <button type="button" class="primary compact" data-bestaetigung-pruefen>Jetzt prüfen</button>
      </div>
      <p class="meta small" data-bestaetigung-meldung role="status" aria-live="polite"></p>
      <p class="meta"><strong>Ohne Webseite:</strong> Du musst nichts tun. Wir rufen dich an, sobald wir Zeit haben.</p>`}
    </div>`;
}

function bestaetigungBinden(el) {
  const box = el.querySelector('#bestaetigen');
  const feld = box?.querySelector('textarea');
  if (!feld) return;
  box.querySelector('[data-bestaetigung-kopieren]').addEventListener('click', async (e) => {
    const knopf = e.currentTarget;
    try { await navigator.clipboard.writeText(feld.value); knopf.textContent = 'Kopiert ✓'; } catch { feld.select(); }
  });
  box.querySelector('[data-bestaetigung-pruefen]').addEventListener('click', async (e) => {
    const knopf = e.currentTarget;
    const ausgabe = box.querySelector('[data-bestaetigung-meldung]');
    knopf.disabled = true;
    ausgabe.className = 'meta small';
    ausgabe.textContent = 'Wir sehen auf deiner Webseite nach …';
    try {
      const r = await api('/api/hoefe/eintrag', { webseitePruefen: true });
      if (r.ergebnis !== 'nein') { statusZeigen(r.hof); meldung(r.text); return; }
      ausgabe.textContent = r.text;
    } catch (err) {
      ausgabe.textContent = err.message;
      ausgabe.classList.add('error');
    }
    knopf.disabled = false;
  });
}

// Eigene Hof-Seite und Druckvorlagen. Die Druckvorlagen gibt es immer, die Seite nur bei sichtbaren Höfen.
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
  const url = `${hauptadresse(location.origin)}${hofPfad({ id: hof.id, name: hof.daten.name })}`;
  const druck = `<h4>🖨 Dein QR-Code zum Ausdrucken</h4>
      <p class="meta">Fertige Vorlagen mit deinem eigenen QR-Code. Kunden scannen ihn und sehen deine aktuellen Preise und Specials.
        Öffnen, dann „Drucken“ oder „Als PDF sichern“.${hof.status === 'pruefung' ? ' Du kannst schon jetzt drucken: Solange wir schauen, zeigt der Code „Hier entsteht gerade eine Erzeuger-Seite“.' : ''}</p>
      <div class="row">
        <button type="button" class="ghost compact" data-druck="a4">Aushang A4</button>
        <button type="button" class="ghost compact" data-druck="aufsteller">Tischaufsteller</button>
        <button type="button" class="ghost compact" data-druck="aufkleber">Aufkleber „Wir sind dabei“</button>
      </div>
      ${scansText()}
      ${druckAnfrageHtml(hof)}`;
  if (hof.status !== 'aktiv') {
    return `<div class="hof-seite-box">${druck}
      <p class="meta">🌐 Sobald dein Betrieb sichtbar ist, bekommst du hier außerdem deine <strong>eigene Erzeuger-Seite</strong> und einen Einbau-Code für deine Webseite, kostenlos.</p></div>`;
  }
  return `<div class="hof-seite-box">
      <h4>🌐 Deine eigene Erzeuger-Seite</h4>
      <p class="meta">Deine Produkte, Preise, Specials, Öffnungszeiten und eine Karte mit Route, immer auf dem Stand deines Eintrags.
        Zum Weitergeben, für Social Media oder Visitenkarten.</p>
      <input class="hof-link" readonly value="${esc(url)}" aria-label="Adresse deiner Erzeuger-Seite">
      <div class="row">
        <a class="primary compact button" href="${esc(url)}" target="_blank" rel="noopener">Seite ansehen</a>
        <button type="button" class="ghost compact" data-seite-kopieren>Link kopieren</button>
        <a class="ghost compact button" href="${esc(url)}/qr.svg" download>QR-Code als Bild</a>
      </div>
      <details class="hof-einbau">
        <summary>Auf deiner eigenen Webseite einbauen</summary>
        <p class="meta">Hast du schon eine Webseite? Kopier diesen Code dorthin, wo deine Produkte stehen sollen (bei WordPress, Jimdo, Wix & Co. als „HTML“- oder „Code“-Baustein).
          Dann zeigt deine Webseite immer deine aktuelle Preisliste und deine Specials. Pflegen musst du nur noch hier.</p>
        <textarea class="hof-einbau-code" readonly rows="5" aria-label="Einbau-Code">${esc(einbauCode(hauptadresse(location.origin), { id: hof.id, name: hof.daten.name }))}</textarea>
        <div class="row">
          <button type="button" class="ghost compact" data-einbau-kopieren>Code kopieren</button>
          <a class="ghost compact button" href="${esc(url)}/einbetten" target="_blank" rel="noopener">Vorschau</a>
        </div>
      </details>
      ${hof.entwurf ? '<p class="meta small">Die Seite zeigt noch die vorige Fassung.</p>' : ''}
    </div>
    <div class="hof-seite-box">${druck}</div>`;
}

// Druckvorlage holen (mit dem Bearbeitungsschlüssel) und in einem neuen Fenster zeigen.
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

function fertigZeigen(s, neu, hof) {
  const link = linkAusSchluessel(s);
  const email = form.elements.email.value.trim();
  const mail = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Mein Bearbeitungslink für die Goldroute')}&body=${encodeURIComponent(`Mit diesem Link kann ich meinen Eintrag ändern oder löschen. Nicht weitergeben!\n\n${link}`)}`;
  const el = $('#hof-fertig');
  el.hidden = false;
  el.innerHTML = `<p class="eyebrow">${neu ? 'Geschafft' : 'Gespeichert'}</p>
    <h3>${neu ? 'Danke! Dein Betrieb ist eingetragen.' : 'Deine Änderung ist gespeichert.'}</h3>
    <p>${hof.status === 'aktiv' && !hof.entwurf ? (neu ? 'Er ist ab sofort in der App für alle sichtbar.' : 'Alle sehen sie jetzt, spätestens in etwa einer Minute.') : 'Wir schauen kurz darauf, dann ist alles sichtbar. Den Stand siehst du oben auf dieser Seite.'}</p>
    <p><strong>Dein persönlicher Bearbeitungslink.</strong> Damit änderst du später alles selbst. Bitte gut aufheben und nicht weitergeben.
      Dieses Gerät merkt ihn sich, aber auf anderen Geräten brauchst du den Link. Wie du Preise und Specials pflegst, steht in der <a href="/hof-anleitung.html" target="_blank">Anleitung für Erzeuger</a>.</p>
    <input class="hof-link" readonly value="${esc(link)}" aria-label="Bearbeitungslink">
    <div class="row">
      <button type="button" class="primary compact" data-kopieren>Link kopieren</button>
      <a class="ghost compact button" href="${esc(mail)}">Link an mich mailen</a>
      ${navigator.share ? '<button type="button" class="ghost compact" data-teilen>Teilen …</button>' : ''}
    </div>`;
  el.querySelector('[data-kopieren]').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(link); e.target.textContent = 'Kopiert ✓'; } catch { el.querySelector('.hof-link').select(); }
  });
  el.querySelector('[data-teilen]')?.addEventListener('click', () => navigator.share({ title: 'Mein Betrieb in der Goldroute', url: link }).catch(() => {}));
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function absenden(e) {
  e.preventDefault();
  const daten = formularDaten();
  if (!daten.zustimmung) { meldung('Bitte bestätige die Bedingungen für Erzeuger.', true); return; }
  const { fehler } = pruefeSortiment(sortiment);
  if (fehler.length) { tabelleZeigen(fehler); $('#hof-tabelle-info').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  if (!lage) { meldung('Bitte zeig uns auf der Karte, wo dein Betrieb liegt.', true); karte(); return; }
  const button = $('#hof-senden');
  button.disabled = true;
  meldung('Speichere …');
  try {
    if (schluessel) {
      const { hof } = await api('/api/hoefe/eintrag', daten);
      sortiment = ((hof.entwurf || hof.daten).sortiment || []).map((r) => ({ ...r }));
      tabelleZeigen();
      specials = (hof.specials || []).map((sp) => ({ ...sp }));
      specialsZeigen();
      feste = (hof.feste || []).map((f) => ({ ...f, bis: f.bis === f.datum ? '' : f.bis }));
      festeZeigen();
      ausnahmenLaden(hof.entwurf || hof.daten);
      statusZeigen(hof);
      meldung('');
      fertigZeigen(schluessel, false, hof);
    } else {
      const res = await api('/api/hoefe', daten);
      schluessel = res.schluessel;
      merken(schluessel);
      history.replaceState(null, '', `#b=${schluessel}`);
      meldung('');
      fertigZeigen(schluessel, true, res);
      await laden();
    }
  } catch (err) {
    meldung(err.message, true);
    $('#hof-meldung').scrollIntoView({ behavior: 'smooth', block: 'center' });
  } finally {
    button.disabled = false;
  }
}

async function loeschen() {
  if (!confirm('Deinen Eintrag wirklich aus der App löschen? Das lässt sich nicht rückgängig machen.')) return;
  try {
    await api('/api/hoefe/eintrag', { loeschen: true });
    merken(null);
    schluessel = null;
    history.replaceState(null, '', location.pathname);
    form.hidden = true;
    $('#hof-status').hidden = false;
    $('#hof-status').innerHTML = '<h3>Gelöscht</h3><p>Dein Betrieb ist aus der App entfernt. Du kannst dich jederzeit neu eintragen.</p><p><a href="/hof-eintragen.html">Neu eintragen</a></p>';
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
      meldung('Dieser Bearbeitungslink gilt nicht (mehr). Du kannst deinen Betrieb neu eintragen.', true);
    } else meldung(err.message, true);
  }
}

function init() {
  produkteZeigen();
  tabelleZeigen();
  preiseBinden();
  specialsZeigen();
  specialsBinden();
  festeZeigen();
  festeBinden();
  maerkteZeigen();
  maerkteBinden();
  zeitenBinden();
  ausnahmenZeigen();
  ausnahmenBinden();
  zahlungZeigen();
  vorhandenBinden();
  karte();
  $('#hof-suchen').addEventListener('click', adresseSuchen);
  $('#hof-standort').addEventListener('click', standortNehmen);
  $('#hof-vorlage').addEventListener('click', vorlageLaden);
  $('#hof-datei').addEventListener('change', (e) => { dateiLesen(e.target.files[0]); e.target.value = ''; });
  $('#hof-tabelle-leeren').addEventListener('click', () => { sortiment = []; tabelleZeigen(); });
  $('#hof-loeschen').addEventListener('click', loeschen);
  form.addEventListener('submit', absenden);
  form.elements.art.addEventListener('change', () => artGewaehlt(true));
  // Link für Getränke-Erzeuger: /hof-eintragen?art=getraenke wählt die Art schon aus.
  const art = new URLSearchParams(location.search).get('art');
  if (EINTRAG_ARTEN.includes(art)) form.elements.art.value = art;
  artGewaehlt(true);
  schluessel = gemerkt();
  if (schluessel) laden();
}

init();
