// „Auf den Startbildschirm“: legt die Goldroute mit einem Tipp als App ab, wo der Browser das erlaubt (Chrome, Edge, Samsung).
// Chrome bietet es erst an, wenn man die Seite angetippt und etwa 30 Sekunden angesehen hat. Bis dahin, und am iPhone immer
// (Apple erlaubt keinen solchen Knopf), zeigt derselbe Knopf die Schritte von Hand.
import { plattformVon, schritteVon } from './hilfe-inhalt.js';

export const INSTALLIERT_KEY = 'tankplaner-installiert';
export const AUSGEBLENDET_KEY = 'tankplaner-installieren-aus';

/** Browser, die in Facebook, Instagram & Co. eingebaut sind: Von dort lässt sich nichts ablegen. */
export const istEingebaut = (userAgent = '') => /FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly/i.test(userAgent);

/** Die Schritte von Hand für dieses Gerät. */
export function schritte(userAgent = '', touchMac = false) {
  if (istEingebaut(userAgent)) return ['Oben das Menü antippen (⋯ oder ⋮).', '„Im Browser öffnen“ wählen.', 'Dort noch einmal auf „Auf den Startbildschirm“ tippen.'];
  return schritteVon('app', plattformVon(userAgent, touchMac));
}

const lies = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const setze = (key, wert) => { try { if (wert) localStorage.setItem(key, wert); else localStorage.removeItem(key); } catch { /* privater Modus */ } };

let angebot = null; // das Installations-Angebot des Browsers, gilt für einen Tipp
const kaesten = new Set();

const alsApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
/** Läuft die Goldroute hier schon als App oder ist sie abgelegt? */
export const schonDa = () => alsApp() || Boolean(lies(INSTALLIERT_KEY));

/**
 * Füllt `el` mit Knopf und (bei Bedarf) Schritten. Ist die App schon da, bleibt `el` unsichtbar.
 * vorher: läuft beim Tippen, z. B. um ein Geschenk zu merken. iphone: Zusatzsatz unter den iPhone-Schritten.
 * schliessbar: mit × dauerhaft ausblenden.
 */
export function installierKasten(el, { titel = '', text = '', knopf = 'ghost', vorher, iphone = '', schliessbar = false } = {}) {
  const touchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const ios = plattformVon(navigator.userAgent, touchMac) === 'ios';
  el.innerHTML = `${schliessbar ? '<button type="button" class="inst-zu" aria-label="Hinweis ausblenden">×</button>' : ''}
    ${titel ? `<h3>${titel}</h3>` : ''}${text ? `<p>${text}</p>` : ''}
    <button type="button" class="${knopf} inst-knopf">Auf den Startbildschirm</button>
    <div class="inst-schritte" hidden><p>So geht es auf deinem Gerät:</p>
      <ol>${schritte(navigator.userAgent, touchMac).map((s) => `<li>${s}</li>`).join('')}</ol>${ios && iphone ? `<p>${iphone}</p>` : ''}</div>
    <p class="inst-status" role="status" aria-live="polite"></p>`;
  const anleitung = el.querySelector('.inst-schritte');
  const status = el.querySelector('.inst-status');
  const k = {
    zeige() { el.hidden = schonDa() || (schliessbar && Boolean(lies(AUSGEBLENDET_KEY))); },
    bereit() {
      k.zeige();
      if (anleitung.hidden) return;
      anleitung.hidden = true;
      status.textContent = 'Jetzt geht es mit einem Tipp: noch einmal auf den Knopf.';
    },
    fertig() {
      el.querySelectorAll('.inst-knopf, .inst-schritte, .inst-zu').forEach((x) => { x.hidden = true; });
      status.textContent = 'Geschafft. Die Goldroute liegt jetzt bei deinen Apps.';
    },
  };
  el.querySelector('.inst-knopf').addEventListener('click', async () => {
    vorher?.();
    if (!angebot) { status.textContent = ''; anleitung.hidden = false; return; }
    const a = angebot;
    angebot = null;
    status.textContent = '';
    try {
      await a.prompt();
      const { outcome } = await a.userChoice;
      if (outcome !== 'accepted') status.textContent = 'Kein Problem, das geht auch später.';
    } catch { anleitung.hidden = false; }
  });
  el.querySelector('.inst-zu')?.addEventListener('click', () => { setze(AUSGEBLENDET_KEY, '1'); k.zeige(); });
  kaesten.add(k);
  k.zeige();
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    angebot = e;
    setze(INSTALLIERT_KEY, ''); // der Browser bietet es nur an, wenn die App nicht (mehr) da ist
    kaesten.forEach((k) => k.bereit());
  });
  window.addEventListener('appinstalled', () => {
    angebot = null;
    setze(INSTALLIERT_KEY, '1');
    kaesten.forEach((k) => k.fertig());
  });
  const start = document.querySelector('#start-installieren');
  if (start) installierKasten(start, { titel: 'Immer griffbereit', text: 'Leg die Goldroute zu deinen Apps. Kostenlos und ohne App-Store.', schliessbar: true });
}
