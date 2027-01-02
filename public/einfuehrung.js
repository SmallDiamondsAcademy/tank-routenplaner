// „So geht’s“: eine Übersicht mit Bildern und zu jedem Bereich eine kurze Erklärung in drei Schritten.
// Die Übersicht erscheint beim ersten Besuch von selbst (nicht bei geteilten Fahrt-Links) und öffnet sich über data-einfuehrung.
// Jeder Bereich hat an seiner Überschrift einen eigenen Knopf (data-hilfe), der nur diesen Bereich erklärt.
// Texte: hilfe-inhalt.js, Bilder: hilfe-bilder.js.

import { zeigeTeil } from './beutezug.js';
import { datenschutzBereit } from './datenschutz-zustimmung.js';
import { BEREICHE, plattformVon, sichtbareGruppen, schritteVon } from './hilfe-inhalt.js';
import { VERLAEUFE, bild } from './hilfe-bilder.js';

export const SPEICHER_KEY = 'tankplaner-einfuehrung';
/** Hochzählen, wenn alle die Übersicht noch einmal von selbst sehen sollen. */
export const EINFUEHRUNG_STAND = 1;

/** Soll die Übersicht beim Öffnen von selbst erscheinen? */
export function sollAutomatischZeigen(gespeichert, suche = '') {
  const p = new URLSearchParams(suche);
  if (p.has('einfuehrung')) return true;
  // Wer einen geteilten Fahrt-Link öffnet, will zuerst die Route sehen.
  if (p.has('von') || p.has('nach')) return false;
  return !(Number(gespeichert) >= EINFUEHRUNG_STAND);
}

const PFEIL = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

function uebersichtHtml(gruppen) {
  return `<header class="hilfe-kopf">
      <h2 id="hilfe-titel" tabindex="-1">So geht’s mit der <em>Goldroute.</em></h2>
      <p>Tippe an, was du wissen möchtest.</p>
    </header>
    <div class="hilfe-gruppen">${gruppen.map((g) => `
      <h3>${g.titel}</h3>
      <ul class="hilfe-kacheln">${g.bereiche.map((id) => `
        <li><button type="button" class="hilfe-kachel" data-bereich="${id}">${bild(id)}
          <span><strong>${BEREICHE[id].titel}</strong><small>${BEREICHE[id].kurz}</small></span></button></li>`).join('')}
      </ul>`).join('')}
      <p class="hilfe-mehr"><a href="/anleitung.html">Alles ausführlich in der Anleitung</a></p>
    </div>`;
}

function bereichHtml(id, { plattform, vorOrt }) {
  const b = BEREICHE[id];
  return `<button type="button" class="hilfe-alle" data-alle><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>Alle Bereiche</button>
    <div class="hilfe-bild">${bild(id)}</div>
    <div class="hilfe-text">
      <h2 id="hilfe-titel" tabindex="-1">${b.titel}</h2>
      <p class="hilfe-satz">${b.satz}</p>
      <ol class="hilfe-schritte">${schritteVon(id, plattform).map((s) => `<li><span>${s}</span></li>`).join('')}</ol>
      <p class="hilfe-tipp"><strong>Gut zu wissen</strong>${b.tipp}</p>
      ${vorOrt || !b.los ? '<button type="button" class="primary" data-schliessen>Alles klar</button>' : `<button type="button" class="primary" data-probieren>Ausprobieren ${PFEIL}</button>`}
      <p class="hilfe-mehr"><a href="/anleitung.html#${b.anker}">Ausführlich in der Anleitung</a></p>
    </div>`;
}

function init() {
  const hat = (sel) => !!document.querySelector(sel);
  const alsApp = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
  const plattform = plattformVon(navigator.userAgent, navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const dialog = document.createElement('dialog');
  if (!dialog.showModal) return;
  dialog.id = 'einfuehrung';
  dialog.className = 'hilfe';
  dialog.setAttribute('aria-labelledby', 'hilfe-titel');
  dialog.innerHTML = `${VERLAEUFE}<div class="hilfe-zu"><button type="button" data-schliessen aria-label="Schließen">×</button></div><div class="hilfe-inhalt"></div>`;
  document.body.append(dialog);
  const inhalt = dialog.querySelector('.hilfe-inhalt');
  let aktuell = null; // gezeigter Bereich, null = Übersicht
  let stelle = 0; // wie weit die Übersicht gescrollt war

  function zeige(html, istUebersicht) {
    dialog.classList.toggle('uebersicht', istUebersicht);
    inhalt.innerHTML = html;
    if (!dialog.open) {
      document.documentElement.classList.add('hilfe-offen');
      dialog.setAttribute('aria-modal', 'true'); // solange offen, lädt update.js nicht neu
      dialog.showModal();
    }
    dialog.scrollTop = istUebersicht ? stelle : 0;
    dialog.querySelector('#hilfe-titel').focus({ preventScroll: true });
  }

  function zeigeUebersicht(zurueckZu) {
    aktuell = null;
    if (!zurueckZu) stelle = 0;
    zeige(uebersichtHtml(sichtbareGruppen(hat, { alsApp })), true);
    if (zurueckZu) dialog.querySelector(`[data-bereich="${zurueckZu}"]`)?.focus({ preventScroll: true });
  }

  function zeigeBereich(id, vorOrt = false) {
    if (!Object.hasOwn(BEREICHE, id)) return;
    aktuell = id;
    zeige(bereichHtml(id, { plattform, vorOrt }), false);
  }

  function hinZu({ tab, ziel, hash, ereignis }) {
    if (hash) {
      if (location.hash === hash) window.dispatchEvent(new Event('hashchange')); // schon dort: trotzdem hinspringen
      else location.hash = hash;
      return;
    }
    if (ereignis) { window.dispatchEvent(new CustomEvent(ereignis)); return; }
    if (ziel) zeigeTeil(ziel.slice(1));
    document.querySelector(`.tab[data-tab="${tab}"]`)?.click();
    const el = ziel && document.querySelector(ziel);
    if (!el) return;
    if (el.tagName === 'DETAILS') el.open = true;
    el.scrollIntoView({ block: 'start' });
  }

  dialog.addEventListener('close', () => {
    dialog.removeAttribute('aria-modal');
    document.documentElement.classList.remove('hilfe-offen');
    try { localStorage.setItem(SPEICHER_KEY, String(EINFUEHRUNG_STAND)); } catch { /* privater Modus */ }
  });

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-schliessen]')) { dialog.close(); return; } // auch Tipp neben das Fenster
    const kachel = e.target.closest('[data-bereich]');
    if (kachel) { stelle = dialog.scrollTop; zeigeBereich(kachel.dataset.bereich); return; }
    if (e.target.closest('[data-alle]')) { zeigeUebersicht(aktuell); return; }
    if (e.target.closest('[data-probieren]')) {
      const { los } = BEREICHE[aktuell];
      dialog.close();
      hinZu(los);
    }
  });

  // Die Bereiche zeichnen ihre Überschriften teils neu, darum ein gemeinsamer Zuhörer.
  document.addEventListener('click', (e) => {
    const hilfe = e.target.closest('[data-hilfe]');
    if (hilfe) { e.preventDefault(); stelle = 0; zeigeBereich(hilfe.dataset.hilfe, true); return; }
    if (e.target.closest('[data-einfuehrung]')) { e.preventDefault(); zeigeUebersicht(); }
  });

  let gespeichert = null;
  try { gespeichert = localStorage.getItem(SPEICHER_KEY); } catch { /* privater Modus */ }
  // app.js räumt die Adresszeile beim Laden auf, darum die ursprüngliche Adresse des Seitenaufrufs nehmen.
  let suche = location.search;
  try { suche = new URL(performance.getEntriesByType('navigation')[0]?.name || location.href).search || suche; } catch { /* alter Browser */ }
  // Erst nach der Datenschutz-Bestätigung, damit nicht zwei Fenster übereinander liegen.
  // Nach dem Willkommen nachsehen, ob es die Übersicht schon ersetzt hat (es setzt den Schlüssel).
  if (sollAutomatischZeigen(gespeichert, suche)) datenschutzBereit().then(() => {
    let jetzt = gespeichert;
    try { jetzt = localStorage.getItem(SPEICHER_KEY); } catch { /* privater Modus */ }
    if (sollAutomatischZeigen(jetzt, suche)) setTimeout(() => { if (!dialog.open) zeigeUebersicht(); }, 450);
  });
}

if (typeof document !== 'undefined') init();
