// Datenschutz-Bestätigung beim ersten Öffnen: kurze Übersicht, was der Tankplaner verarbeitet,
// Link zur vollständigen Datenschutzerklärung und ein Häkchen, das gesetzt sein muss, bevor es losgeht.
// Gespeichert wird nur auf dem Gerät, welcher Stand bestätigt wurde und wann.
// Ändert sich die Datenschutzerklärung wesentlich, DATENSCHUTZ_STAND hochzählen: Dann fragt die App erneut.
// Andere Module warten mit `await datenschutzBereit()`, bevor sie von selbst etwas laden (z. B. geteilte Fahrt, Einführung).

import { speichereName } from './spitzname.js';

export const DATENSCHUTZ_KEY = 'tankplaner-datenschutz';
/** Stand der Datenschutzerklärung. Muss zu „Stand“ in public/datenschutz.html passen. */
export const DATENSCHUTZ_STAND = 1;

/** Hat dieses Gerät den aktuellen Stand schon bestätigt? `gespeichert` ist der Rohwert aus localStorage. */
export function istBestaetigt(gespeichert) {
  if (!gespeichert) return false;
  try {
    const d = JSON.parse(gespeichert);
    return Number(d?.stand) >= DATENSCHUTZ_STAND;
  } catch {
    return false;
  }
}

export function bestaetigung(jetzt = new Date()) {
  return JSON.stringify({ stand: DATENSCHUTZ_STAND, am: jetzt.toISOString().slice(0, 10) });
}

let fertig;
const bereit = new Promise((resolve) => { fertig = resolve; });

/** Erfüllt, sobald der Nutzer die Datenschutzhinweise bestätigt hat (sofort, wenn schon früher geschehen). */
export function datenschutzBereit() {
  return bereit;
}

/** Beispiel-Spitznamen für das Eingabefeld, abwechselnd per Zufall. */
export const BEISPIEL_NAMEN = [
  'Goldjäger', 'Routenkönig', 'Spritbaron', 'Literlord', 'Kilometerkaiser', 'Zapfsäulen-Zar',
  'Sparfürst', 'Dieseldiva', 'Preisflüsterer', 'Rabattritter', 'Herzog von Venlo', 'Centjäger',
];
export function beispielName(zufall = Math.random()) {
  return BEISPIEL_NAMEN[Math.floor(zufall * BEISPIEL_NAMEN.length) % BEISPIEL_NAMEN.length];
}

const PUNKTE = [
  ['Ohne Konto, ohne Cookies, ohne Tracking und ohne Werbung.', ''],
  ['Start, Ziel und Route', 'gehen an unseren Server und von dort ohne deine IP-Adresse an Kartendienste und Tankerkönig, um Route und Preise zu finden.'],
  ['Dein Standort', 'nur, wenn du auf 📍 tippst oder die Live-Fahrt startest, und nur mit Erlaubnis deines Browsers.'],
  ['Auf deinem Gerät', 'bleiben „Mein Auto“, Einkaufslisten, gemerkte Orte und Einstellungen.'],
  ['Auf unserem Server', 'nur, wenn du den Preis-Alarm einschaltest oder in der Wunschbox schreibst oder abstimmst.'],
  ['Die Karte', 'lädt dein Browser direkt von OpenStreetMap. Die sehen dabei deine IP-Adresse.'],
];

function init() {
  let gespeichert = null;
  try { gespeichert = localStorage.getItem(DATENSCHUTZ_KEY); } catch { /* privater Modus */ }
  if (istBestaetigt(gespeichert)) { fertig(); return; }

  const box = document.createElement('div');
  box.id = 'datenschutz-zustimmung';
  box.className = 'ds-gate';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', 'ds-titel');
  box.setAttribute('aria-describedby', 'ds-text');
  box.innerHTML = `
    <div class="ds-sheet">
      <p class="eyebrow">Bevor es losgeht</p>
      <h2 id="ds-titel">Deine Daten beim Tankplaner</h2>
      <p id="ds-text" class="ds-text">Kurz zusammengefasst, was die App verarbeitet. Alles im Detail steht in der Datenschutzerklärung.</p>
      <ul class="ds-punkte">${PUNKTE.map(([fett, rest]) => `<li><strong>${fett}</strong>${rest ? ` ${rest}` : ''}</li>`).join('')}</ul>
      <a class="ds-link" href="/datenschutz.html" target="_blank" rel="noopener">Datenschutzerklärung vollständig lesen</a>
      <label class="ds-name">Wie dürfen wir dich nennen? <span>freiwillig</span>
        <input id="ds-spitzname" maxlength="24" autocomplete="nickname" placeholder="z. B. ${beispielName()}">
        <small>Bleibt nur auf deinem Gerät und dient der Begrüßung.</small>
      </label>
      <label class="ds-check">
        <input type="checkbox" id="ds-ok">
        <span>Ich habe die <a href="/datenschutz.html" target="_blank" rel="noopener">Datenschutzhinweise</a> gelesen und nutze den Tankplaner unter diesen Bedingungen.</span>
      </label>
      <button type="button" class="primary ds-weiter" disabled>Bestätigen und loslegen</button>
      <p class="ds-klein">Gespeichert wird nur auf deinem Gerät, dass und wann du das bestätigt hast.</p>
    </div>`;
  document.body.append(box);
  document.documentElement.classList.add('ds-offen');

  const haken = box.querySelector('#ds-ok');
  const weiter = box.querySelector('.ds-weiter');
  haken.addEventListener('change', () => { weiter.disabled = !haken.checked; });
  weiter.addEventListener('click', () => {
    if (!haken.checked) return;
    try { localStorage.setItem(DATENSCHUTZ_KEY, bestaetigung()); } catch { /* privater Modus: gilt für diesen Besuch */ }
    const name = box.querySelector('#ds-spitzname').value;
    if (name.trim()) speichereName(name);
    box.classList.remove('sichtbar');
    document.documentElement.classList.remove('ds-offen');
    setTimeout(() => box.remove(), 280);
    fertig();
  });
  // Die Box lässt sich nicht wegklicken: Escape und Klicks daneben bewirken nichts.
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') e.preventDefault();
    if (e.key !== 'Tab') return;
    const ziele = [...box.querySelectorAll('a, input, button:not([disabled])')];
    const erstes = ziele[0];
    const letztes = ziele.at(-1);
    if (e.shiftKey && document.activeElement === erstes) { e.preventDefault(); letztes.focus(); }
    else if (!e.shiftKey && document.activeElement === letztes) { e.preventDefault(); erstes.focus(); }
  });
  requestAnimationFrame(() => box.classList.add('sichtbar'));
  haken.focus({ preventScroll: true });
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init, { once: true });
}
