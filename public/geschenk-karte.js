// Seite /geschenk: Paket antippen, auspacken, Karte lesen. Lange Links enthalten alles selbst, zu kurzen holt sie das verschlüsselte Geschenk.
import { entpacke, planLink } from './geschenk-core.js';
import { holeGeschenk, istKurz } from './geschenk-kurz.js';
import { karteHtml } from './geschenk-bild.js';
import { merkeGeschenk } from './geschenk-merken.js';
import { installierKasten } from './installieren.js';
import { flockenZahl } from './schnee-core.js';

const main = document.querySelector('#geschenk');
const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const PAKET = `<svg class="gk-paket" viewBox="0 0 240 230" aria-hidden="true">
  <defs>
    <linearGradient id="gk-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e7bf"/><stop offset=".5" stop-color="#e3c583"/><stop offset="1" stop-color="#b98f45"/></linearGradient>
    <linearGradient id="gk-gruen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f7a64"/><stop offset="1" stop-color="#173c31"/></linearGradient>
  </defs>
  <ellipse cx="120" cy="214" rx="92" ry="9" fill="#000" opacity=".35"/>
  <g><rect x="38" y="104" width="164" height="108" rx="8" fill="url(#gk-gruen)"/><rect x="106" y="104" width="28" height="108" fill="url(#gk-gold)"/></g>
  <g class="gk-deckel"><rect x="28" y="76" width="184" height="36" rx="8" fill="url(#gk-gruen)"/><rect x="28" y="104" width="184" height="8" rx="4" fill="#000" opacity=".16"/><rect x="104" y="76" width="32" height="36" fill="url(#gk-gold)"/>
    <path d="M118 76C92 78 58 66 62 42s44-16 58 32c14-48 54-56 58-32s-30 36-56 34z" fill="url(#gk-gold)"/>
    <path d="M114 70C96 66 76 58 78 47s24-6 36 23zM126 70c18-4 38-12 36-23s-24-6-36 23z" fill="#8a6a2a" opacity=".55"/><rect x="108" y="62" width="24" height="20" rx="7" fill="url(#gk-gold)" stroke="#b98f45"/></g>
</svg>`;

const hinweis = (titel, text, knopf) => { main.innerHTML = `<div class="gk-fehlt"><h1>${titel}</h1><p>${text}</p>${knopf}</div>`; };

async function zeige() {
  const code = location.hash.slice(1);
  document.querySelector('.gk-schnee').hidden = true;
  let g = null;
  if (istKurz(code)) {
    main.innerHTML = `<div class="gk-zu gk-laedt" role="status">${PAKET}<span class="gk-absender">Dein Geschenk kommt …</span></div>`;
    try {
      g = await holeGeschenk(code);
    } catch {
      if (code !== location.hash.slice(1)) return;
      hinweis('Gerade <em>kein Netz.</em>', 'Dein Geschenk ist noch da. Versuch es gleich noch einmal.', '<button type="button" class="gk-knopf">Noch einmal</button>');
      main.querySelector('button').addEventListener('click', zeige);
      return;
    }
    if (code !== location.hash.slice(1)) return; // inzwischen ein anderes Geschenk geöffnet
    if (!g) {
      hinweis('Dieses Geschenk ist <em>abgelaufen</em> oder existiert nicht mehr.', 'Geschenke gelten 3 Monate. Bitte einfach um ein neues, das geht ganz schnell.</p><p class="gk-klein">Gerade erst bekommen? Prüfe, ob der Link vollständig ist, und versuch es in einer Minute noch einmal.', '<div class="gk-knoepfe"><button type="button" class="gk-knopf">Noch einmal versuchen</button><a class="gk-knopf leise" href="/">Zur Goldroute</a></div>');
      main.querySelector('button').addEventListener('click', zeige);
      return;
    }
  } else g = entpacke(code);
  if (!g) {
    main.innerHTML = `<div class="gk-fehlt">
      <h1>Hier liegt <em>kein Geschenk.</em></h1>
      <p>Der Link ist nicht vollständig. Kopiere ihn noch einmal ganz aus der Nachricht oder bitte um einen neuen.</p>
      <a class="gk-knopf" href="/">Zur Goldroute</a></div>`;
    return;
  }
  main.innerHTML = `<button type="button" class="gk-zu">
    ${PAKET}
    <span class="gk-fuer">${g.fuer ? `Für ${esc(g.fuer)}` : 'Für dich'}</span>
    ${g.von ? `<span class="gk-absender">von ${esc(g.von)}</span>` : ''}
    <span class="gk-tipp">Zum Auspacken antippen</span></button>`;
  if (g.anlass === 'weihnachten' && !ruhig) schnee();
  main.querySelector('.gk-zu').addEventListener('click', (e) => {
    const knopf = e.currentTarget;
    if (knopf.classList.contains('auf')) return;
    knopf.classList.add('auf');
    setTimeout(() => offen(g), ruhig ? 0 : 750);
  });
}

function offen(g) {
  main.innerHTML = `<div class="gk-offen">${karteHtml(g)}
    <div class="gk-knoepfe">
      <a class="gk-knopf" href="${planLink(g)}">Tag aussuchen und planen</a>
      <div class="gk-installieren" hidden></div>
      <a class="gk-knopf leise" href="/verschenken">Auch Zeit verschenken</a>
    </div>
    <p class="gk-klein">Die Goldroute ist kostenlos und braucht keine Anmeldung. Vor der Fahrt siehst du die aktuellen Öffnungszeiten.</p>
    <p class="gk-klein">Den Gruß hat geschrieben, wer dir den Link geschickt hat. Lesen kann ihn nur, wer den Link hat, auch wir nicht.</p>${istKurz(location.hash.slice(1)) ? '<p class="gk-klein">Der Link gilt 3 Monate. Öffnest du dein Geschenk in der App, bleibt es dort, bis du es entfernst.</p>' : ''}</div>`;
  installierKasten(main.querySelector('.gk-installieren'), {
    knopf: 'gk-knopf leise',
    vorher: () => merkeGeschenk(g), // liegt dann beim ersten Öffnen der App auf der Startseite
    iphone: 'Dein Geschenk öffnest du weiter über den Link in deiner Nachricht.',
  });
  const h = main.querySelector('h1');
  h.tabIndex = -1;
  h.focus({ preventScroll: true });
  scrollTo({ top: 0 });
}

let bild = 0;
function schnee() {
  const c = document.querySelector('.gk-schnee');
  c.hidden = false;
  cancelAnimationFrame(bild);
  const x = c.getContext('2d');
  let b;
  let h;
  let f = [];
  const neu = () => ({ x: Math.random() * b, y: Math.random() * h, r: 1 + Math.random() * 2.2, t: 20 + Math.random() * 36, p: Math.random() * 6 });
  const mass = () => {
    const d = Math.min(2, devicePixelRatio || 1);
    b = innerWidth; h = innerHeight;
    c.width = b * d; c.height = h * d;
    x.setTransform(d, 0, 0, d, 0, 0);
    f = Array.from({ length: flockenZahl(b, h) }, neu);
  };
  mass();
  onresize = () => { if (innerWidth !== b) mass(); };
  let vorher = performance.now();
  const male = (jetzt) => {
    bild = requestAnimationFrame(male);
    const s = Math.min(100, jetzt - vorher) / 1000;
    if (s < 0.03) return;
    vorher = jetzt;
    x.clearRect(0, 0, b, h);
    x.fillStyle = '#fff';
    for (const q of f) {
      q.y += q.t * s; q.p += s;
      if (q.y > h + 5) { q.y = -5; q.x = Math.random() * b; }
      x.globalAlpha = 0.2 + q.r / 6;
      x.beginPath(); x.arc(q.x + Math.sin(q.p) * 10, q.y, q.r, 0, 7); x.fill();
    }
  };
  bild = requestAnimationFrame(male);
}

addEventListener('hashchange', zeige);
zeige();
