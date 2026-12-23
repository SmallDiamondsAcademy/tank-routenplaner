// Genussrouten: Ausflug für einen halben Tag, einen Tag oder das Wochenende. Verbindet besondere Hofläden
// (Saison-Specials, Hoffeste, eigene Preisliste) mit Unternehmungen in der Nähe (Aussicht, Burg, Museum, See,
// Natur) zu einer Rundfahrt mit Uhrzeiten. Start per Live-Fahrt oder Probefahrt.
// Gespeichert wird nur auf diesem Gerät: eingetippter Startort, Dauer, Tag und Interessen (nie der GPS-Standort).
import { artIcon } from './hof-arten.js';
import { ARTEN, DAUER, planeGenussroute, regionenBei } from './genuss-core.js';
import { bestaetigtSchild, fahrtkosten, oeffnungDeutsch, zeitenText, statusZeile } from './hof-core.js';
import { hoefeMitFesten, festZeile } from './hof-feste.js';
import { REGIONEN, TEILE } from './regionen.js';
import { specialBoxHtml, festBoxHtml } from './hoflaeden.js';
import { loadAuto } from './auto.js';
import { holeStandort, standortFehlerText } from './geo-hilfe.js';
import { startGenuss } from './live.js';
import { kontaktHtml } from './hof-kontakt.js';
import { hofPfad } from './hof-seite-core.js';

export const GENUSS_KEY = 'tankplaner-genuss';
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const kmText = (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });
const WOCHENTAG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const WANN = { heute: 'Heute', samstag: 'Samstag', sonntag: 'Sonntag' };

const STANDORT = 'standort'; // Auswahl „Aktueller Standort“ in der Gegend-Liste, wird nicht gespeichert
let gpsStart = null; // { label, coord } aus „Mein Standort“
let ergebnis = null; // { start, tage: [{ ...plan, route }] }
let karten = [];

export function setupGenuss() {
  const el = $('#genuss');
  if (!el) return;
  const saved = loadSaved();
  const interessen = new Set(saved.interessen || Object.keys(ARTEN));
  el.innerHTML = `
    <h2><span class="h-icon" aria-hidden="true">🍯</span> Genussrouten</h2>
    <p class="meta">Nicht wissen, was man unternehmen soll? Die App stellt dir einen Ausflug zusammen: besondere Hofläden mit Spezialitäten der Region,
      Hoffesten und Saison-Specials, dazu Aussichtspunkte, Burgen, Museen, Seen und Natur in der Nähe. Als Rundfahrt mit Uhrzeiten, los geht's per Live-Fahrt.</p>
    <form id="genuss-form" class="tour-form genuss-form">
      <label>Start und Ziel <input name="start" placeholder="z. B. deine Adresse oder ein Ort" autocomplete="street-address" value="${esc(saved.start || '')}"></label>
      <div class="row genuss-start-knoepfe">
        <button type="button" class="ghost compact" data-genuss-gps>📍 Mein Standort</button>
        <label class="genuss-region">oder eine Gegend entdecken
          <select name="region"><option value="">wählen …</option><option value="${STANDORT}">📍 Aktueller Standort</option>${gegendenHtml(saved.region)}</select>
        </label>
      </div>
      <fieldset class="genuss-wahl"><legend>Wie lange?</legend>
        ${Object.entries(DAUER).map(([id, d]) => `<label class="hof-check"><input type="radio" name="dauer" value="${id}" ${(saved.dauer || 'tag') === id ? 'checked' : ''}> <span>${esc(d.label)}</span></label>`).join('')}
      </fieldset>
      <fieldset class="genuss-wahl" data-genuss-wann><legend>Wann?</legend>
        ${Object.entries(WANN).map(([id, t]) => `<label class="hof-check"><input type="radio" name="wann" value="${id}" ${(saved.wann || 'samstag') === id ? 'checked' : ''}> <span>${t}</span></label>`).join('')}
      </fieldset>
      <fieldset class="genuss-wahl"><legend>Was magst du unterwegs?</legend>
        ${Object.entries(ARTEN).map(([id, a]) => `<label class="hof-check"><input type="checkbox" name="interesse" value="${id}" ${interessen.has(id) ? 'checked' : ''}> <span>${a.icon} ${esc(a.label)}</span></label>`).join('')}
      </fieldset>
      <button type="submit" class="primary">Genussroute planen</button>
    </form>
    <p id="genuss-status" class="meta" role="status" aria-live="polite"></p>
    <div id="genuss-result" hidden></div>`;

  const form = el.querySelector('#genuss-form');
  const wannBox = el.querySelector('[data-genuss-wann]');
  const dauerWechsel = () => { wannBox.hidden = form.elements.dauer.value === 'wochenende'; };
  form.addEventListener('change', (e) => { if (e.target.name === 'dauer') dauerWechsel(); });
  dauerWechsel();
  form.elements.start.addEventListener('input', () => { gpsStart = null; if (form.elements.start.value || form.elements.region.value === STANDORT) form.elements.region.value = ''; });
  form.elements.region.addEventListener('change', () => {
    if (form.elements.region.value === STANDORT) { useGps(form); return; }
    if (!form.elements.region.value && gpsStart) { form.elements.start.value = ''; gpsStart = null; }
    if (form.elements.region.value) { form.elements.start.value = ''; gpsStart = null; status(''); }
  });
  el.querySelector('[data-genuss-gps]').addEventListener('click', () => useGps(form));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    plan(form);
  });
  el.querySelector('#genuss-result').addEventListener('click', onResultClick);
}

function gegendenHtml(gewaehlt) {
  return TEILE.map((teil) => `<optgroup label="${esc(teil)}">${REGIONEN.filter((r) => r.teil === teil)
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    .map((r) => `<option value="${esc(r.id)}" ${gewaehlt === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</optgroup>`).join('');
}

function useGps(form) {
  const f = form.elements;
  if (!navigator.geolocation) {
    f.region.value = '';
    return status('Dein Gerät gibt keinen Standort heraus.', true);
  }
  gpsStart = null;
  f.start.value = '';
  f.region.value = STANDORT;
  status('Bestimme deinen Standort …');
  holeStandort().then(
    (pos) => {
      if (f.region.value !== STANDORT) return; // inzwischen etwas anderes gewählt
      gpsStart = { label: 'Mein Standort', coord: [pos.coords.longitude, pos.coords.latitude] };
      f.start.value = 'Mein Standort';
      status('');
    },
    (err) => {
      if (f.region.value !== STANDORT) return;
      f.region.value = '';
      status(standortFehlerText(err), true);
    },
  );
}

async function startOrt(form) {
  if (gpsStart) return gpsStart;
  if (form.elements.region.value === STANDORT) throw new Error('Dein Standort wird noch bestimmt. Tippe gleich noch einmal auf „Genussroute planen“.');
  const region = REGIONEN.find((r) => r.id === form.elements.region.value);
  if (region) return { label: region.name, coord: [region.lng, region.lat], region: true };
  const text = form.elements.start.value.trim();
  if (!text) throw new Error('Gib einen Startort ein, nimm deinen Standort oder wähle eine Gegend.');
  const body = await getJson(`/api/geocode?q=${encodeURIComponent(text)}`);
  if (!body.results?.length) throw new Error(`„${text}“ wurde nicht gefunden.`);
  return body.results[0];
}

async function plan(form) {
  const out = $('#genuss-result');
  const f = form.elements;
  const dauer = f.dauer.value || 'tag';
  const wann = f.wann.value || 'samstag';
  const interessen = new Set([...form.querySelectorAll('input[name="interesse"]:checked')].map((c) => c.value));
  saveSaved({ start: gpsStart ? '' : f.start.value.trim(), region: f.region.value === STANDORT ? '' : f.region.value, dauer, wann, interessen: [...interessen] });
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  out.hidden = true;
  try {
    status('Suche den Startort …');
    const start = await startOrt(form);
    const auto = loadAuto();
    const d = DAUER[dauer];
    status('Suche besondere Hofläden und schöne Ziele in der Gegend …');
    const data = await getJson(`/api/genuss?lat=${start.coord[1]}&lon=${start.coord[0]}&km=${d.km}&fuel=${auto.fuel}`);
    const tage = planeGenussroute({ start: start.coord, hoefe: data.hoflaeden || [], ziele: data.ziele || [], wann, dauer, interessen });
    if (tage.every((t) => !t.stopps.length)) {
      status('');
      out.innerHTML = `<p>Rund um ${esc(start.label)} hat die App für diese Auswahl nichts Passendes gefunden. Versuch „Ganzer Tag“ oder mehr Interessen.</p>`;
      out.hidden = false;
      return;
    }
    status('Berechne die Strecke …');
    for (const t of tage) {
      if (!t.stopps.length) continue;
      try {
        t.route = await getJson('/api/route', { start: start.coord, end: start.coord, via: t.stopps.map((s) => [s.item.lng, s.item.lat]) });
      } catch {
        t.route = null; // ohne echte Strecke bleibt die Schätzung
      }
    }
    ergebnis = { start, tage, auto, sprit: data.sprit, alle: data.hoflaeden || [], fehlt: data.fehlt || [], dauer };
    status('');
    render();
  } catch (err) {
    status(err.message, true);
  } finally {
    button.disabled = false;
  }
}

const tagName = (datum) => {
  const d = new Date(`${datum}T12:00:00`);
  return `${WOCHENTAG[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}.`;
};

function stoppHtml(s) {
  const it = s.item;
  if (s.typ === 'hof') {
    const offen = s.offen === true ? '<span class="badge good">offen</span>' : s.offen === false ? '<span class="badge">evtl. zu</span>' : '';
    return `<li class="genuss-stopp genuss-hof">
      <div class="genuss-zeit">${esc(s.ankunft)}</div>
      <div>
        <div class="hof-head"><strong>${artIcon(it)} ${it.eingetragen ? `<a href="${esc(hofPfad({ id: it.id.replace(/^hof-/, ''), name: it.name }))}" target="_blank" rel="noopener">${esc(it.name)}</a>` : esc(it.name)}</strong>
          ${it.bio ? '<span class="badge good">Bio</span>' : ''} ${bestaetigtSchild(it)} ${offen}</div>
        ${s.gruende?.filter((g) => !/^[🎁🎪]/u.test(g)).length ? `<div class="meta">${esc(s.gruende.filter((g) => !/^[🎁🎪]/u.test(g)).slice(0, 3).join(' · '))}</div>` : ''}
        ${specialBoxHtml(it)}${festBoxHtml(it)}
        ${it.mehr ? `<div class="meta">Spezialitäten: ${esc(it.mehr)}</div>` : ''}
        ${zeitenText(it) ? `<div class="meta">Geöffnet: ${esc(zeitenText(it))}${statusZeile(it)}</div>` : ''}
        ${kontaktHtml(it)}
        <div class="meta small">ca. ${s.bleibMin} Min${[it.adresse, it.ort].filter(Boolean).length ? ` · ${esc([it.adresse, it.ort].filter(Boolean).join(', '))}` : ''}</div>
      </div></li>`;
  }
  const a = ARTEN[it.art] || { icon: '📍', label: '' };
  const wiki = it.wiki && /^[a-z]{2,3}:/.test(it.wiki) ? `https://${it.wiki.split(':')[0]}.wikipedia.org/wiki/${encodeURIComponent(it.wiki.slice(it.wiki.indexOf(':') + 1).replace(/ /g, '_'))}` : null;
  return `<li class="genuss-stopp genuss-ziel">
    <div class="genuss-zeit">${esc(s.ankunft)}</div>
    <div>
      <div class="hof-head"><strong>${a.icon} ${esc(it.name)}</strong> <span class="badge">${esc(a.label)}</span>
        ${s.offen === false ? '<span class="badge">evtl. zu</span>' : ''}</div>
      ${it.beschreibung ? `<div class="meta">${esc(it.beschreibung)}</div>` : ''}
      <div class="meta small">ca. ${s.bleibMin} Min${it.oeffnungszeiten ? ` · Geöffnet: ${esc(oeffnungDeutsch(it.oeffnungszeiten))}` : ''}
        ${wiki ? ` · <a href="${esc(wiki)}" target="_blank" rel="noopener">Wikipedia</a>` : ''}${it.website ? ` · <a href="${esc(it.website)}" target="_blank" rel="noopener">Webseite</a>` : ''}</div>
    </div></li>`;
}

function render() {
  const out = $('#genuss-result');
  const { start, tage, auto, sprit, alle, fehlt, dauer } = ergebnis;
  const d = DAUER[dauer];
  const imPlan = new Set(tage.flatMap((t) => t.stopps.map((s) => s.item.id)));
  const feste = hoefeMitFesten(alle.filter((h) => !imPlan.has(h.id)), { max: 3 });
  const regionen = regionenBei(start.coord, d.km);
  out.innerHTML = `
    ${regionen.length ? `<div class="genuss-region-box"><strong>🗺️ Typisch für die Gegend:</strong>
      ${regionen.map(({ region, dinge }) => `${esc(region.name)}: ${dinge.slice(0, 4).map((x) => `${x.icon} ${esc(x.text)}`).join(', ')}`).join(' · ')}</div>` : ''}
    ${tage.map((t, i) => {
      if (!t.stopps.length) return `<h3>${esc(tagName(t.datum))}</h3><p class="meta">Für diesen Tag ist nichts mehr übrig. Versuch mehr Interessen oder einen anderen Startort.</p>`;
      const strecke = t.route ? t.route.distanceKm : t.km;
      const fahrMin = t.route ? t.route.durationMin : t.fahrMin;
      const kosten = sprit?.price ? fahrtkosten(strecke, auto.consumption, sprit.price) : null;
      const gmaps = `https://www.google.com/maps/dir/?api=1&origin=${start.coord[1]},${start.coord[0]}&destination=${start.coord[1]},${start.coord[0]}`
        + `&waypoints=${t.stopps.map((s) => `${s.item.lat},${s.item.lng}`).join('%7C')}&travelmode=driving`;
      return `<section class="genuss-tag">
        <h3>${tage.length > 1 ? `Tag ${i + 1}: ` : ''}${esc(tagName(t.datum))}</h3>
        <div class="tour-summary">
          <div><span class="big">${kmText(strecke)} km</span><span class="meta">Rundfahrt${t.route ? '' : ', geschätzt'}</span></div>
          <div><span class="big">${fahrMin} Min</span><span class="meta">reine Fahrzeit</span></div>
          <div><span class="big">${esc(t.ende)}</span><span class="meta">wieder da (Start ${esc(t.startUhr)})</span></div>
          ${kosten != null ? `<div><span class="big">${eur(kosten)}</span><span class="meta">Sprit</span></div>` : ''}
        </div>
        <p class="tour-home">${esc(t.startUhr)} Start: ${esc(start.label)}</p>
        ${t.stopps.some((s) => s.typ === 'hof') ? '' : '<p class="meta">Die Höfe in der Gegend haben an diesem Tag zu (oder sind schon an Tag 1 dabei), deshalb nur Ausflugsziele.</p>'}
        <ol class="genuss-stopps">${t.stopps.map(stoppHtml).join('')}</ol>
        <p class="tour-home">${esc(t.ende)} zurück: ${esc(start.label)}</p>
        <div class="genuss-karte" id="genuss-karte-${i}"></div>
        <div class="row genuss-knoepfe">
          ${t.route ? `<button type="button" class="primary compact" data-genuss-live="${i}">▶ Live-Fahrt starten</button>
          <button type="button" class="ghost compact" data-genuss-probe="${i}">Probefahrt</button>` : ''}
          <a class="ghost compact button-link" href="${gmaps}" target="_blank" rel="noopener">In Google Maps öffnen</a>
        </div>
      </section>`;
    }).join('')}
    ${feste.length ? `<div class="hof-specials-route hof-feste-route"><h3><span aria-hidden="true">🎪</span> Hoffeste in der Gegend</h3>
      ${feste.map(({ hof: h, fest: f }) => `<p><strong>${esc(h.name)}</strong> ${h.ort ? `<span class="meta">${esc(h.ort)}</span>` : ''}<br>${esc(festZeile(f))}${f.text ? ` · <span class="meta">${esc(f.text)}</span>` : ''}</p>`).join('')}</div>` : ''}
    <p class="meta">Uhrzeiten sind grob geschätzt (Landstraße, typische Aufenthalte). Öffnungszeiten vor allem kleiner Höfe bitte vorher prüfen.
      Die App wählt Höfe nach Besonderheit (Hoffest, Saison-Special, eigene Preisliste, Bio) und Ausflugsziele nach Bekanntheit und kurzem Umweg.
      Nur Erzeuger und Natur und Kultur: keine Handelsketten, keine Freizeitparks.
      ${fehlt.includes('kultur') && fehlt.includes('natur') ? 'Ausflugsziele waren gerade nicht abrufbar, deshalb nur Höfe. ' : fehlt.includes('kultur') || fehlt.includes('natur') ? 'Ein Teil der Ausflugsziele war gerade nicht abrufbar. ' : ''}${fehlt.includes('hoefe') ? 'Hofläden aus OpenStreetMap waren gerade nicht abrufbar. ' : ''}
      Daten aus OpenStreetMap und von Höfen, die sich selbst eingetragen haben.</p>`;
  out.hidden = false;
  drawMaps();
  out.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function onResultClick(e) {
  const live = e.target.closest('[data-genuss-live]');
  const probe = e.target.closest('[data-genuss-probe]');
  const b = live || probe;
  if (!b || !ergebnis) return;
  const t = ergebnis.tage[Number(b.dataset.genussLive ?? b.dataset.genussProbe)];
  if (!t?.route) return;
  if (live && !navigator.geolocation) {
    status('Dein Gerät gibt keinen Standort heraus. Die Probefahrt funktioniert trotzdem.', true);
    return;
  }
  startGenuss({
    start: ergebnis.start.coord,
    label: ergebnis.start.label,
    route: t.route,
    simulate: Boolean(probe),
    stopps: t.stopps.map((s) => ({ id: s.item.id, name: s.item.name, typ: s.typ, lat: s.item.lat, lng: s.item.lng })),
  });
}

function drawMaps() {
  if (!window.L) return;
  karten.forEach((m) => m.remove());
  karten = [];
  const { start, tage } = ergebnis;
  tage.forEach((t, i) => {
    const el = document.getElementById(`genuss-karte-${i}`);
    if (!el || !t.stopps.length) return;
    const map = L.map(el);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
    const items = [L.circleMarker([start.coord[1], start.coord[0]], { radius: 8, color: '#fff', weight: 3, fillColor: '#112620', fillOpacity: 1 }).bindPopup(esc(start.label))];
    if (t.route?.coords) {
      const ll = t.route.coords.map(([lon, lat]) => [lat, lon]);
      items.push(L.polyline(ll, { color: '#ffffff', weight: 9, opacity: 0.9 }), L.polyline(ll, { color: '#1d5a49', weight: 5 }));
    }
    t.stopps.forEach((s, n) => items.push(L.marker([s.item.lat, s.item.lng], {
      title: s.item.name,
      icon: L.divIcon({ className: '', html: `<span class="pin hof-pin plan">${n + 1} ${s.typ === 'hof' ? artIcon(s.item) : ARTEN[s.item.art]?.icon || '📍'} ${esc(s.item.name)}</span>`, iconSize: null, iconAnchor: [0, 0] }),
    })));
    const layer = L.featureGroup(items).addTo(map);
    map.fitBounds(layer.getBounds(), { padding: [30, 30] });
    karten.push(map);
  });
}

async function getJson(url, post) {
  const res = await fetch(url, post ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(post) } : undefined);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Anfrage fehlgeschlagen');
  return body;
}

function status(text, bad = false) {
  const el = $('#genuss-status');
  el.textContent = text;
  el.classList.toggle('bad', bad);
}

function loadSaved() {
  try { return JSON.parse(localStorage.getItem(GENUSS_KEY) || '{}') || {}; } catch { return {}; }
}

function saveSaved(v) {
  try { localStorage.setItem(GENUSS_KEY, JSON.stringify(v)); } catch { /* privater Modus */ }
}
