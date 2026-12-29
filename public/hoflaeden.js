// Hofläden an der Route: Höfe und Hofautomaten bis 3 km neben der Strecke, mit ihren Produkten.
// Dazu eine Einkaufsliste mit Grundprodukten zum Ankreuzen; die App schlägt vor, an welchen Höfen
// man alles bekommt. Die Liste bleibt nur auf dem Gerät.
import { PRODUKTE, ART_WAHL, MARKT_WAHL, produkt } from './hof-produkte.js';
import { regionenDerRoute, jetztDort } from './regionen.js';
import { bestaetigtSchild, treffer, einkaufsPlan, einkaufUnterwegs, sortiere, oeffnungDeutsch, zeitenText, statusZeile, offenJetzt, besondereHoefe, tippAngebot, hoefeMitSpecials } from './hof-core.js';
import { aktuelleSpecials, zeitraumText, preisText } from './hof-specials.js';
import { hoefeMitFesten, kommendeFeste, festZeile } from './hof-feste.js';
import { kontaktHtml } from './hof-kontakt.js';
import { hofPfad } from './hof-seite-core.js';
import { meldenKnopf } from './hof-melden.js';
import { ARTEN, artName, artIcon, ortText, hatAlkohol, ALKOHOL_TEXT, hatHolz, HOLZ_TEXT } from './hof-arten.js';
import { zeitenFrageHtml } from './hof-zeiten.js';
import { warenHtml } from './markt-waren.js';
import { maerkteOrdnen, terminText, marktOffenUm, marktPlan, tageText, marktZeile } from './hof-maerkte.js';
import { merkKnopf } from './liebling.js';
import { hilfeKnopf } from './hilfe-inhalt.js';
import { ergaenzeLaden, ladenHinweisHtml, ladenHtml, schalterHtml } from './laden.js';

const LIST_KEY = 'tankplaner-hofliste';
const EINKAUF_KEY = 'tankplaner-live-einkauf'; // „Unterwegs einkaufen?“ an/aus
const SHOW_FIRST = 8;
const MAERKTE_FIRST = 4;

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const km = (n) => n.toLocaleString('de-DE');
const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

let state = null; // { hoefe, getMap }
let fehler = false;
let layer = null;
let request = 0;
let alleZeigen = false;
let alleMaerkte = false;
let nurArt = ''; // Filter über der Liste, z. B. nur Imkereien

// Nach jeder Routenplanung aufrufen. getMap liefert die Leaflet-Karte (oder nichts).
export async function showHoflaeden({ route, getMap }) {
  const el = $('#hoflaeden');
  const my = ++request;
  state = null;
  fehler = false;
  alleZeigen = false;
  alleMaerkte = false;
  nurArt = '';
  clearMarkers();
  el.innerHTML = `<h2><span class="h-icon" aria-hidden="true">🧺</span> Hofläden &amp; Erzeuger an deiner Route ${hilfeKnopf('einkauf')}</h2><p class="meta">Suche Hofläden, Imkereien, Winzer und Wochenmärkte entlang der Strecke …</p>`;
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
    await ergaenzeLaden(body.hoflaeden, body.maerkte);
    if (my !== request) return;
    state = { hoefe: body.hoflaeden || [], maerkte: body.maerkte || [], coords: route.coords, route, getMap, unvollstaendig: Boolean(body.unvollstaendig) };
    render();
    window.dispatchEvent(new CustomEvent('tankplaner:hoflaeden'));
  } catch (err) {
    if (my !== request) return;
    el.innerHTML = `<h2><span class="h-icon" aria-hidden="true">🧺</span> Hofläden &amp; Erzeuger an deiner Route ${hilfeKnopf('einkauf')}</h2>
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
  // Ohne Ankunftszeit ist offen, ob dann Markt ist: Märkte stehen in diesem Fall nur unten in ihrer eigenen Liste.
  const ohneMarkt = new Set([...liste].filter((id) => id !== MARKT_WAHL));
  const plan = unterwegs ? (liste.size ? einkaufPlan() : null) : ohneMarkt.size ? einkaufsPlan(hoefe, ohneMarkt) : null;
  const sortiert = sortiere(hoefe, liste);
  const gefiltert = nurArt ? sortiert.filter((h) => h.art === nurArt) : sortiert;
  const sichtbar = alleZeigen ? gefiltert : gefiltert.slice(0, SHOW_FIRST);
  const mitSpecials = hoefeMitSpecials(hoefe);
  // Höfe mit Special stehen schon oben, als Tipp nicht noch einmal.
  const specialIds = new Set(mitSpecials.map((x) => x.hof.id));
  const tipps = besondereHoefe(hoefe.filter((h) => !specialIds.has(h.id)));
  const feste = hoefeMitFesten(hoefe);

  el.innerHTML = `
    <h2><span class="h-icon" aria-hidden="true">🧺</span> Hofläden &amp; Erzeuger an deiner Route ${hilfeKnopf('einkauf')}</h2>
    <p class="meta">Direkt beim Bauernhof oder Erzeuger kaufen, das Geld geht in deren Kasse.
      ${hoefe.length ? `${hoefe.length} ${hoefe.length === 1 ? 'Erzeuger' : 'Erzeuger: Hofläden, Imkereien, Manufakturen, Getränke, Kaminholz und Automaten'} bis 3 km neben der Strecke.` : ''}
      ${state.unvollstaendig ? 'Für einen Teil der Strecke war der Kartendienst gerade nicht erreichbar, dort fehlen eventuell Höfe.' : ''}</p>
    ${hoefe.length || state.maerkte.length ? schalterHtml() : ''}
    ${feste.length ? festeRouteHtml(feste) : ''}
    ${mitSpecials.length ? specialsRouteHtml(mitSpecials) : ''}
    ${tipps.length ? tippsHtml(tipps) : ''}
    ${regionenHtml(regionenDerRoute(state.coords || []))}
    ${listeHtml(liste)}
    ${plan && !unterwegs ? planHtml(plan) : ''}
    ${hoefe.length ? `
      <h3>${liste.size ? 'Passende Erzeuger zuerst' : 'Alle Erzeuger in Fahrtrichtung'}</h3>
      ${artFilterHtml(hoefe)}
      <ul class="hof-list">${sichtbar.map((h) => `<li>${hofCard(h, liste)}</li>`).join('')}</ul>
      ${gefiltert.length > sichtbar.length ? `<button type="button" class="ghost compact" data-hof-alle>Alle ${gefiltert.length} anzeigen</button>` : ''}`
    : '<p>An dieser Strecke ist in OpenStreetMap kein Hofladen und keine Imkerei eingetragen (bis 3 km Umkreis).</p>'}
    ${maerkteRouteHtml(state.maerkte)}
    <p class="meta">Hofläden aus OpenStreetMap und von Höfen, die sich selbst eingetragen haben. Produkte mit „?“ sind nur aus dem Namen vermutet, bei Höfen ohne Angabe lohnt ein Blick
      auf die Webseite. Viele Höfe haben saisonal oder nur an bestimmten Tagen offen, Automaten meist rund um die Uhr.
      Fehlt dein Lieblingshof? Jeder kann ihn auf <a href="https://www.openstreetmap.org" target="_blank" rel="noopener">openstreetmap.org</a> eintragen.</p>
    ${ladenHinweisHtml()}
    <p class="hof-werben"><a href="/hof-eintragen.html">Du hast einen Hofladen, eine Imkerei, eine Manufaktur, einen Hofautomaten oder verkaufst Likör, Wein, Saft oder Kaminholz? Erzeuger kostenlos eintragen →</a></p>`;

  bindListe(el);
  el.querySelector('[data-hof-alle]')?.addEventListener('click', () => {
    alleZeigen = true;
    render();
  });
  el.querySelector('[data-maerkte-alle]')?.addEventListener('click', () => {
    alleMaerkte = true;
    render();
  });
  el.querySelectorAll('[data-nur-art]').forEach((b) => b.addEventListener('click', () => {
    nurArt = b.dataset.nurArt;
    alleZeigen = false;
    render();
  }));
  const alle = [...hoefe, ...state.maerkte];
  el.querySelectorAll('[data-tipp-hin]').forEach((b) => b.addEventListener('click', () => {
    const h = alle.find((x) => x.id === b.dataset.tippHin);
    if (h) window.dispatchEvent(new CustomEvent('tankplaner:hof-hinfahren', { detail: h }));
  }));
  el.querySelectorAll('[data-tipp-karte]').forEach((b) => b.addEventListener('click', () => zeigeHof(b.dataset.tippKarte)));
  addMarkers(sortiert, plan, tipps, mitSpecials);
}

// „Alle · Hofläden · Imkereien …“ über der Liste, sobald es an der Strecke mehr als eine Art gibt.
function artFilterHtml(hoefe) {
  const arten = Object.keys(ARTEN).filter((a) => hoefe.some((h) => h.art === a));
  if (arten.length < 2) return '';
  const knopf = (a, text) => `<button type="button" class="chip${nurArt === a ? ' good' : ''}" data-nur-art="${a}" aria-pressed="${nurArt === a}">${text}</button>`;
  return `<div class="chips hof-art-filter" role="group" aria-label="Art des Erzeugers">
      ${knopf('', `Alle ${hoefe.length}`)}
      ${arten.map((a) => knopf(a, `${ARTEN[a].icon} ${ARTEN[a].mehrere} ${hoefe.filter((h) => h.art === a).length}`)).join('')}
    </div>`;
}

// ---------- Wochenmärkte ----------

// Anbieter, die selbst angegeben haben, dass sie auf diesem Markt stehen.
export function haendlerHtml(m) {
  if (!m.haendler?.length) return '<p class="meta small">Welche Erzeuger hier stehen, ist noch nicht eingetragen.</p>';
  return `<p class="hof-tipp-was"><strong>Diese Erzeuger stehen hier:</strong></p><ul class="hof-tipp-liste">${m.haendler.map((h) => `<li>
      <a href="${esc(hofPfad(h))}" target="_blank" rel="noopener">${artIcon(h)} ${esc(h.name)}</a>${h.bestaetigt ? ' ✓' : ' <span class="meta small">(noch nicht bestätigt)</span>'}
      <span class="meta">${esc(tageText(h.plan))}${h.produkte.length ? ` · ${h.produkte.map((id) => esc(produkt(id)?.label || id)).join(', ')}` : ''}</span></li>`).join('')}</ul>`;
}

export function marktZeiten(m) {
  return tageText(marktPlan(m.oeffnungszeiten)) || oeffnungDeutsch(m.oeffnungszeiten);
}

// Karte eines Marktes. `knoepfe` = eigene Knöpfe (Route: hinfahren, Hoftour: aufnehmen).
export function marktHtml(m, { knoepfe = '', lage = '', now = new Date(), melden = true } = {}) {
  const wo = [m.adresse, ortText(m)].filter(Boolean).join(', ');
  return `<div class="hof hof-markt">
      <div class="hof-head"><strong>🥕 ${esc(m.name)}</strong>
        ${m.termin ? `<span class="badge${m.termin.jetzt ? ' good' : ''}">${esc(terminText(m.termin, now))}</span>` : ''}</div>
      ${wo ? `<div class="meta">${esc(wo)}</div>` : ''}
      ${m.oeffnungszeiten ? `<p class="meta">Markttage: ${esc(marktZeiten(m))}</p>` : '<p class="meta">Markttage sind nicht eingetragen.</p>'}
      ${lage}
      ${ladenHtml(m)}
      ${warenHtml(m, { melden })}
      ${haendlerHtml(m)}
      ${kontaktHtml(m)}
      <div class="hof-links">${merkKnopf({ ...m, ort: ortText(m) })}</div>
      ${knoepfe}
    </div>`;
}

function maerkteRouteHtml(maerkte, now = new Date()) {
  if (!maerkte.length) return '';
  const geordnet = maerkteOrdnen(maerkte, now);
  const mitTag = geordnet.filter((m) => m.oeffnungszeiten || m.haendler.length);
  const ohne = geordnet.filter((m) => !mitTag.includes(m));
  const sichtbar = alleMaerkte ? mitTag : mitTag.slice(0, MAERKTE_FIRST);
  return `<h3 class="maerkte-titel"><span aria-hidden="true">🥕</span> Wochenmärkte an deiner Route</h3>
    <p class="meta">Hier verkaufen viele Höfe aus der Gegend direkt am Stand. Der nächste Markttag steht oben. An Feiertagen fallen Märkte oft aus oder werden verlegt.</p>
    ${sichtbar.length ? `<ul class="hof-list">${sichtbar.map((m) => {
      const da = new Date(now.getTime() + ankunftMin(m) * 60000);
      const offen = marktOffenUm(m.oeffnungszeiten, da);
      return `<li>${marktHtml(m, { now,
        lage: `<div class="chips"><span class="chip">km ${m.routeKm}</span><span class="chip">Umweg ca. ${m.detourMin} Min · ${km(m.detourKm)} km</span>${offen ? '<span class="chip good">offen, wenn du jetzt losfährst</span>' : ''}</div>`,
        knoepfe: `<div class="hof-tipp-btns"><button type="button" class="${offen ? 'primary' : 'ghost'} compact" data-tipp-hin="${esc(m.id)}">Hinfahren</button>
          <button type="button" class="ghost compact" data-tipp-karte="${esc(m.id)}">Auf der Karte</button></div>` })}</li>`;
    }).join('')}</ul>` : ''}
    ${mitTag.length > sichtbar.length ? `<button type="button" class="ghost compact" data-maerkte-alle>Alle ${mitTag.length} Märkte anzeigen</button>` : ''}
    ${ohne.length ? `<p class="meta small">Außerdem Marktplätze ohne eingetragene Markttage: ${ohne.slice(0, 12).map((m) => `${esc(m.name)}${ortText(m) ? ` (${esc(ortText(m))})` : ''}`).join(', ')}${ohne.length > 12 ? ' …' : ''}</p>` : ''}`;
}

// Geschätzte Minuten bis zum Ort, wenn man jetzt losfährt.
function ankunftMin(x) {
  const { distanceKm, durationMin } = state.route;
  return (distanceKm > 0 ? (x.routeKm / distanceKm) * (durationMin || (distanceKm / 70) * 60) : 0) + (x.detourMin || 0) / 2;
}

// Saison-Specials eines Hofs als goldener Kasten (Hofkarte, Hoftour, Live-Popup).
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
            <button type="button" class="ghost compact" data-tipp-karte="${esc(h.id)}">Auf der Karte</button>${merkKnopf(h)}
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
      ${kontaktHtml(h)}
          <div class="hof-tipp-btns">
            <button type="button" class="primary compact" data-tipp-hin="${esc(h.id)}">Hinfahren</button>
            <button type="button" class="ghost compact" data-tipp-karte="${esc(h.id)}">Auf der Karte</button>${merkKnopf(h)}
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
      ${kontaktHtml(h)}
            <div class="hof-tipp-btns">
              <button type="button" class="primary compact" data-tipp-hin="${esc(h.id)}">Hinfahren</button>
              <button type="button" class="ghost compact" data-tipp-karte="${esc(h.id)}">Auf der Karte</button>${merkKnopf(h)}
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
  const where = [h.adresse, ortText(h)].filter(Boolean).map(esc).join(', ');
  const offen = offenJetzt(h);
  const hits = new Set(treffer(h, liste));
  const chips = h.produkte.length
    ? h.produkte.map((p) => {
      const info = produkt(p.id);
      return `<span class="chip${hits.has(p.id) ? ' good' : ''}${p.sicher ? '' : ' vermutet'}" title="${p.sicher ? 'laut Eintrag' : 'aus dem Namen vermutet'}">${info.icon} ${esc(info.label)}${p.sicher ? '' : ' ?'}</span>`;
    }).join('')
    : '<span class="chip">Angebot nicht eingetragen</span>';
  return `<div class="hof${hits.size ? ' hof-match' : ''}">
      <div class="hof-head"><strong>${esc(h.name)}</strong>
        <span class="badge">${artIcon(h)} ${artName(h)}</span>
        ${h.bio ? '<span class="badge good">Bio</span>' : ''}
        ${bestaetigtSchild(h)}
        ${aktuelleSpecials(h).length ? '<span class="badge special">🎁 Special</span>' : ''}
        ${offen === true ? '<span class="badge good">jetzt offen</span>' : offen === false ? '<span class="badge">jetzt zu</span>' : ''}</div>
      ${where ? `<div class="meta">${where}</div>` : ''}
      ${specialBoxHtml(h)}${festBoxHtml(h)}
      <div class="chips">${chips}</div>
      <div class="chips"><span class="chip">km ${h.routeKm}</span><span class="chip">Umweg ca. ${h.detourMin} Min · ${km(h.detourKm)} km</span></div>
      ${h.beschreibung ? `<p class="hof-text">${esc(h.beschreibung)}</p>` : ''}
      ${h.mehr ? `<p class="meta">Außerdem: ${esc(h.mehr)}</p>` : ''}
      ${zeitenText(h) ? `<p class="meta">Geöffnet: ${esc(zeitenText(h))}${statusZeile(h)}</p>` : ''}
      ${zeitenFrageHtml(h)}
      ${ladenHtml(h)}
      ${kontaktHtml(h)}
      ${aufMaerktenHtml(h)}
      ${h.sortiment?.length ? sortimentHtml(h.sortiment) : ''}
      ${hatAlkohol(h) ? `<p class="meta small">${ALKOHOL_TEXT}</p>` : ''}
      ${hatHolz(h) ? `<p class="meta small">${HOLZ_TEXT}</p>` : ''}
      <div class="hof-links">
        <button type="button" class="ghost compact" data-tipp-hin="${esc(h.id)}">Hinfahren</button>
        <a href="https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}" target="_blank" rel="noopener">Navigation</a>
        ${merkKnopf(h)}
        ${h.eingetragen ? `<a href="${esc(hofPfad(h))}" target="_blank" rel="noopener">Erzeuger-Seite</a>` : ''}
        ${meldenKnopf(h)}
      </div>
    </div>`;
}

// „Auch auf dem Wochenmarkt“: vom Hof selbst eingetragen.
export const aufMaerktenHtml = (h) => (h.maerkte?.length
  ? `<p class="meta">🥕 Auch auf dem Markt: ${h.maerkte.map((m) => esc(marktZeile(m))).join(' · ')}</p>` : '');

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
  const symbol = (h) => (specialIds.has(h.id) ? '🎁' : tippIds.has(h.id) ? '⭐' : artIcon(h));
  layer = L.layerGroup(zeigen.map((h) => L.marker([h.lat, h.lng], {
    title: h.name,
    icon: L.divIcon({ className: '', html: `<span class="pin hof-pin${imPlan.has(h.id) ? ' plan' : ''}${tippIds.has(h.id) ? ' tipp' : ''}${specialIds.has(h.id) ? ' special' : ''}">${symbol(h)}${imPlan.has(h.id) ? ` ${esc(h.name)}` : ''}</span>`, iconSize: null, iconAnchor: [0, 0] }),
    zIndexOffset: imPlan.has(h.id) ? 800 : specialIds.has(h.id) || tippIds.has(h.id) ? 600 : 0,
  }).bindPopup(`${symbol(h)} <strong>${esc(h.name)}</strong><br>${esc([h.adresse, h.ort].filter(Boolean).join(', '))}
    ${aktuelleSpecials(h).map((sp) => `<br>🎁 <b>${esc(sp.titel)}</b> ${esc(zeitraumText(sp))}`).join('')}
    ${h.produkte.length ? `<br>${h.produkte.map((p) => esc(produkt(p.id).label)).join(', ')}` : ''}
    ${zeitenText(h) ? `<br>Geöffnet: ${esc(zeitenText(h))}${statusZeile(h)}` : ''}
    <br>Umweg ca. ${h.detourMin} Min${kontaktHtml(h)}`))).addTo(map);
  // Wochenmärkte, die einen lesbaren nächsten Termin haben, als eigene Fähnchen.
  for (const m of maerkteOrdnen(state.maerkte).filter((x) => x.termin).slice(0, 20)) {
    L.marker([m.lat, m.lng], {
      title: m.name,
      icon: L.divIcon({ className: '', html: `<span class="pin hof-pin markt${imPlan.has(m.id) ? ' plan' : ''}">🥕${imPlan.has(m.id) ? ` ${esc(m.name)}` : ''}</span>`, iconSize: null, iconAnchor: [0, 0] }),
    }).bindPopup(marktHtml(m, { lage: `<p class="meta">Umweg ca. ${m.detourMin} Min</p>` })).addTo(layer);
  }
}

// Einkaufsliste zum Ankreuzen, auch im Reiter „Einkaufen“ (Einkaufstour). Beide Stellen bleiben gleich,
// weil jede Änderung das Ereignis „hofliste“ auslöst.
export function listeHtml(liste = loadList(), { titel = 'Meine Einkaufsliste', zusatz = 'zum Ankreuzen', maerkte = true } = {}) {
  const feld = (p) => `<label class="hof-check"><input type="checkbox" data-produkt="${p.id}" ${liste.has(p.id) ? 'checked' : ''}>
          <span>${p.icon} ${esc(p.label)}</span></label>`;
  return `<fieldset class="hof-liste">
      <legend>${titel} <span class="meta">${zusatz}</span></legend>
      <div class="hof-checks">
        ${PRODUKTE.map(feld).join('')}
      </div>
      <p class="hof-liste-arten">Oder gezielt dorthin</p>
      <div class="hof-checks">
        ${ART_WAHL.filter((a) => maerkte || a.id !== MARKT_WAHL).map(feld).join('')}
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

window.addEventListener('tankplaner:laden', async () => {
  const s = state;
  if (!s) return;
  await ergaenzeLaden(s.hoefe, s.maerkte);
  if (state === s) render();
});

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
  return einkaufUnterwegs([...state.hoefe, ...state.maerkte], loadList(), { kmh: durationMin > 0 ? (distanceKm / durationMin) * 60 : 70 });
}

export const hoefeFehler = () => fehler;

export function zeigeHof(id) {
  const h = state && [...state.hoefe, ...state.maerkte].find((x) => x.id === id);
  const map = state?.getMap?.();
  if (!h || !map) return;
  map.setView([h.lat, h.lng], 14);
  map.getContainer().scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// Für die Live-Fahrt: die schon geladenen Hofläden der geplanten Route (oder null, solange sie laden).
export function hoefeDerRoute() {
  return state?.hoefe || null;
}

export const maerkteDerRoute = () => state?.maerkte || [];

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
