// Willkommen beim ersten Öffnen: ein kurzer, einladender Einstieg in vier Bildern (Begrüßung, Sparen,
// Holland-Vergleich, Hofläden) und zum Schluss Spitzname und Datenschutz-Bestätigung.
// Das Häkchen „gelesen“ muss gesetzt sein, bevor es losgeht; die Kurzfassung und der Link zur
// vollständigen Datenschutzerklärung stehen direkt daneben.
// Gespeichert wird nur auf dem Gerät, welcher Stand bestätigt wurde und wann.
// Ändert sich die Datenschutzerklärung wesentlich, DATENSCHUTZ_STAND hochzählen: Dann fragt die App erneut.
// Andere Module warten mit `await datenschutzBereit()`, bevor sie von selbst etwas laden (z. B. geteilte Fahrt, Einführung).

import { speichereName } from './spitzname.js';
import { gemerkteGeschenke } from './geschenk-merken.js';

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

/** Wer früher schon bestätigt hat (älterer Stand), sieht nur noch den letzten Schritt. */
export function nurBestaetigungFehlt(gespeichert) {
  if (!gespeichert || istBestaetigt(gespeichert)) return false;
  try { return Number(JSON.parse(gespeichert)?.stand) > 0; } catch { return false; }
}

/** Wer mit einem Geschenk-Link kommt, sieht statt der Tank-Vorstellung gleich den letzten Schritt mit diesem Satz. */
export function geschenkAnlass(hash = '', gemerkt = false) {
  if (hash === '#verschenken-los') return 'Gleich kannst du Zeit verschenken';
  if (hash.startsWith('#geschenk=') || gemerkt) return 'Gleich geht es zu deinem Geschenk';
  return '';
}

const PUNKTE = [
  ['Ohne Konto, ohne Cookies, ohne Tracking und ohne Werbung.', ''],
  ['Start, Ziel und Route', 'gehen an unseren Server und von dort ohne deine IP-Adresse an Kartendienste und Tankerkönig, um Route und Preise zu finden.'],
  ['Dein Standort', 'nur, wenn du auf 📍 tippst oder die Live-Fahrt startest, und nur mit Erlaubnis deines Browsers.'],
  ['Auf deinem Gerät', 'bleiben „Mein Auto“, Einkaufslisten, gemerkte Orte und Einstellungen.'],
  ['Auf unserem Server', 'nur, wenn du den Preis-Alarm einschaltest oder in der Wunschbox schreibst oder abstimmst.'],
  ['Die Karte', 'lädt dein Browser direkt von OpenStreetMap. Die sehen dabei deine IP-Adresse.'],
];

const ART = {
  // Begrüßung: goldene Route durch die Nacht, Preis-Fähnchen, das günstigste leuchtet
  start: `<svg class="wk-art" viewBox="0 0 320 220" aria-hidden="true">
    <defs><linearGradient id="wk-g1" x1="0" x2="1"><stop offset="0" stop-color="#c9a45c" stop-opacity=".2"/><stop offset=".6" stop-color="#e3c583"/><stop offset="1" stop-color="#f4e2b4"/></linearGradient>
    <radialGradient id="wk-glow"><stop offset="0" stop-color="#e3c583" stop-opacity=".55"/><stop offset="1" stop-color="#e3c583" stop-opacity="0"/></radialGradient></defs>
    <g class="wk-sterne">${[[30,30],[78,18],[140,40],[212,14],[262,46],[300,22],[190,70],[50,80]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1 : 1.6}"/>`).join('')}</g>
    <path class="wk-strasse" d="M-10 205 C 60 200, 70 150, 130 145 S 200 120, 210 95 S 260 50, 330 40"/>
    <path class="wk-route" pathLength="1" d="M-10 205 C 60 200, 70 150, 130 145 S 200 120, 210 95 S 260 50, 330 40" stroke="url(#wk-g1)"/>
    <g class="wk-fahne f1" transform="translate(64 168)"><path d="M0 0v-26"/><rect x="0" y="-40" width="44" height="18" rx="4"/><text x="22" y="-27.5">1,71</text></g>
    <g class="wk-fahne f2" transform="translate(136 144)"><path d="M0 0v-26"/><rect x="0" y="-40" width="44" height="18" rx="4"/><text x="22" y="-27.5">1,66</text></g>
    <g class="wk-fahne f3 best" transform="translate(212 96)"><circle r="34" fill="url(#wk-glow)" stroke="none"/><path d="M0 0v-30"/><rect x="0" y="-48" width="52" height="22" rx="5"/><text x="26" y="-32.5">1,57</text></g>
    <circle class="wk-auto" r="5"><animateMotion dur="5.5s" repeatCount="indefinite" path="M-10 205 C 60 200, 70 150, 130 145 S 200 120, 210 95 S 260 50, 330 40"/></circle>
  </svg>`,
  // Tankplan: Tankanzeige, die Nadel wandert zur Reserve, darunter die rettende Zapfsäule
  tank: `<svg class="wk-art" viewBox="0 0 320 220" aria-hidden="true">
    <path class="wk-bogen" d="M80 170 A 80 80 0 0 1 240 170"/>
    <path class="wk-bogen rot" d="M80 170 A 80 80 0 0 1 92 128"/>
    ${[0, 1, 2, 3, 4].map((i) => { const a = Math.PI * (1 - i / 4); return `<path class="wk-strich" d="M${160 + 70 * Math.cos(a)} ${170 - 70 * Math.sin(a)} L${160 + 60 * Math.cos(a)} ${170 - 60 * Math.sin(a)}"/>`; }).join('')}
    <text class="wk-skala" x="70" y="192">E</text><text class="wk-skala" x="250" y="192">F</text>
    <g class="wk-nadel"><path d="M160 170 L160 104"/><circle cx="160" cy="170" r="7"/></g>
    <g class="wk-saeule" transform="translate(218 52)"><rect x="0" y="0" width="34" height="50" rx="6"/><rect x="7" y="8" width="20" height="12" rx="2"/><path d="M34 14h7a4 4 0 0 1 4 4v20a4 4 0 0 0 8 0V12l-7-7"/><text x="17" y="-10">1,57</text></g>
  </svg>`,
  // Holland oder hier: Waage, die nach NL kippt, aber den Umweg mitwiegt
  waage: `<svg class="wk-art" viewBox="0 0 320 220" aria-hidden="true">
    <path class="wk-linie" d="M160 40v150M120 196h80"/>
    <circle class="wk-gold" cx="160" cy="40" r="6"/>
    <g class="wk-balken"><path class="wk-linie" d="M70 60 L250 60"/>
      <g transform="translate(70 60)"><path class="wk-linie" d="M0 0 L-26 52 M0 0 L26 52"/><path class="wk-schale" d="M-32 52 h64 a32 14 0 0 1 -64 0z"/><text class="wk-land" x="0" y="80">DE</text><text class="wk-preis" x="0" y="44">1,66</text></g>
      <g transform="translate(250 60)"><path class="wk-linie" d="M0 0 L-26 52 M0 0 L26 52"/><path class="wk-schale gold" d="M-32 52 h64 a32 14 0 0 1 -64 0z"/><text class="wk-land" x="0" y="80">NL</text><text class="wk-preis gold" x="0" y="44">1,52</text></g>
    </g>
  </svg>`,
  // Hofläden: Hof im Morgenlicht, die Hoftour verbindet drei Läden
  hof: `<svg class="wk-art" viewBox="0 0 320 220" aria-hidden="true">
    <circle class="wk-sonne" cx="236" cy="70" r="26"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i / 8) * Math.PI * 2; return `<path class="wk-strahl" d="M${236 + 34 * Math.cos(a)} ${70 + 34 * Math.sin(a)} L${236 + 44 * Math.cos(a)} ${70 + 44 * Math.sin(a)}"/>`; }).join('')}
    <path class="wk-huegel" d="M-10 170 C 60 130, 120 150, 170 140 S 270 120, 330 150 V230 H-10z"/>
    <g class="wk-haus" transform="translate(86 96)"><path d="M0 44 V18 L26 0 L52 18 V44 Z"/><path d="M18 44 V28 h16 v16"/><path d="M-6 21 L26 -4 L58 21"/></g>
    <path class="wk-route" pathLength="1" d="M40 196 C 80 190, 100 160, 112 146 S 170 170, 200 160 S 260 150, 290 176" stroke="#e3c583"/>
    ${[[40, 196], [112, 146], [200, 160], [290, 176]].map(([x, y], i) => `<circle class="wk-halt" style="--i:${i}" cx="${x}" cy="${y}" r="5.5"/>`).join('')}
    <g class="wk-korb" transform="translate(186 112)"><path d="M0 12 h34 l-4 20 h-26z"/><path d="M6 12 q11 -16 22 0"/><circle cx="11" cy="8" r="4"/><circle cx="21" cy="6" r="4"/></g>
  </svg>`,
};

const SCHRITTE = [
  {
    art: 'start', eyebrow: 'Willkommen bei der Goldroute',
    titel: 'Jeder Liter zählt.<br><em>Jeder Euro auch.</em>',
    text: 'Dein ruhiger Beifahrer für jede Fahrt: Er findet die günstigste Zapfsäule auf deiner Strecke und zeigt dir, wo dein Einkaufsgeld am meisten wert ist.',
    knopf: 'Zeig mir, wie',
    fuss: 'Kostenlos · ohne Konto · ohne Werbung',
  },
  {
    art: 'tank', eyebrow: 'Tanken mit Plan',
    titel: 'Die günstigste Säule, <em>bevor der Tank leer ist.</em>',
    text: 'Start, Ziel und Restreichweite eingeben. Mit Live-Preisen aller deutschen Tankstellen siehst du sofort, wo du tankst und wie viel du sparst.',
    knopf: 'Weiter',
  },
  {
    art: 'waage', eyebrow: 'Holland oder hier?',
    titel: 'Lohnt sich die Grenze? <em>Wir rechnen ehrlich.</em>',
    text: 'Der Planer wiegt den Preis in den Niederlanden gegen Umweg und Sprit dorthin ab und sagt dir klar, wo du unterm Strich besser wegkommst.',
    knopf: 'Weiter',
  },
  {
    art: 'hof', eyebrow: 'Beutezug & Hoftour',
    titel: 'Dein Geld landet <em>direkt beim Erzeuger.</em>',
    text: 'Hofläden und Hofautomaten an deiner Strecke, Einkaufszettel zum Abhaken und die kürzeste Tour durch alle Läden. Frisch, fair und in der Region.',
    knopf: 'Fast geschafft',
  },
];

function init() {
  let gespeichert = null;
  try { gespeichert = localStorage.getItem(DATENSCHUTZ_KEY); } catch { /* privater Modus */ }
  if (istBestaetigt(gespeichert)) { fertig(); return; }
  // Der Link /#verschenken steht öffentlich auf Facebook. Wer die App noch nicht kennt, sieht zuerst, worum es geht;
  // der Knopf dort führt mit #verschenken-los zurück in die App.
  if (!gespeichert && location.hash === '#verschenken') { location.replace('/verschenken'); return; }
  const startBeiBestaetigung = nurBestaetigungFehlt(gespeichert);
  const geschenk = geschenkAnlass(location.hash, gemerkteGeschenke().length > 0);

  const anzahl = SCHRITTE.length + 1;
  const box = document.createElement('div');
  box.id = 'datenschutz-zustimmung';
  box.className = 'wk';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Willkommen bei der Goldroute');
  box.innerHTML = `
    <div class="wk-licht" aria-hidden="true"></div>
    <div class="wk-kopf">
      <div class="wk-marke"><img src="/icons/icon.svg" alt="" width="30" height="30"><span>Goldroute</span></div>
      <div class="wk-fortschritt" aria-hidden="true">${Array.from({ length: anzahl }, () => '<i></i>').join('')}</div>
      <button type="button" class="wk-skip" data-wk="ende">Überspringen</button>
    </div>
    <div class="wk-buehne">
      ${SCHRITTE.map((s, i) => `
      <section class="wk-schritt" data-i="${i}" aria-hidden="true">
        <div class="wk-bild">${ART[s.art]}</div>
        <div class="wk-worte">
          <p class="wk-eyebrow">${s.eyebrow}</p>
          <h2>${s.titel}</h2>
          <p class="wk-text">${s.text}</p>
          <button type="button" class="wk-knopf" data-wk="weiter">${s.knopf}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
          ${s.fuss ? `<p class="wk-fuss">${s.fuss}</p>` : ''}
        </div>
      </section>`).join('')}
      <section class="wk-schritt wk-letzt" data-i="${SCHRITTE.length}" aria-hidden="true">
        <div class="wk-worte">
          <p class="wk-eyebrow">${geschenk || (startBeiBestaetigung ? 'Kurz bestätigen' : 'Fast geschafft')}</p>
          <h2>${startBeiBestaetigung ? 'Unsere Datenschutzhinweise <em>sind neu.</em>' : 'Schön, dass du <em>da bist.</em>'}</h2>
          <label class="wk-name">Wie dürfen wir dich nennen?
            <input id="ds-spitzname" maxlength="24" autocomplete="nickname" placeholder="z. B. ${beispielName()}">
            <small>Freiwillig. Bleibt nur auf deinem Handy.</small>
          </label>
          <ul class="wk-vertrauen">
            <li><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6M3 3l18 18"/></svg>Kein Konto</li>
            <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/></svg>Kein Tracking</li>
            <li><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3M9.5 10l2 2 3.5-4"/></svg>Bleibt bei dir</li>
          </ul>
          <details class="wk-details">
            <summary>Was mit deinen Daten passiert</summary>
            <ul class="wk-punkte">${PUNKTE.map(([fett, rest]) => `<li><strong>${fett}</strong>${rest ? ` ${rest}` : ''}</li>`).join('')}</ul>
            <a href="/datenschutz.html" target="_blank" rel="noopener">Datenschutzerklärung vollständig lesen</a>
          </details>
          <label class="wk-check">
            <input type="checkbox" id="ds-ok">
            <span>Ich habe die <a href="/datenschutz.html" target="_blank" rel="noopener">Datenschutzhinweise</a> gelesen und bin einverstanden.</span>
          </label>
          <button type="button" class="wk-knopf wk-los ds-weiter" disabled>Los geht’s<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
          <p class="wk-fuss">Gespeichert wird nur auf deinem Gerät, dass und wann du zugestimmt hast.</p>
        </div>
      </section>
    </div>
    <div class="wk-gruss" aria-live="polite"><p></p></div>`;
  document.body.append(box);
  document.documentElement.classList.add('ds-offen');

  const schritte = [...box.querySelectorAll('.wk-schritt')];
  const striche = [...box.querySelectorAll('.wk-fortschritt i')];
  const haken = box.querySelector('#ds-ok');
  const los = box.querySelector('.wk-los');
  const skip = box.querySelector('.wk-skip');
  let index = 0;

  function zeige(i) {
    index = Math.max(0, Math.min(anzahl - 1, i));
    schritte.forEach((el, n) => {
      el.classList.toggle('aktiv', n === index);
      el.classList.toggle('vorbei', n < index);
      el.setAttribute('aria-hidden', String(n !== index));
      el.inert = n !== index;
    });
    striche.forEach((el, n) => el.classList.toggle('an', n <= index));
    skip.style.visibility = index >= anzahl - 1 ? 'hidden' : 'visible';
    box.dataset.schritt = String(index);
    // Fokus für Bildschirmleser und Tastatur, ohne Tastatur-Ring beim Tippen am Handy
    schritte[index].querySelector('h2').setAttribute('tabindex', '-1');
    setTimeout(() => schritte[index].querySelector('h2').focus({ preventScroll: true }), 50);
  }

  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wk]');
    if (!b) return;
    if (b.dataset.wk === 'weiter') zeige(index + 1);
    else if (b.dataset.wk === 'ende') zeige(anzahl - 1);
  });

  // Wischen zwischen den Bildern (nicht im letzten Schritt, dort wird getippt)
  let startX = null, startY = 0;
  box.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; startY = e.touches[0].clientY; }, { passive: true });
  box.addEventListener('touchend', (e) => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    startX = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    if (dx < 0 && index < anzahl - 1) zeige(index + 1);
    if (dx > 0 && index > 0) zeige(index - 1);
  }, { passive: true });

  haken.addEventListener('change', () => { los.disabled = !haken.checked; });
  los.addEventListener('click', () => {
    if (!haken.checked) return;
    try { localStorage.setItem(DATENSCHUTZ_KEY, bestaetigung()); } catch { /* privater Modus: gilt für diesen Besuch */ }
    const name = speichereName(box.querySelector('#ds-spitzname').value);
    // Wer hier durch ist, kennt das Wichtigste: die ausführliche Einführung nicht noch zusätzlich aufklappen.
    try { localStorage.setItem('tankplaner-einfuehrung', localStorage.getItem('tankplaner-einfuehrung') || '1'); } catch { /* egal */ }
    const gruss = box.querySelector('.wk-gruss p');
    gruss.innerHTML = name ? 'Willkommen an&nbsp;Bord,<br><em></em>' : 'Willkommen <em>an&nbsp;Bord.</em>';
    if (name) gruss.querySelector('em').textContent = `${name}.`;
    box.classList.add('fertig');
    setTimeout(() => {
      box.classList.remove('sichtbar');
      document.documentElement.classList.remove('ds-offen');
      setTimeout(() => box.remove(), 500);
      fertig();
    }, 1500);
  });

  box.addEventListener('keydown', (e) => {
    // Lässt sich nicht wegklicken: Escape bewirkt nichts. Pfeiltasten blättern.
    if (e.key === 'Escape') { e.preventDefault(); return; }
    if (e.target.matches('input')) return;
    if (e.key === 'ArrowRight') zeige(index + 1);
    else if (e.key === 'ArrowLeft') zeige(index - 1);
    else if (e.key === 'Tab') {
      const ziele = [...box.querySelectorAll('a, input, button:not([disabled]), summary')].filter((x) => !x.closest('[inert]') && x.offsetParent);
      if (!ziele.length) return;
      const erstes = ziele[0];
      const letztes = ziele.at(-1);
      if (e.shiftKey && document.activeElement === erstes) { e.preventDefault(); letztes.focus(); }
      else if (!e.shiftKey && document.activeElement === letztes) { e.preventDefault(); erstes.focus(); }
    }
  });

  zeige(startBeiBestaetigung || geschenk ? anzahl - 1 : 0);
  requestAnimationFrame(() => box.classList.add('sichtbar'));
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init, { once: true });
}
