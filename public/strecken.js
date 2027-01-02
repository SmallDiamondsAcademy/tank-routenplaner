// Lieblingsziele und Lieblingsstrecken im Planer und auf der Startseite: merken, mit einem Tipp planen oder losfahren, ändern, löschen.
// Geplant wird über das Ereignis tankplaner:strecke (app.js), immer mit frischen Preisen.
import {
  ladeStrecken, speichereStrecken, schonGemerkt, setzeStrecke, rueckweg, NAME_MAX, STRECKEN_MAX, STRECKEN_KEY,
} from './strecken-core.js';
import { HERZ } from './liebling.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const START_MAX = 4; // so viele stehen auf der Startseite und je Gruppe im Planer, der Rest dort hinter „Alle zeigen“

let alle = false;
let bearbeiten = false; // Startseite: Kreuze zum Löschen an den Lieblingen

let liesFormular = () => null; // liefert { von, nach, vonGps, nachCoord } aus dem Planer

const neueId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
// Beim Lieblingsziel genügt der Ort. Heißt es genauso, steht dort, wo die Fahrt beginnt.
const verlauf = (s) => (s.hier ? (s.nach === s.name ? 'Ab deinem Standort' : esc(s.nach)) : `${esc(s.von)} <span aria-hidden="true">→</span><span class="nur-vorlesen">nach</span> ${esc(s.nach)}`);

function fahre(strecke, los) {
  window.dispatchEvent(new CustomEvent('tankplaner:strecke', { detail: { strecke, los } }));
}

function zeileHtml(s) {
  return `<li class="strecke" data-id="${esc(s.id)}">
    <button type="button" class="strecke-plan" data-tun="plan"><strong>${s.hier ? HERZ : ''}${esc(s.name)}</strong><span>${verlauf(s)}</span></button>
    <button type="button" class="strecke-los" data-tun="los" aria-label="${esc(s.name)}: losfahren" title="Losfahren"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 11l18-8-8 18-2-8z"/></svg><span>Los</span></button>
    <span class="strecke-mehr">${s.hier ? `<button type="button" data-tun="eintragen" aria-label="${esc(s.name)} nur als Ziel eintragen">Als Ziel</button>` : `<button type="button" data-tun="zurueck" aria-label="${esc(s.name)}: Rückweg planen">Rückweg</button>`}<button type="button" data-tun="aendern" aria-label="${esc(s.name)} ändern">Ändern</button><button type="button" class="strecke-weg" data-tun="weg" aria-label="${esc(s.name)} löschen">Löschen</button></span>
  </li>`;
}

function render() {
  const liste = ladeStrecken();
  const box = $('#strecken');
  const gruppen = { ziele: liste.filter((s) => s.hier), wege: liste.filter((s) => !s.hier) };
  for (const [id, teil] of Object.entries(gruppen)) {
    const g = box.querySelector(`[data-gruppe="${id}"]`);
    g.hidden = !teil.length;
    g.querySelector('ul').innerHTML = (alle ? teil : teil.slice(0, START_MAX)).map(zeileHtml).join('');
  }
  box.querySelector('[data-leer]').hidden = !!liste.length;
  const mehr = box.querySelector('[data-alle]');
  mehr.hidden = alle || Object.values(gruppen).every((g) => g.length <= START_MAX);
  mehr.textContent = `Alle ${liste.length} zeigen`;
  renderStart(liste);
  document.querySelectorAll('[data-liebling]').forEach((b) => {
    const da = !!schonGemerkt(liste, JSON.parse(b.dataset.liebling));
    b.setAttribute('aria-pressed', da);
    b.querySelector('span').textContent = da ? 'Gemerkt' : 'Merken';
  });
  renderMerken();
}

/** Startseite: die ersten vier zum Antippen. Unter „Bearbeiten“ stehen alle, ein Tipp löscht. */
function renderStart(liste) {
  if (!liste.length) bearbeiten = false;
  const start = $('#start-strecken');
  start.classList.toggle('bearbeiten', bearbeiten);
  start.innerHTML = (liste.length ? `<div class="sl-kopf"><strong>Deine Lieblinge</strong><button type="button" data-sl-bearbeiten aria-pressed="${bearbeiten}">${bearbeiten ? 'Fertig' : 'Bearbeiten'}</button></div>` : '')
    + `<div class="sl-knoepfe">${(bearbeiten ? liste : liste.slice(0, START_MAX)).map((s) => `<button type="button" data-id="${esc(s.id)}"${bearbeiten ? ` aria-label="${esc(s.name)} löschen"` : ''}>${s.hier ? HERZ : ''}<span>${esc(s.name)}</span>${bearbeiten ? '<b aria-hidden="true">×</b>' : ''}</button>`).join('')}${
      bearbeiten ? '' : `<button type="button" class="sl-dazu" data-ziel-neu>${liste.length ? '<span aria-hidden="true">+</span><span class="nur-vorlesen">Lieblingsziel hinzufügen</span>' : `${HERZ}<span>Lieblingsziel merken</span>`}</button>`}</div>`;
}

let leisteZeit;
/** Löscht sofort und bietet kurz „Rückgängig“ an. Das ist schneller als eine Nachfrage und verzeiht trotzdem jeden Fehltipp. */
function loesche(id) {
  const liste = ladeStrecken();
  const platz = liste.findIndex((x) => x.id === id);
  if (platz < 0) return false;
  const weg = liste[platz];
  if (!speichereStrecken(liste.filter((x) => x.id !== id))) return false;
  render();
  document.querySelector('.weg-leiste')?.remove();
  clearTimeout(leisteZeit);
  const leiste = document.createElement('div');
  leiste.className = 'weg-leiste';
  leiste.setAttribute('role', 'status');
  leiste.innerHTML = `<span>„${esc(weg.name)}“ gelöscht</span><button type="button">Rückgängig</button>`;
  leiste.querySelector('button').addEventListener('click', () => {
    const jetzt = ladeStrecken();
    if (!jetzt.some((x) => x.id === weg.id)) speichereStrecken([...jetzt.slice(0, platz), weg, ...jetzt.slice(platz)]);
    leiste.remove();
    render();
  });
  document.body.append(leiste);
  leisteZeit = setTimeout(() => leiste.remove(), 8000);
  return true;
}

/** „Ziel merken“, sobald ein Ziel dasteht, „Strecke merken“ mit festem Start. Beide nur, wenn es das noch nicht gibt. */
export function renderMerken() {
  const f = liesFormular();
  const liste = ladeStrecken();
  // Auch der Rückweg einer gemerkten Strecke gilt als gemerkt.
  const neu = !!(f?.von && f?.nach) && !f.vonGps && !schonGemerkt(liste, f) && !schonGemerkt(liste, { von: f.nach, nach: f.von });
  document.querySelectorAll('[data-strecke-merken]').forEach((b) => { b.hidden = !neu; });
  const zielNeu = f?.nach?.length > 1 && f.nach !== 'Mein Standort' && !schonGemerkt(liste, { nach: f.nach, hier: true });
  document.querySelectorAll('[data-ziel-merken]').forEach((b) => { b.hidden = !zielNeu; });
}

function oeffnen(s, neu) {
  const d = document.createElement('dialog');
  d.className = 'melden-dialog strecke-dialog';
  d.setAttribute('aria-modal', 'true'); // solange offen, lädt update.js nicht neu
  d.setAttribute('aria-labelledby', 'strecke-titel');
  const nurZiel = neu && s.hier; // neues Lieblingsziel: nur Name und Ort fragen
  const erste = ladeStrecken()[0]?.id === s.id;
  d.innerHTML = `<h3 id="strecke-titel">${s.hier ? 'Lieblingsziel' : 'Strecke'} ${neu ? 'merken' : 'ändern'}</h3>
    <form novalidate>
      <label>Name <input name="name" maxlength="${NAME_MAX}" placeholder="${s.hier ? 'z. B. Oma' : 'z. B. Zur Arbeit'}" autocomplete="off" enterkeyhint="done" value="${esc(s.name)}"></label>
      <label data-von>Start <input name="von" maxlength="120" autocomplete="off" value="${esc(s.von)}"></label>
      <label class="check"${nurZiel ? ' hidden' : ''}><input type="checkbox" name="hier" ${s.hier ? 'checked' : ''}> <span>Immer dort starten, wo ich gerade bin</span></label>
      <label>${s.hier ? 'Ort oder Adresse' : 'Ziel'} <input name="nach" maxlength="120" placeholder="z. B. Hauptstraße 5, Essen" autocomplete="off" value="${esc(s.nach)}"></label>
      ${neu || erste ? '' : '<label class="check"><input type="checkbox" name="vorn"> <span>An die erste Stelle setzen</span></label>'}
      <p class="meta" role="status" aria-live="polite">Bleibt nur auf diesem Gerät.</p>
      <button type="submit" class="waren-senden">${neu ? 'Merken' : 'Speichern'}</button>
    </form>
    ${neu ? '' : `<button type="button" class="melden-zu strecke-weg" data-weg>${s.hier ? 'Lieblingsziel' : 'Strecke'} löschen</button>`}
    <button type="button" class="melden-zu" data-zu>Abbrechen</button>`;
  document.body.append(d);
  const form = d.querySelector('form');
  const f = form.elements;
  const info = d.querySelector('[role=status]');
  const zeigeStart = () => { d.querySelector('[data-von]').hidden = f.hier.checked; };
  const sichern = (liste) => {
    if (!speichereStrecken(liste)) {
      info.textContent = 'Dein Browser lässt hier nichts speichern (vielleicht privater Modus).';
      return;
    }
    d.close();
    render();
  };
  zeigeStart();
  f.hier.addEventListener('change', zeigeStart);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-zu]')) d.close(); });
  d.querySelector('[data-weg]')?.addEventListener('click', () => {
    if (loesche(s.id)) d.close();
    else info.textContent = 'Löschen geht in diesem Browser gerade nicht.';
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const hier = f.hier.checked;
    const von = f.von.value.trim();
    const nach = f.nach.value.trim();
    if (!nach || (!hier && !von)) {
      info.textContent = nach ? 'Es fehlt noch der Start.' : 'Es fehlt noch das Ziel.';
      (nach ? f.von : f.nach).focus();
      return;
    }
    const liste = ladeStrecken();
    const doppelt = schonGemerkt(liste, { hier, von, nach });
    if (doppelt && doppelt.id !== s.id) { info.textContent = `Das hast du schon gemerkt: „${doppelt.name}“.`; return; }
    if (neu && liste.length >= STRECKEN_MAX) { info.textContent = `Mehr als ${STRECKEN_MAX} gehen nicht. Lösche erst etwas, das du nicht mehr brauchst.`; return; }
    sichern(setzeStrecke(liste, {
      id: s.id, name: f.name.value, hier, von, nach, nachCoord: nach === s.nach ? s.nachCoord : undefined,
    }, { nachVorn: f.vorn?.checked }));
  });
  d.showModal();
  if (neu) f.name.select();
}

const neuesZiel = (nach = '', nachCoord) => oeffnen({ id: neueId(), name: '', hier: true, von: '', nach, nachCoord }, true);

/** Herz an Hof, Markt oder Ausflugsziel: merken, beim zweiten Antippen wieder vergessen. */
function schalteLiebling(knopf) {
  const ziel = JSON.parse(knopf.dataset.liebling);
  const liste = ladeStrecken();
  const da = schonGemerkt(liste, ziel);
  const text = knopf.querySelector('span');
  if (!da && liste.length >= STRECKEN_MAX) { text.textContent = 'Liste ist voll'; return; }
  if (da ? !loesche(da.id) : !speichereStrecken(setzeStrecke(liste, { ...ziel, id: neueId() }))) {
    text.textContent = 'Speichern geht hier nicht';
    return;
  }
  render();
}

export function setupStrecken(lies) {
  liesFormular = lies;
  $('#strecken').addEventListener('click', (e) => {
    if (e.target.closest('[data-alle]')) { alle = true; render(); return; }
    const knopf = e.target.closest('[data-tun]');
    const s = knopf && ladeStrecken().find((x) => x.id === knopf.closest('[data-id]').dataset.id);
    if (!s) return;
    const tun = knopf.dataset.tun;
    if (tun === 'aendern') oeffnen(s, false);
    else if (tun === 'weg') loesche(s.id);
    else if (tun === 'eintragen') window.dispatchEvent(new CustomEvent('tankplaner:ziel', { detail: { label: s.nach, coord: s.nachCoord } }));
    else fahre(tun === 'zurueck' ? rueckweg(s) : s, tun === 'los');
  });
  $('#start-strecken').addEventListener('click', (e) => {
    if (e.target.closest('[data-sl-bearbeiten]')) {
      bearbeiten = !bearbeiten;
      renderStart(ladeStrecken());
      $('[data-sl-bearbeiten]').focus({ preventScroll: true });
      return;
    }
    const s = ladeStrecken().find((x) => x.id === e.target.closest('[data-id]')?.dataset.id);
    if (!s) return;
    if (bearbeiten) loesche(s.id);
    else fahre(s, false);
  });
  // In der Aufnahmephase: Fenster auf der Karte (Leaflet) lassen Klicks sonst nicht bis hierher durch.
  document.addEventListener('click', (e) => {
    const herz = e.target.closest('[data-liebling]');
    if (herz) { schalteLiebling(herz); return; }
    if (e.target.closest('[data-ziel-neu]')) { neuesZiel(); return; }
    if (e.target.closest('[data-ziel-merken]')) {
      const z = liesFormular();
      if (z?.nach) neuesZiel(z.nach, z.nachCoord);
      return;
    }
    if (!e.target.closest('[data-strecke-merken]')) return;
    const f = liesFormular();
    if (!f?.nach) return;
    oeffnen({ id: neueId(), name: '', hier: false, von: f.von, nach: f.nach, nachCoord: f.nachCoord }, true);
  }, true);
  window.addEventListener('storage', (e) => { if (e.key === STRECKEN_KEY) render(); });
  render();
}
