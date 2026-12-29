// Einkaufstour ab einem Startort (zu Hause, Arbeit …): Einkaufsliste ankreuzen, und die App sucht die
// Hofläden und Hofautomaten (nur Erzeuger, keine Handelsketten), die zusammen die kürzeste Rundfahrt ergeben.
// Danach rechnet openrouteservice die echte Strecke, und die Fahrtkosten kommen mit dem Verbrauch aus „Mein Auto“.
import { meldenKnopf } from './hof-melden.js';
import { produkt } from './hof-produkte.js';
import { bestaetigtSchild, einkaufsTour, rundfahrt, fahrtkosten, oeffnungDeutsch, zeitenText, statusZeile, offenJetzt, hoefeMitSpecials } from './hof-core.js';
import { MARKT_WAHL } from './hof-produkte.js';
import { listeHtml, bindListe, loadList, sortimentHtml, specialBoxHtml, marktHtml, marktZeiten, haendlerHtml, aufMaerktenHtml } from './hoflaeden.js';
import { zeitenFrageHtml } from './hof-zeiten.js';
import { merkKnopf } from './liebling.js';
import { kontaktHtml } from './hof-kontakt.js';
import { artName, artIcon, ortText } from './hof-arten.js';
import { maerkteOrdnen, terminText } from './hof-maerkte.js';
import { loadAuto } from './auto.js';
import { startGenuss } from './live.js';
import { mitAnhaenger } from './gespann-core.js';
import { holeStandort, standortFehlerText } from './geo-hilfe.js';
import { hilfeKnopf } from './hilfe-inhalt.js';
import { ergaenzeLaden, ladenHinweisHtml, ladenHtml, ladenAn, schalterHtml } from './laden.js';

const START_KEY = 'tankplaner-tour';
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const MAERKTE_ZEIGEN = 5;

let map = null;
let layer = null;
let mitMarkt = new Set(); // Wochenmärkte, die in die Tour sollen
let letzte = null; // zuletzt gezeigte Tour, damit der Ladesäulen-Schalter sofort wirkt
let gpsStart = null; // { label, coord } aus „Mein Standort“

export function setupEinkaufstour() {
  const el = $('#tour');
  if (!el) return;
  const saved = loadSaved();
  el.innerHTML = `
    <h2><span class="h-icon" aria-hidden="true">✨</span> Hoftour ${hilfeKnopf('hoftour')}</h2>
    <p class="meta">Deine günstigste Einkaufstour. Kreuze an, was du brauchst. Die App sucht die Läden, die zusammen alles haben, mit möglichst wenig Fahrt.
      Nur Hofläden, Imkereien, Manufakturen, Getränke-Erzeuger und andere Erzeuger, das Geld geht direkt an sie. Wochenmärkte in der Nähe kannst du dazunehmen. Klappt auch mitten in der Stadt.</p>
    <div data-tour-liste>${listeHtml(loadList(), { maerkte: false })}</div>
    <form id="tour-form" class="tour-form">
      <label>Start und Ziel <input name="start" placeholder="Mein Standort oder Adresse" autocomplete="street-address" value="${esc(saved.start || '')}"></label>
      <button type="button" class="ghost compact" data-tour-gps>📍 Mein Standort</button>
      <label>Umkreis
        <select name="km">${[5, 10, 20, 30].map((k) => `<option value="${k}" ${k === (saved.km || 10) ? 'selected' : ''}>${k} km</option>`).join('')}</select>
      </label>
      ${schalterHtml()}
      <button type="submit" class="primary">Hoftour berechnen</button>
    </form>
    <p id="tour-status" class="meta" role="status" aria-live="polite"></p>
    <div id="tour-result" hidden></div>`;

  bindListe(el.querySelector('[data-tour-liste]'));
  window.addEventListener('hofliste', () => {
    el.querySelector('[data-tour-liste]').innerHTML = listeHtml(loadList(), { maerkte: false });
    bindListe(el.querySelector('[data-tour-liste]'));
  });
  const form = el.querySelector('#tour-form');
  form.elements.start.addEventListener('input', () => { gpsStart = null; });
  el.querySelector('[data-tour-gps]').addEventListener('click', () => useGps(form));
  window.addEventListener('tankplaner:laden', async () => {
    const l = letzte;
    if (!l) return;
    await ergaenzeLaden(l.orte);
    if (letzte === l) l.zeigen();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    mitMarkt = new Set();
    plan(form);
  });
}

function useGps(form) {
  if (!navigator.geolocation) { status('Dein Gerät gibt keinen Standort heraus.', true); return Promise.resolve(false); }
  status('Bestimme deinen Standort …');
  return holeStandort().then(
    (pos) => {
      gpsStart = { label: 'Mein Standort', coord: [pos.coords.longitude, pos.coords.latitude] };
      form.elements.start.value = 'Mein Standort';
      status('');
      return true;
    },
    (err) => { status(standortFehlerText(err), true); return false; },
  );
}

async function plan(form) {
  const liste = loadList();
  liste.delete(MARKT_WAHL); // Märkte nimmt man hier einzeln dazu, sie haben feste Tage
  const out = $('#tour-result');
  if (!liste.size) return status('Kreuze zuerst an, was du einkaufen willst.', true);
  const km = Number(form.elements.km.value);
  const button = form.querySelector('button[type=submit]');
  // Kein Start eingetragen: ab dem aktuellen Standort.
  if (!form.elements.start.value.trim()) {
    button.disabled = true;
    const da = await useGps(form);
    button.disabled = false;
    if (!da) return;
  }
  const text = form.elements.start.value.trim();
  // Eigener Standort wird nicht gespeichert, nur ein eingetippter Ort.
  saveSaved({ start: gpsStart ? '' : text, km });
  button.disabled = true;
  letzte = null;
  out.hidden = true;
  try {
    status('Suche den Startort …');
    const start = gpsStart || await findPlace(text);
    const auto = loadAuto();
    status('Suche Erzeuger und Wochenmärkte in der Nähe …');
    const near = await getJson(`/api/hof-umkreis?lat=${start.coord[1]}&lon=${start.coord[0]}&km=${km}&fuel=${auto.fuel}`);
    await ergaenzeLaden(near.hoflaeden, near.maerkte);
    const maerkte = maerkteOrdnen(near.maerkte);
    const tour = mitMaerkten(start.coord, einkaufsTour(start.coord, near.hoflaeden, liste), maerkte.filter((m) => mitMarkt.has(m.id)));
    if (!tour.stopps.length) {
      status('');
      out.innerHTML = `<p>Im Umkreis von ${km} km ist für deine Liste kein passender Laden eingetragen. Versuch einen größeren Umkreis.</p>
        ${specialsNaheHtml(near.hoflaeden, [], km)}
        ${maerkteNaheHtml(maerkte)}`;
      marktKnoepfe(out, form);
      out.hidden = false;
      return;
    }
    status('Berechne die Strecke …');
    const stops = tour.stopps.map((s) => [s.hof.lng, s.hof.lat]);
    let route = null;
    try {
      route = mitAnhaenger(await getJson('/api/route', { start: start.coord, end: start.coord, via: stops }), loadAuto());
    } catch {
      // Ohne echte Strecke bleibt die Schätzung aus der Luftlinie.
    }
    tour.route = route;
    const strecke = route ? route.distanceKm : Math.round(tour.km * 10) / 10;
    const minuten = route ? route.durationMin : Math.round((tour.km / 35) * 60);
    const preis = near.sprit?.price;
    const kosten = preis ? fahrtkosten(strecke, auto.consumption, preis) : null;
    status('');
    const zeigen = () => {
      render({ start, tour, strecke, minuten, kosten: ladenAn() ? null : kosten, preis, auto, geschaetzt: !route, km, alle: near.hoflaeden, maerkte });
      marktKnoepfe(out, form);
      drawMap(start, tour, route);
    };
    letzte = { zeigen, orte: [...near.hoflaeden, ...maerkte] };
    zeigen();
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    status(err.message, true);
  } finally {
    button.disabled = false;
  }
}

// Gewählte Wochenmärkte als weitere Halte, die Reihenfolge neu nach der kürzesten Rundfahrt.
function mitMaerkten(start, tour, maerkte) {
  if (!maerkte.length) return tour;
  const halte = [...tour.stopps, ...maerkte.map((hof) => ({ hof, produkte: [] }))];
  const r = rundfahrt(start, halte.map((s) => s.hof));
  return { ...tour, km: r.km, stopps: r.reihenfolge.map((hof) => halte.find((s) => s.hof === hof)) };
}

function maerkteNaheHtml(maerkte) {
  const liste = maerkte.filter((m) => (m.termin || m.haendler.length) && !mitMarkt.has(m.id)).slice(0, MAERKTE_ZEIGEN);
  if (!liste.length) return '';
  return `<div class="tour-maerkte"><h3><span aria-hidden="true">🥕</span> Nächste Wochenmärkte in deiner Nähe</h3>
      <ul class="hof-list">${liste.map((m) => `<li>${marktHtml(m, {
        lage: `<p class="meta">ca. ${m.entfernungKm.toLocaleString('de-DE')} km entfernt</p>`,
        knoepfe: mitMarkt.size < 2 ? `<div class="hof-tipp-btns"><button type="button" class="ghost compact" data-markt-dazu="${esc(m.id)}">In die Hoftour aufnehmen</button></div>` : '' })}</li>`).join('')}</ul>
      <p class="meta small">Markttage aus OpenStreetMap. An Feiertagen fallen Märkte oft aus oder werden verlegt.</p></div>`;
}

function marktKnoepfe(out, form) {
  out.querySelectorAll('[data-markt-dazu]').forEach((b) => b.addEventListener('click', () => { mitMarkt.add(b.dataset.marktDazu); plan(form); }));
  out.querySelectorAll('[data-markt-weg]').forEach((b) => b.addEventListener('click', () => { mitMarkt.delete(b.dataset.marktWeg); plan(form); }));
}

// Saison-Specials der Höfe im Umkreis, die nicht schon in der Hoftour sind (Gänse, Erdbeeren …).
function specialsNaheHtml(hoefe, tourIds, km) {
  const liste = hoefeMitSpecials((hoefe || []).filter((h) => !tourIds.includes(h.id)), { max: 4 });
  if (!liste.length) return '';
  return `<div class="hof-specials-route">
      <h3><span aria-hidden="true">🎁</span> Saison-Specials in deiner Nähe</h3>
      ${liste.map(({ hof: h }) => `<div class="hof-tipp-body">
          <div class="hof-head"><strong>${esc(h.name)}</strong> ${bestaetigtSchild(h)} <span class="meta">${esc(h.ort || '')}${h.entfernungKm != null ? ` · ca. ${String(h.entfernungKm).replace('.', ',')} km` : ''}</span></div>
          ${specialBoxHtml(h)}
          <div class="hof-links"><a href="https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}" target="_blank" rel="noopener">Navigation</a>${merkKnopf(h)}</div>
          ${kontaktHtml(h)}
        </div>`).join('')}
      <p class="meta small">Von den Höfen selbst eingetragen, im Umkreis von ${km} km.</p>
    </div>`;
}

function render({ start, tour, strecke, minuten, kosten, preis, auto, geschaetzt, km, alle = [], maerkte = [] }) {
  const out = $('#tour-result');
  const name = (id) => `${produkt(id)?.icon || ''} ${esc(produkt(id)?.label || id)}`;
  const gmaps = `https://www.google.com/maps/dir/?api=1&origin=${start.coord[1]},${start.coord[0]}&destination=${start.coord[1]},${start.coord[0]}`
    + `&waypoints=${tour.stopps.map((s) => `${s.hof.lat},${s.hof.lng}`).join('%7C')}&travelmode=driving`;
  out.innerHTML = `
    <div class="tour-summary">
      <div><span class="big">${strecke.toLocaleString('de-DE')} km</span><span class="meta">Rundfahrt${geschaetzt ? ', geschätzt' : ''}</span></div>
      <div><span class="big">${minuten} Min</span><span class="meta">reine Fahrzeit</span></div>
      ${kosten != null ? `<div><span class="big">${eur(kosten)}</span><span class="meta">Sprit bei ${auto.consumption.toLocaleString('de-DE')} l/100 km</span></div>` : ''}
    </div>
    <p class="tour-home">Start: ${esc(start.label)}</p>
    <ol class="tour-stops">
      ${tour.stopps.map(({ hof, produkte }) => {
        if (hof.art === 'markt') {
          return `<li><div class="hof-head"><strong>🥕 ${esc(hof.name)}</strong> <span class="badge${hof.termin?.jetzt ? ' good' : ''}">${esc(terminText(hof.termin) || 'Wochenmarkt')}</span></div>
          ${ortText(hof) ? `<div class="meta">${esc(ortText(hof))}</div>` : ''}
          ${hof.oeffnungszeiten ? `<div class="meta">Markttage: ${esc(marktZeiten(hof))}</div>` : ''}
          ${ladenHtml(hof)}
          ${haendlerHtml(hof)}
          <button type="button" class="ghost compact" data-markt-weg="${esc(hof.id)}">Aus der Tour nehmen</button></li>`;
        }
        const offen = offenJetzt(hof);
        return `<li>
          <div class="hof-head"><strong>${esc(hof.name)}</strong> <span class="badge good">${artIcon(hof)} ${artName(hof)}</span>
            ${hof.bio ? '<span class="badge good">Bio</span>' : ''}
            ${bestaetigtSchild(hof)}
            ${offen === true ? '<span class="badge good">jetzt offen</span>' : offen === false ? '<span class="badge">jetzt zu</span>' : ''}</div>
          ${[hof.adresse, ortText(hof)].filter(Boolean).length ? `<div class="meta">${esc([hof.adresse, ortText(hof)].filter(Boolean).join(', '))}</div>` : ''}
          ${specialBoxHtml(hof)}
          <div>Hier kaufen: ${produkte.map(name).join(', ')}</div>
          ${zeitenText(hof) ? `<div class="meta">Geöffnet: ${esc(zeitenText(hof))}${statusZeile(hof)}</div>` : ''}
          ${zeitenFrageHtml(hof)}
          ${ladenHtml(hof)}
          ${kontaktHtml(hof)}
          <div class="hof-links">${merkKnopf(hof)}</div>
          ${aufMaerktenHtml(hof)}
          ${hof.sortiment?.length ? sortimentHtml(hof.sortiment) : ''}
          ${hof.produkte.some((p) => produkte.includes(p.id) && !p.sicher) ? '<div class="meta">Angebot nur aus dem Namen vermutet, vorher kurz prüfen.</div>' : ''}
          ${meldenKnopf(hof)}
        </li>`;
      }).join('')}
    </ol>
    <p class="tour-home">Zurück: ${esc(start.label)}</p>
    ${tour.fehlt.length ? `<p class="meta">Im Umkreis von ${km} km nicht direkt beim Erzeuger erhältlich: ${tour.fehlt.map(name).join(', ')}. Versuch einen größeren Umkreis.</p>` : ''}
    ${specialsNaheHtml(alle, tour.stopps.map((s) => s.hof.id), km)}
    ${maerkteNaheHtml(maerkte)}
    <div id="tour-map"></div>
    <div class="row tour-los">${tour.route ? '<button type="button" class="primary compact" data-tour-live>▶ Live-Fahrt starten</button><button type="button" class="ghost compact" data-tour-probe>Probefahrt ansehen</button>' : ''}
      <a class="ghost compact button-link" href="${gmaps}" target="_blank" rel="noopener">In Google Maps öffnen</a></div>
    ${tour.route ? '<p class="meta">Die Live-Fahrt sagt dir, wenn du fast am Hof bist. Gibt es dort etwas nicht, sucht sie mit „Nicht bekommen“ andere Höfe in der Nähe.</p>' : ''}
    <p class="meta">Die App wählt die Läden nach der kürzesten Fahrt, die deine ganze Liste abdeckt${geschaetzt ? '' : ', Strecke von openrouteservice'}.
      ${kosten != null ? `Fahrtkosten mit dem deutschen Durchschnittspreis (${preis.toLocaleString('de-DE', { minimumFractionDigits: 2 })} €/l).` : ''}
      Ladenpreise einzelner Produkte sind in Deutschland nicht öffentlich abrufbar, die vergleicht die App deshalb nicht.
      Handelsketten lässt die Hoftour bewusst weg: Hier kaufst du frisch beim Erzeuger, und das Geld bleibt bei ihm.
      Läden aus OpenStreetMap.</p>
    ${ladenHinweisHtml()}`;
  out.hidden = false;
  out.querySelector('[data-tour-live]')?.addEventListener('click', () => {
    if (!navigator.geolocation) return status('Dein Gerät gibt keinen Standort heraus. Die Probefahrt funktioniert trotzdem.', true);
    fahre(start, tour, false);
  });
  out.querySelector('[data-tour-probe]')?.addEventListener('click', () => fahre(start, tour, true));
}

// Hoftour als Live-Fahrt: Rundfahrt über alle Höfe, mit Ankunft-Ansage und „Nicht bekommen“.
function fahre(start, tour, simulate) {
  startGenuss({
    start: start.coord, label: start.label, route: tour.route, titel: 'Hoftour', art: 'hoftour', simulate,
    stopps: tour.stopps.map(({ hof, produkte }) => ({
      id: hof.id, name: hof.name, typ: 'hof', art: hof.art, lat: hof.lat, lng: hof.lng, produkte, angebot: hof.produkte.map((p) => p.id), zahlung: hof.zahlung,
    })),
  });
}

function drawMap(start, tour, route) {
  if (!window.L) return;
  map?.remove();
  map = L.map('tour-map');
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
  const home = [start.coord[1], start.coord[0]];
  const items = [L.circleMarker(home, { radius: 8, color: '#fff', weight: 3, fillColor: '#112620', fillOpacity: 1 }).bindPopup(esc(start.label))];
  if (route?.coords) {
    const ll = route.coords.map(([lon, lat]) => [lat, lon]);
    items.push(L.polyline(ll, { color: '#ffffff', weight: 9, opacity: 0.9 }), L.polyline(ll, { color: '#1d5a49', weight: 5 }));
  }
  tour.stopps.forEach(({ hof }, i) => items.push(L.marker([hof.lat, hof.lng], {
    title: hof.name,
    icon: L.divIcon({ className: '', html: `<span class="pin hof-pin plan">${i + 1} ${esc(hof.name)}</span>`, iconSize: null, iconAnchor: [0, 0] }),
  })));
  layer = L.featureGroup(items).addTo(map);
  map.fitBounds(layer.getBounds(), { padding: [30, 30] });
}

async function findPlace(text) {
  const body = await getJson(`/api/geocode?q=${encodeURIComponent(text)}`);
  if (!body.results?.length) throw new Error(`„${text}“ wurde nicht gefunden.`);
  return body.results[0];
}

async function getJson(url, post) {
  const res = await fetch(url, post ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(post) } : undefined);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Anfrage fehlgeschlagen');
  return body;
}

function status(text, bad = false) {
  const el = $('#tour-status');
  el.textContent = text;
  el.classList.toggle('bad', bad);
}

function loadSaved() {
  try { return JSON.parse(localStorage.getItem(START_KEY) || '{}') || {}; } catch { return {}; }
}

function saveSaved(v) {
  try { localStorage.setItem(START_KEY, JSON.stringify(v)); } catch { /* privater Modus */ }
}
