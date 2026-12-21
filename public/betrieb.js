// Reiter „Betrieb“: nur für den Betreiber. Erkannt wird er am Admin-Schlüssel (Cloudflare-Secret
// WUENSCHE_ADMIN_KEY), den er einmal über …/#admin eingibt und den nur sein Gerät speichert.
// Der Server prüft den Schlüssel bei jeder Anfrage; ohne ihn bleibt der Reiter unsichtbar.
import { STATUS_TEXT, KATEGORIE_TEXT } from './wuensche.js';
import { PRODUKTE } from './hof-produkte.js';
import { specialZeile } from './hof-specials.js';
import { festZeile } from './hof-feste.js';
import { hofPfad } from './hof-seite-core.js';
import { GRUENDE } from './hof-melden-core.js';

const DRUCK_WAS = { aufsteller: 'Tischaufsteller', aufkleber: 'Aufkleber', schild: 'Wetterfestes Schild (A4)', paket: 'Starterpaket' };

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'tankplaner-admin-key';

let liste = [];
let ansicht = 'pruefung';
let repo = null;
let betrieb = null;
let hoefe = [];

const key = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
const setStatus = (text, fehler = false) => { $('#admin-status').textContent = text; $('#admin-status').className = fehler ? 'meta error' : 'meta'; };
const tabBtn = () => document.querySelector('.tab[data-tab="betrieb"]');

async function api(body, pfad = '/api/wuensche/admin') {
  const res = await fetch(pfad, {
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

const hofOffen = (h) => h.status === 'pruefung' || Boolean(h.entwurf);

function zahlAmReiter() {
  const n = liste.filter((w) => w.status === 'pruefung').length + hoefe.filter(hofOffen).length + hoefe.filter((h) => h.meldung).length;
  const span = tabBtn().querySelector('span');
  span.innerHTML = `Betrieb${n ? `<b class="tab-zahl" aria-label="${n} zu prüfen">${n}</b>` : ''}`;
}

async function laden({ still = false } = {}) {
  if (!still) setStatus('Lade …');
  try {
    const [data, hofDaten] = await Promise.all([api(), api(null, '/api/hoefe/admin').catch(() => null)]);
    hoefe = hofDaten?.hoefe || [];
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
    kachel(hoefe.filter(hofOffen).length, 'Hofläden zu prüfen', hoefe.some(hofOffen)),
    hoefe.some((h) => h.meldung) ? kachel(hoefe.filter((h) => h.meldung).length, 'Höfe gemeldet', true) : '',
    kachel(hoefe.filter((h) => h.status === 'aktiv').length, 'Hofläden freigeschaltet'),
    hoefe.some((h) => h.druckanfrage?.offen) ? kachel(hoefe.filter((h) => h.druckanfrage?.offen).length, 'Druck-Anfragen', true) : '',
    kachel(liste.length - zuPruefen, 'Wünsche öffentlich'),
    kachel(stimmen, 'Stimmen insgesamt'),
    kachel(liste.filter((w) => w.status === 'umgesetzt').length, 'umgesetzt'),
    betrieb ? kachel(betrieb.alarme, 'aktive Preis-Alarme') : '',
    betrieb ? kachel(betrieb.tankerkoenig ? '✓' : '✗', 'Tankerkönig-Schlüssel', !betrieb.tankerkoenig) : '',
    betrieb ? kachel(betrieb.ors ? '✓' : '✗', 'Routen-Schlüssel (ORS)', !betrieb.ors) : '',
  ].join('');
  zeigeHoefe();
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

// ---------- Hofläden ----------

const HOF_STATUS = { pruefung: 'Zu prüfen', aktiv: 'Freigeschaltet', abgelehnt: 'Abgelehnt' };
const produktName = (id) => PRODUKTE.find((p) => p.id === id)?.label || id;
const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

function hofDaten(d, titel = '') {
  const adresse = [d.strasse, [d.plz, d.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const zeilen = [
    ['Art', d.art === 'automat' ? 'Hofautomat' : 'Hofladen'],
    ['Adresse', adresse],
    ['Produkte', (d.produkte || []).map(produktName).join(', ')],
    ['Außerdem', d.mehr],
    ['Geöffnet', d.oeffnungszeiten],
    ['Webseite', d.website],
    ['Telefon', d.telefon],
    ['E-Mail (öffentlich)', d.kontaktmail],
    ['Beschreibung', d.beschreibung],
  ].filter(([, v]) => v);
  return `<div class="${titel ? 'aenderung' : ''}">
      ${titel ? `<p class="eyebrow">${esc(titel)}</p>` : ''}
      <h3>${esc(d.name)} ${d.bio ? '<span class="badge good">Bio</span>' : ''}</h3>
      <dl>${zeilen.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}
        <dt>Lage</dt><dd><a href="https://www.openstreetmap.org/?mlat=${Number(d.lat)}&mlon=${Number(d.lng)}#map=17/${Number(d.lat)}/${Number(d.lng)}" target="_blank" rel="noopener">auf der Karte prüfen</a></dd></dl>
      ${d.sortiment?.length ? `<details><summary>Preisliste (${d.sortiment.length} Produkte)</summary><table class="hof-vorschau"><tbody>${d.sortiment.map((r) => `<tr><td>${esc(r.produkt)}</td><td>${esc(produktName(r.kategorie || ''))}</td>
        <td class="num">${typeof r.preis === 'number' ? eur(r.preis) : ''}</td><td>${esc(r.einheit)}</td></tr>`).join('')}</tbody></table></details>` : ''}
    </div>`;
}

// Saison-Specials gelten ohne Prüfung sofort. Hier kann der Betreiber ein unpassendes herausnehmen.
function specialsHtml(h) {
  const liste = Array.isArray(h.specials) ? h.specials : [];
  if (!liste.length) return '';
  return `<div class="admin-specials"><p class="eyebrow">🎁 Specials (sofort sichtbar)</p><ul>${liste.map((s) => `<li>
      <strong>${esc(specialZeile(s))}</strong>${s.text ? `<br><span class="meta">${esc(s.text)}</span>` : ''}
      <button type="button" class="ghost small danger-text" data-hof-aktion="special-entfernen" data-special="${esc(s.id)}">Herausnehmen</button></li>`).join('')}</ul></div>`;
}

// Hoffeste gelten wie Specials sofort. Unpassende kann der Betreiber herausnehmen.
function festeHtml(h) {
  const liste = Array.isArray(h.feste) ? h.feste : [];
  if (!liste.length) return '';
  return `<div class="admin-specials"><p class="eyebrow">🎪 Hoffeste und Termine (sofort sichtbar)</p><ul>${liste.map((f) => `<li>
      <strong>${esc(festZeile(f))}</strong>${f.text ? `<br><span class="meta">${esc(f.text)}</span>` : ''}
      <button type="button" class="ghost small danger-text" data-hof-aktion="fest-entfernen" data-fest="${esc(f.id)}">Herausnehmen</button></li>`).join('')}</ul></div>`;
}

// Angehaltene Specials und Termine: neue bleiben unsichtbar, bis der Betreiber sie zeigt.
function sofortHtml(h) {
  if (h.sofortPause) {
    return `<p class="admin-pause">⏸ Specials und Termine sind ausgeblendet.
      <button type="button" class="ghost small" data-hof-aktion="sofort-zeigen">Wieder zeigen</button></p>`;
  }
  return h.specials?.length || h.feste?.length
    ? '<button type="button" class="ghost small" data-hof-aktion="sofort-pause">Alle Specials und Termine ausblenden</button>' : '';
}

const meldungText = (m) => Object.entries(m.gruende).map(([g, n]) => `${n} × ${GRUENDE[g] || g}`).join(' · ');

// Von Nutzern gemeldete Höfe, mit allem, was für die Entscheidung nötig ist.
function gemeldetHtml(liste) {
  if (!liste.length) return '';
  return `<h4>🚩 Gemeldete Einträge</h4><ol class="wunsch-liste">${liste.map((h) => `<li class="wunsch admin-hof" data-hof="${esc(h.id)}"><div class="wunsch-body">
      <p><strong>${esc(meldungText(h.meldung))}</strong> <span class="meta">zuletzt ${esc(h.meldung.zuletzt.split('-').reverse().join('.'))}</span></p>
      ${h.daten ? hofDaten(h.daten) : `<h3>${esc(h.name)}</h3>`}
      ${specialsHtml(h)}${festeHtml(h)}${sofortHtml(h)}
      <div class="row">
        <button type="button" class="primary compact" data-hof-aktion="meldung-erledigt">Alles in Ordnung</button>
        <button type="button" class="ghost" data-hof-aktion="sperren">Hof ausblenden</button>
        <button type="button" class="ghost danger-text" data-hof-aktion="loeschen">Löschen</button>
      </div></div></li>`).join('')}</ol>`;
}

// Gleicher Name am gleichen Ort: vielleicht doppelt, vielleicht gibt sich jemand als der Hof aus.
function doppeltHtml(h) {
  const k = (x) => `${x.daten?.name || x.name}|${x.daten?.ort || x.ort}`.toLowerCase().replace(/[^a-z0-9äöüß|]/g, '');
  return hoefe.some((x) => x.id !== h.id && k(x) === k(h))
    ? '<p class="admin-pause">⚠ Diesen Namen gibt es an diesem Ort schon. Bitte vor dem Freischalten beim Hof nachfragen.</p>' : '';
}

function zeigeHoefe() {
  const el = $('#admin-hoefe');
  if (!el) return;
  if (!hoefe.length) {
    el.innerHTML = '<p class="meta">Noch kein Hof eingetragen.</p>';
    return;
  }
  const gemeldet = hoefe.filter((h) => h.meldung);
  const offen = hoefe.filter(hofOffen);
  const rest = hoefe.filter((h) => !hofOffen(h) && !h.meldung);
  const druck = hoefe.filter((h) => h.druckanfrage?.offen);
  el.innerHTML = `
    ${gemeldetHtml(gemeldet)}
    ${druck.length ? `<h4>🖨 Druck-Anfragen</h4><ul class="admin-hoefe-rest">${druck.map((h) => `<li data-hof="${esc(h.id)}">
      <strong>${esc(h.daten?.name || h.name)}</strong> <span class="meta">${esc(h.daten?.ort || h.ort || '')}</span><br>
      ${esc(String(h.druckanfrage.anzahl))} × ${esc(DRUCK_WAS[h.druckanfrage.was] || h.druckanfrage.was)}${h.druckanfrage.hinweis ? ` · „${esc(h.druckanfrage.hinweis)}“` : ''}
      <span class="meta">${new Date(h.druckanfrage.am).toLocaleDateString('de-DE')}</span>
      ${h.email ? `<a class="small" href="mailto:${esc(h.email)}?subject=${encodeURIComponent('Ihre Druck-Anfrage bei der Goldroute')}">Antworten</a>` : ''}
      <button type="button" class="ghost small" data-hof-aktion="druck-erledigt">Erledigt</button></li>`).join('')}</ul>` : ''}
    ${offen.length ? `<ol class="wunsch-liste">${offen.map((h) => `<li class="wunsch admin-hof" data-hof="${esc(h.id)}">
      <div class="wunsch-body">
        <div class="wunsch-tags"><span class="badge badge-${esc(h.status)}">${h.entwurf ? 'Änderung' : esc(HOF_STATUS[h.status] || h.status)}</span>
          <span class="meta">${new Date(h.updatedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</span>
          ${h.email ? `<a class="meta" href="mailto:${esc(h.email)}">${esc(h.email)}</a>` : ''}</div>
        ${h.status === 'pruefung' ? doppeltHtml(h) : ''}
        ${h.daten ? hofDaten(h.daten, h.entwurf ? 'Jetzt sichtbar' : '') : ''}
        ${h.entwurf ? hofDaten(h.entwurf, 'Neue Fassung vom Hof') : ''}
        ${specialsHtml(h)}
        ${festeHtml(h)}
        ${sofortHtml(h)}
        <form class="admin-form">
          <label>Hinweis an den Hof (optional, z. B. Grund für Ablehnung)
            <textarea name="grund" rows="2" maxlength="300"></textarea></label>
          <div class="row">
            ${h.entwurf
    ? '<button type="button" class="primary compact" data-hof-aktion="aenderung-uebernehmen">Übernehmen</button><button type="button" class="ghost" data-hof-aktion="aenderung-verwerfen">Verwerfen</button>'
    : '<button type="button" class="primary compact" data-hof-aktion="freischalten">Freischalten</button><button type="button" class="ghost" data-hof-aktion="ablehnen">Ablehnen</button>'}
            <button type="button" class="ghost danger-text" data-hof-aktion="loeschen">Löschen</button>
          </div>
        </form>
      </div></li>`).join('')}</ol>` : '<p class="meta">Alle Höfe geprüft. Nichts zu tun.</p>'}
    ${rest.length ? `<details><summary>${rest.length} weitere Höfe</summary><ul class="admin-hoefe-rest">${rest.map((h) => `<li data-hof="${esc(h.id)}">
      <strong>${esc(h.name)}</strong> <span class="meta">${esc(h.ort || '')} · ${esc(HOF_STATUS[h.status] || h.status)}</span>
      ${h.status === 'aktiv' ? `<a class="small" href="${esc(hofPfad(h))}" target="_blank" rel="noopener">Hof-Seite</a>` : ''}
      ${h.status === 'aktiv' ? '<button type="button" class="ghost small" data-hof-aktion="sperren">Ausblenden</button>' : '<button type="button" class="ghost small" data-hof-aktion="freischalten">Freischalten</button>'}
      <button type="button" class="ghost small danger-text" data-hof-aktion="loeschen">Löschen</button>
      ${specialsHtml(h)}${festeHtml(h)}${sofortHtml(h)}</li>`).join('')}</ul></details>` : ''}`;
}

const HOF_MELDUNG = {
  'druck-erledigt': 'Druck-Anfrage als erledigt markiert.',
  freischalten: 'Freigeschaltet. Der Hof ist jetzt in der App sichtbar.',
  ablehnen: 'Abgelehnt. Der Hof sieht deinen Hinweis über seinen Link.',
  sperren: 'Ausgeblendet.',
  'aenderung-uebernehmen': 'Änderung übernommen und sichtbar.',
  'aenderung-verwerfen': 'Änderung verworfen.',
  loeschen: 'Gelöscht.',
  'special-entfernen': 'Special herausgenommen.',
  'fest-entfernen': 'Termin herausgenommen.',
  'sofort-pause': 'Ausgeblendet. Auch neue Specials und Termine dieses Hofs erscheinen erst, wenn du sie wieder zeigst.',
  'sofort-zeigen': 'Specials und Termine sind wieder sichtbar.',
  'meldung-erledigt': 'Danke. Die Meldungen sind erledigt, alles ist sichtbar.',
};

// Nach diesen Aktionen hat der Server die Meldungen gelöscht.
const MELDUNG_WEG = ['sofort-pause', 'sofort-zeigen', 'meldung-erledigt', 'sperren'];

async function hofAktion(id, aktion, grund, specialId, festId) {
  if (aktion === 'loeschen' && !confirm('Diesen Hof endgültig löschen?')) return;
  try {
    setStatus('Speichere …');
    const data = await api({ id, aktion, grund, specialId, festId }, '/api/hoefe/admin');
    if (data.geloescht) hoefe = hoefe.filter((h) => h.id !== id);
    else hoefe = hoefe.map((h) => (h.id === id ? { ...data.hof, name: data.hof.daten.name, ort: data.hof.daten.ort, ...(h.meldung && !MELDUNG_WEG.includes(aktion) ? { meldung: h.meldung } : {}) } : h));
    setStatus(HOF_MELDUNG[aktion]);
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
  $('#admin-hoefe')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-hof-aktion]');
    if (!btn) return;
    const li = btn.closest('[data-hof]');
    hofAktion(li.dataset.hof, btn.dataset.hofAktion, li.querySelector('textarea[name="grund"]')?.value || '', btn.dataset.special, btn.dataset.fest);
  });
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
