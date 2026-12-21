// „Unterwegs beim Hof einkaufen?“ direkt im Planungsformular, zum Aufklappen: Ja/Nein und
// die Hofladen-Kategorien. Eine Kategorie anzutippen heißt schon „Ja“.
// Nach dem Planen zeigt die Karte #einkauf-plan, welche Höfe dafür eingeplant sind. Die Live-Fahrt übernimmt
// genau diese Höfe als Zwischenstopps. Gemerkt wird alles nur auf dem Gerät.
import { PRODUKTE, produkt } from './hof-produkte.js';
import { offenJetzt, angebotAnRoute } from './hof-core.js';
import { listeHtml, bindListe, loadList, einkaufAn, setEinkaufAn, einkaufPlan, hoefeDerRoute, hoefeFehler, zeigeHof } from './hoflaeden.js';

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
    ${planHtml({ hoefe: hoefeDerRoute(), fehler: hoefeFehler(), liste: loadList(), plan: einkaufPlan() })}`;
  el.hidden = false;
  bindListe(el);
  el.querySelectorAll('[data-einkauf-karte]').forEach((b) => b.addEventListener('click', () => zeigeHof(b.dataset.einkaufKarte)));
  if (fokus) el.querySelector(`[data-produkt="${fokus}"]`)?.focus();
}

export function planHtml({ hoefe, fehler, liste, plan }) {
  if (fehler) return '<p>Die Hofläden konnten gerade nicht geladen werden. Plane die Route später noch einmal.</p>';
  if (!hoefe) return '<p class="meta">Suche Hofläden an deiner Strecke …</p>';
  return `${ergebnisHtml(liste, plan)}${angebotHtml(hoefe, liste)}`;
}

function offenText(hof, ankunft) {
  if (offenJetzt(hof.oeffnungszeiten, ankunft) === true) return ', dann offen';
  return hof.art === 'automat' ? ' · Automat, meist rund um die Uhr' : ' · Öffnungszeiten unbekannt, besser vorher nachfragen';
}

function ergebnisHtml(liste, plan) {
  if (!liste.size) return '<p>Was möchtest du einkaufen? Tippe an, was du brauchst, dann plane ich die passenden Höfe ein.</p>';
  const { stopps, fehlt, zu } = plan;
  if (!stopps.length) {
    return `<p>Für ${esc(namen([...liste]))} finde ich an dieser Strecke keinen Hof, der bei deiner Ankunft offen hat.
      ${zu.length ? `${zu.length === 1 ? 'Ein Hof hätte' : `${zu.length} Höfe hätten`} etwas davon, ${zu.length === 1 ? 'hat' : 'haben'} dann aber geschlossen.` : ''}</p>`;
  }
  const umweg = stopps.reduce((s, x) => s + x.hof.detourMin, 0);
  return `<p>${stopps.length === 1 ? 'Ein Hof ist' : `${stopps.length} Höfe sind`} eingeplant, zusammen ca. ${umweg} Min Umweg.</p>
    <ol class="einkauf-stopps">${stopps.map(({ hof, produkte, ankunft }) => `<li>
      <strong>${esc(hof.name)}</strong>${hof.ort ? ` in ${esc(hof.ort)}` : ''}
      <span class="einkauf-was">${esc(namen(produkte))}</span>
      <span class="meta">km ${hof.routeKm} · an ca. ${uhr(ankunft)} Uhr${offenText(hof, ankunft)}</span>
      <button type="button" class="ghost compact" data-einkauf-karte="${esc(hof.id)}">Auf der Karte</button></li>`).join('')}</ol>
    ${fehlt.length ? `<p class="meta">Auf dieser Fahrt nicht zu bekommen: ${esc(namen(fehlt))}.</p>` : ''}
    <p class="meta">Uhrzeiten gelten, wenn du jetzt losfährst. Die Live-Fahrt führt dich automatisch über ${stopps.length === 1 ? 'diesen Hof' : 'diese Höfe'} zum Ziel.</p>`;
}

// Nur die Kategorien, die es an dieser Strecke wirklich gibt, mit Anzahl der Höfe.
function angebotHtml(hoefe, liste) {
  const anzahl = angebotAnRoute(hoefe);
  const da = PRODUKTE.filter((p) => anzahl.has(p.id));
  if (!da.length) return '<p class="meta">An dieser Strecke hat kein Hof sein Angebot eingetragen.</p>';
  return `<fieldset class="hof-liste">
      <legend>Das gibt es an deiner Strecke</legend>
      <p class="meta">In Klammern: Anzahl der Höfe. Antippen ändert deinen Einkauf.</p>
      <div class="hof-checks">${da.map((p) => `<label class="hof-check"><input type="checkbox" data-produkt="${p.id}" ${liste.has(p.id) ? 'checked' : ''}>
        <span>${p.icon} ${esc(p.label)} <span class="meta">(${anzahl.get(p.id)})</span></span></label>`).join('')}</div>
    </fieldset>`;
}
