// „Weißt du, wann hier offen ist?“ bei Betrieben ohne Öffnungszeiten: Besucher tragen ein, was sie sicher wissen.
// Übermittelt werden nur der Betrieb und die Zeiten, nichts über dich. Auf dem Gerät bleibt gemerkt, welchen Betrieb
// man wann gemeldet hat, damit niemand sich selbst bestätigt.
import { TAGE, TAG_NAMEN } from './oeffnung-core.js';
import { meldungAus, zeitenMeldbar } from './hof-zeiten-core.js';

const KEY = 'tankplaner-zeiten-gemeldet';
const RUHE_TAGE = 30;
const ZEILEN_MAX = 5;
const HINWEIS = 'Anonym: Wir erfahren nur den Betrieb und die Zeiten.';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const danke = (sichtbar) => `<p class="meta small zeiten-danke">Danke, deine Zeiten sind angekommen.${sichtbar ? '' : ' Sobald noch jemand dasselbe meldet, sehen es alle.'}</p>`;

function laden(now = Date.now()) {
  try {
    const alle = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    return Object.fromEntries(Object.entries(alle).filter(([, tag]) => now - Date.parse(tag) < RUHE_TAGE * 86400000));
  } catch {
    return {};
  }
}

function merken(id) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...laden(), [id]: new Date().toISOString().slice(0, 10) })); } catch { /* privater Modus */ }
}

// Zeile in der Hofkarte, '' wenn es nichts zu fragen gibt. Nicht in der Live-Fahrt, dort soll niemand tippen.
export function zeitenFrageHtml(h) {
  if (!zeitenMeldbar(h)) return '';
  if (laden()[h.id]) return danke(h.zeitenBesucher);
  return `<button type="button" class="markt-melden" data-hof-zeiten="${esc(h.id)}" data-hof-lage="${h.lat},${h.lng}" data-hof-name="${esc(h.name)}">${h.zeitenBesucher ? 'Zeiten fehlen oder stimmen nicht? Melden' : 'Weißt du, wann hier offen ist?'}</button>`;
}

const zeileHtml = (nr) => `<fieldset class="zeiten-zeile"><legend class="meta small">${nr ? 'Weitere Zeiten' : 'An diesen Tagen ist offen'}</legend>
    <div class="zeiten-tage">${TAGE.map((t) => `<label><input type="checkbox" value="${t}" aria-label="${TAG_NAMEN[t]}"><span aria-hidden="true">${TAG_NAMEN[t].slice(0, 2)}</span></label>`).join('')}</div>
    <div class="zeiten-uhr"><label>von <input type="time" data-z="von"></label><label>bis <input type="time" data-z="bis"></label></div></fieldset>`;

function oeffnen(knopf) {
  const { hofZeiten: id, hofLage, hofName } = knopf.dataset;
  const [lat, lng] = hofLage.split(',').map(Number);
  const d = document.createElement('dialog');
  d.className = 'melden-dialog waren-dialog';
  d.setAttribute('aria-labelledby', 'zeiten-titel');
  d.innerHTML = `<h3 id="zeiten-titel">Wann ist hier offen?</h3>
    <p class="meta">${esc(hofName)}. Trag nur ein, was du sicher weißt, zum Beispiel vom Schild an der Tür.</p>
    <form novalidate><div class="zeiten-felder">
      <label class="hof-check"><input type="checkbox" name="rund"> <span>Rund um die Uhr offen</span></label>
      <div data-tageszeiten><div data-zeilen>${zeileHtml(0)}</div>
        <button type="button" class="markt-melden" data-zeile-mehr>+ Weitere Zeiten (andere Tage oder nach der Mittagspause)</button>
        <label class="hof-check"><input type="checkbox" name="restZu"> <span>An allen anderen Tagen ist zu</span></label></div></div>
      <p class="meta melden-info" role="status" aria-live="polite">${HINWEIS}</p>
      <button type="submit" class="waren-senden">Absenden</button></form>
    <button type="button" class="melden-zu" data-zu>Abbrechen</button>`;
  document.body.append(d);
  const form = d.querySelector('form');
  const info = d.querySelector('.melden-info');
  const zeilen = d.querySelector('[data-zeilen]');
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-zu]')) d.close(); });
  form.elements.rund.addEventListener('change', (e) => { d.querySelector('[data-tageszeiten]').hidden = e.target.checked; });
  d.querySelector('[data-zeile-mehr]').addEventListener('click', (e) => {
    zeilen.insertAdjacentHTML('beforeend', zeileHtml(zeilen.children.length));
    zeilen.lastElementChild.querySelector('input').focus();
    if (zeilen.children.length >= ZEILEN_MAX) e.currentTarget.remove();
  });
  form.addEventListener('input', () => { info.textContent = HINWEIS; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { tage, fehler } = meldungAus([...zeilen.children].map((z) => ({
      tage: [...z.querySelectorAll('input:checked')].map((x) => x.value),
      von: z.querySelector('[data-z="von"]').value,
      bis: z.querySelector('[data-z="bis"]').value,
    })), { rund: form.elements.rund.checked, restZu: form.elements.restZu.checked });
    if (fehler) { info.textContent = fehler; return; }
    const senden = d.querySelector('.waren-senden');
    senden.disabled = true;
    info.textContent = 'Sende …';
    try {
      const res = await fetch('/api/hof-zeiten', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, lat, lng, tage }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Das hat nicht geklappt. Bitte später noch einmal versuchen.');
      merken(id);
      d.querySelector('.zeiten-felder').remove();
      senden.remove();
      info.textContent = 'Danke! Sobald noch jemand dasselbe meldet, sehen es alle.';
      d.querySelector('[data-zu]').textContent = 'Schließen';
      document.querySelectorAll('[data-hof-zeiten]').forEach((b) => { if (b.dataset.hofZeiten === id) b.outerHTML = danke(); });
    } catch (err) {
      info.textContent = err.message;
      senden.disabled = false;
    }
  });
  d.showModal();
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-hof-zeiten]');
    if (b) oeffnen(b);
  });
}
