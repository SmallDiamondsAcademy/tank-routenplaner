// Einführung für neue Nutzer: ein paar ruhige Seiten, die zeigen, was die Goldroute kann.
// Erscheint beim ersten Besuch von selbst (nicht bei geteilten Fahrt-Links) und lässt sich
// jederzeit über „So geht’s“ oben oder unten im Fußbereich wieder öffnen.
// Seiten zu Funktionen, die in dieser Version (noch) fehlen, werden ausgeblendet: Jede Seite kann
// mit `braucht` einen CSS-Selektor nennen, der auf der Seite vorhanden sein muss.

import { datenschutzBereit } from './datenschutz-zustimmung.js';

export const SPEICHER_KEY = 'tankplaner-einfuehrung';
/** Hochzählen, wenn die Einführung so viel Neues zeigt, dass alle sie noch einmal sehen sollen. */
export const EINFUEHRUNG_STAND = 1;

const ICONS = {
  willkommen: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
  tankplan: '<path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M3 21h13M15 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3M7 7h5v4H7z"/>',
  holland: '<path d="M4 20h16M6 20V9l6-5 6 5v11M10 20v-5h4v5"/><path d="M12 4V2"/>',
  ampel: '<rect x="8" y="2.5" width="8" height="19" rx="4"/><circle cx="12" cy="7" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="17" r="1.6"/>',
  alarm: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
  live: '<path d="M3 11l18-8-8 18-2-8z"/>',
  verkehr: '<path d="M8 3h8l3 18H5zM12 6v2M12 11v2M12 16v2"/>',
  einkauf: '<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20.5" r="1.2"/><circle cx="17" cy="20.5" r="1.2"/>',
  hof: '<path d="M3 21h18M5 21V10l7-5 7 5v11"/><path d="M9 21v-6h6v6M9 12h6"/>',
  auto: '<path d="M5 16V11l2-5h10l2 5v5M3 16h18v3H3zM5 11h14"/><circle cx="7.5" cy="16" r="1.2"/><circle cx="16.5" cy="16" r="1.2"/>',
  los: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  handy: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M12 7v7M9 11l3 3 3-3M10.5 18.5h3"/>',
};

/**
 * Alle Seiten der Einführung. `tab` öffnet beim Knopf „Ausprobieren“ den passenden Reiter,
 * `ziel` springt zu einem Bereich. {einkaufTab} wird durch den aktuellen Reiternamen ersetzt.
 */
export const SEITEN = [
  {
    id: 'willkommen', icon: 'willkommen', eyebrow: 'Willkommen',
    titel: 'Günstig tanken, ohne lange zu suchen',
    text: 'Die Goldroute schaut für dich auf deine ganze Strecke, in Deutschland und in den Niederlanden. Du gibst Start und Ziel ein, sie sagt dir, wo sich das Tanken lohnt.',
    punkte: ['Kostenlos und ohne Anmeldung', 'Live-Preise aller deutschen Tankstellen', 'Läuft im Browser und als App auf dem Handy'],
  },
  {
    id: 'tankplan', icon: 'tankplan', eyebrow: 'Route & Tanken',
    titel: 'Dein Tankplan nach Restreichweite',
    text: 'Trag ein, wie weit dein Tank laut Bordcomputer noch reicht. Der Planer zeigt dir die günstigsten Tankstellen, die du sicher erreichst, und wie viele Liter du dort tankst.',
    punkte: ['Einzelpreise direkt von der Markttransparenzstelle', 'Preis-Fähnchen auf der Karte zeigen, wo es günstig ist', 'Kosten der Füllung samt Umweg auf einen Blick'],
    tab: 'route', ziel: 'input[name="rangeKm"]',
  },
  {
    id: 'holland', icon: 'holland', eyebrow: 'Deutschland oder Holland?',
    titel: 'Ein klares Urteil, Umweg eingerechnet',
    text: 'Führt deine Strecke in die Nähe der Grenze, vergleicht der Planer: Lohnt sich der Abstecher in die Niederlande, oder ist die deutsche Tankstelle unterm Strich günstiger?',
    punkte: ['Umweg-Kilometer und Spritkosten sind schon abgezogen', 'Preise in NL sind geschätzt, weil es dort keine offenen Einzelpreise gibt', 'Discounter und Autobahn-Raststätten werden berücksichtigt'],
  },
  {
    id: 'ampel', icon: 'ampel', eyebrow: 'Preis-Ampel',
    titel: 'Jetzt tanken oder lieber warten?',
    text: 'Die Ampel vergleicht den aktuellen Preis in deiner Region mit den letzten sieben Tagen. Grün heißt: guter Moment. Rot heißt: wenn es geht, später tanken.',
    punkte: ['Verlauf als kleine Kurve', 'Für Diesel, Super E10 und E5', 'Region frei wählbar'],
    tab: 'route', ziel: '#ampel',
  },
  {
    id: 'alarm', icon: 'alarm', eyebrow: 'Preis-Alarm',
    titel: 'Das Handy meldet sich, wenn es günstig wird',
    text: 'Wähle deinen Ort und einen Wunschpreis. Du bekommst eine Mitteilung, sobald eine Tankstelle in deiner Nähe darunter liegt, oder jeden Tag zur Wunschuhrzeit die günstigste.',
    punkte: ['Geprüft etwa alle 30 Minuten zwischen 6 und 22 Uhr', 'Kein Konto nötig, jederzeit abschaltbar', 'Am iPhone nur, wenn die Goldroute auf dem Home-Bildschirm liegt, Anleitung weiter hinten'],
    tab: 'alarm',
  },
  {
    id: 'live', icon: 'live', eyebrow: 'Live-Fahrt',
    titel: 'Navigation mit eingebautem Tank-Alarm',
    text: 'Nach der Planung startest du die Live-Fahrt. Die App führt dich mit Abbiegehinweisen und Ansage zur günstigen Tankstelle und erinnert dich rechtzeitig, bevor du daran vorbeifährst. Unten links siehst du das Tempolimit; bist du mehr als 10 % zu schnell, sagt die App es dir.',
    punkte: ['Alarm 10 km und 3 km vorher und noch einmal kurz davor', 'Restreichweite und dein Standort laufen auf der Karte mit', 'Die App muss dafür offen bleiben, der Bildschirm bleibt an', 'Mit „Probefahrt ansehen“ erst einmal gefahrlos ausprobieren'],
  },
  {
    id: 'verkehr', icon: 'verkehr', eyebrow: 'Verkehr', braucht: '#verkehr',
    titel: 'Stau voraus? Du erfährst es früh',
    text: 'Baustellen, Staus und Sperrungen auf deutschen Autobahnen stehen direkt bei deiner Route. Während der Live-Fahrt meldet sich die App und bietet dir eine Ausweichroute an.',
    punkte: ['Daten der Autobahn GmbH des Bundes', 'Ausweichen mit einem Tipp, oder Route behalten'],
  },
  {
    id: 'einkauf', icon: 'einkauf', eyebrow: '{einkaufTab}',
    titel: 'Gleich mit einkaufen, wo es sich lohnt',
    text: 'Wer in den Niederlanden tankt, kann dort auch günstiger einkaufen. Im Reiter „{einkaufTab}“ stehen Tipps, was sich drüben lohnt.',
    punkte: ['Was in NL oft günstiger ist als hier', 'Praktisch zu verbinden mit dem Tankstopp drüben'],
    tab: 'einkauf',
  },
  {
    id: 'beutezug', icon: 'hof', eyebrow: 'Beutezug & Hoftour', braucht: '#hoflaeden',
    titel: 'Hofläden an der Strecke, Geld direkt beim Erzeuger',
    text: 'Der Planer findet Hofläden, Imkereien, Manufakturen, Winzer und Wochenmärkte nahe deiner Route. Hak auf deinem Einkaufszettel ab, was du brauchst, und die Hoftour berechnet die kürzeste Tour durch die passenden Läden.',
    punkte: ['Bis zu vier Läden in der besten Reihenfolge', 'Fahrtkosten mit deinem Verbrauch gerechnet', 'Hofläden auf Wunsch bevorzugt'],
    tab: 'einkauf',
  },
  {
    id: 'regional', icon: 'hof', eyebrow: 'Regionale Spezialitäten', braucht: '#spezial',
    titel: 'Schinken, Käse, Spargel: such dir etwas aus',
    text: 'Im Reiter „Regional“ steht, wofür welche Gegend bekannt ist, was gerade Saison hat und was Höfe selbst anbieten. Antippen zeigt passende Höfe, ein weiterer Tipp macht einen davon zum Ziel.',
    punkte: ['Nach Sorte, Saison und Gegend auswählen', '„In meiner Nähe“ zeigt das Nächste zuerst'],
    tab: 'regional',
  },
  {
    id: 'auto', icon: 'auto', eyebrow: 'Mein Auto & Fahrt teilen',
    titel: 'Einmal einstellen, immer passend',
    text: 'Unter „Mein Auto“ trägst du Kraftstoff, Tankgröße und Verbrauch ein. Danach rechnen Tankplan, Füllmenge und Ersparnis mit deinen Werten. Eine geplante Fahrt schickst du per Link an andere.',
    punkte: ['Deine Angaben bleiben nur auf diesem Gerät', 'Geteilte Links enthalten deinen Standort nur, wenn du es erlaubst'],
    tab: 'route', ziel: '#auto',
  },
  {
    id: 'installieren', icon: 'handy', eyebrow: 'Als App aufs Handy', nurImBrowser: true,
    titel: 'Ein Tipp, und die Goldroute ist eine App',
    text: 'Leg die Goldroute auf deinen Home-Bildschirm. Dann öffnet sie sich wie eine richtige App, ohne Browserleiste. Am iPhone ist das sogar nötig, damit der Preis-Alarm Mitteilungen schicken darf.',
    plattform: {
      ios: ['In Safari auf Teilen tippen (Quadrat mit Pfeil nach oben, je nach iOS erst auf „⋯“)', 'Nach unten wischen und „Zum Home-Bildschirm“ wählen', 'Mit „Hinzufügen“ bestätigen und die Goldroute ab jetzt über das neue Symbol öffnen'],
      android: ['In Chrome oben rechts auf das Menü ⋮ tippen', '„App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen', 'Bestätigen und die Goldroute ab jetzt über das neue Symbol öffnen'],
      sonst: ['iPhone: in Safari Teilen, dann „Zum Home-Bildschirm“', 'Android: in Chrome Menü ⋮, dann „App installieren“', 'Am Rechner: Symbol „Installieren“ rechts in der Adressleiste'],
    },
    nummeriert: true,
  },
  {
    id: 'los', icon: 'los', eyebrow: 'Los geht’s',
    titel: 'Wohin fährst du?',
    text: 'Gib Start und Ziel ein und tippe auf „Losfahren“: Die App sucht die günstigsten Tankstellen und startet gleich die Navigation. Mit „Nur planen und ansehen“ schaust du dir erst alles an.',
    punkte: ['Diese Einführung findest du jederzeit unter „So geht’s“', 'Alle Funktionen und Sprachbefehle stehen in der Anleitung'],
    link: { href: '/anleitung.html', text: 'Zur Anleitung' },
    letzte: true,
  },
];

/** Welches Gerät? Bestimmt die Anleitung zum Installieren. */
export function plattformVon(userAgent = '', touchMac = false) {
  if (/iPhone|iPad|iPod/.test(userAgent) || touchMac) return 'ios';
  if (/Android/.test(userAgent)) return 'android';
  return 'sonst';
}

/**
 * Liefert die Seiten, die zu dieser Version der App und diesem Gerät passen.
 * `hat(selektor)` prüft, ob es einen Bereich gibt; `alsApp` ist wahr, wenn die Goldroute schon vom Home-Bildschirm läuft.
 */
export function sichtbareSeiten(hat, seiten = SEITEN, { plattform = 'sonst', alsApp = false } = {}) {
  return seiten
    .filter((s) => !s.braucht || hat(s.braucht))
    .filter((s) => !(s.nurImBrowser && alsApp))
    .map((s) => {
      let punkte = s.plattform ? s.plattform[plattform] || s.plattform.sonst : s.punkte;
      const extra = Object.entries(s.punkteWenn || {}).filter(([sel]) => hat(sel)).map(([, p]) => p);
      if (alsApp) punkte = punkte.filter((p) => !p.startsWith('Am iPhone nur'));
      return { ...s, punkte: [...extra, ...punkte] };
    });
}

/** Soll die Einführung beim Öffnen von selbst erscheinen? */
export function sollAutomatischZeigen(gespeichert, suche = '') {
  const p = new URLSearchParams(suche);
  if (p.has('einfuehrung')) return true;
  // Wer einen geteilten Fahrt-Link öffnet, will zuerst die Route sehen.
  if (p.has('von') || p.has('nach')) return false;
  return !(Number(gespeichert) >= EINFUEHRUNG_STAND);
}

// ---------------------------------------------------------------- Oberfläche

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function einsetzen(text, werte) {
  return text.replace(/\{(\w+)\}/g, (_, k) => werte[k] ?? '');
}

function init() {
  if (typeof document === 'undefined') return;
  const hat = (sel) => !!document.querySelector(sel);
  const einkaufTab = document.querySelector('.tab[data-tab="einkauf"] span')?.textContent.trim() || 'Einkaufen in NL';
  const alsApp = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
  const plattform = plattformVon(navigator.userAgent, navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const seiten = sichtbareSeiten(hat, SEITEN, { plattform, alsApp });
  let index = 0;
  let zuletztFokus = null;

  const box = document.createElement('div');
  box.id = 'einfuehrung';
  box.className = 'intro';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', 'intro-titel');
  box.innerHTML = `
    <div class="intro-sheet">
      <div class="intro-head">
        <p class="intro-count" aria-live="polite"></p>
        <button type="button" class="intro-skip" data-intro="zu">Überspringen</button>
      </div>
      <div class="intro-track">${seiten.map((s, i) => `
        <article class="intro-slide" data-i="${i}" aria-hidden="true">
          <div class="intro-emblem" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONS[s.icon] || ''}</svg></div>
          <p class="eyebrow">${esc(einsetzen(s.eyebrow, { einkaufTab }))}</p>
          <h2 ${i === 0 ? 'id="intro-titel"' : ''}>${esc(s.titel)}</h2>
          <p class="intro-text">${esc(einsetzen(s.text, { einkaufTab }))}</p>
          <${s.nummeriert ? 'ol' : 'ul'} class="intro-points${s.nummeriert ? ' schritte' : ''}">${s.punkte.map((p) => `<li>${esc(p)}</li>`).join('')}</${s.nummeriert ? 'ol' : 'ul'}>
          ${s.link ? `<a class="intro-try" href="${esc(s.link.href)}">${esc(s.link.text)} <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>` : ''}
          ${s.tab ? `<button type="button" class="intro-try" data-intro="zeigen" data-i="${i}">Gleich ansehen <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>` : ''}
        </article>`).join('')}
      </div>
      <div class="intro-foot">
        <button type="button" class="ghost intro-back" data-intro="zurueck">Zurück</button>
        <div class="intro-dots" role="tablist" aria-label="Seiten der Einführung">${seiten.map((s, i) =>
          `<button type="button" role="tab" data-intro="punkt" data-i="${i}" aria-label="Seite ${i + 1}: ${esc(s.titel)}"></button>`).join('')}
        </div>
        <button type="button" class="primary intro-next" data-intro="weiter">Weiter</button>
      </div>
    </div>`;
  document.body.append(box);

  const slides = [...box.querySelectorAll('.intro-slide')];
  const dots = [...box.querySelectorAll('[data-intro="punkt"]')];
  const next = box.querySelector('.intro-next');
  const back = box.querySelector('.intro-back');
  const count = box.querySelector('.intro-count');

  function zeige(i) {
    index = Math.max(0, Math.min(seiten.length - 1, i));
    slides.forEach((el, n) => {
      el.classList.toggle('aktiv', n === index);
      el.classList.toggle('vorbei', n < index);
      el.setAttribute('aria-hidden', String(n !== index));
      el.inert = n !== index;
    });
    dots.forEach((d, n) => d.setAttribute('aria-selected', String(n === index)));
    count.textContent = `${index + 1} von ${seiten.length}`;
    back.style.visibility = index === 0 ? 'hidden' : 'visible';
    const letzte = index === seiten.length - 1;
    next.textContent = letzte ? 'Route planen' : 'Weiter';
    box.querySelector('[data-intro="zu"]').style.visibility = letzte ? 'hidden' : 'visible';
    box.querySelector('h2[id="intro-titel"]')?.removeAttribute('id');
    slides[index].querySelector('h2').id = 'intro-titel';
  }

  function oeffnen(start = 0) {
    zuletztFokus = document.activeElement;
    box.hidden = false;
    document.documentElement.classList.add('intro-offen');
    zeige(start);
    requestAnimationFrame(() => box.classList.add('sichtbar'));
    next.focus({ preventScroll: true });
  }

  function schliessen(danach) {
    try { localStorage.setItem(SPEICHER_KEY, String(EINFUEHRUNG_STAND)); } catch { /* privater Modus */ }
    box.classList.remove('sichtbar');
    document.documentElement.classList.remove('intro-offen');
    setTimeout(() => {
      box.hidden = true;
      if (danach) danach();
      else zuletztFokus?.focus?.({ preventScroll: true });
    }, 280);
  }

  function hinZu(seite) {
    if (seite.tab) document.querySelector(`.tab[data-tab="${seite.tab}"]`)?.click();
    const ziel = seite.ziel && document.querySelector(seite.ziel);
    if (ziel) {
      if (ziel.tagName === 'DETAILS') ziel.open = true;
      ziel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (ziel.matches('input, select, summary, button')) ziel.focus({ preventScroll: true });
      else ziel.querySelector('summary, input')?.focus({ preventScroll: true });
    } else {
      document.scrollingElement?.scrollTo({ top: 0, behavior: 'smooth' });
      document.body.scrollTo?.({ top: 0, behavior: 'smooth' });
    }
  }

  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-intro]');
    if (!b) { if (e.target === box) schliessen(); return; }
    const art = b.dataset.intro;
    if (art === 'weiter') {
      if (index === seiten.length - 1) {
        schliessen(() => { document.querySelector('.tab[data-tab="route"]')?.click(); document.querySelector('input[name="start"]')?.focus(); });
      } else zeige(index + 1);
    } else if (art === 'zurueck') zeige(index - 1);
    else if (art === 'punkt') zeige(Number(b.dataset.i));
    else if (art === 'zu') schliessen();
    else if (art === 'zeigen') { const s = seiten[Number(b.dataset.i)]; schliessen(() => hinZu(s)); }
  });

  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') schliessen();
    else if (e.key === 'ArrowRight') zeige(index + 1);
    else if (e.key === 'ArrowLeft') zeige(index - 1);
    else if (e.key === 'Tab') {
      // Fokus bleibt im Dialog
      const f = [...box.querySelectorAll('button')].filter((x) => x.offsetParent && !x.closest('[inert]') && x.style.visibility !== 'hidden');
      if (!f.length) return;
      const erst = f[0], letzt = f[f.length - 1];
      if (e.shiftKey && document.activeElement === erst) { e.preventDefault(); letzt.focus(); }
      else if (!e.shiftKey && document.activeElement === letzt) { e.preventDefault(); erst.focus(); }
    }
  });

  // Wischen am Handy
  let startX = null, startY = 0;
  const track = box.querySelector('.intro-track');
  track.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; startY = e.touches[0].clientY; }, { passive: true });
  track.addEventListener('touchend', (e) => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    startX = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) zeige(index + (dx < 0 ? 1 : -1));
  }, { passive: true });

  document.querySelectorAll('[data-einfuehrung]').forEach((el) => el.addEventListener('click', (e) => { e.preventDefault(); oeffnen(0); }));

  let gespeichert = null;
  try { gespeichert = localStorage.getItem(SPEICHER_KEY); } catch { /* privater Modus */ }
  // app.js räumt die Adresszeile beim Laden auf, darum die ursprüngliche Adresse des Seitenaufrufs nehmen.
  let suche = location.search;
  try { suche = new URL(performance.getEntriesByType('navigation')[0]?.name || location.href).search || suche; } catch { /* alter Browser */ }
  // Erst nach der Datenschutz-Bestätigung, damit nicht zwei Fenster übereinander liegen.
  // Nach dem Willkommen nachsehen, ob es die Einführung schon ersetzt hat (es setzt den Schlüssel).
  if (sollAutomatischZeigen(gespeichert, suche)) datenschutzBereit().then(() => {
    let jetzt = gespeichert;
    try { jetzt = localStorage.getItem(SPEICHER_KEY); } catch { /* privater Modus */ }
    if (sollAutomatischZeigen(jetzt, suche)) setTimeout(() => oeffnen(0), 450);
  });

  window.tankplanerEinfuehrung = { oeffnen, schliessen };
}

init();
