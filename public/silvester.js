// Silvester auf der Startseite: Raketen über der goldenen Straße, Autolichter unterwegs, Countdown und Neujahrsgruß.
// Der Knopf im Kopfbereich (schnee.js) schaltet alles Bewegte aus. In der Live-Fahrt bleibt es ruhig.
import { neuesJahr, countdown, STRASSE, aufStrasse, deckend } from './silvester-core.js';
import { feuerwerk } from './feuerwerk.js';

const SHOW_SEK = 45; // so lange dauert das große Feuerwerk um Mitternacht
const fest = globalThis.goldrouteFest;
const kopf = document.querySelector('.top');
const uhr = document.querySelector('#silvester');

// Zum Ausprobieren: /?mitternacht stellt die Uhr dieser Seite auf zehn Sekunden vor Mitternacht.
const probe = new URLSearchParams(location.search).has('mitternacht');
const heute = new Date();
const versatz = probe ? new Date(neuesJahr(heute), 0, 1) - heute - 11_000 : 0;
const jetzt = () => new Date(Date.now() + versatz);

let klein; // Feuerwerk im Startbild
let gross; // Feuerwerk über der ganzen Seite, nur um Mitternacht
let sichtbar = true;
let seit = 0;
let vorher = null;
let takt = 0;

const bewegt = () => document.documentElement.classList.contains('schneit') && !document.body.classList.contains('live-on');
const aufStart = () => document.body.dataset.ansicht === 'start';

/* Autolichter: weiße kommen entgegen, rote fahren ins neue Jahr */
const autos = [
  { t: 0.1, tempo: 0.05, hin: true },
  { t: 0.55, tempo: 0.045, hin: true },
  { t: 0.8, tempo: 0.055, hin: false },
];

function lichter(ctx, s, breite, hoehe) {
  const [px, py] = getComputedStyle(kopf).getPropertyValue('--bild-lage').split(' ').map((v) => parseFloat(v) / 100);
  const lage = deckend(breite, hoehe, px, py);
  for (const a of autos) {
    a.t += s * a.tempo;
    if (a.t > 1) a.t -= 1;
    const weg = a.hin ? a.t : 1 - a.t;
    // Zwei Drittel der Zeit vor dem Hof, eine kurze Zeit dahinter verdeckt, dann weiter bis zur Burg.
    const vorn = weg < 0.55;
    if (!vorn && weg < 0.62) continue;
    const [stueck, anteil] = vorn ? [STRASSE[0], weg / 0.55] : [STRASSE[1], (weg - 0.62) / 0.38];
    const p = aufStrasse(stueck, anteil);
    const n = aufStrasse(stueck, anteil + 0.02);
    const v = aufStrasse(stueck, anteil - 0.02);
    const lang = Math.hypot(n.x - v.x, n.y - v.y) || 1;
    const spur = (a.hin ? 1 : -1) * p.r * 0.46;
    const x = lage.x + (p.x - ((n.y - v.y) / lang) * spur) * lage.s;
    const y = lage.y + (p.y + ((n.x - v.x) / lang) * spur * 0.6) * lage.s;
    const r = Math.max(1.1, p.r * 0.13 * lage.s);
    const rand = Math.min(1, anteil * 9, (1 - anteil) * 9);
    for (const seite of [-1, 1]) {
      const lx = x + seite * p.r * 0.2 * lage.s;
      const g = ctx.createRadialGradient(lx, y, 0, lx, y, r * 5);
      g.addColorStop(0, a.hin ? 'rgba(255,60,30,.95)' : 'rgba(255,250,225,1)');
      g.addColorStop(0.25, a.hin ? 'rgba(255,40,20,.5)' : 'rgba(255,240,200,.5)');
      g.addColorStop(1, 'transparent');
      ctx.globalAlpha = rand;
      ctx.fillStyle = g;
      ctx.fillRect(lx - r * 5, y - r * 5, r * 10, r * 10);
    }
  }
}

function flaeche(klasse, wohin) {
  const c = document.createElement('canvas');
  c.className = klasse;
  c.setAttribute('aria-hidden', 'true');
  wohin.prepend(c);
  return c;
}

/** Das kleine Feuerwerk läuft nur, solange man das Startbild sieht. */
function sync() {
  const an = fest.anlegen();
  uhr.hidden = !an;
  if (an && !klein) {
    klein = feuerwerk(flaeche('feuerwerk', kopf), {
      // Anfangs dicht, nach einer Minute ruhiger: schont Akku und Augen.
      pause: () => (performance.now() - seit < 60_000 ? 0.45 + Math.random() * 0.8 : 2.5 + Math.random() * 3),
      himmel: () => (innerWidth < 700 ? [0.16, 0.36] : [0.1, 0.42]),
      davor: lichter,
    });
    kopf.addEventListener('pointerdown', (e) => {
      if (!bewegt() || !aufStart() || !fest.anlegen() || e.target.closest('a, button, [data-zum-start]')) return;
      const r = kopf.getBoundingClientRect();
      klein.rakete(e.clientX - r.left, Math.min(e.clientY - r.top, r.height * 0.5));
    });
    new ResizeObserver(() => klein.groesse()).observe(kopf);
    new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; sync(); }).observe(kopf);
  }
  if (!klein) return;
  if (an && bewegt() && aufStart() && sichtbar) {
    if (!seit) seit = performance.now();
    klein.start();
  } else klein.stopp();
  if (!bewegt()) showEnde();
}

function showEnde() {
  gross?.fw.stopp();
  gross?.canvas.remove();
  document.querySelector('.neujahr')?.remove();
  gross = null;
}

/** Mitternacht: Feuerwerk über der ganzen Seite mit Gruß, ein Tipp beendet es. */
function show(jahr) {
  if (gross || document.body.classList.contains('live-on') || document.querySelector('dialog[open]')) return;
  const gruss = document.createElement('div');
  gruss.className = 'neujahr';
  gruss.setAttribute('role', 'status');
  gruss.innerHTML = `<p><strong>${jahr}</strong><span>Frohes neues Jahr!</span><small>Allzeit gute Fahrt wünscht dir die Goldroute.</small></p><button type="button" class="primary">Weiter zur Goldroute</button>`;
  document.body.append(gruss);
  gruss.addEventListener('click', showEnde);
  if (bewegt()) {
    const canvas = flaeche('feuerwerk-gross', gruss);
    gross = { canvas, fw: feuerwerk(canvas, { pause: () => 0.12 + Math.random() * 0.4, himmel: () => [0.08, 0.5] }) };
    gross.fw.start();
  }
  setTimeout(showEnde, SHOW_SEK * 1000);
}

function tick() {
  if (!uhr.hidden) {
    const d = jetzt();
    const c = countdown(d);
    const jahr = neuesJahr(d);
    if (c) {
      for (const [k, v] of Object.entries(c)) uhr.querySelector(`[data-u="${k}"]`).textContent = String(v).padStart(k === 'tage' ? 1 : 2, '0');
      uhr.querySelector('[data-u-tage]').textContent = c.tage === 1 ? 'Tag' : 'Tage';
    }
    uhr.querySelector('.sv-jahr').textContent = jahr;
    uhr.classList.toggle('sv-neu', !c);
    uhr.setAttribute('aria-label', c ? `Noch ${c.tage} ${c.tage === 1 ? 'Tag' : 'Tage'}, ${c.std} Stunden und ${c.min} Minuten bis ${jahr}` : `Willkommen im Jahr ${jahr}`);
    if (vorher && !c) {
      window.dispatchEvent(new CustomEvent('tankplaner:neujahr', { detail: d }));
      show(jahr);
    }
    vorher = c;
  }
}

function setup() {
  if (!fest || !kopf || !uhr) return;
  const laufen = () => {
    clearInterval(takt);
    if (document.hidden) return;
    sync();
    // Lag das Handy über Mitternacht in der Tasche, gibt es keine verspätete Show.
    const c = countdown(jetzt());
    if (!c) vorher = null;
    tick();
    takt = setInterval(tick, 1000);
  };
  for (const e of ['tankplaner:tab', 'tankplaner:live', 'tankplaner:schnee']) window.addEventListener(e, sync);
  document.addEventListener('visibilitychange', laufen);
  addEventListener('resize', () => gross?.fw.groesse());
  laufen();
}

setup();
