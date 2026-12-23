// „Was gibt es hier?“ bei Wochenmärkten: zeigt bekannte Waren und lässt Besucher antippen, was es dort gibt.
// Übermittelt werden nur der Markt und die angetippten Waren, nichts über dich. Auf dem Gerät bleibt gemerkt,
// welchen Markt man wann gemeldet hat, damit niemand sich selbst bestätigt.
import { WAREN, ware, MARKT_ID } from './markt-waren-core.js';

const KEY = 'tankplaner-markt-gemeldet';
const RUHE_TAGE = 30;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const QUELLE = { karte: 'dem Karteneintrag', erzeuger: 'Erzeugern', besucher: 'Besuchern' };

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

const knopfText = (bekannt) => (bekannt ? 'Fehlt etwas? Angebot ergänzen' : 'Warst du schon da? Sag, was es gibt');

// Zeile in der Marktkarte. `melden: false` in der Live-Fahrt, dort soll niemand tippen.
export function warenHtml(m, { melden = true } = {}) {
  const a = m.angebot || { waren: [], quellen: [], bio: '' };
  const bekannt = a.waren.length > 0 || Boolean(a.bio);
  const chips = [
    ...(a.bio ? [`<span class="chip good">${a.bio === 'ganz' ? 'Bio-Markt' : 'Auch Bio'}</span>`] : []),
    ...a.waren.map((id) => `<span class="chip">${ware(id).icon} ${esc(ware(id).label)}</span>`),
  ];
  const knopf = !melden || !MARKT_ID.test(m.id) ? '' : laden()[m.id]
    ? '<p class="meta small">Danke, deine Meldung ist angekommen.</p>'
    : `<button type="button" class="markt-melden" data-markt-waren="${esc(m.id)}" data-markt-lage="${m.lat},${m.lng}" data-markt-name="${esc(m.name)}">${knopfText(bekannt)}</button>`;
  if (!bekannt && !knopf) return '';
  return `<div class="markt-waren"><p><strong>Was gibt es hier?</strong></p>
      ${bekannt ? `<div class="chips">${chips.join('')}</div><p class="meta small">Angaben von ${a.quellen.map((q) => QUELLE[q]).join(' und ')}, ohne Gewähr.</p>` : '<p class="meta small">Das Angebot kennen wir noch nicht.</p>'}
      ${knopf}</div>`;
}

function oeffnen(knopf) {
  const { marktWaren: id, marktLage, marktName } = knopf.dataset;
  const [lat, lng] = marktLage.split(',').map(Number);
  const d = document.createElement('dialog');
  d.className = 'melden-dialog waren-dialog';
  d.setAttribute('aria-labelledby', 'waren-titel');
  d.innerHTML = `<h3 id="waren-titel">Was gibt es hier?</h3>
    <p class="meta">${esc(marktName)}. Tippe alles an, was du dort gesehen hast.</p>
    <form><div class="waren-wahl">${WAREN.map((w) => `<label class="hof-check"><input type="checkbox" value="${w.id}"> <span>${w.icon} ${esc(w.label)}</span></label>`).join('')}</div>
      <p class="meta melden-info" role="status" aria-live="polite">Anonym: Wir erfahren nur den Markt und deine Auswahl.</p>
      <button type="submit" class="waren-senden">Absenden</button></form>
    <button type="button" class="melden-zu" data-zu>Abbrechen</button>`;
  document.body.append(d);
  const info = d.querySelector('.melden-info');
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-zu]')) d.close(); });
  d.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const waren = [...d.querySelectorAll('input:checked')].map((x) => x.value);
    if (!waren.length) { info.textContent = 'Tippe zuerst an, was es dort gibt.'; return; }
    const senden = d.querySelector('.waren-senden');
    senden.disabled = true;
    info.textContent = 'Sende …';
    try {
      const res = await fetch('/api/markt-waren', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, lat, lng, waren }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Das hat nicht geklappt. Bitte später noch einmal versuchen.');
      merken(id);
      d.querySelector('.waren-wahl').remove();
      senden.remove();
      info.textContent = 'Danke! Sobald noch jemand dasselbe meldet, sehen es alle.';
      d.querySelector('[data-zu]').textContent = 'Schließen';
      document.querySelectorAll('[data-markt-waren]').forEach((b) => {
        if (b.dataset.marktWaren === id) b.outerHTML = '<p class="meta small">Danke, deine Meldung ist angekommen.</p>';
      });
    } catch (err) {
      info.textContent = err.message;
      senden.disabled = false;
    }
  });
  d.showModal();
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-markt-waren]');
    if (b) oeffnen(b);
  });
}
