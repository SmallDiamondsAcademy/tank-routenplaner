// „Eintrag melden“ bei selbst eingetragenen Höfen (App und Hof-Seite). Ein Tipp auf einen Grund genügt.
// Übermittelt werden nur der Hof und der Grund, nichts über dich.
import { GRUENDE } from './hof-melden-core.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const meldenKnopf = (h) => (h?.eingetragen
  ? `<button type="button" class="hof-melden" data-hof-melden="${esc(String(h.id).replace(/^hof-/, ''))}" data-hof-name="${esc(h.name)}">Eintrag melden</button>` : '');

function oeffnen(id, name) {
  const d = document.createElement('dialog');
  d.className = 'melden-dialog';
  d.setAttribute('aria-labelledby', 'melden-titel');
  d.innerHTML = `<h3 id="melden-titel">Was stimmt nicht?</h3>
    <p class="meta">${esc(name)}</p>
    <div class="melden-gruende">${Object.entries(GRUENDE).map(([k, t]) => `<button type="button" data-grund="${k}">${esc(t)}</button>`).join('')}</div>
    <p class="meta melden-info" role="status" aria-live="polite">Anonym: Wir erfahren nur den Hof und den Grund.</p>
    <button type="button" class="melden-zu" data-zu>Abbrechen</button>`;
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', async (e) => {
    if (e.target === d || e.target.closest('[data-zu]')) { d.close(); return; }
    const b = e.target.closest('[data-grund]');
    if (!b) return;
    const info = d.querySelector('.melden-info');
    const alle = d.querySelectorAll('[data-grund]');
    alle.forEach((x) => { x.disabled = true; });
    info.textContent = 'Sende …';
    try {
      const res = await fetch('/api/hoefe/melden', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, grund: b.dataset.grund }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Das hat nicht geklappt. Bitte später noch einmal versuchen.');
      d.querySelector('.melden-gruende').remove();
      info.textContent = 'Danke! Wir schauen uns den Eintrag an.';
      d.querySelector('[data-zu]').textContent = 'Schließen';
    } catch (err) {
      info.textContent = err.message;
      alle.forEach((x) => { x.disabled = false; });
    }
  });
  d.showModal();
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-hof-melden]');
    if (b) oeffnen(b.dataset.hofMelden, b.dataset.hofName);
  });
}
