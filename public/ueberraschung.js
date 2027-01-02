// „Lass dich leiten“: Themen antippen, die App plant ab dem Standort einen Tag mit den schönsten Orten und hält sie geheim.
// Jeder Stopp ist ein Päckchen: antippen deckt ihn auf, sonst verrät ihn erst die Live-Fahrt bei der Ankunft.
// Gespeichert wird nur auf diesem Gerät: Themen, Dauer, eingetippter Startort, schon gezeigte Orte (damit es beim
// nächsten Mal andere sind) und eine für später gemerkte Überraschung. Der GPS-Standort nie.
import { zeigeTeil } from './beutezug.js';
import { ladenAn } from './laden.js';
import { ARTEN, sonnenuntergang, uhrText } from './genuss-core.js';
import { exklusiv, hofName, istSchenken, isoTag, kartenLinkHtml, ort, planeGeschenk, tagName, ueberrasche, wikiLink, zeigeTour, zeitenZeile } from './genuss.js';
import { THEMEN, KM, andeutung, artText, auswahlTage, einpacken, geheimName, gueltigeThemen, merkeGesehen, ohneTreffer, ueberraschung, zeitenUnklar } from './ueberraschung-core.js';
import { ausTour, entpacke, packe } from './geschenk-core.js';
import { artIcon, artName } from './hof-arten.js';
import { fahrtkosten } from './hof-core.js';
import { holeStandort, standortFehlerText } from './geo-hilfe.js';
import { hilfeKnopf } from './hilfe-inhalt.js';
import { startGenuss } from './live.js';
import { verschenke } from './geschenk.js';
import { merkKnopf } from './liebling.js';

export const UEBERRASCHUNG_KEY = 'tankplaner-ueberraschung';
const TITEL = 'Überraschungstag';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lies = () => { try { return JSON.parse(localStorage.getItem(UEBERRASCHUNG_KEY) || '{}') || {}; } catch { return {}; } };
const speichere = (neu) => { try { localStorage.setItem(UEBERRASCHUNG_KEY, JSON.stringify({ ...lies(), ...neu })); } catch { /* privater Modus */ } };

let el;
let tour = null;
let offen = new Set(); // Ids der aufgedeckten Stopps
let zuletzt = null; // { start, datum, dauer, themen } für „Andere Überraschung“

export function setupUeberraschung() {
  el = document.querySelector('#ueberraschung');
  if (!el) return;
  const saved = lies();
  const themen = new Set(gueltigeThemen(saved.themen));
  el.innerHTML = `
    <h2><span class="h-icon" aria-hidden="true">🎁</span> Lass dich leiten ${hilfeKnopf('ueberraschung')}</h2>
    <p class="ub-motto">Ich zeige dir die schönsten Orte in deiner Nähe. Welche das sind, erfährst du erst, wenn du da bist.</p>
    <div class="ub-gemerkt" hidden></div>
    <p class="meta" data-ub-schenken hidden><strong>🎁 Zum Verschenken:</strong> Gib bei „Start“ ein, wo der Tag für die Beschenkten beginnt.</p>
    <form class="tour-form" id="ub-form">
      <fieldset class="ub-themen"><legend>Worauf hast du Lust?</legend>
        ${Object.entries(THEMEN).map(([id, t]) => `<label class="ub-thema"><input type="checkbox" name="thema" value="${id}" ${themen.has(id) ? 'checked' : ''}>
          <span><b aria-hidden="true">${t.icon}</b><strong>${t.label}</strong><small>${t.text}</small></span></label>`).join('')}
      </fieldset>
      <p class="meta ub-frei">Du kannst Themen verbinden. Ohne Auswahl nehme ich von allem das Schönste.</p>
      <fieldset class="genuss-wahl"><legend>Wie lange?</legend>
        ${[['halb', 'Halber Tag'], ['tag', 'Ganzer Tag']].map(([id, t]) => `<label class="hof-check"><input type="radio" name="dauer" value="${id}" ${(saved.dauer || 'halb') === id ? 'checked' : ''}> <span>${t}</span></label>`).join('')}
      </fieldset>
      <fieldset class="genuss-wahl" data-tage><legend>Wann?</legend></fieldset>
      <label>Start <input name="start" placeholder="Mein Standort oder Ort" autocomplete="street-address" value="${esc(saved.start || '')}"></label>
      <button type="submit" class="primary ub-los">Überrasch mich</button>
    </form>
    <p id="ub-status" class="meta" role="status" aria-live="polite"></p>
    <div id="ub-ergebnis" hidden></div>`;
  tageHtml();
  zeigeGemerkt();
  const form = el.querySelector('#ub-form');
  form.addEventListener('submit', (e) => { e.preventDefault(); los(form); });
  el.querySelector('#ub-ergebnis').addEventListener('click', klick);
  el.querySelector('.ub-gemerkt').addEventListener('click', gemerktKlick);
  schenkModus();
  window.addEventListener('tankplaner:schenkmodus', schenkModus);
  window.addEventListener('tankplaner:ueberraschung', () => { tageHtml(); zeigen(); });
  // Geschenkte Überraschung: genuss.js hat sie ab dem eigenen Start geplant.
  window.addEventListener('tankplaner:geheim', (e) => { zuletzt = null; zeige(e.detail); });
}

// Verschenkt wird ab dem Ort der Beschenkten, sonst ohne Eingabe ab dem eigenen Standort.
function schenkModus() {
  const an = istSchenken();
  el.querySelector('[data-ub-schenken]').hidden = !an;
  el.querySelector('#ub-form').elements.start.placeholder = an ? 'z. B. Wohnort der Beschenkten' : 'Mein Standort oder Ort';
}

function zeigen() {
  zeigeTeil('ueberraschung');
  document.querySelector('.tab[data-tab="einkauf"]')?.click();
  setTimeout(() => el.scrollIntoView({ block: 'start' }), 50);
}

// Die App bleibt oft tagelang offen: „Heute“ immer frisch bestimmen.
function tageHtml() {
  const box = el.querySelector('[data-tage]');
  const vorher = box.querySelector(':checked')?.value;
  const tage = auswahlTage();
  const gewaehlt = tage.some((t) => t.datum === vorher) ? vorher : tage[0].datum;
  box.innerHTML = `<legend>Wann?</legend>${tage.map((t) => `<label class="hof-check"><input type="radio" name="datum" value="${t.datum}" ${t.datum === gewaehlt ? 'checked' : ''}> <span>${t.label}</span></label>`).join('')}`;
}

function status(text, bad = false) {
  const s = el.querySelector('#ub-status');
  s.textContent = text;
  s.classList.toggle('bad', bad);
}

async function startOrt(geschenk = false) {
  const text = el.querySelector('#ub-form').elements.start.value.trim();
  if (text) return ort(text);
  if (geschenk) throw new Error('Gib bei „Start“ ein, wo der Tag für die Beschenkten beginnt.');
  status('Bestimme deinen Standort …');
  try {
    const { coords } = await holeStandort();
    return { label: 'Mein Standort', coord: [coords.longitude, coords.latitude] };
  } catch (err) {
    throw new Error(standortFehlerText(err));
  }
}

async function rechne(tun) {
  const knoepfe = [...el.querySelectorAll('button')];
  knoepfe.forEach((b) => { b.disabled = true; });
  try {
    await tun();
  } catch (err) {
    status(err.message, true);
  } finally {
    knoepfe.forEach((b) => { b.disabled = false; });
  }
}

function los(form) {
  const f = form.elements;
  if (f.datum.value < isoTag(new Date())) tageHtml();
  const wahl = { datum: f.datum.value, dauer: f.dauer.value, themen: gueltigeThemen([...form.querySelectorAll('[name=thema]:checked')].map((x) => x.value)) };
  speichere({ themen: wahl.themen, dauer: wahl.dauer, start: f.start.value.trim() });
  return rechne(async () => {
    zuletzt = { ...wahl, start: await startOrt(istSchenken()) };
    await packen();
  });
}

async function packen() {
  const { start, datum, dauer, themen } = zuletzt;
  const { gesehen = [] } = lies();
  const neu = await ueberrasche({
    start, datum, dauer, themen, km: KM[dauer], melde: status,
    waehle: (data) => ueberraschung({ start: start.coord, datum, dauer, themen, gesehen, ...data }).planen,
  });
  if (!neu) return; // es läuft schon eine andere Berechnung
  const stopps = neu.tage[0].stopps;
  if (!stopps.length) {
    el.querySelector('#ub-ergebnis').hidden = true;
    status(`${datum === isoTag(new Date()) && new Date().getHours() >= 14 ? 'Für heute wird es knapp. Nimm lieber morgen oder das Wochenende.' : 'Für diesen Tag finde ich hier nichts, das sicher passt. Nimm ein anderes Thema oder einen anderen Tag.'}`, true);
    return;
  }
  speichere({ gesehen: merkeGesehen(gesehen, stopps.map((s) => s.item.id)) });
  zeige(neu);
}

function zeige(neu) {
  tour = neu;
  tour.geheim = true;
  offen = new Set();
  status('');
  zeigeTeil('ueberraschung');
  document.querySelector('.tab[data-tab="einkauf"]')?.click();
  render();
  el.querySelector('#ub-ergebnis').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

const symbol = (s) => (s.typ === 'hof' ? artIcon(s.item) : ARTEN[s.item.art]?.icon || '📍');
const text = (it) => it.wissen || it.mehr || (/^https?:\S+$/.test(it.beschreibung || '') ? '' : it.beschreibung) || '';

function stoppHtml(s, nr, datum) {
  const it = s.item;
  const wann = `<span class="ub-wann">gegen ${esc(s.ankunft)} Uhr, etwa ${s.bleibMin} Min.</span>`;
  const pause = s.pauseUm ? '<li class="ub-pause">🥪 Davor ist Zeit für eine Mittagspause.</li>' : '';
  if (!offen.has(it.id)) {
    return `${pause}<li><button type="button" class="ub-paket" data-auf="${esc(it.id)}" aria-label="${geheimName(nr)} aufdecken">
      <span class="ub-schleife" aria-hidden="true">🎁</span>
      <span class="ub-text"><small>${geheimName(nr)}</small><strong>${esc(andeutung(s))}</strong>${wann}
        ${s.offen === false || zeitenUnklar(s, datum) ? '<span class="ub-warn">Öffnungszeiten nicht sicher: vor der Fahrt aufdecken und nachsehen.</span>' : ''}</span>
      <span class="ub-tipp" aria-hidden="true">Aufdecken</span></button></li>`;
  }
  const links = [wikiLink(it), it.website && `<a href="${esc(it.website)}" target="_blank" rel="noopener">Webseite</a>`, kartenLinkHtml(it)].filter(Boolean);
  return `${pause}<li class="ub-offen" tabindex="-1" data-id="${esc(it.id)}">
    <span class="ub-schleife" aria-hidden="true">${symbol(s)}</span>
    <div class="ub-text"><small>${esc(s.typ === 'hof' ? artName(it) : artText(s))}</small><strong>${s.typ === 'hof' ? hofName(it) : esc(it.name)}</strong>${wann}
      ${s.fest ? `<p>🎪 ${esc(s.fest.titel)}</p>` : ''}${text(it) ? `<p>${esc(text(it))}</p>` : ''}
      ${zeitenZeile(it, datum) || (it.art === 'burg' ? '<div class="meta">Von außen ansehen. Ob man hineinkommt, bitte vorher prüfen.</div>' : '')}
      ${links.length ? `<div class="meta small">${links.join(' · ')}</div>` : ''}${merkKnopf(it)}</div></li>`;
}

const dauerText = (min) => (min < 60 ? `${min} Min.` : `${Math.floor(min / 60)} Std.${min % 60 ? ` ${min % 60} Min.` : ''}`);

function render() {
  const out = el.querySelector('#ub-ergebnis');
  const { start, tage, themen = [], sprit, auto, geschenk } = tour;
  const alle = tage.flatMap((t) => t.stopps);
  const fehlt = ohneTreffer(themen, alle);
  const spaeter = tage[0].datum > isoTag(new Date());
  let nr = 0;
  const rucksack = einpacken(alle);
  out.innerHTML = `
    ${tage.map((t, i) => {
      if (!t.stopps.length) return '';
      const km = Math.round(t.route?.distanceKm ?? t.km);
      const kosten = sprit?.price && !ladenAn() ? fahrtkosten(km, auto.consumption, sprit.price) : null;
      const sonne = themen.includes('romantik') ? sonnenuntergang(t.datum, start.coord) : null;
      return `<section class="ub-tag">
        <h3>${esc(tagName(t.datum))}: dein ${TITEL}</h3>
        <p>Los geht es um ${esc(t.startUhr)} Uhr, gegen ${esc(t.ende)} Uhr bist du zurück. Rundfahrt mit ${t.route ? '' : 'etwa '}${km} km und ${dauerText(Math.round(t.route?.durationMin ?? t.fahrMin))} Fahrzeit${kosten != null ? `, Sprit für rund ${Math.round(kosten)} €` : ''}.</p>
        ${sonne ? `<p class="meta">🌅 Die Sonne geht um ${uhrText(sonne)} Uhr unter.</p>` : ''}
        <ol class="ub-liste">${t.stopps.map((s) => stoppHtml(s, nr++, t.datum)).join('')}</ol>
        ${t.route ? `<button type="button" class="primary ub-fahrt" data-fahrt="${i}">${t.stopps.every((s) => offen.has(s.item.id)) ? 'Losfahren' : 'Losfahren und überraschen lassen'}</button>`
        : '<p class="meta">Die Strecke ist gerade nicht abrufbar. Versuch es gleich noch einmal.</p>'}
      </section>`;
    }).join('')}
    ${fehlt.length ? `<p class="meta">Zum Thema ${esc(fehlt.map((id) => THEMEN[id].label).join(' und '))} habe ich hier für diesen Tag nichts Passendes gefunden. Dafür sind andere schöne Orte dabei.</p>` : ''}
    ${rucksack.length ? `<p class="ub-rucksack">🎒 Nimm mit: ${esc(rucksack.join(', '))}.</p>` : ''}
    <div class="ub-knoepfe">
      ${zuletzt ? '<button type="button" class="ghost" data-neu>Andere Überraschung</button>' : ''}
      ${spaeter ? '<button type="button" class="ghost" data-merken>Für den Tag merken</button>' : ''}
      ${geschenk ? '' : '<button type="button" class="ghost" data-schenken>Verschenken</button>'}
      <button type="button" class="ghost" data-alles>Alles zeigen und anpassen</button>
    </div>`;
  out.hidden = false;
}

function klick(e) {
  const b = e.target.closest('button');
  if (!b || !tour) return;
  if (b.dataset.auf) {
    offen.add(b.dataset.auf);
    render();
    el.querySelector(`.ub-offen[data-id="${CSS.escape(b.dataset.auf)}"]`)?.focus();
  } else if (b.dataset.fahrt) fahre(tour.tage[Number(b.dataset.fahrt)]);
  else if ('neu' in b.dataset) rechne(packen);
  else if ('merken' in b.dataset) merken();
  else if ('schenken' in b.dataset) verschenke(tour);
  else if ('alles' in b.dataset) {
    el.querySelector('#ub-ergebnis').hidden = true;
    tour.bereich = null;
    zeigeTour(tour);
  }
}

function fahre(t) {
  if (!navigator.geolocation) return status('Dein Gerät gibt keinen Standort heraus.', true);
  startGenuss({
    start: tour.start.coord, label: tour.start.label, route: t.route, titel: TITEL,
    stopps: t.stopps.map((s, i) => ({
      id: s.item.id, typ: s.typ, art: s.item.art, angebot: s.item.produkte?.map((p) => p.id), lat: s.item.lat, lng: s.item.lng,
      ...(offen.has(s.item.id) ? { name: s.item.name } : { name: geheimName(i), geheim: { name: s.item.name, text: text(s.item) } }),
    })),
  });
}

// ---------- Für später merken ----------

function merken() {
  const g = ausTour(tour, { geheim: true });
  if (!g) return;
  speichere({ gemerkt: { datum: tour.tage[0].datum, code: packe(g) } });
  zeigeGemerkt();
  status('Gemerkt. An dem Tag wartet deine Überraschung hier oben auf dich.');
}

function gemerkt() {
  const m = lies().gemerkt;
  if (!m) return null;
  const g = entpacke(m.code);
  if (g && /^\d{4}-\d\d-\d\d$/.test(m.datum) && m.datum >= isoTag(new Date())) return { g, datum: m.datum };
  speichere({ gemerkt: undefined });
  return null;
}

function zeigeGemerkt() {
  const box = el.querySelector('.ub-gemerkt');
  const m = gemerkt();
  box.hidden = !m;
  if (!m) return;
  box.innerHTML = `<p><strong>🎁 Deine Überraschung für ${esc(m.datum === isoTag(new Date()) ? 'heute' : tagName(m.datum))} wartet.</strong></p>
    <div class="ub-knoepfe"><button type="button" class="primary" data-oeffnen>Öffnen</button><button type="button" class="ghost" data-weg>Verwerfen</button></div>`;
}

function gemerktKlick(e) {
  if (e.target.closest('[data-weg]')) {
    speichere({ gemerkt: undefined });
    zeigeGemerkt();
  } else if (e.target.closest('[data-oeffnen]')) {
    const m = gemerkt();
    if (!m) return zeigeGemerkt();
    rechne(() => exklusiv(async () => {
      const t = await planeGeschenk(m.g, await startOrt(), m.datum, status);
      delete t.geschenk; // eigene Überraschung: darf man auch verschenken
      zuletzt = null;
      zeige(t);
    }));
  }
}
