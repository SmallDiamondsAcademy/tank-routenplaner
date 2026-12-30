// Silvester im englischen Bereich: Countdown bis Mitternacht in Großbritannien, dann großes Feuerwerk mit Knall, Foto und Gruß.
import { feuerwerk } from '../feuerwerk.js';
import { mediaUrl } from './media.js';
import { read } from './store.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Mitternacht in London = 0 Uhr UTC im Winter, egal wo das Gerät steht. */
export const midnight = (now = new Date()) => { const j = now.getUTCFullYear(); return new Date(Date.UTC(now.getUTCMonth() === 0 ? j : j + 1, 0, 1)); };
/** 'before' (30. und 31. Dezember), 'after' (bis 3. Januar), 'late' (Rest des Januars, damit es niemand verpasst) oder null */
export function phase(now = new Date()) {
  const h = (now - midnight(now)) / 3600000;
  return h < 0 && h > -48 ? 'before' : h >= 0 && h < 72 ? 'after' : h >= 72 && now.getUTCMonth() === 0 ? 'late' : null;
}
export const left = (now = new Date()) => { const s = Math.max(0, Math.ceil((midnight(now) - now) / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, '0')); };

// ---------- Knall ----------
let ton = null;
let offen = null; // die laufende Schau
/** Browser erlauben Ton erst nach einem Tippen. Deshalb beim ersten Tippen vorbereiten. */
export function wakeSound() {
  const A = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!A) return;
  if (!ton) { ton = new A(); ton.addEventListener('statechange', meldeTon); }
  if (ton.state !== 'running') ton.resume().catch(() => { /* erst nach dem nächsten Tippen */ });
}
export const soundOn = () => ton?.state === 'running';
const hoerer = new Set();
const meldeTon = () => { for (const f of hoerer) f(); };
/** iPhone: Mit „playback“ ist der Ton auch bei Stummschalter da. Nur während der Schau, sonst hielte es ihre eigene Musik an. */
const tonArt = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* älteres iPhone */ } };
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (ton && offen) { if (document.hidden) ton.suspend(); else ton.resume().catch(() => { /* dann über den Knopf */ }); } });

// ---------- Musik zum Feuerwerk ----------
const STILLE = 1.7; // so lange ist am Anfang der Aufnahme nichts zu hören
let geladen;
/** Vor Mitternacht laden und entpacken, damit die Musik auf die Sekunde einsetzt. Ohne Musikdatei bleibt es beim Knallen. */
export const prepareMusic = () => { if (!ton) return null; return (geladen ||= mediaUrl('midnight').then(async (url) => (url ? ton.decodeAudioData(await (await fetch(url)).arrayBuffer()) : null)).catch(() => { geladen = null; return null; })); };
function musik() {
  let q = null;
  let g = null;
  let aus = false;
  const los = async () => {
    if (q || aus || !soundOn()) return;
    const stueck = await prepareMusic();
    if (!stueck || q || aus || !soundOn()) return;
    q = ton.createBufferSource(); g = ton.createGain();
    q.buffer = stueck; q.connect(g).connect(ton.destination); q.start(0, STILLE);
  };
  return {
    los,
    spielt: () => Boolean(q),
    ende() { aus = true; if (!q) return; const t = ton.currentTime; g.gain.setValueAtTime(1, t); g.gain.linearRampToValueAtTime(0, t + 1.6); q.stop(t + 1.7); },
  };
}

/** Bildschirm wach halten, solange die Seite auf Mitternacht wartet oder das Feuerwerk läuft. */
let wach = null;
export async function stayAwake() {
  if (wach || document.hidden || !navigator.wakeLock) return;
  wach = {};
  try { wach = await navigator.wakeLock.request('screen'); wach.addEventListener('release', () => { wach = null; }); } catch { wach = null; }
}
let rauschen;
function knall(nach, staerke = 1) {
  if (!ton || ton.state !== 'running') return;
  if (!rauschen) {
    rauschen = ton.createBuffer(1, ton.sampleRate * 2.4, ton.sampleRate);
    const d = rauschen.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ton.currentTime + nach;
  const spiel = (typ, f1, f2, laut, dauer, start) => {
    const q = ton.createBufferSource(); const fi = ton.createBiquadFilter(); const g = ton.createGain();
    q.buffer = rauschen; fi.type = typ; fi.frequency.setValueAtTime(f1, start); fi.frequency.exponentialRampToValueAtTime(f2, start + dauer);
    g.gain.setValueAtTime(laut, start); g.gain.exponentialRampToValueAtTime(0.0008, start + dauer);
    q.connect(fi).connect(g).connect(ton.destination); q.start(start, Math.random()); q.stop(start + dauer);
  };
  const laut = (0.35 + Math.random() * 0.4) * staerke;
  const o = ton.createOscillator(); const g = ton.createGain();
  o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.5);
  g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.7);
  o.connect(g).connect(ton.destination); o.start(t); o.stop(t + 0.75);
  spiel('lowpass', 900, 60, laut * 0.9, 1.5, t);
  if (Math.random() < 0.5) for (let i = 0; i < 16; i++) spiel('highpass', 3200, 5200, (0.05 + Math.random() * 0.07) * staerke, 0.05, t + 0.35 + Math.random() * 1.3); // Knistern
}

// ---------- Countdown ----------
export const clockHtml = (zahlen) => zahlen.map((x, i) => `<span>${x}<small>${['hours', 'minutes', 'seconds'][i]}</small></span>`).join('');
export const COUNTDOWN = '<div class="win"><p class="eyebrow">New Year’s Eve</p><h3>Something will light up at midnight</h3><div class="clock" role="timer"></div><p>Keep this page open and turn the sound up. Or come back later, it waits for you.</p><button type="button" class="go" data-sound>🔔 Turn the sound on</button></div>';
/** Der Knopf im Countdown: Ein Tipp vor Mitternacht genügt, dann kommt der Ton von allein. */
export function soundButton(el) {
  const b = el.querySelector('[data-sound]');
  const zeige = () => { if (!b.isConnected) { hoerer.delete(zeige); return; } b.textContent = soundOn() ? '✓ Sound is ready' : '🔔 Turn the sound on'; b.classList.toggle('ready', soundOn()); };
  hoerer.add(zeige);
  b.addEventListener('click', wakeSound);
  zeige();
}
/** Vorschau für den Absender: die letzten zehn Sekunden, dann das Feuerwerk. Merkt sich nichts. Nur nach einem Tippen, sonst bleibt es stumm. */
export function preview(name) {
  wakeSound();
  mediaUrl('photo'); // schon laden, damit das Foto pünktlich da ist
  const el = document.createElement('div');
  el.className = 'ny';
  el.innerHTML = `<div class="ny-in"><div style="text-align:left;width:min(100%,420px)">${COUNTDOWN}</div></div>`;
  document.body.append(el);
  soundButton(el);
  prepareMusic();
  const ende = Date.now() + 10000;
  const tick = () => {
    const s = Math.ceil((ende - Date.now()) / 1000);
    if (s <= 0) { clearInterval(uhr); show(name); el.remove(); return; }
    el.querySelector('.clock').innerHTML = clockHtml(['00', '00', String(s).padStart(2, '0')]);
  };
  const uhr = setInterval(tick, 200);
  tick();
}

// ---------- Schau ----------
export async function show(name = read().name) {
  if (offen) return;
  const el = document.createElement('div');
  el.className = 'ny';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Happy New Year');
  const jahr = midnight().getUTCFullYear();
  el.innerHTML = `<canvas aria-hidden="true"></canvas><div class="ny-in"><p class="ny-year">${jahr}</p><h1>Happy New Year${name ? `,<br>${esc(name)}` : ''}!</h1><figure hidden><img alt=""><figcaption>Would the owner of one inner child please come to the toy department? He’s waiting next to the blue dinosaur.</figcaption></figure><button type="button" class="go" data-zu>Continue</button></div><button type="button" class="go ny-ton" hidden>🔔 Tap for the music</button>`;
  document.body.append(el);
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const von = performance.now();
  for (const m of document.querySelectorAll('video, audio')) m.pause();
  tonArt('playback');
  stayAwake();
  const stueck = musik();
  stueck.los();
  const tonKnopf = el.querySelector('.ny-ton');
  const pruefe = () => { tonKnopf.hidden = soundOn() || !(globalThis.AudioContext || globalThis.webkitAudioContext); stueck.los(); };
  hoerer.add(pruefe);
  const warte = setTimeout(pruefe, 500);
  el.addEventListener('click', wakeSound);
  // Erst kracht es richtig, dann treten die Raketen hinter die Musik zurück.
  const staerke = () => (stueck.spielt() ? Math.max(0.16, 1 - Math.max(0, performance.now() - von - 5000) / 9000) : 1);
  const fw = feuerwerk(el.querySelector('canvas'), {
    // Erst ein Trommelfeuer, nach einer Minute ruhiger.
    pause: () => { knall(0.95, staerke()); return performance.now() - von < 60000 ? 0.1 + Math.random() * 0.4 : 1.2 + Math.random() * 2; },
    himmel: () => [0.06, 0.5],
  });
  const groesse = () => fw.groesse();
  if (!ruhig) { fw.start(); addEventListener('resize', groesse); el.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) { fw.rakete(e.clientX, Math.min(e.clientY, innerHeight * 0.6)); knall(0.95, staerke()); } }); }
  const zu = () => { clearTimeout(warte); hoerer.delete(pruefe); stueck.ende(); setTimeout(() => { if (!offen) tonArt('auto'); }, 2000); wach?.release?.(); fw.stopp(); removeEventListener('resize', groesse); el.remove(); offen = null; };
  offen = zu;
  el.querySelector('[data-zu]').addEventListener('click', zu);
  const bild = await mediaUrl('photo');
  if (bild && offen === zu) { const f = el.querySelector('figure'); f.querySelector('img').src = bild; f.hidden = false; }
}
