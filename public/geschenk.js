// „Zeit verschenken“ in der App: Fenster zum Schreiben und Verschicken der Geschenkkarte
// und das Planen eines geschenkten Ausflugs ab dem eigenen Start.
import { ANLAESSE, GRUESSE, GRUSS_MAX, NAME_MAX, anlassHeute, ausTour, mailLink, nachricht, whatsappLink } from './geschenk-core.js';
import { linkFuer } from './geschenk-kurz.js';
import { karteHtml } from './geschenk-bild.js';
import { hauptadresse } from './adresse.js';
import { leseName } from './spitzname.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let dialog;
let tour;

/** Öffnet das Fenster für die geplante Tour { start, tage, dauer }. */
export function verschenke(geplant) {
  tour = geplant;
  if (!dialog) baue();
  dialog.querySelector('.gs-status').textContent = '';
  dialog.querySelector('.gs-form').elements.geheim.checked = Boolean(tour.geheim);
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
      <label class="check"><input type="checkbox" name="geheim"> <span>Ziele geheim halten: Sie zeigen sich erst unterwegs.</span></label>
    </form>
    <button type="button" class="primary gs-teilen">Jetzt verschicken</button>
    <div class="empfehlen-knoepfe">
      <button type="button" class="ghost gs-whatsapp">WhatsApp</button>
      <button type="button" class="ghost gs-mail">E-Mail</button>
      <button type="button" class="ghost gs-kopieren">Link kopieren</button>
    </div>
    <p class="meta gs-status" role="status" aria-live="polite"></p>
    <p class="meta">Dein Startort steht nicht auf der Karte. Das Geschenk liegt verschlüsselt bei uns, damit der Link kurz bleibt. Lesen kann es nur, wer den Link hat. Der Link gilt 3 Monate.</p>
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
  dialog.querySelector('.gs-whatsapp').addEventListener('click', whatsapp);
  dialog.querySelector('.gs-mail').addEventListener('click', mail);
  dialog.querySelector('.gs-kopieren').addEventListener('click', kopiere);
}

function geschenk() {
  const f = dialog.querySelector('.gs-form').elements;
  return ausTour(tour, { von: f.von.value, fuer: f.fuer.value, gruss: f.gruss.value, anlass: f.anlass.value, geheim: f.geheim.checked });
}

const text = async () => {
  const g = geschenk();
  return nachricht(g, await linkFuer(hauptadresse(location.origin), g));
};

function frisch() {
  // In der Vorschau ist die Überschrift keine zweite Hauptüberschrift der App.
  dialog.querySelector('.gs-vorschau').innerHTML = karteHtml(geschenk());
}

const status = (s) => { dialog.querySelector('.gs-status').textContent = s; };

// Während der kurze Link entsteht, sind die Knöpfe gesperrt, sonst ginge ein zweiter Tipp doppelt hinaus.
async function mitText(tun) {
  const knoepfe = dialog.querySelectorAll('.gs-teilen, .empfehlen-knoepfe button');
  if (knoepfe[0].disabled) return;
  knoepfe.forEach((k) => { k.disabled = true; });
  status('Packe dein Geschenk ein …');
  try { await tun(text()); } finally { knoepfe.forEach((k) => { k.disabled = false; }); }
}

const teile = () => mitText(async (t) => {
  try {
    // Der Link steckt schon im Text; als eigenes Feld würden ihn manche Apps doppelt schicken.
    await navigator.share({ text: await t });
    status('Fertig. Dein Geschenk ist unterwegs, sobald du es in der App abgeschickt hast.');
  } catch (err) {
    if (err?.name === 'AbortError') status('');
    else if (err?.name === 'NotAllowedError') status('Dein Geschenk ist eingepackt. Tippe noch einmal auf „Jetzt verschicken“.');
    else status('Das Teilen-Menü ging nicht auf. Nimm WhatsApp, E-Mail oder „Link kopieren“.');
  }
});

const whatsapp = () => mitText(async (t) => {
  const url = whatsappLink(await t);
  status('');
  // Nach dem Warten blockieren manche Browser ein neues Fenster, dann im selben öffnen.
  const w = window.open(url, '_blank');
  if (w) w.opener = null;
  else location.href = url;
});

const mail = () => mitText(async (t) => { location.href = mailLink(await t); status(''); });

const kopiere = () => mitText(async (t) => {
  try {
    // Safari erlaubt das Kopieren nur direkt beim Tippen, darum bekommt es den Text als Versprechen.
    if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': t.then((x) => new Blob([x], { type: 'text/plain' })) })]).catch(async () => navigator.clipboard.writeText(await t));
    else await navigator.clipboard.writeText(await t);
    status('Kopiert. Jetzt in eine Nachricht einfügen.');
  } catch {
    status('Kopieren ging nicht. Nimm WhatsApp oder E-Mail.');
  }
});
