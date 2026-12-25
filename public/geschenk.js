// „Zeit verschenken“ in der App: Fenster zum Schreiben und Verschicken der Geschenkkarte, der Hinweis in der
// Weihnachtszeit und das Planen eines geschenkten Ausflugs ab dem eigenen Start.
import { ANLAESSE, GRUESSE, GRUSS_MAX, HINWEIS_KEY, NAME_MAX, anlassHeute, ausTour, kartenLink, mailLink, nachricht, whatsappLink } from './geschenk-core.js';
import { karteHtml } from './geschenk-bild.js';
import { leseName } from './spitzname.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let dialog;
let tour;

/** Öffnet das Fenster für die geplante Tour { start, tage, dauer }. */
export function verschenke(geplant) {
  tour = geplant;
  if (!dialog) baue();
  dialog.querySelector('.gs-status').textContent = '';
  frisch();
  dialog.showModal();
  dialog.scrollTop = 0;
}

function baue() {
  dialog = document.createElement('dialog');
  dialog.className = 'empfehlen geschenk-dialog';
  dialog.setAttribute('aria-labelledby', 'gs-titel');
  const anlass = anlassHeute();
  dialog.innerHTML = `<div class="empfehlen-inhalt">
    <form method="dialog"><button class="empfehlen-zu" aria-label="Schließen">×</button></form>
    <h2 id="gs-titel">Zeit verschenken</h2>
    <p class="meta">Schreib einen Gruß dazu und schick den Ausflug als Geschenkkarte.</p>
    <form class="gs-form">
      <label>Für wen? <input name="fuer" maxlength="${NAME_MAX}" placeholder="z. B. Mama" autocomplete="off"></label>
      <label>Von wem? <input name="von" maxlength="${NAME_MAX}" placeholder="dein Name" autocomplete="off" value="${esc(leseName())}"></label>
      <fieldset class="genuss-wahl"><legend>Anlass</legend>
        ${Object.entries(ANLAESSE).map(([id, a]) => `<label class="hof-check"><input type="radio" name="anlass" value="${id}" ${id === anlass ? 'checked' : ''}> <span>${a.icon} ${a.label}</span></label>`).join('')}
      </fieldset>
      <label>Dein Gruß <textarea name="gruss" rows="4" maxlength="${GRUSS_MAX}">${GRUESSE[anlass]}</textarea></label>
    </form>
    <button type="button" class="primary gs-teilen">Jetzt verschicken</button>
    <div class="empfehlen-knoepfe">
      <a class="ghost button gs-whatsapp" target="_blank" rel="noopener noreferrer">WhatsApp</a>
      <a class="ghost button gs-mail">E-Mail</a>
      <button type="button" class="ghost gs-kopieren">Link kopieren</button>
    </div>
    <p class="meta gs-status" role="status" aria-live="polite"></p>
    <p class="meta">Dein Startort steht nicht auf der Karte. Namen und Gruß stehen nur im Link, wir speichern sie nicht.</p>
    <h3 class="gs-vorschau-titel">So sieht die Karte aus</h3>
    <div class="gs-vorschau"></div>
  </div>`;
  document.body.append(dialog);
  const f = dialog.querySelector('.gs-form');
  f.addEventListener('submit', (e) => e.preventDefault());
  f.addEventListener('change', (e) => {
    // Vorschlagstext wechselt mit dem Anlass, aber nie über einen selbst geschriebenen Gruß.
    const feld = f.elements.gruss;
    if (e.target.name === 'anlass' && (!feld.value.trim() || Object.values(GRUESSE).includes(feld.value.trim()))) feld.value = GRUESSE[e.target.value];
    frisch();
  });
  f.addEventListener('input', frisch);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  const teilen = dialog.querySelector('.gs-teilen');
  teilen.hidden = !navigator.share;
  teilen.addEventListener('click', teile);
  dialog.querySelector('.gs-kopieren').addEventListener('click', kopiere);
}

function geschenk() {
  const f = dialog.querySelector('.gs-form').elements;
  return ausTour(tour, { von: f.von.value, fuer: f.fuer.value, gruss: f.gruss.value, anlass: f.anlass.value });
}

function text() {
  const g = geschenk();
  return nachricht(g, kartenLink(location.origin, g));
}

function frisch() {
  const t = text();
  dialog.querySelector('.gs-whatsapp').href = whatsappLink(t);
  dialog.querySelector('.gs-mail').href = mailLink(t);
  // In der Vorschau ist die Überschrift keine zweite Hauptüberschrift der App.
  dialog.querySelector('.gs-vorschau').innerHTML = karteHtml(geschenk());
}

const status = (s) => { dialog.querySelector('.gs-status').textContent = s; };

async function teile() {
  try {
    // Der Link steckt schon im Text; als eigenes Feld würden ihn manche Apps doppelt schicken.
    await navigator.share({ text: text() });
    status('Fertig. Dein Geschenk ist unterwegs, sobald du es in der App abgeschickt hast.');
  } catch (err) {
    if (err?.name !== 'AbortError') status('Das Teilen-Menü ging nicht auf. Nimm WhatsApp, E-Mail oder „Link kopieren“.');
  }
}

async function kopiere() {
  try {
    await navigator.clipboard.writeText(text());
    status('Kopiert. Jetzt in eine Nachricht einfügen.');
  } catch {
    status('Kopieren ging nicht. Nimm WhatsApp oder E-Mail.');
  }
}

/** Hinweis auf der Startseite, nur in der Weihnachtszeit und bis man ihn schließt. */
export function setupGeschenkHinweis(oeffne) {
  const el = document.querySelector('#geschenk-hinweis');
  if (!el || anlassHeute() !== 'weihnachten') return;
  const jahr = String(new Date(Date.now() - 10 * 86400000).getFullYear()); // Anfang Januar zählt zum alten Jahr
  try { if (localStorage.getItem(HINWEIS_KEY) === jahr) return; } catch { /* privater Modus */ }
  el.hidden = false;
  el.querySelector('[data-geschenk-los]').addEventListener('click', oeffne);
  el.querySelector('[data-geschenk-zu]').addEventListener('click', () => {
    el.hidden = true;
    try { localStorage.setItem(HINWEIS_KEY, jahr); } catch { /* egal */ }
  });
}
