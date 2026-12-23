// Wunschbox: Vorschläge einreichen, über Wünsche anderer abstimmen, Antworten und Fortschritt sehen.
// Ohne Konto: Jedes Gerät bekommt eine zufällige Kennung (nur im Browser gespeichert).

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

import { leseName } from './spitzname.js';
import { KATEGORIE_TEXT, aehnliche, erzeugerTitel, ohneBetriebsart } from './wuensche-core.js';
import { NEUHEITEN } from './neuheiten.js';
const VOTER_KEY = 'tankplaner-voter';
const VOTED_KEY = 'tankplaner-stimmen';
const MINE_KEY = 'tankplaner-meine-wuensche'; // { id: zuletzt gesehener Status }
const WARTEND_KEY = 'tankplaner-wuensche-wartend'; // eigene Wünsche, die noch geprüft werden
const WARTEND_TAGE = 30;

export const STATUS_TEXT = {
  pruefung: 'Wird geprüft',
  neu: 'Neu',
  geplant: 'Geplant',
  'in-arbeit': 'In Arbeit',
  umgesetzt: 'Umgesetzt',
  abgelehnt: 'Nicht geplant',
};

const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* privater Modus */ } };

function voterId() {
  let id = read(VOTER_KEY, null);
  if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id)) {
    id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    write(VOTER_KEY, id);
  }
  return id;
}

let wuensche = [];
let filter = 'beliebt';
let bereich = ''; // leer = alle Bereiche
const voted = new Set(read(VOTED_KEY, []));
const mine = read(MINE_KEY, {});

// Welche eigenen Wünsche haben seit dem letzten Besuch einen neuen Status?
export function neuigkeiten(list, seen) {
  return list.filter((w) => seen[w.id] && seen[w.id] !== w.status && w.status !== 'pruefung');
}

export function filtern(list, mode) {
  if (mode === 'neu') return [...list].filter((w) => w.status !== 'umgesetzt' && (w.status !== 'pruefung' || mine[w.id])).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  if (mode === 'umgesetzt') return list.filter((w) => w.status === 'umgesetzt').sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  if (mode === 'meine') return list.filter((w) => mine[w.id]);
  // beliebt: offene Wünsche nach Stimmen, abgelehnte ans Ende
  const rank = (w) => (w.status === 'abgelehnt' ? 1 : 0);
  return list.filter((w) => w.status !== 'umgesetzt' && w.status !== 'pruefung').sort((a, b) => rank(a) - rank(b) || b.stimmen - a.stimmen || String(b.createdAt).localeCompare(String(a.createdAt)));
}

async function api(path, body) {
  const res = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Fehler ${res.status}`);
  return data;
}

// Eigene Wünsche, die noch nicht freigeschaltet sind, sieht nur ihr Absender (aus dem Browser-Speicher).
export function mitWartenden(list, wartend = read(WARTEND_KEY, []), now = Date.now()) {
  const known = new Set(list.map((w) => w.id));
  const offen = (Array.isArray(wartend) ? wartend : [])
    .filter((w) => !known.has(w.id) && now - Date.parse(w.createdAt) < WARTEND_TAGE * 864e5);
  if (typeof localStorage !== 'undefined') write(WARTEND_KEY, offen);
  return [...offen, ...list];
}

async function laden() {
  $('#wunsch-liste').innerHTML = '<li class="meta">Lade Wünsche …</li>';
  try {
    const data = await api('/api/wuensche');
    // Gerade Eingereichtes kann im 1-Minuten-Zwischenspeicher noch fehlen: lokal ergänzen.
    wuensche = mitWartenden(data.wuensche);
    zeigen();
    hinweisAufNeues();
  } catch (err) {
    $('#wunsch-liste').innerHTML = `<li class="meta">Die Wünsche konnten nicht geladen werden. ${esc(err.message)}</li>`;
  }
}

function zeigen() {
  const sichtbar = wuensche.filter((w) => w.status !== 'pruefung');
  const umgesetzt = sichtbar.filter((w) => w.status === 'umgesetzt').length;
  const stimmen = sichtbar.reduce((n, w) => n + (w.stimmen || 0), 0);
  const fertig = umgesetzt + NEUHEITEN.length;
  $('#wunsch-zahlen').innerHTML = sichtbar.length
    ? `<span><strong>${sichtbar.length}</strong> Wünsche</span><span><strong>${stimmen}</strong> Stimmen</span><span><strong>${fertig}</strong> umgesetzt</span>`
    : `<span><strong>${fertig}</strong> umgesetzt</span>`;
  document.querySelectorAll('.wunsch-filter button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === filter)));
  $('#wunsch-filter-meine').hidden = !Object.keys(mine).length;
  const list = filtern(wuensche, filter).filter((w) => !bereich || w.kategorie === bereich);
  const neuheiten = filter === 'umgesetzt' ? NEUHEITEN.filter((n) => !bereich || n.bereich === bereich) : [];
  zeigeNeuheiten(neuheiten);
  if (!list.length) {
    const leer = filter === 'umgesetzt' ? 'In diesem Bereich ist noch nichts umgesetzt.'
      : bereich ? 'In diesem Bereich gibt es noch keine Wünsche.'
        : 'Noch keine Wünsche. Sei die erste Stimme und schreib oben, was dir fehlt.';
    $('#wunsch-liste').innerHTML = neuheiten.length ? '' : `<li class="wunsch-leer">${leer}</li>`;
    return;
  }
  $('#wunsch-liste').innerHTML = list.map((w) => `
    <li class="wunsch status-${esc(w.status)}${mine[w.id] ? ' mein' : ''}">
      <button type="button" class="vote" data-id="${esc(w.id)}" aria-pressed="${voted.has(w.id)}"
        aria-label="${voted.has(w.id) ? 'Stimme zurücknehmen' : 'Will ich auch'}: ${esc(w.titel)}"${['umgesetzt', 'pruefung'].includes(w.status) ? ' disabled' : ''}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 14l6-6 6 6"/></svg>
        <strong>${w.stimmen || 0}</strong>
      </button>
      <div class="wunsch-body">
        <div class="wunsch-tags">
          <span class="badge badge-${esc(w.status)}">${esc(STATUS_TEXT[w.status] || w.status)}</span>
          <span class="meta">${esc(KATEGORIE_TEXT[w.kategorie] || '')}</span>
          ${mine[w.id] ? '<span class="meta mein-tag">Dein Wunsch</span>' : ''}
        </div>
        <h3>${esc(w.titel)}</h3>
        ${w.name ? `<p class="meta wunsch-von">von ${esc(w.name)}</p>` : ''}
        ${w.text ? `<p>${esc(w.text).replace(/\n/g, '<br>')}</p>` : ''}
        ${w.antwort ? `<p class="antwort"><span>Antwort von der Goldroute</span>${esc(w.antwort).replace(/\n/g, '<br>')}</p>` : ''}
      </div>
    </li>`).join('');
}

function zeigeNeuheiten(list) {
  $('#wunsch-neuheiten').hidden = !list.length;
  $('#neuheiten-liste').innerHTML = list.map((n) => `<li>
      <time datetime="${esc(n.am)}">${new Date(`${n.am}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}</time>
      <strong>${esc(n.titel)}</strong>
      <p>${esc(n.text)} <a href="${esc(n.link)}">Ansehen</a></p></li>`).join('');
}

// ---------- Formular: Art des Wunsches und ähnliche Einträge ----------

const ART = {
  idee: { titel: 'Dein Wunsch', beispiel: 'z. B. Tankstellen mit Waschanlage zeigen', text: 'Wofür brauchst du das? Wie stellst du es dir vor?', senden: 'Wunsch abschicken' },
  fehler: { titel: 'Was klappt nicht?', beispiel: 'z. B. Karte bleibt nach dem Start leer', text: 'Was hast du getippt? Welches Handy, welcher Browser?', senden: 'Problem melden' },
  erzeuger: { text: 'Was gibt es dort zu kaufen?', senden: 'Erzeuger vorschlagen' },
};

function artWechseln() {
  const form = $('#wunsch-form');
  const art = form.art.value;
  form.querySelectorAll('[data-fuer]').forEach((el) => {
    el.hidden = !el.dataset.fuer.split(' ').includes(art);
    // Verborgene Pflichtfelder würden das Absenden blockieren.
    el.querySelectorAll('input, select').forEach((feld) => { feld.disabled = el.hidden; });
  });
  if (ART[art].titel) {
    $('#wunsch-titel-text').textContent = ART[art].titel;
    form.titel.placeholder = ART[art].beispiel;
  }
  form.text.placeholder = ART[art].text;
  $('#wunsch-senden').textContent = ART[art].senden;
  zeigeAehnliche();
}

const titelAus = (form) => (form.art.value === 'erzeuger' ? erzeugerTitel(form.betrieb.value, form.ort.value) : form.titel.value);

// Beim Tippen: Gibt es das schon in der App, oder hat es schon jemand vorgeschlagen? Dann lieber mitstimmen.
function zeigeAehnliche() {
  const form = $('#wunsch-form');
  const box = $('#wunsch-aehnlich');
  const erzeuger = form.art.value === 'erzeuger';
  // Beim Erzeuger zählt nur der Name, sonst passt jeder Vorschlag aus demselben Ort.
  const eingabe = erzeuger ? ohneBetriebsart(form.betrieb.value) : form.titel.value;
  const offen = wuensche.filter((w) => !['pruefung', 'umgesetzt', 'abgelehnt'].includes(w.status) && (w.kategorie === 'erzeuger') === erzeuger);
  const fertig = form.art.value === 'idee' ? aehnliche(eingabe, NEUHEITEN, (n) => `${n.titel} ${n.worte}`, 2) : [];
  const gleiche = aehnliche(eingabe, offen, (w) => (erzeuger ? w.titel : `${w.titel} ${w.text}`), 3);
  const html = [
    fertig.length ? `<p>Das gibt es schon:</p><ul>${fertig.map((n) => `<li><span>${esc(n.titel)}<small>${esc(n.text)}</small></span>
      <a class="ghost small button" href="${esc(n.link)}">Ansehen</a></li>`).join('')}</ul>` : '',
    gleiche.length ? `<p>Das hat schon jemand vorgeschlagen:</p><ul>${gleiche.map((w) => `<li><span>${esc(w.titel)}<small>${w.stimmen === 1 ? '1 Stimme' : `${Number(w.stimmen) || 0} Stimmen`}</small></span>
      <button type="button" class="ghost small" data-mitstimmen="${esc(w.id)}"${voted.has(w.id) ? ' disabled' : ''}>${voted.has(w.id) ? '✓ Du bist dabei' : 'Will ich auch'}</button></li>`).join('')}</ul>` : '',
  ].join('');
  // Nur bei echter Änderung neu schreiben, sonst liest ein Screenreader bei jedem Buchstaben alles vor.
  if (box.dataset.stand === html) return;
  box.dataset.stand = html;
  box.innerHTML = html;
  box.hidden = !html;
}

function hinweisAufNeues() {
  const neu = neuigkeiten(wuensche, mine);
  const box = $('#wunsch-neuigkeit');
  document.querySelector('.tab[data-tab="wuensche"]')?.classList.toggle('has-news', neu.length > 0);
  if (!neu.length) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = neu.map((w) => w.status === 'umgesetzt'
    ? `🎉 Dein Wunsch „${esc(w.titel)}“ ist jetzt umgesetzt. Danke fürs Mitgestalten!`
    : w.status === 'neu' ? `Dein Wunsch „${esc(w.titel)}“ ist freigeschaltet. Jetzt können alle dafür stimmen.`
    : `Neues zu deinem Wunsch „${esc(w.titel)}“: <strong>${esc(STATUS_TEXT[w.status])}</strong>.`).join('<br>');
}

// Gesehen ist ein neuer Status erst, wenn der Reiter offen war.
function alsGesehenMerken() {
  let changed = false;
  for (const w of wuensche) if (mine[w.id] && mine[w.id] !== w.status) { mine[w.id] = w.status; changed = true; }
  if (changed) write(MINE_KEY, mine);
  document.querySelector('.tab[data-tab="wuensche"]')?.classList.remove('has-news');
}

async function einreichen(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const status = $('#wunsch-status');
  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  status.className = 'meta';
  status.textContent = 'Wird gesendet …';
  try {
    const { wunsch } = await api('/api/wuensche', {
      titel: titelAus(form), text: form.text.value, kategorie: form.art.value === 'idee' ? form.kategorie.value : form.art.value,
      website: form.website.value, voter: voterId(),
      ...(form.mitname?.checked && leseName() ? { name: leseName() } : {}),
    });
    mine[wunsch.id] = wunsch.status;
    write(MINE_KEY, mine);
    voted.add(wunsch.id);
    write(VOTED_KEY, [...voted]);
    write(WARTEND_KEY, [...read(WARTEND_KEY, []), wunsch]);
    wuensche = [wunsch, ...wuensche.filter((w) => w.id !== wunsch.id)];
    form.reset();
    artWechseln();
    zaehlen();
    filter = 'neu';
    bereich = '';
    $('#wunsch-bereich').value = '';
    zeigen();
    status.textContent = 'Danke! Dein Wunsch ist angekommen. Nach einer kurzen Prüfung erscheint er für alle zum Abstimmen.';
  } catch (err) {
    status.className = 'meta error';
    status.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
}

async function abstimmen(id) {
  const w = wuensche.find((x) => x.id === id);
  if (!w) return;
  // Sofort anzeigen, dann mit dem Server abgleichen.
  const vorher = { stimmen: w.stimmen, an: voted.has(id) };
  if (vorher.an) { voted.delete(id); w.stimmen = Math.max(0, w.stimmen - 1); } else { voted.add(id); w.stimmen += 1; }
  zeigen();
  try {
    const { wunsch, gestimmt } = await api('/api/wuensche/stimme', { id, voter: voterId() });
    w.stimmen = wunsch.stimmen;
    if (gestimmt) voted.add(id); else voted.delete(id);
  } catch (err) {
    w.stimmen = vorher.stimmen;
    if (vorher.an) voted.add(id); else voted.delete(id);
    $('#wunsch-status').className = 'meta error';
    $('#wunsch-status').textContent = err.message;
  }
  write(VOTED_KEY, [...voted]);
  zeigen();
  zeigeAehnliche();
}

function zaehlen() {
  const form = $('#wunsch-form');
  $('#wunsch-zeichen').textContent = `${form.text.value.length}/400`;
}

function tabLinks(el) {
  el.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="/#"]');
    const tab = link && document.querySelector(`.tab[data-tab="${link.getAttribute('href').slice(2)}"]`);
    if (!tab) return;
    e.preventDefault();
    tab.click();
    window.scrollTo({ top: 0 });
  });
}

export function init() {
  const form = $('#wunsch-form');
  if (!form) return;
  form.addEventListener('submit', einreichen);
  form.text.addEventListener('input', zaehlen);
  form.querySelectorAll('[name="art"]').forEach((r) => r.addEventListener('change', artWechseln));
  for (const feld of [form.titel, form.betrieb]) feld.addEventListener('input', zeigeAehnliche);
  artWechseln();
  $('#wunsch-aehnlich').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mitstimmen]');
    if (btn && !btn.disabled) { btn.disabled = true; abstimmen(btn.dataset.mitstimmen); }
  });
  // Links auf einen Reiter gehen auch dann, wenn die Adresse schon darauf zeigt.
  tabLinks($('#tab-wuensche'));
  $('#wunsch-bereich').insertAdjacentHTML('beforeend', Object.entries(KATEGORIE_TEXT).map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join(''));
  $('#wunsch-bereich').addEventListener('change', (e) => { bereich = e.target.value; zeigen(); });
  const namensZeile = () => {
    const name = leseName();
    $('#wunsch-mitname').hidden = !name;
    $('#wunsch-mitname-text').textContent = name ? `Mit meinem Spitznamen „${name}“ zeigen` : '';
    if (!name) form.mitname.checked = false;
  };
  window.addEventListener('spitzname', namensZeile);
  namensZeile();
  $('#wunsch-liste').addEventListener('click', (e) => {
    const btn = e.target.closest('.vote');
    if (btn && !btn.disabled) abstimmen(btn.dataset.id);
  });
  document.querySelectorAll('.wunsch-filter button').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.filter; zeigen(); }));
  let geladen = false;
  const tab = $('#tab-wuensche');
  const beiOeffnen = () => {
    if (tab.hidden) return;
    if (!geladen) { geladen = true; laden().then(alsGesehenMerken); } else alsGesehenMerken();
  };
  new MutationObserver(beiOeffnen).observe(tab, { attributes: true, attributeFilter: ['hidden'] });
  beiOeffnen();
  // Wer eigene Wünsche hat, sieht einen Punkt am Reiter, sobald es Neuigkeiten gibt.
  if (Object.keys(mine).length && !geladen) {
    api('/api/wuensche').then((d) => { wuensche = mitWartenden(d.wuensche); hinweisAufNeues(); }).catch(() => {});
  }
}

if (typeof document !== 'undefined') init();
