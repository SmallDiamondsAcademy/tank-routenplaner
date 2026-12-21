// Hofläden an der Route: Höfe und Hofautomaten bis 3 km neben der Strecke, mit ihren Produkten.
// Dazu eine Einkaufsliste mit Grundprodukten zum Ankreuzen; die App schlägt vor, an welchen Höfen
// man alles bekommt. Die Liste bleibt nur auf dem Gerät.
import { PRODUKTE, produkt } from './hof-produkte.js';
import { regionenDerRoute, jetztDort } from './regionen.js';
import { treffer, einkaufsPlan, einkaufUnterwegs, sortiere, oeffnungDeutsch, zeitenText, statusZeile, offenJetzt, besondereHoefe, tippAngebot, hoefeMitSpecials } from './hof-core.js';
import { aktuelleSpecials, zeitraumText, preisText } from './hof-specials.js';
import { hoefeMitFesten, kommendeFeste, festZeile } from './hof-feste.js';
import { hofPfad } from './hof-seite-core.js';

const LIST_KEY = 'tankplaner-hofliste';
const EINKAUF_KEY = 'tankplaner-live-einkauf'; // „Unterwegs einkaufen?“ an/aus
const SHOW_FIRST = 8;

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const km = (n) => n.toLocaleString('de-DE');
const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

let state = null; // { hoefe, getMap }
let fehler = false;
let layer = null;
let request = 0;
let alleZeigen = false;

// Nach jeder Routenplanung aufrufen. getMap liefert die Leaflet-Karte (oder nichts).
export async function showHoflaeden({ route, getMap }) {
  const el = $('#hoflaeden');
  const my = ++request;
  state = null;
  fehler = false;
  alleZeigen = false;
  clearMarkers();
  el.innerHTML = `<h2><span class="h-icon" aria-hidden="true">🧺</span> Hofläden an deiner Route</h2><p class="meta">Suche Hofläden entlang der Strecke …</p>`;
  el.hidden = false;
  window.dispatchEvent(new CustomEvent('tankplaner:hoflaeden'));
  try {
    const res = await fetch('/api/hoflaeden', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ coords: route.coords, distanceKm: route.distanceKm }),
    });
    const body = await res.json();
    if (my !== request) return; // inzwischen neue Route geplant
    if (!res.ok) throw new Error(body.error || 'Suche fehlgeschlagen');
    state = { hoefe: body.hoflaeden || [], coords: route.coords, route, getMap, unvollstaendig: Boolean(body.unvollstaendig) };
    render();
    window.dispatchEvent(new CustomEvent('tankplaner:hoflaeden'));
  } catch (err) {
    if (my !== request) return;
    el.innerHTML = `<h2><span class="h-icon" aria-hidden="true">🧺</span> Hofläden an deiner Route</h2>
      <p class="meta">Die Hofläden konnten gerade nicht geladen werden (${esc(err.message)}). Plane die Route später noch einmal.</p>`;
    fehler = true;
    window.dispatchEvent(new CustomEvent('tankplaner:hoflaeden'));
  }
}

function render() {
  const el = $('#hoflaeden');
  const { hoefe } = state;
  const liste = loadList();
  // Mit „Unterwegs einkaufen“ steht der Plan oben in der eigenen Karte (#einkauf-plan); hier nicht noch einmal.
  const unterwegs = einkaufAn();
  const plan = !liste.size ? null : unterwegs ? einkaufPlan() : einkaufsPlan(hoefe, liste);
  const sortiert = sortiere(hoefe, liste);
  const sichtbar = alleZeigen ? sortiert : sortiert.slice(0, SHOW_FIRST);
  const mitSpecials = hoefeMitSpecials(hoefe);
  // Höfe mit Special stehen schon oben, als Tipp nicht noch einmal.
  const specialIds = new Set(mitSpecials.map((x) => x.hof.id));
  const tipps = besondereHoefe(hoefe.filter((h) => !specialIds.has(h.id)));
  const feste = hoefeMitFesten(hoefe);

  el.innerHTML = `
    <h2><span class="h-icon" aria-hidden="true">🧺</span> Hofläden an deiner Route</h2>
    <p class="meta">Direkt beim Bauernhof oder Erzeuger kaufen, das Geld geht in deren Kasse.
      ${hoefe.length ? `${hoefe.length} ${hoefe.length === 1 ? 'Hof' : 'Höfe und Automaten'} bis 3 km neben der Strecke.` : ''}
      ${state.unvollstaendig ? 'Für einen Teil der Strecke war der Kartendienst gerade nicht erreichbar, dort fehlen eventuell Höfe.' : ''}</p>
    ${feste.length ? festeRouteHtml(feste) : ''}
    ${mitSpecials.length ? specialsRouteHtml(mitSpecials) : ''}
    ${tipps.length ? tippsHtml(tipps) : ''}
    ${regionenHtml(regionenDerRoute(state.coords || []))}
    ${listeHtml(liste)}
    ${plan && !unterwegs ? planHtml(plan) : ''}
    ${hoefe.length ? `
      <h3>${liste.size ? 'Passende Hofläden zuerst' : 'Alle Hofläden in Fahrtrichtung'}</h3>
      <ul class="hof-list">${sichtbar.map((h) => `<li>${hofCard(h, liste)}</li>`).join('')}</ul>
      ${sortiert.length > sichtbar.length ? `<button type="button" class="ghost compact" data-hof-alle>Alle ${sortiert.length} anzeigen</button>` : ''}`
    : '<p>An dieser Strecke ist in OpenStreetMap kein Hofladen eingetragen (bis 3 km Umkreis).</p>'}
    <p class="meta">Hofläden aus OpenStreetMap und von Höfen, die sich selbst eingetragen haben. Produkte mit „?“ sind nur aus dem Namen vermutet, bei Höfen ohne Angabe lohnt ein Blick
      auf die Webseite. Viele Höfe haben saisonal oder nur an bestimmten Tagen offen, Automaten meist rund um die Uhr.
      Fehlt dein Lieblingshof? Jeder kann ihn auf <a href="https://www.openstreetmap.org" target="_blank" rel="noopener">openstreetmap.org</a> eintragen.</p>
    <p class="hof-werben"><a href="/hof-eintragen.html">Du hast einen Hofladen oder Hofautomaten? Trag ihn kostenlos ein →</a></p>`;

  bindListe(el);
  el.querySelector('[data-hof-alle]')?.addEventListener('click', () => {
    alleZeigen = true;
    render();
  });
  const vorne = [...tipps, ...mitSpecials, ...feste];
  el.querySelectorAll('[data-tipp-hin]').forEach((b) => b.addEventListener('click', () => {
    const t = vorne.find((x) => x.hof.id === b.dataset.tippHin);
    if (t) window.dispatchEvent(new CustomEvent('tankplaner:hof-hinfahren', { detail: t.hof }));
  }));
  el.querySelectorAll('[data-tipp-karte]').forEach((b) => b.addEventListener('click', () => {
    const t = vorne.find((x) => x.hof.id === b.dataset.tippKarte);
    if (t) zeigeHof(t.hof.id);
  }));
  addMarkers(sortiert, plan, tipps, mitSpecials);
}

// Saison-Specials eines Hofs als goldener Kasten (Hofkarte, Goldroute, Live-Popup).
export function specialBoxHtml(h, now = new Date()) {
  const liste = aktuelleSpecials(h, now);
  if (!liste.length) return '';
  return `<div class="special-box"><ul>${liste.map((sp) => `<li>
      <span aria-hidden="true">🎁</span> <span class="special-titel">${esc(sp.titel)}</span>${preisText(sp) ? ` · ${esc(preisText(sp))}` : ''}
      <span class="meta${sp.laeuft ? '' : ' bald'}">${esc(zeitraumText(sp, now))}${sp.text ? ` · ${esc(sp.text)}` : ''}</span></li>`).join('')}</ul></div>`;
}

// Hoffeste und Termine eines Hofs (Hofkarte, Live-Popup, Genussroute).
export function festBoxHtml(h, now = new Date(), { tage } = {}) {
  const liste = kommendeFeste(h, now, tage ? { tage } : undefined);
  if (!liste.length) return '';
  return `<div class="special-box fest-box"><ul>${liste.map((f) => `<li>
      <span aria-hidden="true">🎪</span> <span class="special-titel">${esc(f.titel)}</span>
      <span class="meta${f.laeuft ? '' : ' bald'}">${esc(festZeile({ ...f, titel: '' }, now).replace(/^ · /, ''))}${f.text ? ` · ${esc(f.text)}` : ''}</span></li>`).join('')}</ul></div>`;
}

// Bei der Planung: „Hoffest am Samstag an deiner Route“, ganz oben.
export function festeRouteHtml(liste, now = new Date()) {
  return `<div class="hof-specials-route hof-feste-route">
      ${liste.map(({ hof: h, fest: f }) => `<div class="hof-tipp-body hof-special-route">
          <h3><span aria-hidden="true">🎪</span> ${esc(f.titel)} ${esc(festZeile({ ...f, titel: '', zeit: '' }, now).replace(/^ · /, ''))} an deiner Route</h3>
          <div class="hof-head"><strong>${esc(h.name)}</strong> <span class="meta">km ${h.routeKm} · ${h.detourMin} Min Umweg</span></div>
          ${festBoxHtml(h, now)}
          <div class="hof-tipp-btns">
            <button type="button" class="primary compact" data-tipp-hin="${esc(h.id)}">Hinfahren</button>
            <button type="button" class="ghost compact" data-tipp-karte="${esc(h.id)}">Auf der Karte</button>
          </div>
        </div>`).join('')}
    </div>`;
}

// Bei der Planung: Höfe mit Saison-Special an der Route, ganz oben und gleich aufgeklappt.
export function specialsRouteHtml(liste, now = new Date()) {
  return `<div class="hof-specials-route">
      <h3><span aria-hidden="true">🎁</span> Saison-Specials an deiner Route</h3>
      ${liste.map(({ hof: h }) => `<div class="hof-tipp-body hof-special-route">
          <div class="hof-head"><strong>${esc(h.name)}</strong> <span class="meta">km ${h.routeKm} · ${h.detourMin} Min Umweg</span></div>
          ${specialBoxHtml(h, now)}
          ${zeitenText(h) ? `<p class="meta">Geöffnet: ${esc(zeitenText(h))}${statusZeile(h)}</p>` : ''}
          <div class="hof-tipp-btns">
            <button type="button" class="primary compact" data-tipp-hin="${esc(h.id)}">Hinfahren</button>
            <button type="button" class="ghost compact" data-tipp-karte="${esc(h.id)}">Auf der Karte</button>
            ${h.telefon ? `<a class="ghost compact button" href="tel:${esc(h.telefon.replace(/[^\d+]/g, ''))}">Anrufen</a>` : ''}
          </div>
        </div>`).join('')}
    </div>`;
}

// Regionale Spezialitäten der Gegenden, durch die die Route führt (siehe regionen.js), zugeklappt.
export function regionenHtml(regionen, now = new Date()) {
  if (!regionen.length) return '';
  return `<details class="hof-tipp hof-regionen">
      <summary><span class="hof-tipp-name">🗺️ Regionale Spezialitäten unterwegs</span>
        <span class="meta">${regionen.map((r) => esc(r.name)).join(' · ')}</span></summary>
      <div class="hof-tipp-body">
        ${regionen.map((r) => `<p><strong>${esc(r.name)}:</strong> ${jetztDort(r, now).map((d) => `${d.icon} ${esc(d.text)}${d.saison ? ' <em class="saison">(jetzt Saison)</em>' : ''}`).join(', ')}</p>`).join('')}
        <p class="meta small">Typisch für die Gegend und direkt beim Erzeuger zu haben. In der Live-Fahrt blendet die Karte das beim Hineinfahren kurz ein.</p>
      </div>
    </details>`;
}

const produktName = (id) => { const p = produkt(id); return p ? `${p.icon} ${p.label}` : id; };

// Besondere Erzeuger an der Route: zugeklappt nur eine Zeile, aufgeklappt das Besondere und „Hinfahren“.
export function tippsHtml(tipps) {
  return `<div class="hof-tipps">
      <h3><span aria-hidden="true">⭐</span> Besonders an deiner Route</h3>
      ${tipps.map(({ hof: h, gruende }) => {
        const angebot = tippAngebot(h, produktName);
        return `<details class="hof-tipp">
          <summary><span class="hof-tipp-name">${esc(h.name)}</span>
            <span class="meta">km ${h.routeKm} · ${h.detourMin} Min Umweg</span></summary>
          <div class="hof-tipp-body">
            ${gruende.length ? `<div class="chips">${gruende.map((g) => `<span class="chip${g === 'jetzt offen' ? ' good' : ''}">${esc(g)}</span>`).join('')}</div>` : ''}
            ${h.beschreibung ? `<p class="hof-text">${esc(h.beschreibung)}</p>` : ''}
            ${angebot.length ? `<p class="hof-tipp-was"><strong>Das gibt es dort:</strong></p><ul class="hof-tipp-liste">${angebot.map((z) => `<li>${esc(z)}</li>`).join('')}</ul>` : ''}
            ${zeitenText(h) ? `<p class="meta">Geöffnet: ${esc(zeitenText(h))}${statusZeile(h)}</p>` : ''}
            <div class="hof-tipp-btns">
              <button type="button" class="primary compact" data-tipp-hin="${esc(h.id)}">Hinfahren</button>
              <button type="button" class="ghost compact" data-tipp-karte="${esc(h.id)}">Auf der Karte</button>
            </div>
            <p class="meta small">„Hinfahren“ startet die Live-Fahrt mit dem Hof als Zwischenstopp, danach geht es weiter zum Ziel.</p>
          </div>
        </details>`;
      }).join('')}
    </div>`;
}

function planHtml({ stopps, fehlt }) {
  const name = (id) => produkt(id)?.label || id;
  if (!stopps.length) {
    return `<div class="hof-plan"><strong>Deine Liste:</strong> Für ${fehlt.map((id) => esc(name(id))).join(', ')} ist an dieser Strecke kein Hof eingetragen.</div>`;
  }
  return `<div class="hof-plan">
      <strong>So bekommst du deine Liste${stopps.length > 1 ? ` mit ${stopps.length} Stopps` : ' mit einem Stopp'}:</strong>
      <ol>${stopps.map(({ hof, produkte }) => `<li><strong>${esc(hof.name)}</strong>${hof.ort ? ` in ${esc(hof.ort)}` : ''}
        <span class="meta">bei km ${hof.routeKm}, ca. ${hof.detourMin} Min Umweg</span><br>${produkte.map((id) => `${produkt(id)?.icon || ''} ${esc(name(id))}`).join(', ')}</li>`).join('')}</ol>
      ${fehlt.length ? `<p class="meta">An dieser Strecke nicht direkt beim Erzeuger erhältlich: ${fehlt.map((id) => esc(name(id))).join(', ')}.</p>` : ''}
    </div>`;
}

function hofCard(h, liste) {
  const where = [h.adresse, h.ort].filter(Boolean).map(esc).join(', ');
  const offen = offenJetzt(h.oeffnungszeiten);
  const hits = new Set(treffer(h, liste));
  const chips = h.produkte.length
    ? h.produkte.map((p) => {
      const info = produkt(p.id);
      return `<span class="chip${hits.has(p.id) ? ' good' : ''}${p.sicher ? '' : ' vermutet'}" title="${p.sicher ? 'laut Eintrag' : 'aus dem Namen vermutet'}">${info.icon} ${esc(info.label)}${p.sicher ? '' : ' ?'}</span>`;
    }).join('')
    : '<span class="chip">Angebot nicht eingetragen</span>';
  return `<div class="hof${hits.size ? ' hof-match' : ''}">
      <div class="hof-head"><strong>${esc(h.name)}</strong>
        <span class="badge">${h.art === 'automat' ? 'Hofautomat' : 'Hofladen'}</span>
        ${h.bio ? '<span class="badge good">Bio</span>' : ''}
        ${h.eingetragen ? '<span class="badge gold" title="Der Hof pflegt diesen Eintrag selbst">vom Hof eingetragen</span>' : ''}
        ${aktuelleSpecials(h).length ? '<span class="badge special">🎁 Special</span>' : ''}
        ${offen === true ? '<span class="badge good">jetzt offen</span>' : offen === false ? '<span class="badge">jetzt zu</span>' : ''}</div>
      ${where ? `<div class="meta">${where}</div>` : ''}
      ${specialBoxHtml(h)}${festBoxHtml(h)}
      <div class="chips">${chips}</div>
      <div class="chips"><span class="chip">km ${h.routeKm}</span><span class="chip">Umweg ca. ${h.detourMin} Min · ${km(h.detourKm)} km</span></div>
      ${h.beschreibung ? `<p class="hof-text">${esc(h.beschreibung)}</p>` : ''}
      ${h.mehr ? `<p class="meta">Außerdem: ${esc(h.mehr)}</p>` : ''}
      ${zeitenText(h) ? `<p class="meta">Geöffnet: ${esc(zeitenText(h))}${statusZeile(h)}</p>` : ''}
      ${h.sortiment?.length ? sortimentHtml(h.sortiment) : ''}
      <div class="hof-links">
        <a href="https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}" target="_blank" rel="noopener">Navigation</a>
        ${h.eingetragen ? `<a href="${esc(hofPfad(h))}" target="_blank" rel="noopener">Hof-Seite</a>` : ''}
        ${h.website ? `<a href="${esc(h.website)}" target="_blank" rel="noopener">Webseite</a>` : ''}
        ${h.telefon ? `<a href="tel:${esc(h.telefon.replace(/[^\d+]/g, ''))}">Anrufen</a>` : ''}
      </div>
    </div>`;
}

// Preisliste, die der Hof selbst hochgeladen hat.
export function sortimentHtml(sortiment) {
  const mitPreis = sortiment.filter((r) => typeof r.preis === 'number').length;
  return `<details class="hof-sortiment">
      <summary>Sortiment${mitPreis ? ' und Preise' : ''} (${sortiment.length})</summary>
      <table>
        <tbody>${sortiment.map((r) => `<tr><td>${esc(r.produkt)}${r.hinweis ? `<br><span class="meta small">${esc(r.hinweis)}</span>` : ''}</td>
          <td class="num">${typeof r.preis === 'number' ? eur(r.preis) : ''}${r.einheit ? `<span class="meta small"> / ${esc(r.einheit)}</span>` : ''}</td></tr>`).join('')}</tbody>
      </table>
      <p class="meta small">Angaben und Preise vom Hof selbst, ohne Gewähr.</p>
    </details>`;
}

function clearMarkers() {
  layer?.remove();
  layer = null;
}

// Auf der Karte: Höfe aus dem Einkaufsplan hervorgehoben, sonst nur die passenden (oder die ersten ohne Liste).
function addMarkers(sortiert, plan, tipps = [], mitSpecials = []) {
  const map = state.getMap?.();
  if (!map || !window.L) return;
  clearMarkers();
  const imPlan = new Set(plan?.stopps.map((s) => s.hof.id) || []);
  const liste = loadList();
  const tippIds = new Set(tipps.map((t) => t.hof.id));
  const zeigen = liste.size ? sortiert.filter((h) => treffer(h, liste).length || tippIds.has(h.id)) : sortiert.slice(0, 20);
  for (const t of [...tipps, ...mitSpecials]) if (!zeigen.includes(t.hof)) zeigen.push(t.hof);
  const specialIds = new Set(mitSpecials.map((x) => x.hof.id));
  const symbol = (h) => (specialIds.has(h.id) ? '🎁' : tippIds.has(h.id) ? '⭐' : '🧺');
  layer = L.layerGroup(zeigen.map((h) => L.marker([h.lat, h.lng], {
    title: h.name,
    icon: L.divIcon({ className: '', html: `<span class="pin hof-pin${imPlan.has(h.id) ? ' plan' : ''}${tippIds.has(h.id) ? ' tipp' : ''}${specialIds.has(h.id) ? ' special' : ''}">${symbol(h)}${imPlan.has(h.id) ? ` ${esc(h.name)}` : ''}</span>`, iconSize: null, iconAnchor: [0, 0] }),
    zIndexOffset: imPlan.has(h.id) ? 800 : specialIds.has(h.id) || tippIds.has(h.id) ? 600 : 0,
  }).bindPopup(`${symbol(h)} <strong>${esc(h.name)}</strong><br>${esc([h.adresse, h.ort].filter(Boolean).join(', '))}
    ${aktuelleSpecials(h).map((sp) => `<br>🎁 <b>${esc(sp.titel)}</b> ${esc(zeitraumText(sp))}`).join('')}
    ${h.produkte.length ? `<br>${h.produkte.map((p) => esc(produkt(p.id).label)).join(', ')}` : ''}
    <br>Umweg ca. ${h.detourMin} Min`))).addTo(map);
}

// Einkaufsliste zum Ankreuzen, auch im Reiter „Einkaufen“ (Einkaufstour). Beide Stellen bleiben gleich,
// weil jede Änderung das Ereignis „hofliste“ auslöst.
export function listeHtml(liste = loadList(), { titel = 'Meine Einkaufsliste', zusatz = 'zum Ankreuzen' } = {}) {
  return `<fieldset class="hof-liste">
      <legend>${titel} <span class="meta">${zusatz}</span></legend>
      <div class="hof-checks">
        ${PRODUKTE.map((p) => `<label class="hof-check"><input type="checkbox" data-produkt="${p.id}" ${liste.has(p.id) ? 'checked' : ''}>
          <span>${p.icon} ${esc(p.label)}</span></label>`).join('')}
      </div>
    </fieldset>`;
}

export function bindListe(el) {
  el.querySelectorAll('[data-produkt]').forEach((cb) => cb.addEventListener('change', () => {
    const l = loadList();
    if (cb.checked) l.add(cb.dataset.produkt); else l.delete(cb.dataset.produkt);
    saveList(l);
    window.dispatchEvent(new CustomEvent('hofliste'));
  }));
}

for (const ev of ['hofliste', 'tankplaner:einkauf']) window.addEventListener(ev, () => { if (state) render(); });

export const einkaufAn = () => {
  try { return localStorage.getItem(EINKAUF_KEY) === 'an'; } catch { return false; }
};

export function setEinkaufAn(an) {
  try { localStorage.setItem(EINKAUF_KEY, an ? 'an' : 'aus'); } catch { /* privater Modus */ }
  window.dispatchEvent(new CustomEvent('tankplaner:einkauf'));
}

// Höfe für die Einkaufsliste, die bei der geschätzten Ankunft offen haben (oder null, solange sie laden).
export function einkaufPlan() {
  if (!state) return null;
  const { distanceKm, durationMin } = state.route;
  return einkaufUnterwegs(state.hoefe, loadList(), { kmh: durationMin > 0 ? (distanceKm / durationMin) * 60 : 70 });
}

export const hoefeFehler = () => fehler;

export function zeigeHof(id) {
  const h = state?.hoefe.find((x) => x.id === id);
  const map = state?.getMap?.();
  if (!h || !map) return;
  map.setView([h.lat, h.lng], 14);
  map.getContainer().scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// Für die Live-Fahrt: die schon geladenen Hofläden der geplanten Route (oder null, solange sie laden).
export function hoefeDerRoute() {
  return state?.hoefe || null;
}

export function loadList() {
  try {
    const ids = JSON.parse(localStorage.getItem(LIST_KEY) || '[]');
    return new Set(ids.filter((id) => produkt(id)));
  } catch {
    return new Set();
  }
}

function saveList(l) {
  try { localStorage.setItem(LIST_KEY, JSON.stringify([...l])); } catch { /* privater Modus */ }
}
