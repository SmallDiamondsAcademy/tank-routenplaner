// „Add to Home Screen“: Android (Chrome, Edge, Samsung) installiert mit einem Tipp, sobald der Browser es anbietet. Chrome verlangt
// dafür einen Tipp und etwa 30 Sekunden auf der Seite. Apple erlaubt keinen solchen Knopf, dort zeigt er drei Schritte mit Bildern.
// Das Symbol öffnet immer den eigenen Bereich mit Zugang und Namen (Manifest: functions/england/_middleware.js).
import { accessCode, read, write } from './store.js';

let offer = null;
const cards = new Set();
export const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export function deviceOf(ua = '', touchMac = false) {
  if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly/i.test(ua)) return 'embedded';
  if (/iPhone|iPod/.test(ua)) return 'iphone';
  if (/iPad/.test(ua) || touchMac) return 'ipad';
  return /Android/.test(ua) ? 'android' : 'desktop';
}
const device = () => deviceOf(navigator.userAgent, navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Vollständige Adresse des Bereichs. Steht beim Ablegen in der Adresszeile, falls das iPhone das Manifest nicht beachtet. */
export const fullUrl = (code, { name = '', from = '' } = {}) => `/england/?k=${code}${name ? `#${encodeURIComponent(from ? `${name}~${from}` : name)}` : ''}`;

/** Erst jetzt einbinden, nicht im HTML: Vorher sind Name und Code beim ersten Besuch noch nicht gespeichert. */
export function linkManifest() {
  const code = accessCode();
  if (!code || document.querySelector('link[rel="manifest"]')) return;
  const l = document.createElement('link');
  l.rel = 'manifest'; l.crossOrigin = 'use-credentials'; l.href = `/england/app.webmanifest?k=${code}`;
  document.head.append(l);
}

const SHARE = '<path d="M-6 -2h-3v13h18V-2H6M0 5V-12M-5 -7l5-5 5 5" fill="none" stroke="#1f6feb" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
const bild = (inhalt) => `<svg viewBox="0 0 280 96" aria-hidden="true"><rect width="280" height="96" rx="16" fill="#e9e6df"/>${inhalt}</svg>`;
const ring = (x, y, r = 21) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#c99a4a" stroke-width="3.500"/>`;
const T = (x, y, s, mehr = '') => `<text x="${x}" y="${y}" font-family="system-ui,sans-serif" font-size="14" fill="#1b1b1f" ${mehr}>${s}</text>`;
const PICS = {
  bar: bild(`<rect x="50" y="29" width="168" height="38" rx="19" fill="#fff"/>${T(134, 53, 'goldroute', 'text-anchor="middle"')}<circle cx="28" cy="48" r="17" fill="#fff"/><path d="M31 41l-7 7 7 7" fill="none" stroke="#555" stroke-width="2"/><circle cx="246" cy="48" r="19" fill="#fff"/><g fill="#1b1b1f"><circle cx="239" cy="48" r="2"/><circle cx="246" cy="48" r="2"/><circle cx="253" cy="48" r="2"/></g>${ring(246, 48, 24)}`),
  share: bild(`<rect x="22" y="18" width="236" height="60" rx="14" fill="#fff"/><g transform="translate(54 49)">${SHARE}</g>${T(84, 53, 'Share')}${ring(54, 48, 24)}`),
  add: bild(`<rect x="22" y="18" width="236" height="60" rx="14" fill="#fff"/><rect x="43" y="37" width="22" height="22" rx="5" fill="none" stroke="#1b1b1f" stroke-width="2"/><path d="M54 42v12M48 48h12" stroke="#1b1b1f" stroke-width="2" stroke-linecap="round"/>${T(84, 53, 'Add to Home Screen')}<rect x="28" y="24" width="224" height="48" rx="12" fill="none" stroke="#c99a4a" stroke-width="3.500"/>`),
  done: bild(`<image href="/icons/icon-192.png" x="24" y="20" width="56" height="56" clip-path="inset(0 round 13px)"/>${T(94, 53, 'Goldroute')}<rect x="198" y="31" width="60" height="34" rx="17" fill="#1f6feb"/>${T(228, 53, 'Add', 'text-anchor="middle" style="fill:#fff;font-weight:600"')}${ring(228, 48, 33)}`),
};
const STEPS = {
  iphone: [['bar', 'Tap the three dots next to the address, at the bottom of the screen. On an older iPhone, look for the Share symbol instead and skip to step 3.'], ['share', 'Tap <strong>Share</strong>.'], ['add', 'Scroll down a little and tap <strong>Add to Home Screen</strong>.'], ['done', 'Leave everything as it is and tap <strong>Add</strong>.']],
  ipad: [['share', 'Tap the Share symbol at the top of the screen.'], ['add', 'Scroll down a little and tap <strong>Add to Home Screen</strong>.'], ['done', 'Leave everything as it is and tap <strong>Add</strong>.']],
  android: [['', 'Tap the menu <strong>⋮</strong> at the top right.'], ['', 'Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.'], ['', 'Confirm, and it sits with your other apps.']],
  desktop: [['', 'Click the install symbol at the right end of the address bar.'], ['', 'Or open this page on your phone and tap the same button there.']],
  embedded: [['', 'Tap the menu <strong>⋯</strong> or <strong>⋮</strong> at the top.'], ['', 'Choose <strong>Open in browser</strong>.'], ['', 'Tap <strong>Add to Home Screen</strong> there again.']],
};
export const stepsHtml = (art) => `<ol class="how">${STEPS[art].map(([p, t]) => `<li>${p ? PICS[p] : ''}<p>${t}</p></li>`).join('')}</ol>`;

/**
 * Karte mit dem Knopf. `small` = nur ein Textlink. `iphonePage` = Seite, auf der die iPhone-Schritte stehen (vom Brief aus),
 * denn abgelegt werden soll der Bereich, nicht der einzelne Brief.
 */
export function installCard(el, { small = false, iphonePage = '', open = false } = {}) {
  if (standalone() || read().installed) { el.hidden = true; return; }
  const art = device();
  const apple = art === 'iphone' || art === 'ipad';
  el.hidden = false;
  el.innerHTML = small ? '<button type="button" class="link" data-inst>Add to Home Screen</button><div data-steps hidden></div><p class="note" role="status"></p>'
    : `<div class="card inst"><img src="/icons/icon-192.png" alt="" width="60" height="60"><div><h2>Keep it close</h2><p class="lead">One tap on your phone and you’re back here.</p></div>
      <button type="button" class="primary" data-inst>Add to Home Screen</button><div data-steps hidden></div><p class="note" role="status"></p><button type="button" class="link" data-later>Maybe later</button></div>`;
  const steps = el.querySelector('[data-steps]');
  const status = el.querySelector('[role="status"]');
  const zeige = () => {
    steps.innerHTML = stepsHtml(art);
    steps.hidden = false;
    if (art === 'android') status.textContent = 'Or look around for half a minute. As soon as your phone is ready, this button does it in one tap.';
    // Die vollständige Adresse in die Adresszeile: So landet auch ohne Manifest der richtige Link auf dem Startbildschirm.
    if (apple && accessCode()) history.replaceState(null, '', fullUrl(accessCode(), read()));
  };
  const card = {
    ready() { read().installed || installCard(el, { small, iphonePage }); if (!steps.hidden) el.querySelector('[role="status"]').textContent = 'Now it takes just one tap. Try the button again.'; },
    done() { el.innerHTML = '<p class="msg">Done. You’ll find it with your other apps.</p>'; },
  };
  for (const c of cards) if (c.el === el) cards.delete(c);
  cards.add(Object.assign(card, { el }));
  el.querySelector('[data-inst]').addEventListener('click', async () => {
    if (apple && iphonePage) { location.href = iphonePage; return; }
    if (!offer) { zeige(); return; }
    const o = offer;
    offer = null;
    try {
      await o.prompt();
      if ((await o.userChoice).outcome !== 'accepted') status.textContent = 'No problem. It’s here whenever you like.';
    } catch { zeige(); }
  });
  el.querySelector('[data-later]')?.addEventListener('click', () => { write({ installLater: true }); el.hidden = true; });
  if (open) { zeige(); el.scrollIntoView({ block: 'start' }); }
}

if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    offer = e;
    if (read().installed) write({ installed: false }); // der Browser bietet es nur an, wenn das Symbol nicht (mehr) da ist
    for (const c of [...cards]) c.ready();
  });
  addEventListener('appinstalled', () => { offer = null; write({ installed: true }); for (const c of cards) c.done(); });
}
