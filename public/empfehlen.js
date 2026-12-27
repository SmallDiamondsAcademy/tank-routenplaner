// Fenster „Goldroute teilen“: Teilen-Menü des Handys, WhatsApp, E-Mail, Link kopieren, QR-Code zum Zeigen
// und der Weg zu „Zeit verschenken“.
// Öffnet sich über jeden Knopf mit data-empfehlen.
import { APP_URL, TITEL, TEXT, nachricht, whatsappLink, mailLink } from './empfehlen-core.js';
import { teilenAdresse } from './teilen-bereiche.js';

const dialog = document.querySelector('#empfehlen');
const $ = (sel) => dialog.querySelector(sel);
let link = APP_URL.url; // Adresse passend zum offenen Bereich, der QR-Code bleibt immer gleich

function zeige() {
  link = teilenAdresse(APP_URL.url, document.body.dataset.ansicht);
  $('#empfehlen-qr').src = APP_URL.qr;
  $('#empfehlen-adresse').textContent = new URL(APP_URL.url).host;
  $('#empfehlen-whatsapp').href = whatsappLink(link);
  $('#empfehlen-mail').href = mailLink(link);
}

function oeffne() {
  $('#empfehlen-status').textContent = '';
  zeige();
  dialog.showModal();
  dialog.scrollTop = 0;
}

async function teile() {
  try {
    await navigator.share({ title: TITEL, text: TEXT, url: link });
  } catch (err) {
    if (err?.name !== 'AbortError') $('#empfehlen-status').textContent = 'Das Teilen-Menü ging nicht auf. Nimm WhatsApp, E-Mail oder „Link kopieren“.';
  }
}

async function kopiere() {
  try {
    await navigator.clipboard.writeText(nachricht(link));
    $('#empfehlen-status').textContent = 'Kopiert. Jetzt in eine Nachricht einfügen.';
  } catch {
    $('#empfehlen-status').textContent = `Kopieren ging nicht. Die Adresse: ${link}`;
  }
}

// Führt wie die Startseite in den Bereich „Zeit verschenken“ (genuss.js hört auf die Adresse).
function verschenke() {
  dialog.close();
  if (location.hash === '#verschenken-los') window.dispatchEvent(new Event('hashchange')); // schon dort: trotzdem hinspringen
  else location.hash = '#verschenken-los';
}

if (dialog?.showModal) {
  zeige();
  $('#empfehlen-teilen').hidden = !navigator.share;
  $('#empfehlen-teilen').addEventListener('click', teile);
  $('#empfehlen-kopieren').addEventListener('click', kopiere);
  $('#empfehlen-verschenken').addEventListener('click', verschenke);
  // Tipp neben das Fenster schließt es.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  document.querySelectorAll('[data-empfehlen]').forEach((btn) => {
    btn.hidden = false;
    btn.addEventListener('click', oeffne);
  });
}
