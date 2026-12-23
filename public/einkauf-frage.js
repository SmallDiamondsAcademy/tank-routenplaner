// „Unterwegs beim Hof einkaufen?“ direkt im Planungsformular, zum Aufklappen: Ja/Nein und
// die Hofladen-Kategorien. Eine Kategorie anzutippen heißt schon „Ja“.
// Nach dem Planen zeigt die Karte #einkauf-plan, welche Höfe dafür eingeplant sind. Die Live-Fahrt übernimmt
// genau diese Höfe als Zwischenstopps. Gemerkt wird alles nur auf dem Gerät.
import { PRODUKTE, ART_WAHL, produkt } from './hof-produkte.js';
import { offenJetzt, angebotAnRoute } from './hof-core.js';
import { marktTermin } from './hof-maerkte.js';
import { ortText } from './hof-arten.js';
import { listeHtml, bindListe, loadList, einkaufAn, setEinkaufAn, einkaufPlan, hoefeDerRoute, maerkteDerRoute, hoefeFehler, zeigeHof } from './hoflaeden.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uhr = (d) => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const namen = (ids) => ids.map((id) => { const p = produkt(id); return p ? `${p.icon} ${p.label}` : id; }).join(', ');

export function setupEinkaufFrage() {
  const box = $('#einkauf-frage');
  if (!box) return;
  const liste = box.querySelector('[data-frage-liste]');
  liste.innerHTML = listeHtml(loadList(), { titel: 'Was möchtest du einkaufen?', zusatz: 'antippen' });
  bindListe(liste);
  liste.addEventListener('change', (e) => {
    if (e.target.checked && !einkaufAn()) setEinkaufAn(true);
  });
  box.querySelectorAll('[data-frage]').forEach((b) => b.addEventListener('click', () => setEinkaufAn(b.dataset.frage === 'ja')));
  for (const ev of ['tankplaner:einkauf', 'hofliste', 'tankplaner:hoflaeden']) window.addEventListener(ev, render);
  render();
}

function render() {
  renderFrage();
  renderPlan();
}

function renderFrage() {
  const box = $('#einkauf-frage');
  const an = einkaufAn();
  const liste = loadList();
  box.querySelectorAll('[data-frage]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.frage === 'ja') === an)));
  $('#einkauf-frage-stand').textContent = !an ? 'Nein' : liste.size ? namen([...liste]) : 'Ja';
  box.querySelectorAll('[data-produkt]').forEach((cb) => { cb.checked = liste.has(cb.dataset.produkt); });
}

function renderPlan() {
  const el = $('#einkauf-plan');
  if (!einkaufAn()) { el.hidden = true; return; }
  const fokus = el.contains(document.activeElement) ? document.activeElement.dataset?.produkt : null;
  el.innerHTML = `<h2><span class="h-icon" aria-hidden="true">🧺</span> Dein Einkauf unterwegs</h2>
    ${planHtml({ hoefe: hoefeDerRoute(), maerkte: maerkteDerRoute(), fehler: hoefeFehler(), liste: loadList(), plan: einkaufPlan() })}`;
  el.hidden = false;
  bindListe(el);
  el.querySelectorAll('[data-einkauf-karte]').forEach((b) => b.addEventListener('click', () => zeigeHof(b.dataset.einkaufKarte)));
  if (fokus) el.querySelector(`[data-produkt="${fokus}"]`)?.focus();
}

export function planHtml({ hoefe, maerkte = [], fehler, liste, plan, now = new Date() }) {
  if (fehler) return '<p>Die Hofläden konnten gerade nicht geladen werden. Plane die Route später noch einmal.</p>';
  if (!hoefe) return '<p class="meta">Suche Hofläden an deiner Strecke …</p>';
  return `${ergebnisHtml(liste, plan)}${angebotHtml([...hoefe, ...maerkte.filter((m) => heuteMarkt(m, now))], liste)}`;
}

// Märkte zählen beim Angebot nur, wenn dort heute noch Markt ist.
const heuteMarkt = (m, now) => [m.oeffnungszeiten, ...(m.haendler || []).map((h) => h.plan)]
  .some((p) => p && marktTermin(p, now)?.von.toDateString() === now.toDateString());

function offenText(hof, ankunft) {
  if (hof.art === 'markt') return ', dann ist Markt';
  if (offenJetzt(hof.oeffnungszeiten, ankunft) === true) return ', dann offen';
  return hof.art === 'automat' ? ' · Automat, meist rund um die Uhr' : ' · Öffnungszeiten unbekannt, besser vorher nachfragen';
}

function ergebnisHtml(liste, plan) {
  if (!liste.size) return '<p>Was möchtest du einkaufen? Tippe an, was du brauchst, dann plane ich die passenden Höfe ein.</p>';
  const { stopps, fehlt, zuviel = [], zu } = plan;
  const nurHoefe = stopps.every((x) => x.hof.art !== 'markt');
  const zuHoefe = zu.filter((h) => h.art !== 'markt').length;
  const zuMaerkte = zu.length - zuHoefe;
  if (!stopps.length) {
    return `<p>Für ${esc(namen([...liste]))} finde ich an dieser Strecke nichts, das bei deiner Ankunft offen hat.
      ${zuHoefe ? `${zuHoefe === 1 ? 'Ein Hof hätte' : `${zuHoefe} Höfe hätten`} etwas davon, ${zuHoefe === 1 ? 'hat' : 'haben'} dann aber geschlossen.` : ''}
      ${zuMaerkte ? 'Auf den Wochenmärkten an der Strecke ist dann kein Markt.' : ''}</p>`;
  }
  const umweg = stopps.reduce((s, x) => s + x.hof.detourMin, 0);
  return `<p>${stopps.length === 1 ? (nurHoefe ? 'Ein Hof ist' : 'Ein Wochenmarkt ist') : `${stopps.length} ${nurHoefe ? 'Höfe' : 'Stopps'} sind`} eingeplant, zusammen ca. ${umweg} Min Umweg.</p>
    <ol class="einkauf-stopps">${stopps.map(({ hof, produkte, ankunft }) => `<li>
      <strong>${esc(hof.name)}</strong>${hof.ort ? ` in ${esc(hof.ort)}` : ortText(hof) ? ` ${esc(ortText(hof))}` : ''}
      <span class="einkauf-was">${esc(namen(produkte))}</span>
      <span class="meta">km ${hof.routeKm} · an ca. ${uhr(ankunft)} Uhr${offenText(hof, ankunft)}</span>
      <button type="button" class="ghost compact" data-einkauf-karte="${esc(hof.id)}">Auf der Karte</button></li>`).join('')}</ol>
    ${fehlt.length ? `<p class="meta">Auf dieser Fahrt nicht zu bekommen: ${esc(namen(fehlt))}.</p>` : ''}
    ${zuviel.length ? `<p class="meta">Gibt es an der Strecke, passt aber nicht mehr in ${stopps.length} Stopps: ${esc(namen(zuviel))}.</p>` : ''}
    <p class="meta">Uhrzeiten gelten, wenn du jetzt losfährst. Die Live-Fahrt führt dich automatisch über ${stopps.length === 1 ? 'diesen Stopp' : 'diese Stopps'} zum Ziel.</p>`;
}

// Nur die Kategorien, die es an dieser Strecke wirklich gibt, mit Anzahl der Höfe.
function angebotHtml(hoefe, liste) {
  const anzahl = angebotAnRoute(hoefe);
  const da = [...PRODUKTE, ...ART_WAHL].filter((p) => anzahl.has(p.id));
  if (!da.length) return '<p class="meta">An dieser Strecke hat kein Hof sein Angebot eingetragen.</p>';
  return `<fieldset class="hof-liste">
      <legend>Das gibt es an deiner Strecke</legend>
      <p class="meta">In Klammern: Anzahl der Höfe, Erzeuger oder Märkte von heute. Antippen ändert deinen Einkauf.</p>
      <div class="hof-checks">${da.map((p) => `<label class="hof-check"><input type="checkbox" data-produkt="${p.id}" ${liste.has(p.id) ? 'checked' : ''}>
        <span>${p.icon} ${esc(p.label)} <span class="meta">(${anzahl.get(p.id)})</span></span></label>`).join('')}</div>
    </fieldset>`;
}
