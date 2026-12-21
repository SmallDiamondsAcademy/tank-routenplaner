// Fenster „Goldroute teilen“: Teilen-Menü des Handys, WhatsApp, E-Mail, Link kopieren und QR-Code zum Zeigen.
// Öffnet sich über jeden Knopf mit data-empfehlen.
import { ERSATZ_URL, TITEL, TEXT, waehleAdresse, nachricht, whatsappLink, mailLink } from './empfehlen-core.js';

const dialog = document.querySelector('#empfehlen');
const $ = (sel) => dialog.querySelector(sel);
let ziel = ERSATZ_URL;

// Lädt das App-Symbol von der Adresse. Ein Bild meldet, anders als fetch über Domains hinweg, zuverlässig Erfolg oder Fehler.
function laedt(url) {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(false), 4000);
    img.referrerPolicy = 'no-referrer';
    img.onload = () => { clearTimeout(timer); resolve(true); };
    img.onerror = () => { clearTimeout(timer); resolve(false); };
    img.src = new URL('/icons/icon-192.png', url).href;
  });
}

function zeige(adresse) {
  ziel = adresse;
  $('#empfehlen-qr').src = adresse.qr;
  $('#empfehlen-adresse').textContent = new URL(adresse.url).host;
  $('#empfehlen-whatsapp').href = whatsappLink(adresse.url);
  $('#empfehlen-mail').href = mailLink(adresse.url);
}

let geprueft = false;
async function oeffne() {
  $('#empfehlen-status').textContent = '';
  dialog.showModal();
  if (geprueft) return;
  geprueft = true;
  const adresse = await waehleAdresse(location.origin, laedt);
  zeige(adresse);
  if (adresse === ERSATZ_URL) geprueft = false; // beim nächsten Öffnen erneut versuchen
}

async function teile() {
  try {
    await navigator.share({ title: TITEL, text: TEXT, url: ziel.url });
  } catch (err) {
    if (err?.name !== 'AbortError') $('#empfehlen-status').textContent = 'Das Teilen-Menü ging nicht auf. Nimm WhatsApp, E-Mail oder „Link kopieren“.';
  }
}

async function kopiere() {
  try {
    await navigator.clipboard.writeText(nachricht(ziel.url));
    $('#empfehlen-status').textContent = 'Kopiert. Jetzt in eine Nachricht einfügen.';
  } catch {
    $('#empfehlen-status').textContent = `Kopieren ging nicht. Die Adresse: ${ziel.url}`;
  }
}

if (dialog?.showModal) {
  zeige(ziel);
  $('#empfehlen-teilen').hidden = !navigator.share;
  $('#empfehlen-teilen').addEventListener('click', teile);
  $('#empfehlen-kopieren').addEventListener('click', kopiere);
  // Tipp neben das Fenster schließt es.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  document.querySelectorAll('[data-empfehlen]').forEach((btn) => {
    btn.hidden = false;
    btn.addEventListener('click', oeffne);
  });
}
