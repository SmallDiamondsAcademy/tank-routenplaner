// „Reiseplan“: ein paar Tage an einem Ort, im Urlaub, auf Dienstreise oder einfach nach Feierabend. Die App schlägt für jeden Tag
// etwas vor oder zeigt, was an dem Tag offen hat, zum Selbstaussuchen: Erleben, Essen, Einkaufen beim Erzeuger, günstig tanken.
// Gespeichert wird nur auf diesem Gerät: Auswahl, eingetippter Ort und der Plan. Der GPS-Standort nie.
import { zeigeTeil } from './beutezug.js';
import { ARTEN, brauchtZeiten, zeitenAm } from './genuss-core.js';
import { hofName, isoTag, kartenLinkHtml, ort as sucheOrt, tagName, wikiLink } from './genuss.js';
import { ICON, LUST, LUST_ANFANG, STOPPS_MAX, TAGE_MAX, UMKREIS, artWort, bedarf, entpacke, frischeAuf, grobeStrecke, gueltigeLust, ideen, istDatum, packe, planeAlle, plusTage, rechneTag, reiseTage, rubrik, verplant, vorschlag } from './reise-core.js';
import { artIcon, artName, ortText } from './hof-arten.js';
import { kontaktHtml } from './hof-kontakt.js';
import { fillLiters, istElektro, loadAuto } from './auto.js';
import { mitAnhaenger } from './gespann-core.js';
import { gbPreiseFuer } from './gb-sprit.js';
import { ergaenzeLaden, ladenHinweisHtml, ladenHtml } from './laden.js';
import { holeStandort, standortFehlerText } from './geo-hilfe.js';
import { hilfeKnopf } from './hilfe-inhalt.js';
import { merkKnopf } from './liebling.js';
import { startGenuss } from './live.js';

export const REISE_KEY = 'tankplaner-reise';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lies = () => { try { return JSON.parse(localStorage.getItem(REISE_KEY) || '{}') || {}; } catch { return {}; } };
const speichere = (neu) => { try { localStorage.setItem(REISE_KEY, JSON.stringify({ ...lies(), ...neu })); } catch { /* privater Modus */ } };
const zahl = (n, stellen = 0) => n.toLocaleString('de-DE', { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
const KURZ = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const RUBRIKEN = { erleben: ['✨', 'Erleben'], essen: ['🍽️', 'Essen und Trinken'], einkaufen: ['🧺', 'Beim Erzeuger einkaufen'] };
const MIT = { essen: '🍽️ Essen', einkaufen: '🧺 Einkaufen beim Erzeuger', tanken: '⛽ Günstig tanken' };

let el;
let plan = null; // { art, ab, lust, mit, start, ort, tage: [{ datum, modus, ab, stopps, plan, route, faktor, sprit }] }
let aktiv = 0;
let offen = {}; // Rubrik → so viele Ideen zeigen
let laufend = false;
let warteStrecke;
let karte = null;

export function setupReise() {
  el = document.querySelector('#reise');
  if (!el) return;
  const g = lies();
  const art = g.art === 'urlaub' ? 'urlaub' : g.art === 'dienst' ? 'dienst' : '';
  const lust = new Set(Array.isArray(g.lust) ? gueltigeLust(g.lust) : LUST_ANFANG);
  el.innerHTML = `
    <h2><span class="h-icon" aria-hidden="true">🧳</span> Urlaub, Dienstreise, Feierabend ${hilfeKnopf('reise')}</h2>
    <p class="ub-motto">Du bist ein paar Tage an einem Ort? Ich zeige dir, was sich lohnt, und mache daraus deinen Plan.</p>
    <div class="ub-gemerkt" hidden></div>
    <form class="tour-form" id="reise-form">
      <fieldset class="ub-themen reise-art"><legend>Wie viel Zeit hast du?</legend>
        ${[['urlaub', '🏖️', 'Urlaub', 'Ganze Tage'], ['dienst', '💼', 'Dienstreise oder Feierabend', 'Abende, am Wochenende ganze Tage']].map(([id, icon, t, text]) => `<label class="ub-thema"><input type="radio" name="art" value="${id}" ${(art || 'urlaub') === id ? 'checked' : ''}><span><b aria-hidden="true">${icon}</b><strong>${t}</strong><small>${text}</small></span></label>`).join('')}
      </fieldset>
      <label>Wo bist du? <input name="start" data-loeschbar placeholder="Mein Standort oder Ort, Hotel" autocomplete="street-address" value="${esc(g.start || '')}"></label>
      <div class="reise-zeit">
        <label>Von <input type="date" name="von" required></label>
        <label>Bis <input type="date" name="bis" required></label>
        <label data-nur-dienst>Feierabend ab <select name="ab">${['15:00', '16:00', '16:30', '17:00', '17:30', '18:00', '18:30', '19:00'].map((u) => `<option value="${u}" ${(g.ab || '17:30') === u ? 'selected' : ''}>${u} Uhr</option>`).join('')}</select></label>
      </div>
      <fieldset class="genuss-wahl"><legend>Worauf hast du Lust?</legend>
        ${Object.entries(LUST).map(([id, l]) => `<label class="hof-check"><input type="checkbox" name="lust" value="${id}" ${lust.has(id) ? 'checked' : ''}> <span>${l.icon} ${l.label}</span></label>`).join('')}
      </fieldset>
      <fieldset class="genuss-wahl"><legend>Was soll dabei sein?</legend>
        ${Object.entries(MIT).map(([id, t]) => `<label class="hof-check"><input type="checkbox" name="mit" value="${id}" ${g.mit?.[id] === false ? '' : 'checked'}> <span>${id === 'tanken' && istElektro(loadAuto()) ? '⚡ Laden' : t}</span></label>`).join('')}
      </fieldset>
      <button type="submit" class="primary ub-los">Plan vorschlagen</button>
      <button type="submit" class="ghost ub-los" name="selbst" value="1">Ideen zeigen, ich suche selbst aus</button>
    </form>
    <p id="reise-status" class="meta" role="status" aria-live="polite"></p>
    <div id="reise-ergebnis" hidden></div>`;
  const form = el.querySelector('#reise-form');
  zeitraum(form, true);
  form.addEventListener('change', (e) => {
    if (e.target.name === 'art') zeitraum(form, true);
    if (e.target.name === 'von') zeitraum(form);
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); los(form, Boolean(e.submitter?.name)); });
  el.querySelector('#reise-ergebnis').addEventListener('click', klick);
  el.querySelector('.ub-gemerkt').addEventListener('click', (e) => {
    if (e.target.closest('[data-weg]')) loesche();
    else if (e.target.closest('[data-oeffnen]')) oeffne();
  });
  zeigeGemerkt();
  window.addEventListener('tankplaner:reise', () => {
    if (!plan) { zeitraum(form); zeigeGemerkt(); }
    zeigeTeil('reise');
    document.querySelector('.tab[data-tab="einkauf"]')?.click();
    setTimeout(() => el.scrollIntoView({ block: 'start' }), 50);
  });
  window.addEventListener('tankplaner:laden', async () => { if (plan) { await ergaenzeLaden(alleOrte()); render(); } });
}

// Die App bleibt oft tagelang offen: Vergangene Tage gibt es nicht zur Auswahl. Üblich sind eine Woche Urlaub oder die Arbeitswoche.
function zeitraum(form, neu = false) {
  const f = form.elements;
  const heute = isoTag(new Date());
  const dienst = f.art.value === 'dienst';
  el.querySelector('[data-nur-dienst]').hidden = !dienst;
  f.von.min = heute;
  const verschoben = f.von.value && f.bis.value < f.von.value;
  if (!(f.von.value >= heute)) f.von.value = heute;
  f.bis.min = f.von.value;
  f.bis.max = plusTage(f.von.value, TAGE_MAX - 1);
  if (neu || verschoben || !(f.bis.value >= f.von.value)) {
    const wt = new Date(`${f.von.value}T12:00:00`).getDay();
    f.bis.value = plusTage(f.von.value, dienst && wt >= 1 && wt <= 4 ? 5 - wt : dienst ? 4 : 6);
  } else if (f.bis.value > f.bis.max) f.bis.value = f.bis.max;
}

function status(text, bad = false) {
  const s = el.querySelector('#reise-status');
  s.textContent = text;
  s.classList.toggle('bad', bad);
}

async function rechne(tun) {
  if (laufend) return;
  laufend = true;
  el.classList.add('rechnet');
  el.querySelectorAll('#reise-form button').forEach((b) => { b.disabled = true; });
  try { await tun(); } catch (err) { status(err.message, true); } finally {
    laufend = false;
    el.classList.remove('rechnet');
    el.querySelectorAll('#reise-form button').forEach((b) => { b.disabled = false; });
  }
}

async function getJson(url, post) {
  const res = await fetch(url, post ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(post) } : undefined);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || 'Anfrage fehlgeschlagen'), { punkt: body.punkt });
  return body;
}

async function standort() {
  status('Bestimme deinen Standort …');
  try {
    const { coords } = await holeStandort();
    return { label: 'Mein Standort', coord: [coords.longitude, coords.latitude], gps: true };
  } catch (err) { throw new Error(standortFehlerText(err)); }
}

// Alles, was es rund um den Ort gibt. Fällt eine Quelle aus, geht es mit den anderen weiter.
async function holeOrt(start, tage) {
  status('Ich schaue mich in der Gegend um …');
  const km = Math.max(...tage.map((t) => UMKREIS[t.modus]));
  const wo = `lat=${start.coord[1]}&lon=${start.coord[0]}&km=${km}`;
  const [g, e, m] = await Promise.allSettled([getJson(`/api/genuss?${wo}`), getJson(`/api/einkehr?${wo}`), getJson(`/api/maerkte?${wo}`)]);
  if ([g, e].every((x) => x.status === 'rejected')) throw g.reason;
  const ort = { hoefe: g.value?.hoflaeden || [], ziele: g.value?.ziele || [], einkehr: e.value?.orte || [], maerkte: m.value?.maerkte || [], preis: g.value?.sprit?.price ?? null };
  await ergaenzeLaden(ort.hoefe, ort.ziele, ort.einkehr, ort.maerkte);
  return ort;
}
const alleOrte = () => [...plan.ort.hoefe, ...plan.ort.ziele, ...plan.ort.einkehr, ...plan.ort.maerkte, ...plan.tage.flatMap((t) => t.stopps.map((s) => s.item))];

function los(form, selbst) {
  const f = form.elements;
  const gewaehlt = (name) => [...form.querySelectorAll(`[name=${name}]:checked`)].map((x) => x.value);
  const lust = gueltigeLust(gewaehlt('lust'));
  const an = new Set(gewaehlt('mit'));
  const mit = { essen: an.has('essen'), einkaufen: an.has('einkaufen'), tanken: an.has('tanken') };
  if (!lust.length && !mit.essen && !mit.einkaufen) return status('Tipp mindestens eine Sache an, auf die du Lust hast.', true);
  if (!istDatum(f.von.value) || !istDatum(f.bis.value) || f.bis.value < isoTag(new Date())) return status('Wähle Tage ab heute.', true);
  const art = f.art.value;
  const tage = reiseTage({ art, von: f.von.value, bis: f.bis.value }).map((t) => ({ ...t, ab: f.ab.value, stopps: [] }));
  if (!tage.length) return status('Das Ende liegt vor dem Anfang. Prüf bitte die beiden Tage.', true);
  const text = f.start.value.trim();
  speichere({ art, lust, mit, ab: f.ab.value, start: text });
  return rechne(async () => {
    const start = text ? await sucheOrt(text) : await standort();
    const ort = await holeOrt(start, tage);
    plan = { art, ab: f.ab.value, lust, mit, start, ort, tage };
    if (!selbst) {
      status('Ich stelle deine Tage zusammen …');
      await new Promise((r) => setTimeout(r, 30)); // erst die Meldung zeigen, dann rechnen
      planeAlle({ start: start.coord, ort, tage, lust, mit }).forEach((stopps, i) => { tage[i].stopps = stopps; });
    }
    zeige();
  });
}

function zeige() {
  aktiv = Math.max(0, plan.tage.findIndex((t) => t.stopps.length));
  offen = {};
  plan.tage.forEach(zeiten);
  merke();
  status('');
  render();
  strecke();
  el.querySelector('#reise-ergebnis').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

function zeiten(t) {
  t.plan = t.stopps.length ? rechneTag({ start: plan.start.coord, stopps: t.stopps, tag: t, faktor: t.faktor || 1 }) : null;
  if (t.plan) t.stopps = t.plan.stopps;
}

// ---------- Merken, öffnen, löschen ----------

const merke = () => { speichere({ plan: plan.tage.some((t) => t.stopps.length) ? packe(plan) : undefined }); zeigeGemerkt(); };

function zeigeGemerkt() {
  const box = el.querySelector('.ub-gemerkt');
  const g = plan ? null : entpacke(lies().plan);
  box.hidden = !g;
  if (!g) return;
  const n = g.tage.filter((t) => t.stopps.length).length;
  box.innerHTML = `<p><strong>🧳 Dein Plan${g.ort.gps ? '' : `: ${esc(g.ort.label)}`}</strong><br>${esc(tagName(g.tage[0].datum))}${g.tage.length > 1 ? ` bis ${esc(tagName(g.tage.at(-1).datum))}` : ''}, ${n === 1 ? 'ein Tag' : `${n} Tage`} geplant</p>
    <div class="ub-knoepfe"><button type="button" class="primary" data-oeffnen>Öffnen</button><button type="button" class="ghost" data-weg>Löschen</button></div>`;
}

function oeffne() {
  const g = entpacke(lies().plan);
  if (!g) return zeigeGemerkt();
  return rechne(async () => {
    const start = g.ort.gps ? await standort() : g.ort;
    const ort = await holeOrt(start, g.tage);
    plan = { ...g, start, ort, tage: frischeAuf(g.tage, ort).map((t) => ({ ...t, ab: g.ab })) };
    zeige();
  });
}

let leisteZeit;
function loesche() {
  const alt = { roh: lies().plan, plan, aktiv };
  plan = null;
  speichere({ plan: undefined });
  el.querySelector('#reise-ergebnis').hidden = true;
  zeigeGemerkt();
  document.querySelector('.weg-leiste')?.remove();
  clearTimeout(leisteZeit);
  const leiste = document.createElement('div');
  leiste.className = 'weg-leiste';
  leiste.setAttribute('role', 'status');
  leiste.innerHTML = '<span>Plan gelöscht</span><button type="button">Rückgängig</button>';
  leiste.querySelector('button').addEventListener('click', () => {
    leiste.remove();
    speichere({ plan: alt.roh });
    plan = alt.plan;
    aktiv = alt.aktiv;
    zeigeGemerkt();
    if (plan) render();
  });
  document.body.append(leiste);
  leisteZeit = setTimeout(() => leiste.remove(), 8000);
}

// ---------- Anzeige ----------

const symbol = (s) => (s.typ === 'tanken' ? '⛽' : s.typ === 'hof' ? artIcon(s.item) : ICON[s.item.was] || ARTEN[s.item.art]?.icon || '📍');
const sorte = (s) => (s.typ === 'tanken' ? 'Tankstelle' : s.typ === 'hof' ? artName(s.item) : artWort(s));
const name = (s) => (s.typ === 'hof' ? hofName(s.item) : esc(s.item.name));
const dauer = (min) => (min < 60 ? `${min} Min.` : `${Math.floor(min / 60)} Std.${min % 60 ? ` ${min % 60} Min.` : ''}`);

function offenText(s, datum) {
  if (s.typ === 'tanken') return '';
  // Eingetragen sind dort oft nur die Kassenzeiten.
  if (['Theater', 'Kino'].includes(s.item.was)) return 'Programm auf der Webseite';
  const z = zeitenAm(s.item, datum);
  // Ende offen: nur sagen, was bekannt ist.
  if (z && s.item.offenesEnde) return `offen ab ${z.replace(/(?:–|-)(?:22|23:59|24)(?= Uhr)/g, '')}`;
  if (z) return z === 'rund um die Uhr' ? 'rund um die Uhr' : `offen ${z}`;
  return s.typ !== 'ziel' || brauchtZeiten(s.item) ? 'Zeiten bitte vorher prüfen' : '';
}

function stoppHtml(s, t) {
  const it = s.item;
  const text = it.mehr || (/^https?:\S+$/.test(it.beschreibung || '') ? '' : it.beschreibung) || '';
  const links = s.typ === 'hof' || s.typ === 'essen' || s.typ === 'abend' ? kontaktHtml(it) : '';
  const mehr = [s.typ === 'ziel' && wikiLink(it), s.typ === 'ziel' && it.website && `<a href="${esc(it.website)}" target="_blank" rel="noopener">Webseite</a>`, kartenLinkHtml(it)].filter(Boolean).join(' · ');
  return `${s.freiMin ? `<li class="genuss-pause"><span></span><span>🌤️ ${dauer(s.freiMin)} freie Zeit</span></li>` : ''}
    <li class="genuss-stopp ${s.typ === 'hof' ? 'genuss-hof' : ''}"><div class="genuss-zeit">${esc(s.ankunft)}</div><div>
      <div class="hof-head"><strong>${symbol(s)} ${name(s)}</strong> ${s.dunkel ? '<span class="badge warn">dann schon dunkel</span>' : s.offen === false ? '<span class="badge warn">hat dann zu</span>' : ''}</div>
      <div class="meta">${[esc(sorte(s)), esc((it.kueche || []).join(', ')), it.veggie && 'auch vegetarisch', esc(offenText(s, t.datum)), `etwa ${dauer(s.bleibMin)}`].filter(Boolean).join(' · ')}</div>
      ${s.fest ? `<div class="meta">🎪 ${esc(s.fest.titel)}</div>` : ''}${text ? `<div class="meta">${esc(text)}</div>` : ''}
      ${it.adresse || ortText(it) ? `<div class="meta">${esc([it.adresse, ortText(it)].filter((x, i, a) => x && a.indexOf(x) === i).join(', '))}</div>` : ''}
      ${s.typ === 'tanken' ? '' : ladenHtml(it)}${links}${mehr ? `<div class="meta small">${mehr}</div>` : ''}
      <div class="genuss-stopp-knoepfe"><button type="button" class="link-btn" data-raus="${esc(it.id)}" aria-label="${esc(it.name)} aus dem Plan nehmen">Entfernen</button>${s.typ === 'tanken' ? '' : merkKnopf(it)}</div>
    </div></li>`;
}

function ideeHtml(s, t) {
  const it = s.item;
  const link = it.website ? `<a href="${esc(it.website)}" target="_blank" rel="noopener">Webseite</a>` : (s.typ === 'ziel' && wikiLink(it)) || kartenLinkHtml(it);
  return `<li><div><strong>${symbol(s)} ${name(s)}</strong>
    <div class="meta">${[esc(it.kueche?.length ? it.kueche.join(', ') : sorte(s)), esc(offenText(s, t.datum)), Number.isFinite(it.entfernungKm) && `${zahl(it.entfernungKm, it.entfernungKm < 10 ? 1 : 0)} km`, link].filter(Boolean).join(' · ')}</div></div>
    <button type="button" class="ghost compact" data-dazu="${esc(it.id)}" aria-label="${esc(it.name)} in den Plan nehmen">Dazu</button></li>`;
}

const ideenFuer = (i) => {
  const { weg, oft } = verplant(plan.tage, i);
  for (const s of plan.tage[i].stopps) weg.add(s.item.id);
  return ideen({ start: plan.start.coord, ort: plan.ort, tag: plan.tage[i], lust: plan.lust, weg, oft });
};

function spritHtml(t) {
  if (!plan.mit.tanken || istElektro(loadAuto()) || !t.stopps.length) return '';
  const s = t.sprit;
  if (!s) return '<p class="reise-sprit meta">⛽ Günstigste Tankstelle auf der Strecke wird gesucht …</p>';
  if (!s.station) return '<p class="reise-sprit meta">⛽ Spritpreise sind hier gerade nicht abrufbar. Unterwegs findet die Live-Fahrt mit „Tanken“ eine günstige Tankstelle.</p>';
  const x = s.station;
  const drin = t.stopps.some((y) => y.typ === 'tanken');
  return `<div class="reise-sprit"><div><strong>⛽ ${esc(x.brand || x.name)}: ${x.estimated ? 'ca. ' : ''}${zahl(x.price, 3)} €</strong>
    <div class="meta">${[esc(x.place || ''), x.detourKm >= 0.3 ? `${zahl(x.detourKm, 1)} km Umweg` : 'direkt am Weg', s.spart >= 0.5 ? `volltanken spart rund ${zahl(s.spart)} €` : ''].filter(Boolean).join(' · ')}<br>${t.datum === isoTag(new Date()) ? 'Günstigste auf deiner Strecke, Preis von jetzt' : 'Günstigste auf deiner Strecke, Preis von heute. Am Tag selbst sieht die App neu nach'}</div></div>
    ${drin ? '' : '<button type="button" class="ghost compact" data-tanken>Dazu</button>'}</div>`;
}

function render() {
  const out = el.querySelector('#reise-ergebnis');
  const t = plan.tage[aktiv];
  const p = t.plan;
  const auto = loadAuto();
  const km = t.route?.distanceKm ?? p?.km;
  const min = t.route?.durationMin ?? p?.fahrMin;
  const id = ideenFuer(aktiv);
  const summe = bedarf(plan.tage, auto, plan.ort.preis);
  const abend = t.modus === 'abend';
  const tage = plan.tage.map((x, i) => {
    const d = new Date(`${x.datum}T12:00:00`);
    return `<button type="button" data-tag="${i}" aria-pressed="${i === aktiv}" aria-label="${esc(tagName(x.datum))}, ${x.stopps.length ? `${x.stopps.length} geplant` : 'noch frei'}"><small>${KURZ[d.getDay()]}</small><b>${d.getDate()}.</b><span aria-hidden="true">${x.stopps.length ? x.stopps.slice(0, 3).map(symbol).join('') : '·'}</span></button>`;
  }).join('');
  const gesamt = summe.km && plan.tage.length > 1 ? `<p class="meta reise-summe">Alle Tage zusammen: rund ${summe.km} km${istElektro(auto) ? '' : `, etwa ${summe.liter} l Sprit${summe.euro ? ` (${summe.euro} €)` : ''}`}.</p>` : '';
  const scroll = out.querySelector('.reise-tage')?.scrollLeft;
  out.innerHTML = `
    <h3 class="reise-titel">Dein Plan: ${esc(plan.start.label)}</h3>
    <div class="reise-tage" role="group" aria-label="Tag wählen">${tage}</div>
    <section class="reise-tag" aria-live="polite">
      <h3>${esc(tagName(t.datum))} <span class="badge">${abend ? 'Feierabend' : 'Ganzer Tag'}</span></h3>
      ${p ? `<p class="reise-kurz">Los um ${esc(p.startUhr)} Uhr, zurück gegen ${esc(p.ende)} Uhr. ${zahl(km)} km, ${dauer(Math.round(min))} Fahrt.</p>
        ${p.spaet ? '<p class="meta bad">Das wird ein langer Tag. Nimm lieber einen Stopp heraus.</p>' : ''}
        <ol class="genuss-stopps">${t.stopps.map((s) => stoppHtml(s, t)).join('')}</ol>
        ${spritHtml(t)}
        <div class="genuss-karte reise-karte" ${t.route ? '' : 'hidden'}></div>
        <div class="ub-knoepfe"><button type="button" class="primary" data-fahrt>Losfahren</button>
          <button type="button" class="ghost" data-neu>Anderer Vorschlag</button><button type="button" class="ghost" data-leer>Tag leeren</button></div>`
    : `<p class="meta">Noch nichts geplant. Such dir unten etwas aus oder lass dir den ${abend ? 'Abend' : 'Tag'} vorschlagen.</p><button type="button" class="ghost reise-vor" data-neu>${abend ? 'Abend' : 'Tag'} vorschlagen</button>`}
    </section>
    <section class="reise-ideen"><h3>${abend ? 'Das geht an dem Abend' : 'Das geht an dem Tag'}</h3>
      ${Object.entries(RUBRIKEN).filter(([k]) => k === 'erleben' ? plan.lust.length : plan.mit[k]).map(([k, [icon, titel]]) => {
        const n = offen[k] || 3;
        return `<h4>${icon} ${titel}</h4>${id[k].length ? `<ul>${id[k].slice(0, n).map((s) => ideeHtml(s, t)).join('')}</ul>${id[k].length > n ? `<button type="button" class="ghost small" data-mehr="${k}">Mehr zeigen</button>` : ''}`
          : `<p class="meta">${k === 'einkaufen' && abend ? 'Am Abend hat hier kein Erzeuger sicher offen.' : `Hier ist ${abend ? 'an dem Abend' : 'an dem Tag'} nichts weiter bekannt, das sicher offen hat.`}</p>`}`;
      }).join('')}
    </section>
    ${gesamt}
    <p class="meta">Der Plan bleibt auf diesem Gerät gespeichert. Geschlossenes schlägt die App nicht vor, soweit die Öffnungszeiten bekannt sind. Im Restaurant am besten kurz reservieren. Daten: OpenStreetMap und Höfe, die sich selbst eingetragen haben. Keine Ketten.</p>
    ${ladenHinweisHtml()}
    <button type="button" class="ghost" data-loeschen>Plan löschen</button>`;
  out.hidden = false;
  const leiste = out.querySelector('.reise-tage');
  leiste.scrollLeft = scroll ?? 0;
  const k = leiste.children[aktiv];
  if (k.offsetLeft < leiste.scrollLeft || k.offsetLeft + k.offsetWidth > leiste.scrollLeft + leiste.clientWidth) leiste.scrollLeft = k.offsetLeft - 40;
  zeichne(t);
}

function zeichne(t) {
  karte?.remove();
  karte = null;
  const box = el.querySelector('.reise-karte');
  if (!box || !t.route || !window.L || !box.clientWidth) return;
  karte = L.map(box, { scrollWheelZoom: false });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(karte);
  const ll = t.route.coords.map(([lon, lat]) => [lat, lon]);
  const teile = [L.polyline(ll, { color: '#ffffff', weight: 9, opacity: 0.9 }), L.polyline(ll, { color: '#1d5a49', weight: 5 }),
    L.circleMarker([plan.start.coord[1], plan.start.coord[0]], { radius: 8, color: '#fff', weight: 3, fillColor: '#112620', fillOpacity: 1 }).bindPopup(esc(plan.start.label)),
    ...t.stopps.map((s, n) => L.marker([s.item.lat, s.item.lng], { title: s.item.name, icon: L.divIcon({ className: '', html: `<span class="genuss-nr">${n + 1}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] }) })
      .bindPopup(`<strong>${n + 1}. ${esc(s.item.name)}</strong><br>${esc(s.ankunft)} Uhr`))];
  karte.fitBounds(L.featureGroup(teile).addTo(karte).getBounds(), { padding: [30, 30] });
}

// ---------- Strecke und Tankstelle zum gezeigten Tag ----------

// Erst kurz warten: Wer mehrere Stopps nacheinander antippt, braucht nur eine Strecke.
function strecke() {
  clearTimeout(warteStrecke);
  const t = plan?.tage[aktiv];
  if (!t?.stopps.length || (t.route && (t.sprit || !plan.mit.tanken))) return;
  warteStrecke = setTimeout(() => holeStrecke(t).then(() => { if (plan?.tage[aktiv] === t) render(); }), 700);
}

async function holeStrecke(t) {
  const p = plan;
  const stand = t.stopps;
  const gleich = () => plan === p && t.stopps === stand;
  if (!t.route) {
    const start = p.start.coord;
    try {
      const route = mitAnhaenger(await getJson('/api/route', { start, end: start, via: stand.map((s) => [s.item.lng, s.item.lat]), ausflug: true }), loadAuto());
      if (!gleich()) return;
      // Uhrzeiten an die echte Fahrzeit angleichen; die Reihenfolge bleibt, sonst passt die Strecke nicht mehr.
      const faktor = Math.min(2.5, Math.max(0.6, route.durationMin / Math.max(1, rechneTag({ start, stopps: stand, tag: t }).fahrMin)));
      const neu = rechneTag({ start, stopps: stand, tag: t, faktor });
      if (neu.stopps.every((s, i) => s.item.id === stand[i].item.id)) { t.plan = neu; t.stopps = neu.stopps; t.faktor = faktor; }
      t.route = route;
    } catch (err) {
      if (!gleich()) return;
      const weg = stand[err.punkt];
      if (weg) {
        // Dorthin führt keine Straße: aus dem Plan und aus den Ideen nehmen.
        for (const k of ['hoefe', 'ziele', 'einkehr', 'maerkte']) p.ort[k] = p.ort[k].filter((x) => x.id !== weg.item.id);
        setze(t, stand.filter((s) => s !== weg));
        status(`Zu „${weg.item.name}“ führt leider keine Straße. Ich habe es aus dem Plan genommen.`, true);
        return;
      }
    }
  }
  const jetzt = t.stopps;
  if (p.mit.tanken && !t.sprit && !istElektro(loadAuto())) {
    t.sprit = await holeSprit(t.route?.coords || grobeStrecke(p.start.coord, jetzt), t.route?.distanceKm).catch(() => ({}));
  }
}

async function holeSprit(coords, distanceKm) {
  const auto = loadAuto();
  const { liters } = fillLiters(auto, null);
  const d = await getJson('/api/stations', { coords, distanceKm, fuel: auto.fuel, liters, consumption: auto.consumption, ...await gbPreiseFuer(coords, auto.fuel) });
  const alle = [...(d.stations || []), ...(d.nlStations || []), ...(d.gbStations || [])].filter((s) => s.price > 0 && Number.isFinite(s.lat) && Number.isFinite(s.total));
  const station = alle.sort((a, b) => a.total - b.total)[0];
  return station ? { station, spart: d.referencePrice ? liters * d.referencePrice - station.total : 0 } : {};
}

// ---------- Ändern ----------

function setze(t, stopps) {
  t.stopps = stopps;
  t.route = null;
  t.faktor = 1;
  if (!stopps.some((s) => s.typ === 'tanken')) t.sprit = null;
  zeiten(t);
  merke();
  render();
  strecke();
}

function klick(e) {
  const b = e.target.closest('button');
  if (!b || !plan || laufend) return;
  const t = plan.tage[aktiv];
  const d = b.dataset;
  if (d.tag) {
    aktiv = Number(d.tag);
    offen = {};
    status('');
    render();
    strecke();
    el.querySelector(`[data-tag="${aktiv}"]`).focus({ preventScroll: true });
  } else if (d.raus) setze(t, t.stopps.filter((s) => s.item.id !== d.raus));
  else if (d.dazu) {
    if (t.stopps.length >= STOPPS_MAX) return status(`Mehr als ${STOPPS_MAX} Stopps werden an einem Tag zu viel. Nimm erst einen heraus.`, true);
    const s = Object.values(ideenFuer(aktiv)).flat().find((x) => x.item.id === d.dazu);
    if (!s) return;
    setze(t, [...t.stopps, s]);
    const neu = t.stopps.find((x) => x.item.id === d.dazu);
    status(neu?.offen === false ? `„${s.item.name}“ passt mit den anderen Stopps nicht in die Öffnungszeiten.` : `„${s.item.name}“ ist im Plan, ${rubrik(s) === 'essen' ? 'Tisch' : 'Ankunft'} gegen ${neu.ankunft} Uhr.`, neu?.offen === false);
    document.querySelector('.reise-tag').scrollIntoView({ block: 'nearest' });
  } else if ('tanken' in d) {
    if (t.stopps.length >= STOPPS_MAX) return status(`Mehr als ${STOPPS_MAX} Stopps werden an einem Tag zu viel. Nimm erst einen heraus.`, true);
    const x = t.sprit.station;
    setze(t, [...t.stopps, { typ: 'tanken', item: { id: `tanke-${x.id}`, name: x.brand || x.name, art: 'tanke', lat: x.lat, lng: x.lng, ort: x.place || '', preis: x.price } }]);
  } else if (d.mehr) { offen[d.mehr] = (offen[d.mehr] || 3) + 6; render(); }
  else if ('leer' in d) setze(t, []);
  else if ('loeschen' in d) loesche();
  else if ('neu' in d) {
    const { weg, oft } = verplant(plan.tage, aktiv);
    // „Anderer Vorschlag“ bringt wirklich etwas anderes: Was schon einmal da war, kommt für diesen Tag nicht wieder.
    t.gesehen = new Set([...(t.gesehen || []), ...t.stopps.map((s) => s.item.id)]);
    const frage = (ohne) => vorschlag({ start: plan.start.coord, ort: plan.ort, tag: t, lust: plan.lust, mit: plan.mit, weg: new Set([...weg, ...ohne]), oft });
    let neu = frage(t.gesehen);
    if (!neu.length) { t.gesehen = new Set(); neu = frage([]); }
    if (!neu.length) return status(`Für ${tagName(t.datum)} finde ich hier nichts, das sicher offen hat. Nimm einen anderen Tag oder wähle oben mehr aus.`, true);
    status('');
    setze(t, neu);
  } else if ('fahrt' in d) fahre(t);
}

function fahre(t) {
  if (!navigator.geolocation) return status('Dein Gerät gibt keinen Standort heraus.', true);
  clearTimeout(warteStrecke);
  return rechne(async () => {
    if (!t.route) { status('Berechne die Strecke …'); await holeStrecke(t); }
    if (!t.route) { if (t.stopps.length) status('Die Strecke ist gerade nicht abrufbar. Versuch es gleich noch einmal.', true); return; }
    status('');
    startGenuss({
      start: plan.start.coord, label: plan.start.label, route: t.route, titel: 'Reiseplan',
      stopps: t.stopps.map((s) => ({ id: s.item.id, name: s.item.name, typ: s.typ, icon: symbol(s), art: s.item.art, lat: s.item.lat, lng: s.item.lng, angebot: s.item.produkte?.map((p) => p.id), zahlung: s.item.zahlung })),
    });
  });
}
