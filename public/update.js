// Automatische Updates: Liegt auf dem Server eine neuere App-Version, holt sich die App sie von selbst,
// sobald ein ruhiger Moment ist, auch während der Live-Fahrt (dort nicht kurz vor dem Abbiegen oder der Tankstelle).
// Vor dem Neuladen merkt sie sich Eingaben, geplante Fahrt und laufende Navigation (nur in diesem Tab,
// sessionStorage) und macht danach genau dort weiter. Gespeicherte Daten (localStorage) bleiben ohnehin erhalten.
import { installedVersion, serverVersion } from './version.js';
import { liveActive, liveRuhig, liveSnapshot, RESUME_KEY } from './live.js';
import { sollNeuLaden, versionText, UPDATE_KEY, FORM_EVENT } from './update-core.js';

const PRUEF_MS = 5 * 60 * 1000;
const RUHE_MS = 20 * 1000; // so lange nach dem letzten Tippen nicht neu laden (außer in der Live-Fahrt)

let geladen = null; // Version, mit der diese Seite läuft
let ziel = null; // neuere Version, die eingespielt werden soll
let letzteAktion = 0;
let warteTimer = null;

function meldungNachUpdate() {
  let info = null;
  try {
    info = JSON.parse(sessionStorage.getItem(UPDATE_KEY) || 'null');
  } catch { /* egal */ }
  if (!info?.nach || info.gemeldet) return info;
  try { sessionStorage.setItem(UPDATE_KEY, JSON.stringify({ ...info, gemeldet: true })); } catch { /* egal */ }
  if (liveActive()) return info; // Die Live-Fahrt meldet das Update selbst.
  const el = document.createElement('div');
  el.className = 'update-toast';
  el.setAttribute('role', 'status');
  el.textContent = `✨ Aktualisiert auf Version ${versionText(info.nach)}. Deine Daten sind alle noch da.`;
  document.body.append(el);
  setTimeout(() => el.classList.add('weg'), 5000);
  setTimeout(() => el.remove(), 6000);
  return info;
}

function ruhig() {
  if (document.querySelector('[aria-modal="true"]:not([hidden])')) return false;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && document.visibilityState === 'visible') return false;
  if (document.querySelector('#plan button[type=submit]')?.disabled) return false; // Suche läuft gerade
  if (liveActive()) return liveRuhig();
  if (document.visibilityState === 'visible' && Date.now() - letzteAktion < RUHE_MS) return false;
  return true;
}

async function neuLaden() {
  clearInterval(warteTimer);
  warteTimer = null;
  try {
    // Neuen Service Worker holen; er übernimmt sofort (skipWaiting/clients.claim in sw.js).
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await Promise.race([
        new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true })),
        reg.update().then(() => new Promise((ok) => setTimeout(ok, 4000))),
        new Promise((ok) => setTimeout(ok, 10000)),
      ]);
    }
  } catch { /* Seiten kommen trotzdem frisch aus dem Netz */ }
  if (!ruhig()) { warte(); return; } // Inzwischen ist wieder etwas los.
  try {
    sessionStorage.setItem(UPDATE_KEY, JSON.stringify({ von: geladen, nach: ziel, at: Date.now() }));
    const snap = liveSnapshot(ziel);
    if (snap) sessionStorage.setItem(RESUME_KEY, JSON.stringify(snap));
  } catch { /* Speicher voll: Fahrt startet dann nicht von selbst neu */ }
  window.dispatchEvent(new CustomEvent(FORM_EVENT, { detail: { live: liveActive() } }));
  location.reload();
}

function warte() {
  if (warteTimer) return;
  warteTimer = setInterval(() => { if (ruhig()) neuLaden(); }, 3000);
}

async function pruefen() {
  if (ziel || !navigator.onLine) return;
  const server = await serverVersion();
  let versucht = null;
  try { versucht = JSON.parse(sessionStorage.getItem(UPDATE_KEY) || 'null'); } catch { /* egal */ }
  if (!sollNeuLaden({ geladen, server, versucht, jetzt: Date.now() })) return;
  ziel = server;
  if (ruhig()) neuLaden(); else warte();
}

async function los() {
  if (!('serviceWorker' in navigator)) return;
  meldungNachUpdate();
  geladen = (await installedVersion()) ?? (await serverVersion());
  if (geladen == null) return;
  for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, () => { letzteAktion = Date.now(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pruefen(); });
  window.addEventListener('online', pruefen);
  setInterval(pruefen, PRUEF_MS);
  pruefen();
}

los();
