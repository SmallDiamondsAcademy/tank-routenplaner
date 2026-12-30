// Silvester im englischen Bereich: Countdown bis Mitternacht in Großbritannien, dann großes Feuerwerk mit Knall, Foto und Gruß.
import { mediaUrl } from './media.js';
import { AUDIO_START, score, sceneAt, VOICE } from './score.js';
import { sky } from './sky.js';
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
let stimme;
/** Die Sprachnachricht über den leisen Schlussakkorden. Ohne Aufnahme oder ohne Ton → null, dann folgt gleich das Schlussbild. */
const prepareVoice = () => { if (!ton) return null; return (stimme ||= mediaUrl('voice').then(async (url) => (url ? ton.decodeAudioData(await (await fetch(url)).arrayBuffer()) : null)).catch(() => { stimme = null; return null; })); };
let geladen;
/** Vor Mitternacht laden und entpacken, damit die Musik auf die Sekunde einsetzt. Ohne Musikdatei bleibt es beim Knallen. */
export const prepareMusic = () => { if (!ton) return null; return (geladen ||= mediaUrl('midnight').then(async (url) => (url ? ton.decodeAudioData(await (await fetch(url)).arrayBuffer()) : null)).catch(() => { geladen = null; return null; })); };
function musik(beimStart) {
  let q = null;
  let g = null;
  let von = 0;
  let aus = false;
  return {
    async los() {
      if (q || aus || !soundOn()) return;
      const stueck = await prepareMusic();
      if (!stueck || q || aus || !soundOn()) return;
      q = ton.createBufferSource(); g = ton.createGain();
      q.buffer = stueck; q.connect(g).connect(ton.destination);
      von = ton.currentTime + 0.06;
      q.start(von, AUDIO_START);
      beimStart();
    },
    /** Sekunden seit dem ersten Akkord oder null ohne Musik. Hält an, wenn die Seite im Hintergrund ist. */
    zeit: () => (q ? ton.currentTime - von - (ton.outputLatency || 0) : null),
    /** Unter der Stimme bleibt das Klavier nur als leiser Hintergrund. */
    leiser() { if (q) { g.gain.setValueAtTime(1, ton.currentTime); g.gain.linearRampToValueAtTime(0.28, ton.currentTime + 1.4); } },
    ende() { aus = true; if (!q) return; const t = ton.currentTime; g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 1.6); q.stop(t + 1.7); q = null; },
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
let presse; // fängt die Spitzen ab, wenn viele Raketen zugleich platzen, sonst kratzt es im Handylautsprecher
function knall(nach, staerke = 1) {
  if (!ton || ton.state !== 'running') return;
  if (!rauschen) {
    rauschen = ton.createBuffer(1, ton.sampleRate * 2.4, ton.sampleRate);
    const d = rauschen.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (!presse) {
    presse = ton.createDynamicsCompressor();
    presse.threshold.value = -20; presse.knee.value = 6; presse.ratio.value = 16; presse.attack.value = 0.001; presse.release.value = 0.18;
    const leiser = ton.createGain(); leiser.gain.value = 0.42; // der Kompressor hebt von selbst an
    presse.connect(leiser).connect(ton.destination);
  }
  const t = ton.currentTime + nach;
  const spiel = (typ, f1, f2, laut, dauer, start) => {
    const q = ton.createBufferSource(); const fi = ton.createBiquadFilter(); const g = ton.createGain();
    q.buffer = rauschen; fi.type = typ; fi.frequency.setValueAtTime(f1, start); fi.frequency.exponentialRampToValueAtTime(f2, start + dauer);
    g.gain.setValueAtTime(laut, start); g.gain.exponentialRampToValueAtTime(0.0008, start + dauer);
    q.connect(fi).connect(g).connect(presse); q.start(start, Math.random()); q.stop(start + dauer);
  };
  const laut = (0.35 + Math.random() * 0.4) * staerke;
  const o = ton.createOscillator(); const g = ton.createGain();
  o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.5);
  g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.7);
  o.connect(g).connect(presse); o.start(t); o.stop(t + 0.75);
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
  mediaUrl('photo'); mediaUrl('photo2'); // schon laden, damit sie pünktlich da sind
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
const BILDUNTERSCHRIFT = {
  his: 'Would the owner of one inner child please come to the toy department? He’s waiting next to the blue dinosaur.',
  hers: 'Meanwhile, the cat would like to see some identification.',
  both: 'One dinosaur, one cat and a brand new year.',
};
/** Schlussbild: Dinosaurier und Katze sitzen nebeneinander unter dem Mond. Alles steht still. */
const STILL = `<svg class="ny-still" viewBox="0 0 390 300" aria-hidden="true"><defs><radialGradient id="mond"><stop offset="0" stop-color="#fff3d0" stop-opacity=".45"/><stop offset="1" stop-color="#fff3d0" stop-opacity="0"/></radialGradient><linearGradient id="huegel" x2="0" y2="1"><stop offset="0" stop-color="#1c3a33"/><stop offset=".55" stop-color="#0d1a24" stop-opacity="0"/></linearGradient></defs>
  ${Array.from({ length: 46 }, (_, i) => { const z = (k) => { const q = Math.sin((i + 1) * k) * 43758.5; return q - Math.floor(q); }; return `<circle cx="${(z(12.9) * 390).toFixed(1)}" cy="${(z(78.2) * 205).toFixed(1)}" r="${(0.6 + z(37.7) * 1.1).toFixed(2)}" fill="#fff6da" opacity="${(0.3 + z(5.3) * 0.6).toFixed(2)}"/>`; }).join('')}
  <circle cx="196" cy="112" r="105" fill="url(#mond)"/><circle cx="196" cy="112" r="50" fill="#fbeac0"/><g fill="#e9d39d" opacity=".6"><circle cx="178" cy="98" r="8"/><circle cx="212" cy="124" r="11"/><circle cx="206" cy="86" r="5"/></g>
  <ellipse cx="195" cy="300" rx="190" ry="62" fill="url(#huegel)"/>
  <g transform="translate(58 122) scale(.42)" fill="#1d4f8a"><path d="M20 196C62 214 82 160 134 134C178 112 222 128 246 108C266 92 262 40 312 30C362 24 392 54 384 78C378 98 330 90 318 104C302 128 312 166 282 194L284 268L246 268L240 218Q202 230 168 218L164 268L126 268L122 208C84 226 40 230 20 196Z"/><path d="M101 140l8-22 16 16zM135 118l8-22 16 16zM171 108l8-22 16 16zM207 104l8-22 16 16zM237 88l6-24 18 14z"/><circle cx="336" cy="56" r="6" fill="#fff3d0"/></g>
  <g fill="#c98a4b"><path d="M262 234C246 232 240 196 254 176C258 170 259 166 258 160L256 140L267 149Q273 147 279 149L290 140L288 160C287 166 289 170 292 176C304 196 300 232 286 234Z"/><path d="M288 230C312 236 322 222 312 212" fill="none" stroke="#c98a4b" stroke-width="6" stroke-linecap="round"/><path d="M262 178q11 5 22 0M258 192q15 6 30 0M257 206q16 6 32 0" fill="none" stroke="#8e5a2b" stroke-width="3" stroke-linecap="round"/></g></svg>`;
/** Erst ein Tippen, dann die Schau: So ist die Musik sicher zu hören, auch wenn die Seite gerade erst geöffnet wurde. */
export function invite(name = read().name) {
  if (offen || document.querySelector('.ny')) return;
  if (soundOn()) { show(name); return; }
  const el = document.createElement('div');
  el.className = 'ny';
  el.innerHTML = `<div class="ny-in"><p class="ny-year">${midnight().getUTCFullYear()}</p><h1>Your midnight is ready${name ? `,<br>${esc(name)}` : ''}</h1><p>Four minutes of fireworks with music. Turn the sound up.</p><button type="button" class="go" data-los>Light the fireworks</button><button type="button" class="ny-spaeter">Not now</button></div>`;
  document.body.append(el);
  el.querySelector('[data-los]').addEventListener('click', () => { wakeSound(); el.remove(); show(name); });
  el.querySelector('.ny-spaeter').addEventListener('click', () => el.remove());
}
export async function show(name = read().name) {
  if (offen) return;
  const jahr = midnight().getUTCFullYear();
  const el = document.createElement('div');
  el.className = 'ny';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Happy New Year');
  const rahmen = (n) => `<span class="ny-foto" data-foto="${n}"></span>`;
  el.innerHTML = `<canvas aria-hidden="true"></canvas>
    <div class="ny-scene" data-scene="title"><p class="ny-year">${jahr}</p><h1>Happy New Year${name ? `,<br>${esc(name)}` : ''}!</h1></div>
    <div class="ny-scene" data-scene="his"><figure>${rahmen('photo')}<figcaption>${BILDUNTERSCHRIFT.his}</figcaption></figure></div>
    <div class="ny-scene" data-scene="hers"><figure class="rechts">${rahmen('photo2')}<figcaption>${BILDUNTERSCHRIFT.hers}</figcaption></figure></div>
    <div class="ny-scene" data-scene="both"><div class="ny-paar"><figure>${rahmen('photo')}</figure><figure class="rechts">${rahmen('photo2')}</figure></div><p class="ny-satz">${BILDUNTERSCHRIFT.both}</p></div>
    <div class="ny-scene" data-scene="finale"><p class="ny-year">${jahr}</p><h1>Happy New Year${name ? `,<br>${esc(name)}` : ''}!</h1></div>
    <div class="ny-scene" data-scene="voice"><span class="ny-welle" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><p class="ny-satz">A few words for you</p></div>
    <div class="ny-scene" data-scene="end">${STILL}<p class="ny-satz">Here’s to a calm and happy ${jahr}.</p><button type="button" class="go" data-zu>Continue</button><button type="button" class="ny-spaeter" data-nochmal>Watch it again</button></div>
    <button type="button" class="ny-skip" data-zu>Skip</button><button type="button" class="go ny-ton" hidden>🔔 Tap for the music</button>`;
  document.body.append(el);
  for (const m of document.querySelectorAll('video, audio')) m.pause();
  tonArt('playback');
  stayAwake();
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const himmel = sky(el.querySelector('canvas'), { score: ruhig ? [] : score(), year: jahr, bang: (staerke) => { if (wort !== 'spricht') knall(0, staerke); } });
  let von = performance.now();
  // Setzt die Musik erst nach einem Tippen ein, beginnt die Schau mit ihr von vorn.
  const stueck = musik(() => { von = performance.now(); });
  const fehlt = new Set();
  let bild = 0;
  let szene = null;
  let wort = ''; // Sprachnachricht: '' noch nicht dran, 'an', 'fertig'
  let sprich = null;
  let wortEnde = 0;
  const sprechen = async () => {
    wort = 'an';
    const s = soundOn() ? await prepareVoice() : null;
    if (offen !== zu) return;
    if (!s) { wort = 'fertig'; return; }
    sprich = ton.createBufferSource(); sprich.buffer = s; sprich.connect(ton.destination);
    sprich.start(ton.currentTime + 1.2);
    wortEnde = ton.currentTime + 1.2 + s.duration + 1;
    stueck.leiser();
    wort = 'spricht';
  };
  const male = () => {
    bild = requestAnimationFrame(male);
    const t = Math.max(0, stueck.zeit() ?? (performance.now() - von) / 1000);
    if (!ruhig) himmel.frame(t);
    let neu = sceneAt(t);
    if ((neu === 'his' && fehlt.has('photo')) || (neu === 'hers' && fehlt.has('photo2')) || (neu === 'both' && fehlt.size)) neu = '';
    if (t >= VOICE && !wort) sprechen();
    if (wort === 'spricht' && ton.currentTime >= wortEnde) wort = 'fertig';
    if (wort === 'spricht') neu = 'voice'; else if (neu === 'end' && wort !== 'fertig') neu = '';
    if (neu === szene) return;
    szene = neu;
    for (const x of el.querySelectorAll('.ny-scene')) x.classList.toggle('on', x.dataset.scene === neu);
    if (neu !== 'end') return;
    // Ab hier steht alles still.
    el.classList.add('still'); el.querySelector('.ny-skip').hidden = true; cancelAnimationFrame(bild); wach?.release?.();
  };
  const tonKnopf = el.querySelector('.ny-ton');
  const pruefe = () => { tonKnopf.hidden = soundOn() || !(globalThis.AudioContext || globalThis.webkitAudioContext); stueck.los(); prepareVoice(); };
  hoerer.add(pruefe);
  const warte = setTimeout(pruefe, 500);
  const taste = (e) => { if (e.key === 'Escape') zu(); };
  function zu() {
    try { sprich?.stop(); } catch { /* noch nicht begonnen */ }
    cancelAnimationFrame(bild); clearTimeout(warte); hoerer.delete(pruefe); stueck.ende();
    removeEventListener('resize', himmel.size); removeEventListener('keydown', taste);
    setTimeout(() => { if (!offen) tonArt('auto'); }, 2000);
    wach?.release?.(); el.remove(); offen = null;
  }
  offen = zu;
  el.addEventListener('click', wakeSound);
  if (!ruhig) el.addEventListener('pointerdown', (e) => { if (szene !== 'end' && szene !== 'voice' && !e.target.closest('button')) himmel.add(e.clientX, e.clientY); });
  for (const b of el.querySelectorAll('[data-zu]')) b.addEventListener('click', zu);
  el.querySelector('[data-nochmal]').addEventListener('click', () => { zu(); show(name); });
  addEventListener('resize', himmel.size); addEventListener('keydown', taste);
  himmel.size();
  stueck.los();
  bild = requestAnimationFrame(male);
  for (const n of ['photo', 'photo2']) {
    mediaUrl(n).then((url) => {
      if (!url) { fehlt.add(n); return; }
      for (const x of el.querySelectorAll(`[data-foto="${n}"]`)) { const i = new Image(); i.alt = ''; i.src = url; x.append(i); }
    });
  }
}
