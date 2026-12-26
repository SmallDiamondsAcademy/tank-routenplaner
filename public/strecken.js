// „Deine Strecken“ im Planer und auf der Startseite: merken, mit einem Tipp planen oder losfahren, ändern, löschen.
// Geplant wird über das Ereignis tankplaner:strecke (app.js), immer mit frischen Preisen.
import {
  ladeStrecken, speichereStrecken, schonGemerkt, setzeStrecke, rueckweg, NAME_MAX, STRECKEN_MAX, STRECKEN_KEY,
} from './strecken-core.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const START_MAX = 4; // so viele stehen auf der Startseite und im Planer, der Rest dort hinter „Alle zeigen“

let alle = false;

let liesFormular = () => null; // liefert { von, nach, vonGps, nachCoord } aus dem Planer

const verlauf = (s) => `${s.hier ? 'Ab deinem Standort' : esc(s.von)} <span aria-hidden="true">→</span><span class="nur-vorlesen">nach</span> ${esc(s.nach)}`;

function fahre(strecke, los) {
  window.dispatchEvent(new CustomEvent('tankplaner:strecke', { detail: { strecke, los } }));
}

function zeileHtml(s) {
  return `<li class="strecke" data-id="${esc(s.id)}">
    <button type="button" class="strecke-plan" data-tun="plan"><strong>${esc(s.name)}</strong><span>${verlauf(s)}</span></button>
    <button type="button" class="strecke-los" data-tun="los" aria-label="${esc(s.name)}: losfahren" title="Losfahren"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 11l18-8-8 18-2-8z"/></svg><span>Los</span></button>
    <span class="strecke-mehr">${s.hier ? '' : `<button type="button" data-tun="zurueck" aria-label="${esc(s.name)}: Rückweg planen">Rückweg</button>`}<button type="button" data-tun="aendern" aria-label="${esc(s.name)} ändern">Ändern</button></span>
  </li>`;
}

function render() {
  const liste = ladeStrecken();
  const box = $('#strecken');
  box.hidden = !liste.length;
  box.querySelector('ul').innerHTML = (alle ? liste : liste.slice(0, START_MAX)).map(zeileHtml).join('');
  const mehr = box.querySelector('[data-alle]');
  mehr.hidden = alle || liste.length <= START_MAX;
  mehr.textContent = `Alle ${liste.length} Strecken zeigen`;
  const start = $('#start-strecken');
  start.hidden = !liste.length;
  start.innerHTML = liste.slice(0, START_MAX).map((s) => `<button type="button" data-id="${esc(s.id)}">${esc(s.name)}</button>`).join('');
  renderMerken();
}

/** Knopf „Diese Strecke merken“ nur, wenn Start und Ziel dastehen und es sie noch nicht gibt. */
export function renderMerken() {
  const f = liesFormular();
  const liste = ladeStrecken();
  // Auch der Rückweg einer gemerkten Strecke gilt als gemerkt.
  const neu = !!(f?.von && f?.nach) && !schonGemerkt(liste, f) && !schonGemerkt(liste, { von: f.nach, nach: f.von }) && !(f.vonGps && schonGemerkt(liste, { ...f, hier: true }));
  document.querySelectorAll('[data-strecke-merken]').forEach((b) => { b.hidden = !neu; });
}

function oeffnen(s, neu) {
  const d = document.createElement('dialog');
  d.className = 'melden-dialog strecke-dialog';
  d.setAttribute('aria-modal', 'true'); // solange offen, lädt update.js nicht neu
  d.setAttribute('aria-labelledby', 'strecke-titel');
  const erste = ladeStrecken()[0]?.id === s.id;
  d.innerHTML = `<h3 id="strecke-titel">${neu ? 'Strecke merken' : 'Strecke ändern'}</h3>
    <form novalidate>
      <label>Name <input name="name" maxlength="${NAME_MAX}" placeholder="z. B. Zur Arbeit" autocomplete="off" enterkeyhint="done" value="${esc(s.name)}"></label>
      <label data-von>Start <input name="von" maxlength="120" autocomplete="off" value="${esc(s.von)}"></label>
      <label class="check"><input type="checkbox" name="hier" ${s.hier ? 'checked' : ''}> <span>Immer dort starten, wo ich gerade bin</span></label>
      <label>Ziel <input name="nach" maxlength="120" autocomplete="off" value="${esc(s.nach)}"></label>
      ${neu || erste ? '' : '<label class="check"><input type="checkbox" name="vorn"> <span>An die erste Stelle setzen</span></label>'}
      <p class="meta" role="status" aria-live="polite">Bleibt nur auf diesem Gerät.</p>
      <button type="submit" class="waren-senden">${neu ? 'Merken' : 'Speichern'}</button>
    </form>
    ${neu ? '' : '<button type="button" class="melden-zu strecke-weg" data-weg>Strecke löschen</button>'}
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
  d.querySelector('[data-weg]')?.addEventListener('click', (e) => {
    // Erst beim zweiten Tipp löschen.
    if (e.currentTarget.dataset.sicher) { sichern(ladeStrecken().filter((x) => x.id !== s.id)); return; }
    e.currentTarget.dataset.sicher = '1';
    e.currentTarget.textContent = 'Wirklich löschen? Noch einmal tippen';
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
    if (doppelt && doppelt.id !== s.id) { info.textContent = `Die Strecke gibt es schon: „${doppelt.name}“.`; return; }
    if (neu && liste.length >= STRECKEN_MAX) { info.textContent = `Mehr als ${STRECKEN_MAX} Strecken gehen nicht. Lösche erst eine, die du nicht mehr brauchst.`; return; }
    sichern(setzeStrecke(liste, {
      id: s.id, name: f.name.value, hier, von, nach, nachCoord: nach === s.nach ? s.nachCoord : undefined,
    }, { nachVorn: f.vorn?.checked }));
  });
  d.showModal();
  if (neu) f.name.select();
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
    else fahre(tun === 'zurueck' ? rueckweg(s) : s, tun === 'los');
  });
  $('#start-strecken').addEventListener('click', (e) => {
    const s = ladeStrecken().find((x) => x.id === e.target.closest('[data-id]')?.dataset.id);
    if (s) fahre(s, false);
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-strecke-merken]')) return;
    const f = liesFormular();
    if (!f?.nach) return;
    oeffnen({ id: `s${Date.now().toString(36)}`, name: '', hier: !!f.vonGps, von: f.vonGps ? '' : f.von, nach: f.nach, nachCoord: f.nachCoord }, true);
  });
  window.addEventListener('storage', (e) => { if (e.key === STRECKEN_KEY) render(); });
  render();
}
