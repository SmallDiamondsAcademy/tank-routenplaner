// Marktsuche im Reiter „Beutezug“: „Wo ist morgen Markt in meiner Nähe?“ Ort oder Standort, Tag und Umkreis wählen,
// die Wochenmärkte erscheinen auf der Karte und als Liste. „Hinfahren“ übernimmt den Markt in die Routenplanung.
// Gespeichert werden nur eingetippter Ort und Umkreis auf diesem Gerät, nie der GPS-Standort.
import { marktHtml } from './hoflaeden.js';
import { maerkteAm, suchTag, terminText, istFeiertag } from './hof-maerkte.js';
import { ortText } from './hof-arten.js';
import { oeffnungDeutsch } from './hof-core.js';
import { holeStandort, standortFehlerText } from './geo-hilfe.js';
import { hilfeKnopf } from './hilfe-inhalt.js';
import { ergaenzeLaden, ladenHinweisHtml, schalterHtml } from './laden.js';

const KEY = 'tankplaner-markt';
const UMKREIS = [5, 10, 20, 30];
const ERSTE = 8; // so viele Märkte in der Liste, dann „Alle anzeigen“
const WANN = { heute: 'Heute', morgen: 'Morgen', samstag: 'Samstag', datum: 'Anderer Tag' };
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tagText = (d) => d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const isoTag = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

let gps = null; // { label, coord, fromGps } aus „Mein Standort“
let treffer = null; // { ort, km, maerkte } der letzten Suche; ein anderer Tag braucht keine neue Anfrage
let alle = false;
let map = null;
let marker = new Map();
let lauf = 0;

export function setupMarktsuche() {
  const el = $('#markt');
  if (!el) return;
  const saved = laden();
  const vorgabe = new Date().getHours() >= 17 ? 'morgen' : 'heute'; // abends sind die Märkte vorbei
  el.innerHTML = `
    <h2><span class="h-icon" aria-hidden="true">🥕</span> Wochenmarkt finden ${hilfeKnopf('markt')}</h2>
    <p class="meta">Wo ist heute, morgen oder am Samstag Markt? Such nach Ort und Tag, und fahr direkt hin.</p>
    <form id="markt-form" class="tour-form">
      <div class="markt-start">
        <label>Ort <input name="ort" placeholder="z. B. Bochum" autocomplete="address-level2" value="${esc(saved.ort || '')}"></label>
        <button type="button" class="ghost compact" data-markt-gps>📍 Mein Standort</button>
      </div>
      <fieldset class="genuss-wahl"><legend>Wann?</legend>
        ${Object.entries(WANN).map(([id, t]) => `<label class="hof-check"><input type="radio" name="wann" value="${id}" ${id === vorgabe ? 'checked' : ''}> <span>${t}</span></label>`).join('')}
      </fieldset>
      <label data-markt-datum hidden>Datum <input type="date" name="datum"></label>
      <label>Umkreis
        <select name="km">${UMKREIS.map((k) => `<option value="${k}" ${k === (saved.km || 10) ? 'selected' : ''}>${k} km</option>`).join('')}</select>
      </label>
      <button type="submit" class="primary">Märkte suchen</button>
    </form>
    <p id="markt-status" class="meta" role="status" aria-live="polite"></p>
    <div id="markt-result" hidden></div>`;

  const form = $('#markt-form');
  const f = form.elements;
  f.ort.addEventListener('input', () => { gps = null; });
  form.addEventListener('change', (e) => {
    if (e.target.name !== 'wann' && e.target.name !== 'datum') return;
    const datum = f.wann.value === 'datum';
    el.querySelector('[data-markt-datum]').hidden = !datum;
    f.datum.min = isoTag(new Date());
    if (datum && !f.datum.value) f.datum.value = isoTag(suchTag('morgen'));
    if (treffer) { alle = false; zeige(); }
  });
  el.querySelector('[data-markt-gps]').addEventListener('click', () => standort(form));
  form.addEventListener('submit', (e) => { e.preventDefault(); suche(form); });
  $('#markt-result').addEventListener('click', (e) => klick(e, form));
  window.addEventListener('tankplaner:laden', async () => {
    const t = treffer;
    if (!t) return;
    await ergaenzeLaden(t.maerkte);
    if (treffer === t) zeige();
  });
  // Die Karte kennt ihre Größe erst, wenn der Reiter sichtbar ist.
  window.addEventListener('tankplaner:tab', (e) => { if (e.detail === 'einkauf' && map) setTimeout(() => map?.invalidateSize(), 0); });
}

function standort(form) {
  status('Bestimme deinen Standort …');
  holeStandort().then((pos) => {
    gps = { label: 'Mein Standort', country: '', coord: [pos.coords.longitude, pos.coords.latitude], fromGps: true };
    form.elements.ort.value = gps.label;
    suche(form);
  }, (err) => status(standortFehlerText(err), true));
}

async function suche(form) {
  const text = form.elements.ort.value.trim();
  if (!gps && !text) return status('Gib einen Ort ein oder nimm deinen Standort.', true);
  const km = Number(form.elements.km.value);
  sichern({ ort: gps ? '' : text, km });
  const nr = ++lauf;
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  try {
    status('Suche Wochenmärkte …');
    const ort = gps || await findeOrt(text);
    const { maerkte } = await getJson(`/api/maerkte?lat=${ort.coord[1].toFixed(2)}&lon=${ort.coord[0].toFixed(2)}&km=${km}`);
    await ergaenzeLaden(maerkte);
    if (nr !== lauf) return; // inzwischen neu gesucht
    treffer = { ort, km, maerkte };
    alle = false;
    status('');
    zeige();
    $('#markt-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    if (nr !== lauf) return;
    treffer = null;
    leereKarte();
    $('#markt-result').hidden = true;
    status(err.message, true);
  } finally {
    if (nr === lauf) button.disabled = false;
  }
}

function zeige() {
  const f = $('#markt-form').elements;
  const now = new Date();
  const tag = suchTag(f.wann.value, f.datum.value, now);
  const out = $('#markt-result');
  leereKarte();
  if (!tag) {
    out.hidden = true;
    return status('Wähle einen Tag ab heute.', true);
  }
  status('');
  const { ort, km, maerkte } = treffer;
  const { offen, vorbei, unklar } = maerkteAm(maerkte, tag, now);
  const sichtbar = alle ? offen : offen.slice(0, ERSTE);
  const groesser = UMKREIS.find((k) => k > km);
  out.innerHTML = `
    <h3>${offen.length ? `${offen.length} ${offen.length === 1 ? 'Markt' : 'Märkte'}` : 'Kein Markt'} am ${esc(tagText(tag))}</h3>
    <p class="meta">Bis ${km} km um ${ort.fromGps ? 'deinen Standort' : esc(ort.label)}, das Nächste zuerst.${vorbei.length ? ` ${vorbei.length === 1 ? 'Ein Markt ist' : `${vorbei.length} Märkte sind`} heute schon vorbei.` : ''}</p>
    ${hinweisHtml(tag, offen.length)}
    ${offen.length ? schalterHtml() : ''}
    ${offen.length ? '<div id="markt-map" aria-label="Karte der Märkte"></div>' : ''}
    ${offen.length ? `<ul class="hof-list">${sichtbar.map((m) => `<li>${marktHtml(m, { now,
      lage: `<p class="meta">ca. ${m.entfernungKm.toLocaleString('de-DE')} km entfernt${m.termin.feiertag ? ' · Feiertag, vorher nachfragen' : ''}</p>`,
      knoepfe: `<div class="hof-tipp-btns"><button type="button" class="primary compact" data-markt-hin="${esc(m.id)}">Hinfahren</button>
        <button type="button" class="ghost compact" data-markt-karte="${esc(m.id)}">Auf der Karte</button></div>` })}</li>`).join('')}</ul>` : ''}
    ${offen.length > sichtbar.length ? `<button type="button" class="ghost compact" data-markt-alle>Alle ${offen.length} Märkte anzeigen</button>` : ''}
    ${!offen.length ? `<p>An diesem Tag ist hier kein ${vorbei.length ? 'weiterer ' : ''}Markt eingetragen. Versuch einen anderen Tag${groesser ? ' oder einen größeren Umkreis' : ''}.</p>` : ''}
    ${!offen.length && groesser ? `<button type="button" class="ghost compact" data-markt-km="${groesser}">Bis ${groesser} km suchen</button>` : ''}
    ${unklar.length ? `<details><summary>${unklar.length === 1 ? 'Ein weiterer Markt' : `${unklar.length} weitere Märkte`} ohne genaue Markttage</summary>
      <ul class="meta">${unklar.map((m) => `<li>${esc(m.name)}${ortText(m) ? `, ${esc(ortText(m))}` : ''}${m.oeffnungszeiten ? `: ${esc(oeffnungDeutsch(m.oeffnungszeiten))}` : ''}</li>`).join('')}</ul></details>` : ''}
    <p class="meta small">Markttage aus OpenStreetMap und von Erzeugern, ohne Gewähr. Nicht jeder Markt ist eingetragen.</p>
    ${ladenHinweisHtml()}`;
  out.hidden = false;
  if (offen.length) zeichne(offen, ort, now);
}

// An Feiertagen fallen Märkte oft aus oder werden verlegt. Dann gleich den nächsten normalen Tag anbieten.
function hinweisHtml(tag, anzahl) {
  if (!anzahl) return '';
  if (istFeiertag(tag)) {
    const d = new Date(tag);
    do d.setDate(d.getDate() + 7); while (istFeiertag(d));
    return `<div class="markt-feiertag"><p><strong>Das ist ein Feiertag.</strong> Viele Märkte fallen dann aus oder werden auf einen anderen Tag verlegt. Du siehst hier die üblichen Zeiten.</p>
      <button type="button" class="ghost compact" data-markt-tag="${isoTag(d)}">Stattdessen ${esc(tagText(d))}</button></div>`;
  }
  if (tag.getMonth() === 11 && [24, 31].includes(tag.getDate())) {
    return `<div class="markt-feiertag"><p><strong>${tag.getDate() === 24 ? 'Heiligabend' : 'Silvester'}:</strong> Manche Märkte schließen früher oder fallen aus. Du siehst hier die üblichen Zeiten.</p></div>`;
  }
  return '';
}

function klick(e, form) {
  const d = e.target.closest('button')?.dataset;
  if (!d || !treffer) return;
  const f = form.elements;
  if (d.marktAlle != null) { alle = true; zeige(); }
  else if (d.marktKm) { f.km.value = d.marktKm; suche(form); }
  else if (d.marktTag) {
    f.datum.value = d.marktTag;
    f.wann.value = 'datum';
    f.datum.dispatchEvent(new Event('change', { bubbles: true }));
  } else if (d.marktKarte) {
    const m = marker.get(d.marktKarte);
    if (!m) return;
    map.setView(m.getLatLng(), 14, { animate: false }); // sonst schneidet die laufende Bewegung das Fenster ab
    m.openPopup();
    map.getContainer().scrollIntoView({ behavior: 'smooth', block: 'center' });
  } else if (d.marktHin) {
    const m = treffer.maerkte.find((x) => x.id === d.marktHin);
    if (m) window.dispatchEvent(new CustomEvent('tankplaner:ziel', { detail: { label: [m.name, ortText(m)].filter(Boolean).join(', '), coord: [m.lng, m.lat], start: treffer.ort } }));
  }
}

function leereKarte() {
  map?.remove();
  map = null;
  marker = new Map();
}

function zeichne(maerkte, ort, now) {
  if (!window.L) return;
  map = L.map('markt-map');
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
  const items = [L.circleMarker([ort.coord[1], ort.coord[0]], { radius: 8, color: '#fff', weight: 3, fillColor: '#112620', fillOpacity: 1 }).bindPopup(esc(ort.label))];
  for (const m of maerkte) {
    const pin = L.marker([m.lat, m.lng], {
      title: m.name,
      icon: L.divIcon({ className: '', html: '<span class="pin hof-pin markt">🥕</span>', iconSize: null, iconAnchor: [0, 0] }),
    }).bindPopup(`<strong>🥕 ${esc(m.name)}</strong><br>${ortText(m) ? `${esc(ortText(m))}<br>` : ''}${esc(terminText(m.termin, now))}
      <br><button type="button" class="primary compact" data-markt-hin="${esc(m.id)}">Hinfahren</button>`);
    marker.set(m.id, pin);
    items.push(pin);
  }
  map.fitBounds(L.featureGroup(items).addTo(map).getBounds(), { padding: [30, 30], maxZoom: 14 });
}

async function findeOrt(text) {
  const body = await getJson(`/api/geocode?q=${encodeURIComponent(text)}`);
  if (!body.results?.length) throw new Error(`„${text}“ wurde nicht gefunden.`);
  return body.results[0];
}

async function getJson(url) {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Die Marktsuche ist gerade nicht erreichbar. Versuch es gleich noch einmal.');
  return body;
}

function status(text, bad = false) {
  const el = $('#markt-status');
  el.textContent = text;
  el.classList.toggle('bad', bad);
}

function laden() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
}

function sichern(v) {
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* privater Modus */ }
}
