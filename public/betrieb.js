// Reiter „Betrieb“: nur für den Betreiber. Erkannt wird er am Admin-Schlüssel (Cloudflare-Secret
// WUENSCHE_ADMIN_KEY), den er einmal über …/#admin eingibt und den nur sein Gerät speichert.
// Der Server prüft den Schlüssel bei jeder Anfrage; ohne ihn bleibt der Reiter unsichtbar.
import { artName } from './hof-arten.js';
import { marktZeile } from './hof-maerkte.js';
import { STATUS_TEXT } from './wuensche.js';
import { KATEGORIE_TEXT } from './wuensche-core.js';
import { PRODUKTE } from './hof-produkte.js';
import { specialZeile } from './hof-specials.js';
import { ausnahmeZeile } from './ausnahmen.js';
import { zahlungText, zahlungVomHof } from './zahlung.js';
import { festZeile } from './hof-feste.js';
import { oeffnungDeutsch } from './hof-core.js';
import { hofPfad } from './hof-seite-core.js';
import { GRUENDE } from './hof-melden-core.js';
import { pushKarte } from './betrieb-push.js';
import { installedVersion, serverVersion } from './version.js';
import { versionText } from './update-core.js';

const DRUCK_WAS = { aufsteller: 'Tischaufsteller', aufkleber: 'Aufkleber', schild: 'Wetterfestes Schild (A4)', paket: 'Starterpaket' };

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'tankplaner-admin-key';

let liste = [];
let ansicht = 'pruefung';
let repo = null;
let betrieb = null;
let hoefe = [];
let version = null;
let suche = '';
let nurUnbestaetigt = false;
let push = null;
const details = new Map(); // id → alle Daten eines Hofs, geladen beim Tippen auf „Details“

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
const hatFund = (h) => Boolean(h.webFund) && !h.bestaetigt;
const unbestaetigt = (h) => h.status === 'aktiv' && !h.bestaetigt;
const hatDruck = (h) => Boolean(h.druckanfrage?.offen);
// Alles, wobei der Betreiber gefragt ist.
const zuTun = () => ({
  gemeldet: hoefe.filter((h) => h.meldung).length,
  pruefen: hoefe.filter((h) => hofOffen(h) && !h.meldung).length,
  webseite: hoefe.filter((h) => hatFund(h) && !hofOffen(h) && !h.meldung).length,
  druck: hoefe.filter(hatDruck).length,
  wuensche: liste.filter((w) => w.status === 'pruefung').length,
});

function zahlAmReiter() {
  const n = Object.values(zuTun()).reduce((a, b) => a + b, 0);
  const span = tabBtn().querySelector('span');
  span.innerHTML = `Betrieb${n ? `<b class="tab-zahl" aria-label="${n} offen">${n}</b>` : ''}`;
}

async function laden({ still = false } = {}) {
  if (!still) setStatus('Lade …');
  try {
    const [data, hofDaten, technik] = await Promise.all([api(), api(null, '/api/hoefe/admin'), api(null, '/api/betrieb').catch(() => null)]);
    hoefe = hofDaten.hoefe;
    details.clear();
    liste = data.wuensche;
    repo = data.repo;
    betrieb = technik;
    tabBtn().hidden = false;
    $('#admin-login').hidden = true;
    $('#admin').hidden = false;
    $('#github-info').textContent = data.github
      ? `Freigeschaltete Wünsche landen automatisch als GitHub-Issue in ${data.repo}.`
      : 'GitHub-Issues sind aus (Secrets GITHUB_TOKEN und GITHUB_REPO fehlen). Freischalten funktioniert trotzdem.';
    if (!still) setStatus('');
    zeigen();
    push?.auffrischen();
    if (version === null) { version = await installedVersion() ?? await serverVersion(); zeigeTechnik(); }
  } catch (err) {
    if (!still) setStatus(err.message, true);
  }
}

function zeigen() {
  zahlAmReiter();
  const offen = zuTun();
  const zuPruefen = offen.wuensche;
  const kachel = (zahl, text, warn = false) => `<div${warn ? ' class="warn"' : ''}><strong>${zahl}</strong><span>${text}</span></div>`;
  const teile = [
    offen.gemeldet && `${offen.gemeldet} ${offen.gemeldet === 1 ? 'gemeldeter Hof' : 'gemeldete Höfe'}`,
    offen.pruefen && `${offen.pruefen} ${offen.pruefen === 1 ? 'Hof' : 'Höfe'} zum Anschauen`,
    offen.webseite && `${offen.webseite} ${offen.webseite === 1 ? 'Webseite' : 'Webseiten'} zum Vergleichen`,
    offen.druck && `${offen.druck} ${offen.druck === 1 ? 'Druck-Anfrage' : 'Druck-Anfragen'}`,
    offen.wuensche && `${offen.wuensche} ${offen.wuensche === 1 ? 'Wunsch' : 'Wünsche'} zum Freischalten`,
  ].filter(Boolean);
  $('#admin-heute').textContent = teile.length ? `Offen: ${teile.join(', ')}.` : '✓ Für dich ist gerade nichts zu tun.';
  $('#admin-heute').classList.toggle('warn', teile.length > 0);
  const woche = new Date(Date.now() - 7 * 86400e3).toISOString();
  $('#admin-zahlen').innerHTML = [
    kachel(hoefe.filter((h) => h.status === 'aktiv').length, 'Höfe sichtbar'),
    kachel(hoefe.filter(unbestaetigt).length, 'noch nicht bestätigt'),
    kachel(hoefe.filter((h) => h.createdAt >= woche).length, 'neue Höfe in 7 Tagen'),
    kachel(hoefe.reduce((n, h) => n + (h.scans?.monat || 0), 0), 'QR-Scans diesen Monat'),
    kachel(liste.length, 'Wünsche insgesamt'),
    betrieb ? kachel(betrieb.alarme, 'aktive Preis-Alarme') : '',
    betrieb ? kachel(`${betrieb.suchen.heute}<small> / ${betrieb.suchen.limit}</small>`, 'Preis-Suchen heute', betrieb.suchen.heute >= betrieb.suchen.limit * 0.9) : '',
  ].join('');
  zeigeTechnik();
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
        ${w.kategorie === 'erzeuger' ? `<p><a href="https://duckduckgo.com/?q=${encodeURIComponent(w.titel)}" target="_blank" rel="noopener noreferrer">Betrieb im Internet suchen</a></p>` : ''}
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

const vorWieLange = (iso) => {
  if (!iso) return 'noch nie';
  const min = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
  if (min < 2) return 'gerade eben';
  if (min < 90) return `vor ${min} Minuten`;
  return min < 48 * 60 ? `vor ${Math.round(min / 60)} Stunden` : `vor ${Math.round(min / 1440)} Tagen`;
};

function zeigeTechnik() {
  const el = $('#admin-technik');
  if (!betrieb) { el.innerHTML = '<dt>Technik</dt><dd>Die Werte konnten gerade nicht geladen werden.</dd>'; return; }
  const { suchen, ampel, zeitplan, schluessel } = betrieb;
  // Der Zeitplan läuft alle 15 Minuten rund um die Uhr. Nach einer Stunde ohne Lauf stimmt etwas nicht.
  const steht = !zeitplan.ampel || Date.now() - new Date(zeitplan.ampel) > 3600e3;
  const zeilen = [
    ['App-Version', version ? versionText(version) : '…'],
    ['Preis-Suchen heute', `${suchen.heute} von ${suchen.limit}${suchen.heute >= suchen.limit ? ', danach zeigt die App bis Mitternacht geteilte Preise' : ''}`, suchen.heute >= suchen.limit],
    ['Preis-Ampel', `${ampel.regionen} von ${ampel.alle} Regionen mit Werten, ${ampel.messungen.toLocaleString('de-DE')} Messungen, zuletzt ${vorWieLange(ampel.zuletzt)}`],
    ['Automatischer Zeitplan', steht ? `steht, letzter Lauf ${vorWieLange(zeitplan.ampel)}` : `läuft, zuletzt ${vorWieLange(zeitplan.ampel)}`, steht],
    ['Preis-Alarm', `${betrieb.alarme} aktiv, zuletzt geprüft ${vorWieLange(zeitplan.alarm)}`],
    ['Tankerkönig-Schlüssel', schluessel.tankerkoenig ? 'eingetragen' : 'fehlt', !schluessel.tankerkoenig],
    ['Routen-Schlüssel (ORS)', schluessel.ors ? 'eingetragen' : 'fehlt', !schluessel.ors],
  ];
  el.innerHTML = zeilen.map(([k, v, warn]) => `<dt>${k}</dt><dd${warn ? ' class="error"' : ''}>${esc(v)}</dd>`).join('');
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

const HOF_STATUS = { pruefung: 'Bitte anschauen', aktiv: 'Sichtbar', abgelehnt: 'Ausgeblendet' };
const produktName = (id) => PRODUKTE.find((p) => p.id === id)?.label || id;
const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

function hofDaten(d, titel = '') {
  const adresse = [d.strasse, [d.plz, d.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const zeilen = [
    ['Art', artName(d)],
    ['Adresse', adresse],
    ['Produkte', (d.produkte || []).map(produktName).join(', ')],
    ['Außerdem', d.mehr],
    ['Geöffnet', [oeffnungDeutsch(d.oeffnungsplan || ''), d.oeffnungszeiten].filter(Boolean).join(' · ')],
    ['Sonderzeiten', (d.ausnahmen || []).map(ausnahmeZeile).join(' · ')],
    ['Bezahlen', zahlungText({ zahlung: zahlungVomHof(d) })],
    ['Wochenmärkte', (d.maerkte || []).map(marktZeile).join(' · ')],
    ['Webseite', d.website],
    ['Facebook', d.facebook],
    ['Instagram', d.instagram],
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
      ${h.status === 'pruefung' ? '<p class="admin-pause">⏸ Der Hof ist wegen mehrerer Meldungen gerade ausgeblendet. „Alles in Ordnung“ zeigt ihn wieder.</p>' : ''}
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
  return hoefe.some((x) => x.id !== h.id && k(x) === k(h)) || /anscheinend schon jemand/.test(h.grund || '')
    ? '<p class="admin-pause">⚠ Diesen Hof gibt es hier vielleicht schon. Im Zweifel beim Hof nachfragen, bevor du ihn freischaltest.</p>' : '';
}

function zeigeHoefe() {
  const el = $('#admin-hoefe');
  if (!el) return;
  if (!hoefe.length) {
    el.innerHTML = '<p class="meta">Noch kein Hof eingetragen.</p>';
    return;
  }
  const gemeldet = hoefe.filter((h) => h.meldung);
  const offen = hoefe.filter((h) => hofOffen(h) && !h.meldung);
  const fund = hoefe.filter((h) => hatFund(h) && !hofOffen(h) && !h.meldung);
  const druck = hoefe.filter(hatDruck);
  el.innerHTML = `
    ${gemeldetHtml(gemeldet)}
    ${offen.length ? `<h4>👀 Bitte kurz anschauen</h4><ol class="wunsch-liste">${offen.map(offenHtml).join('')}</ol>` : ''}
    ${fund.length ? `<h4>🌐 Webseite vergleichen</h4><ol class="wunsch-liste">${fund.map(fundHtml).join('')}</ol>` : ''}
    ${druck.length ? `<h4>🖨 Druck-Anfragen</h4><ul class="admin-hoefe-rest">${druck.map((h) => `<li data-hof="${esc(h.id)}">
      <strong>${esc(h.daten?.name || h.name)}</strong> <span class="meta">${esc(h.daten?.ort || h.ort || '')}</span><br>
      ${esc(String(h.druckanfrage.anzahl))} × ${esc(DRUCK_WAS[h.druckanfrage.was] || h.druckanfrage.was)}${h.druckanfrage.hinweis ? ` · „${esc(h.druckanfrage.hinweis)}“` : ''}
      <span class="meta">${new Date(h.druckanfrage.am).toLocaleDateString('de-DE')}</span>
      ${h.email ? `<a class="small" href="mailto:${esc(h.email)}?subject=${encodeURIComponent('Ihre Druck-Anfrage bei der Goldroute')}">Antworten</a>` : ''}
      <button type="button" class="ghost small" data-hof-aktion="druck-erledigt">Erledigt</button></li>`).join('')}</ul>` : ''}
    <h4>Alle Höfe (${hoefe.length})</h4>
    ${hoefe.length > 8 ? `<input type="search" id="admin-hof-suche" value="${esc(suche)}" placeholder="Name oder Ort suchen" aria-label="Höfe durchsuchen">` : ''}
    <label class="check"><input type="checkbox" id="admin-hof-unbestaetigt"${nurUnbestaetigt ? ' checked' : ''}> Nur Höfe, die noch nicht bestätigt sind (${hoefe.filter(unbestaetigt).length})</label>
    <p class="meta" id="admin-hof-anruf"${nurUnbestaetigt ? '' : ' hidden'}>📞 Such die Telefonnummer selbst im Internet, nicht aus dem Eintrag: Die könnte von einem Betrüger stammen.
      Frag kurz: „Haben Sie sich bei der Goldroute eingetragen?“ Passt es, tipp auf <strong>✓ Bestätigen</strong>. Sonst auf <strong>Ausblenden</strong>.</p>
    <ul class="admin-hoefe-alle" id="admin-hoefe-alle"></ul>`;
  $('#admin-hof-unbestaetigt').addEventListener('change', (e) => { nurUnbestaetigt = e.target.checked; $('#admin-hof-anruf').hidden = !nurUnbestaetigt; zeigeAlle(); });
  $('#admin-hof-suche')?.addEventListener('input', (e) => { suche = e.target.value; zeigeAlle(); });
  zeigeAlle();
}

// Der Link steht auf einer Webseite, die der Hof selbst genannt hat. Ob sie zum Hof gehört, sieht nur ein Mensch.
function fundHtml(h) {
  return `<li class="wunsch admin-hof" data-hof="${esc(h.id)}"><div class="wunsch-body">
      <p>Der Goldroute-Link steht auf <a href="${esc(h.webFund.url)}" target="_blank" rel="noopener noreferrer">${esc(h.webFund.url)}</a>.
        <strong>Gehört diese Webseite wirklich zu diesem Hof?</strong> Vergleich Name und Adresse, am besten im Impressum. Im Zweifel ruf an.</p>
      ${h.daten ? hofDaten(h.daten) : `<h3>${esc(h.name)}</h3>`}
      <div class="row">
        <button type="button" class="primary compact" data-hof-aktion="bestaetigen">✓ Passt, bestätigen</button>
        <button type="button" class="ghost" data-hof-aktion="bestaetigung-weg">Passt nicht</button>
        <button type="button" class="ghost" data-hof-aktion="sperren">Hof ausblenden</button>
      </div></div></li>`;
}

const nummerSuche = (h) => `https://duckduckgo.com/?q=${encodeURIComponent(`${h.name} ${h.ort || ''} Telefon`)}`;

// Sonderfall, bei dem der Betreiber entscheidet: neuer Hof mit schon vorhandenem Namen oder ein überarbeiteter, ausgeblendeter Hof.
function offenHtml(h) {
  return `<li class="wunsch admin-hof" data-hof="${esc(h.id)}">
      <div class="wunsch-body">
        <div class="wunsch-tags"><span class="badge badge-${esc(h.status)}">${h.entwurf ? 'Änderung' : esc(HOF_STATUS[h.status] || h.status)}</span>
          <span class="meta">${zeitpunkt(h.updatedAt)}</span>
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
      </div></li>`;
}

const zeitpunkt = (iso) => new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
const anzahl = (x) => (Array.isArray(x) ? x.length : x || 0);

// Die komplette Liste: Status, letzte Änderung, Zahlen und die wichtigsten Knöpfe je Hof.
function zeigeAlle() {
  const el = $('#admin-hoefe-alle');
  const s = suche.trim().toLowerCase();
  const treffer = hoefe.filter((h) => (!nurUnbestaetigt || unbestaetigt(h)) && (!s || `${h.name} ${h.ort}`.toLowerCase().includes(s)));
  const woche = new Date(Date.now() - 7 * 86400e3).toISOString();
  el.innerHTML = treffer.map((h) => {
    const voll = details.get(h.id);
    const zahlen = [
      `${anzahl(h.daten?.sortiment ?? h.preise)} Preise`,
      anzahl(h.specials) ? `🎁 ${anzahl(h.specials)}` : '',
      anzahl(h.feste) ? `🎪 ${anzahl(h.feste)}` : '',
      `QR-Scans: ${h.scans?.gesamt || 0} (${h.scans?.monat || 0} diesen Monat)`,
    ].filter(Boolean).join(' · ');
    return `<li data-hof="${esc(h.id)}">
      <div class="admin-hof-kopf"><strong>${esc(h.name)}</strong> <span class="meta">${esc(h.ort || '')}</span>
        <span class="badge badge-${h.status === 'aktiv' ? 'umgesetzt' : esc(h.status)}">${esc(HOF_STATUS[h.status] || h.status)}</span>
        ${h.bestaetigt ? '<span class="badge gold">✓ Bestätigt</span>' : '<span class="badge unbestaetigt">Noch nicht bestätigt</span>'}
        ${h.createdAt >= woche ? '<span class="badge badge-neu">Neu</span>' : ''}</div>
      <p class="meta small">Geändert ${zeitpunkt(h.updatedAt)} · ${zahlen}</p>
      <div class="admin-hof-knoepfe">
        ${unbestaetigt(h) ? `<button type="button" class="primary small" data-hof-aktion="bestaetigen">✓ Bestätigen</button>
        <a class="ghost small button" href="${esc(nummerSuche(h))}" target="_blank" rel="noopener noreferrer">Nummer suchen</a>` : ''}
        ${h.status === 'aktiv' ? `<a class="ghost small button" href="${esc(hofPfad(h))}" target="_blank" rel="noopener">Seite öffnen</a>` : ''}
        <button type="button" class="ghost small" data-hof-details aria-expanded="${Boolean(voll)}">${voll ? 'Zuklappen' : 'Details'}</button>
        ${h.status === 'aktiv' ? '<button type="button" class="ghost small" data-hof-aktion="sperren">Ausblenden</button>' : '<button type="button" class="ghost small" data-hof-aktion="freischalten">Zeigen</button>'}
        <button type="button" class="ghost small danger-text" data-hof-aktion="loeschen">Löschen</button>
      </div>
      ${voll ? `<div class="admin-hof">${voll.email ? `<p class="small">Kontakt: <a href="mailto:${esc(voll.email)}">${esc(voll.email)}</a></p>` : ''}${hofDaten(voll.daten)}${specialsHtml(voll)}${festeHtml(voll)}${sofortHtml(voll)}${bestaetigtHtml(voll)}</div>` : ''}
    </li>`;
  }).join('') || '<li class="meta">Kein Hof gefunden.</li>';
}

async function detailsUmschalten(id) {
  if (details.delete(id)) { zeigeAlle(); return; }
  try {
    details.set(id, (await api(null, `/api/hoefe/admin?id=${encodeURIComponent(id)}`)).hof);
    zeigeAlle();
  } catch (err) {
    setStatus(err.message, true);
  }
}

const bestaetigtHtml = (h) => (h.bestaetigt
  ? `<p class="small">✓ Bestätigt am ${new Date(h.bestaetigt.am).toLocaleDateString('de-DE')} ${h.bestaetigt.art === 'webseite' ? 'über die Webseite' : 'durch dich'}.
      <button type="button" class="ghost small" data-hof-aktion="bestaetigung-weg">Bestätigung zurücknehmen</button></p>` : '');

const HOF_MELDUNG = {
  bestaetigen: 'Bestätigt. Der Hof hat jetzt das Häkchen.',
  'bestaetigung-weg': 'Der Hof gilt als noch nicht bestätigt. Er bleibt sichtbar.',
  'druck-erledigt': 'Druck-Anfrage als erledigt markiert.',
  freischalten: 'Freigeschaltet. Der Hof ist jetzt in der App sichtbar.',
  ablehnen: 'Abgelehnt. Der Hof sieht deinen Hinweis auf seiner Bearbeitungsseite.',
  sperren: 'Ausgeblendet. Der Hof kommt erst wieder, wenn du ihn zeigst.',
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
const MELDUNG_WEG = ['freischalten', 'sofort-pause', 'sofort-zeigen', 'meldung-erledigt', 'sperren'];

async function hofAktion(id, aktion, grund, specialId, festId) {
  if (aktion === 'loeschen' && !confirm('Diesen Hof endgültig löschen?')) return;
  try {
    setStatus('Speichere …');
    const data = await api({ id, aktion, grund, specialId, festId }, '/api/hoefe/admin');
    if (data.geloescht) hoefe = hoefe.filter((h) => h.id !== id);
    else hoefe = hoefe.map((h) => (h.id === id ? { ...data.hof, name: data.hof.daten.name, ort: data.hof.daten.ort, scans: h.scans, ...(h.meldung && !MELDUNG_WEG.includes(aktion) ? { meldung: h.meldung } : {}) } : h));
    if (data.geloescht) details.delete(id);
    else if (details.has(id)) details.set(id, data.hof);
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
  push = pushKarte($('#admin-push'), api);
  $('#admin-hoefe')?.addEventListener('click', (e) => {
    const auf = e.target.closest('[data-hof-details]');
    if (auf) { detailsUmschalten(auf.closest('[data-hof]').dataset.hof); return; }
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
