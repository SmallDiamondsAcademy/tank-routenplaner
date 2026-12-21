// Reiter „Betrieb“: nur für den Betreiber. Erkannt wird er am Admin-Schlüssel (Cloudflare-Secret
// WUENSCHE_ADMIN_KEY), den er einmal über …/#admin eingibt und den nur sein Gerät speichert.
// Der Server prüft den Schlüssel bei jeder Anfrage; ohne ihn bleibt der Reiter unsichtbar.
import { STATUS_TEXT, KATEGORIE_TEXT } from './wuensche.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'tankplaner-admin-key';

let liste = [];
let ansicht = 'pruefung';
let repo = null;
let betrieb = null;

const key = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
const setStatus = (text, fehler = false) => { $('#admin-status').textContent = text; $('#admin-status').className = fehler ? 'meta error' : 'meta'; };
const tabBtn = () => document.querySelector('.tab[data-tab="betrieb"]');

async function api(body) {
  const res = await fetch('/api/wuensche/admin', {
    method: body ? 'POST' : 'GET',
    headers: { 'x-admin-key': key(), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) abmelden('Der gespeicherte Admin-Schlüssel stimmt nicht mehr. Bitte neu anmelden.');
  if (!res.ok) throw new Error(data.error || `Fehler ${res.status}`);
  return data;
}

function zeigeLogin() {
  $('#admin-login').hidden = false;
  $('#admin').hidden = true;
}

function abmelden(text = 'Abgemeldet. Der Reiter „Betrieb“ ist auf diesem Gerät wieder ausgeblendet.') {
  try { localStorage.removeItem(KEY); } catch { /* egal */ }
  liste = [];
  tabBtn().hidden = true;
  zeigeLogin();
  setStatus(text);
}

function zahlAmReiter() {
  const n = liste.filter((w) => w.status === 'pruefung').length;
  const span = tabBtn().querySelector('span');
  span.innerHTML = `Betrieb${n ? `<b class="tab-zahl" aria-label="${n} zu prüfen">${n}</b>` : ''}`;
}

async function laden({ still = false } = {}) {
  if (!still) setStatus('Lade …');
  try {
    const data = await api();
    liste = data.wuensche;
    repo = data.repo;
    betrieb = data.betrieb;
    tabBtn().hidden = false;
    $('#admin-login').hidden = true;
    $('#admin').hidden = false;
    $('#github-info').textContent = data.github
      ? `Freigeschaltete Wünsche landen automatisch als GitHub-Issue in ${data.repo}.`
      : 'GitHub-Issues sind aus (Secrets GITHUB_TOKEN und GITHUB_REPO fehlen). Freischalten funktioniert trotzdem.';
    if (!still) setStatus('');
    zeigen();
  } catch (err) {
    if (!still) setStatus(err.message, true);
  }
}

function zeigen() {
  zahlAmReiter();
  const zuPruefen = liste.filter((w) => w.status === 'pruefung').length;
  const stimmen = liste.reduce((n, w) => n + (w.stimmen || 0), 0);
  const kachel = (zahl, text, warn = false) => `<div${warn ? ' class="warn"' : ''}><strong>${zahl}</strong><span>${text}</span></div>`;
  $('#admin-zahlen').innerHTML = [
    kachel(zuPruefen, 'Wünsche zu prüfen', zuPruefen > 0),
    kachel(liste.length - zuPruefen, 'Wünsche öffentlich'),
    kachel(stimmen, 'Stimmen insgesamt'),
    kachel(liste.filter((w) => w.status === 'umgesetzt').length, 'umgesetzt'),
    betrieb ? kachel(betrieb.alarme, 'aktive Preis-Alarme') : '',
    betrieb ? kachel(betrieb.tankerkoenig ? '✓' : '✗', 'Tankerkönig-Schlüssel', !betrieb.tankerkoenig) : '',
    betrieb ? kachel(betrieb.ors ? '✓' : '✗', 'Routen-Schlüssel (ORS)', !betrieb.ors) : '',
  ].join('');
  document.querySelector('[data-ansicht="pruefung"]').textContent = `Zu prüfen (${zuPruefen})`;
  document.querySelectorAll('[data-ansicht]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ansicht === ansicht)));
  const list = liste.filter((w) => ansicht === 'alle' || (ansicht === 'pruefung' ? w.status === 'pruefung' : w.status !== 'pruefung'));
  if (!list.length) {
    $('#admin-liste').innerHTML = `<li class="wunsch-leer">${ansicht === 'pruefung' ? 'Alles geprüft. Nichts zu tun.' : 'Noch keine Wünsche.'}</li>`;
    return;
  }
  $('#admin-liste').innerHTML = list.map((w) => `
    <li class="wunsch status-${esc(w.status)}" data-id="${esc(w.id)}">
      <div class="admin-stimmen"><strong>${w.stimmen}</strong><span class="meta small">Stimmen</span></div>
      <div class="wunsch-body">
        <div class="wunsch-tags">
          <span class="badge badge-${esc(w.status)}">${esc(STATUS_TEXT[w.status] || w.status)}</span>
          <span class="meta">${esc(KATEGORIE_TEXT[w.kategorie] || '')} · ${new Date(w.createdAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</span>
          ${w.issue && repo ? `<a class="meta" href="https://github.com/${esc(repo)}/issues/${Number(w.issue)}" target="_blank" rel="noopener">Issue #${Number(w.issue)}</a>` : ''}
        </div>
        <h3>${esc(w.titel)}</h3>
        ${w.text ? `<p>${esc(w.text).replace(/\n/g, '<br>')}</p>` : ''}
        <form class="admin-form">
          ${w.status === 'pruefung' ? '<button type="button" class="primary compact" data-aktion="freischalten">Freischalten</button>' : ''}
          <label>Status
            <select name="status">${Object.entries(STATUS_TEXT).map(([v, t]) => `<option value="${v}"${v === w.status ? ' selected' : ''}>${t}</option>`).join('')}</select>
          </label>
          <label>Antwort an alle (optional)
            <textarea name="antwort" rows="2" maxlength="300">${esc(w.antwort)}</textarea>
          </label>
          <div class="row">
            <button type="submit" class="ghost">Speichern</button>
            <button type="button" class="ghost danger-text" data-aktion="loeschen">Löschen</button>
          </div>
        </form>
      </div>
    </li>`).join('');
}

async function aktion(id, body, text) {
  try {
    setStatus('Speichere …');
    const data = await api({ id, ...body });
    if (data.geloescht) liste = liste.filter((w) => w.id !== id);
    else liste = liste.map((w) => (w.id === id ? { ...w, ...data.wunsch } : w));
    setStatus(text);
    zeigen();
  } catch (err) {
    setStatus(err.message, true);
  }
}

function init() {
  if (!$('#tab-betrieb')) return;
  $('#admin-login').addEventListener('submit', (e) => {
    e.preventDefault();
    try { localStorage.setItem(KEY, e.currentTarget.key.value.trim()); } catch { /* privater Modus */ }
    e.currentTarget.reset();
    laden();
  });
  $('#abmelden').addEventListener('click', () => abmelden());
  $('#admin-neu-laden').addEventListener('click', () => laden());
  document.querySelectorAll('[data-ansicht]').forEach((b) => b.addEventListener('click', () => { ansicht = b.dataset.ansicht; zeigen(); }));
  $('#admin-liste').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-aktion]');
    if (!btn) return;
    const id = btn.closest('[data-id]').dataset.id;
    if (btn.dataset.aktion === 'freischalten') aktion(id, { freischalten: true }, 'Freigeschaltet. Der Wunsch ist jetzt für alle sichtbar.');
    if (btn.dataset.aktion === 'loeschen' && confirm('Diesen Wunsch endgültig löschen?')) aktion(id, { loeschen: true }, 'Gelöscht.');
  });
  $('#admin-liste').addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target;
    aktion(form.closest('[data-id]').dataset.id, { status: form.status.value, antwort: form.antwort.value }, 'Gespeichert.');
  });
  // Beim Öffnen des Reiters frisch laden.
  new MutationObserver(() => { if (!$('#tab-betrieb').hidden && key()) laden(); })
    .observe($('#tab-betrieb'), { attributes: true, attributeFilter: ['hidden'] });

  if (key()) {
    tabBtn().hidden = false;
    laden({ still: true }); // Zahl „zu prüfen“ am Reiter, auch wenn er nicht offen ist
  } else {
    zeigeLogin(); // nur sichtbar, wer den Reiter über …/#admin geöffnet hat
  }
}

init();
