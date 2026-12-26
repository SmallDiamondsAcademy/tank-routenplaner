// Reiter „Regional“: Liste zum Auswählen mit regionalen und saisonalen Spezialitäten. Oben, was Höfe selbst
// eingetragen haben, darunter, was für die Gegenden typisch ist. Antippen zeigt passende Höfe in der Gegend.
// Gespeichert werden nur Gegend und Filter auf diesem Gerät. Der eigene Standort bleibt im Browser: Er sortiert
// nur die Liste und wird weder gespeichert noch verschickt.
// Weitere Abschnitte (z. B. Hoffeste) kommen in ABSCHNITTE dazu.
import { artIcon, artName } from './hof-arten.js';
import { REGIONEN, TEILE } from './regionen.js';
import { GRUPPEN, NAH_KM, regionalListe, hofAngebote, filterRegional, filterAngebote, hoefeZu } from './spezial-core.js';
import { zeitenText, statusZeile, bestaetigtSchild } from './hof-core.js';
import { preisText, zeitraumText } from './hof-specials.js';
import { produkt } from './hof-produkte.js';
import { zeitenFrageHtml } from './hof-zeiten.js';
import { merkKnopf } from './liebling.js';
import { kontaktHtml } from './hof-kontakt.js';
import { hofPfad } from './hof-seite-core.js';
import { meldenKnopf } from './hof-melden.js';
import { holeStandort, standortFehlerText } from './geo-hilfe.js';
import { hilfeKnopf } from './hilfe-inhalt.js';

const KEY = 'tankplaner-spezial';
const STANDORT = 'standort';
const SCHRITT = 12; // so viele Zeilen je Abschnitt, dann „Mehr zeigen“
const UMKREIS_MAX = 30; // größter Umkreis der Hofsuche
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const s = { wo: '', gps: null, gruppe: '', saison: false, hoefe: null, fehler: false, offen: null, mehr: {} };
const umkreis = new Map(); // Gegend → Promise mit den Höfen dort
const ziele = new Map(); // Hof-ID → Hof, für „Als Ziel nehmen“
let geladen = false;

const ABSCHNITTE = [
  { id: 'hoefe', titel: 'Direkt vom Hof', icon: '🧑‍🌾', html: hofAbschnitt },
  { id: 'regional', titel: 'Typisch für die Gegend', icon: '🗺️', html: regionalAbschnitt },
];

export function setupSpezial() {
  const el = $('#spezial');
  if (!el) return;
  Object.assign(s, laden());
  el.innerHTML = `
    <div class="card spezial-kopf">
      <h2><span class="h-icon" aria-hidden="true">🧀</span> Regionale Spezialitäten ${hilfeKnopf('regional')}</h2>
      <p class="meta">Schinken, Käse, Wild, Spargel: Such dir aus, worauf du Lust hast. Die App zeigt, wo es das gerade gibt, und die Höfe dazu.</p>
      <label>Wo?
        <select id="spezial-wo"><option value="">Überall</option><option value="${STANDORT}">📍 In meiner Nähe</option>${TEILE.map((teil) => `<optgroup label="${esc(teil)}">${REGIONEN.filter((r) => r.teil === teil)
          .sort((a, b) => a.name.localeCompare(b.name, 'de')).map((r) => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</optgroup>`).join('')}</select>
      </label>
      <div class="spezial-filter" role="group" aria-label="Was suchst du?"></div>
      <p id="spezial-status" class="meta" role="status" aria-live="polite"></p>
    </div>
    <div id="spezial-liste"></div>`;
  $('#spezial-wo').value = s.wo;
  $('#spezial-wo').addEventListener('change', (e) => ortWaehlen(e.target.value));
  el.addEventListener('click', klick);
  render();
  // Erst laden, wenn der Reiter wirklich geöffnet wird.
  window.addEventListener('tankplaner:tab', (e) => { if (e.detail === 'regional') oeffnen(); });
  if (!$('#tab-regional').hidden) oeffnen();
}

async function oeffnen() {
  if (geladen) return;
  geladen = true;
  try {
    const res = await fetch('/api/spezialitaeten');
    if (!res.ok) throw new Error();
    s.hoefe = (await res.json()).hoefe || [];
    s.fehler = false;
  } catch {
    s.fehler = true;
    geladen = false; // beim nächsten Öffnen noch einmal versuchen
  }
  render();
}

function ortWaehlen(wo) {
  s.wo = wo;
  s.gps = null;
  s.offen = null;
  s.mehr = {};
  sichern();
  if (wo !== STANDORT) {
    status('');
    render();
    return;
  }
  status('Bestimme deinen Standort …');
  holeStandort().then((pos) => {
    if (s.wo !== STANDORT) return; // inzwischen etwas anderes gewählt
    s.gps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    status(`Bis ${NAH_KM} km um dich herum, das Nächste zuerst.`);
    render();
  }, (err) => {
    if (s.wo !== STANDORT) return;
    s.wo = '';
    $('#spezial-wo').value = '';
    status(standortFehlerText(err), true);
    render();
  });
}

const ort = () => (s.wo === STANDORT ? s.gps : s.wo ? { region: s.wo } : null);

function daten() {
  const o = ort();
  return { regional: regionalListe(REGIONEN, { ort: o }), hoefe: hofAngebote(s.hoefe, REGIONEN, { ort: o }) };
}

function render() {
  const d = daten();
  // Nur Gruppen anbieten, in denen es hier gerade etwas gibt. Die gewählte bleibt sichtbar.
  const da = new Set([...d.regional.map((x) => x.gruppe), ...d.hoefe.flatMap((x) => x.angebote.map((a) => a.gruppe))]);
  const knopf = (attr, an, text) => `<button type="button" class="chip" ${attr} aria-pressed="${an}">${text}</button>`;
  $('#spezial .spezial-filter').innerHTML = knopf('data-saison', s.saison, '📅 Jetzt Saison') + knopf('data-gruppe=""', !s.gruppe, 'Alles')
    + GRUPPEN.filter((g) => da.has(g.id) || g.id === s.gruppe).map((g) => knopf(`data-gruppe="${g.id}"`, s.gruppe === g.id, `${g.icon} ${esc(g.label)}`)).join('');
  // Hat hier noch kein Hof etwas eingetragen, steht das Typische der Gegend oben.
  const leer = !filterAngebote(d.hoefe, s).length;
  const reihe = leer ? [...ABSCHNITTE].sort((a, b) => Number(a.id === 'hoefe') - Number(b.id === 'hoefe')) : ABSCHNITTE;
  $('#spezial-liste').innerHTML = reihe.map((a) => `<section class="card spezial-abschnitt" aria-labelledby="spezial-${a.id}">
      <h2 id="spezial-${a.id}"><span class="h-icon" aria-hidden="true">${a.icon}</span> ${esc(a.titel)}</h2>${a.html(d)}</section>`).join('');
  if (s.offen) hoefeZeigen(s.offen);
}

const mehrKnopf = (id, gesamt, gezeigt) => (gesamt > gezeigt
  ? `<button type="button" class="ghost compact" data-mehr="${id}">Mehr zeigen (${gesamt - gezeigt})</button>` : '');
const grenze = (id) => s.mehr[id] || SCHRITT;

function hofAbschnitt({ hoefe }) {
  if (s.fehler) return '<p class="meta">Die Angebote der Höfe sind gerade nicht abrufbar. Öffne den Reiter gleich noch einmal.</p>';
  if (!s.hoefe) return '<p class="meta">Lade Angebote der Höfe …</p>';
  const liste = filterAngebote(hoefe, s);
  if (!liste.length) {
    return `<p class="meta">Dazu hat hier noch kein Hof etwas eingetragen.</p>
      <p class="hof-werben"><a href="/hof-eintragen.html">Du stellst Spezialitäten her? Erzeuger kostenlos eintragen →</a></p>`;
  }
  const n = grenze('hoefe');
  return `<ul class="spezial-hoefe">${liste.slice(0, n).map(({ hof, km, angebote }) => `<li class="hof">
      ${hofKopf(hof, km)}
      <ul class="spezial-angebote">${angebote.slice(0, 8).map(angebotHtml).join('')}</ul>
      ${angebote.length > 8 ? `<p class="meta">und ${angebote.length - 8} weitere auf der Erzeuger-Seite</p>` : ''}
      ${hofFuss(hof)}</li>`).join('')}</ul>${mehrKnopf('hoefe', liste.length, n)}
    <p class="meta small">Angaben und Preise von den Höfen selbst, ohne Gewähr.</p>`;
}

function angebotHtml(a) {
  const special = a.art === 'special';
  const preis = preisText(special ? a.special : a);
  const zusatz = special ? [zeitraumText(a.special), a.special.text].filter(Boolean).join(' · ') : a.hinweis;
  const icon = special ? '🎁' : GRUPPEN.find((g) => g.id === a.gruppe)?.icon || '🧺';
  return `<li${special ? ' class="spezial-special"' : ''}><span aria-hidden="true">${icon}</span>
    <span><strong>${esc(a.titel)}</strong>${zusatz ? `<span class="meta">${esc(zusatz)}</span>` : ''}</span>
    ${preis ? `<span class="spezial-preis">${esc(preis)}</span>` : ''}</li>`;
}

function regionalAbschnitt({ regional }) {
  if (s.wo === STANDORT && !s.gps) return '<p class="meta">Warte auf deinen Standort …</p>';
  const liste = filterRegional(regional, s);
  if (!liste.length) return '<p class="meta">Dafür ist hier gerade nichts Typisches hinterlegt. Wähl eine andere Gegend oder „Alles“.</p>';
  const n = grenze('regional');
  return `<p class="meta">Antippen, dann siehst du Höfe in der Gegend.</p>
    <ul class="spezial-regional">${liste.slice(0, n).map((x) => {
      const offen = s.offen === x.id;
      return `<li><button type="button" class="spezial-zeile" data-spezial="${esc(x.id)}" aria-expanded="${offen}">
        <span class="spezial-icon" aria-hidden="true">${x.icon}</span>
        <span class="spezial-text"><strong>${esc(x.text)}</strong><span class="meta">${esc(x.region.name)}${x.km == null ? '' : x.km === 0 ? ' · du bist in der Gegend' : ` · ca. ${x.km} km`}</span></span>
        ${x.saison ? '<span class="badge gold">Saison</span>' : ''}</button>
        ${offen ? '<div class="spezial-treffer" aria-live="polite"><p class="meta">Suche Höfe in der Gegend …</p></div>' : ''}</li>`;
    }).join('')}</ul>${mehrKnopf('regional', liste.length, n)}`;
}

function hofKopf(h, km) {
  return `<div class="hof-head"><strong>${esc(h.name)}</strong>
      ${h.art !== 'hofladen' ? `<span class="badge">${artIcon(h)} ${artName(h)}</span>` : ''}${h.bio ? '<span class="badge good">Bio</span>' : ''}${bestaetigtSchild(h)}</div>
    <div class="meta">${esc([h.adresse, h.ort].filter(Boolean).join(', '))}${km != null ? `${h.adresse || h.ort ? ' · ' : ''}ca. ${km} km` : ''}</div>`;
}

function hofFuss(h) {
  ziele.set(h.id, h);
  return `${zeitenText(h) ? `<p class="meta">Geöffnet: ${esc(zeitenText(h))}${statusZeile(h)}</p>` : ''}
    ${zeitenFrageHtml(h)}
    ${kontaktHtml(h)}
    <div class="hof-links"><button type="button" class="primary compact" data-ziel="${esc(h.id)}">Als Ziel nehmen</button>${merkKnopf(h)}
      ${h.eingetragen ? `<a href="${esc(hofPfad(h))}" target="_blank" rel="noopener">Erzeuger-Seite</a>` : ''}${meldenKnopf(h)}</div>`;
}

// Höfe der Gegend, einmal je Gegend geladen. Es geht nur der Mittelpunkt der Gegend an den Server.
function hoefeDerGegend(r) {
  if (!umkreis.has(r.id)) {
    const p = fetch(`/api/hof-umkreis?lat=${r.lat}&lon=${r.lng}&km=${Math.min(UMKREIS_MAX, r.km)}`).then(async (res) => {
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Die Hofsuche ist gerade nicht erreichbar.');
      return body.hoflaeden || [];
    });
    p.catch(() => umkreis.delete(r.id));
    umkreis.set(r.id, p);
  }
  return umkreis.get(r.id);
}

async function hoefeZeigen(id) {
  const [regionId, text] = [id.slice(0, id.indexOf('|')), id.slice(id.indexOf('|') + 1)];
  const r = REGIONEN.find((x) => x.id === regionId);
  if (!r) return;
  let html;
  try {
    const alle = await hoefeDerGegend(r);
    const treffer = hoefeZu(text, alle);
    const wo = `im Umkreis von ${Math.min(UMKREIS_MAX, r.km)} km um die Mitte der Gegend`;
    html = treffer.length
      ? `<ul class="spezial-hoefe">${treffer.slice(0, 6).map(({ hof, genannt, fuehrt }) => `<li class="hof">${hofKopf(hof, null)}
          <p class="spezial-grund">${genannt ? '✓ Steht im Eintrag des Hofs' : `Führt ${fuehrt.map((p) => esc(produkt(p)?.label || p)).join(', ')}, frag am besten vorher nach`}</p>
          ${hofFuss(hof)}</li>`).join('')}</ul>
        <p class="meta small">${treffer.length > 6 ? `6 von ${treffer.length} passenden Höfen ` : 'Höfe '}${wo}. Quelle: OpenStreetMap und Einträge der Höfe.</p>`
      : `<p class="meta">${alle.length
        ? `${alle.length === 1 ? 'Der Hof' : `Von ${alle.length} Höfen`} ${wo} nennt ${alle.length === 1 ? 'das' : 'das keiner'} ${alle.length === 1 ? 'nicht ' : ''}ausdrücklich. Viele tragen ihr Angebot nicht vollständig ein.`
        : `Es ist kein Hof ${wo} eingetragen.`}</p>`;
  } catch (err) {
    html = `<p class="meta">${esc(err.message)} Tippe gleich noch einmal darauf.</p>`;
  }
  // Inzwischen neu gezeichnet oder etwas anderes geöffnet? Nur in die passende Zeile schreiben.
  const box = [...document.querySelectorAll('#spezial [data-spezial]')].find((b) => b.dataset.spezial === id)?.parentElement.querySelector('.spezial-treffer');
  if (box) box.innerHTML = html;
}

function klick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  let fokus;
  if (d.ziel != null) {
    const h = ziele.get(d.ziel);
    if (h) window.dispatchEvent(new CustomEvent('tankplaner:ziel', { detail: { label: [h.name, h.ort].filter(Boolean).join(', '), coord: [h.lng, h.lat] } }));
    return;
  }
  if (d.saison != null) { s.saison = !s.saison; s.mehr = {}; fokus = '[data-saison]'; }
  else if (d.gruppe != null) { s.gruppe = d.gruppe; s.mehr = {}; fokus = `[data-gruppe="${d.gruppe}"]`; }
  else if (d.mehr != null) s.mehr[d.mehr] = grenze(d.mehr) + SCHRITT * 2;
  else if (d.spezial != null) { s.offen = s.offen === d.spezial ? null : d.spezial; fokus = `[data-spezial="${CSS.escape(d.spezial)}"]`; }
  else return;
  sichern();
  render();
  if (fokus) $(`#spezial ${fokus}`)?.focus({ preventScroll: true });
}

function status(text, bad = false) {
  const el = $('#spezial-status');
  el.textContent = text;
  el.classList.toggle('bad', bad);
}

function laden() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    return {
      wo: REGIONEN.some((r) => r.id === v.wo) ? v.wo : '',
      gruppe: GRUPPEN.some((g) => g.id === v.gruppe) ? v.gruppe : '',
      saison: v.saison === true,
    };
  } catch {
    return {};
  }
}

function sichern() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ wo: s.wo === STANDORT ? '' : s.wo, gruppe: s.gruppe, saison: s.saison }));
  } catch { /* privater Modus */ }
}
