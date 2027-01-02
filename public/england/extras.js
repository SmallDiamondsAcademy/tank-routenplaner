// „Little extras“: drei Angebote, alle zunächst aus. Was eingeschaltet ist, steht nur auf diesem Gerät.
import { milesText } from './core.js';
import { here, near, Oops } from './data.js';
import { bingo, BINGO, checkLines, dayNo, DECKS, lineOf, quietSpots, reminderDue, shuffle, SPOTS, TIMES } from './extras-core.js';
import { esc } from './letter.js';
import { jsonOf } from './media.js';
import { navAttrs } from './nav-link.js';
import { accessCode, read, write } from './store.js';

const $ = (s, el = document) => el.querySelector(s);
const stand = () => read().extras || {};
const merke = (k, teil) => write({ extras: { ...stand(), [k]: { ...stand()[k], ...teil } } });

// ---------- Ein Satz am Tag ----------
let geholt = null;
/** Freigegebene Sätze; ohne Netz die zuletzt gemerkten. */
const saetze = () => (geholt ||= jsonOf('lines').then((x) => { const l = checkLines(x); return l?.ok ? l : null; }).catch(() => { geholt = null; return read().lines || null; }));
/** Satz von heute für den Kopf der Startseite, '' wenn ausgeschaltet. Ruft `neu` auf, sobald sich nach dem Laden etwas ändert. */
export function today(neu) {
  if (!stand().line?.on) return '';
  const jetzt = lineOf(read().lines);
  if (!geholt) saetze().then((l) => { write({ lines: l }); if (lineOf(l) !== jetzt) neu(); });
  return jetzt;
}

// ---------- Startseite ----------
export function homeHtml() {
  const s = stand();
  const faellig = reminderDue(s.ten);
  const nurAn = [s.ten?.on && !faellig ? '<button class="tile" data-extra="ten"><span>🫖</span><b><strong>Ten minutes for you</strong><small>Whenever you like</small></b><i></i></button>' : '', s.games?.on ? '<button class="tile" data-extra="games"><span>🎲</span><b><strong>Games for the car</strong><small>For everyone who isn’t driving</small></b><i></i></button>' : ''].join('');
  return { top: faellig ? '<div class="win"><p class="eyebrow">A gentle nudge</p><h3>Ten minutes for you?</h3><p>Only if it suits you right now.</p><div class="btns"><button type="button" class="go" data-extra="ten">Yes please</button><button type="button" class="link" data-nottoday>Not today</button></div></div>' : '',
    tiles: `${nurAn}<button class="tile" data-go="extras"><span>🎁</span><b><strong>Little extras</strong><small>${nurAn || s.line?.on ? 'Switch them on or off' : 'Switch on what you like, skip the rest'}</small></b><i></i></button>` };
}
document.addEventListener('click', (e) => {
  const x = e.target.closest('[data-extra]')?.dataset.extra;
  if (x === 'ten') zehn();
  if (x === 'games') spiele();
  if (e.target.closest('[data-nottoday]')) { merke('ten', { done: dayNo() }); e.target.closest('.win').remove(); }
});

// ---------- Schalter ----------
const schalter = (k, an, icon, titel, text) => `<label class="switch"><span class="ic">${icon}</span><span><strong>${titel}</strong><small>${text}</small></span><input type="checkbox" role="switch" data-on="${k}"${an ? ' checked' : ''}><i></i></label>`;
export async function showExtras(el) {
  const s = stand();
  const { from } = read();
  el.innerHTML = `<div class="card"><p class="lead">Everything here starts switched off. Turn on what you like, and off again whenever you want. Nobody is told either way.</p></div>
    <div class="card" id="x-line" hidden>${schalter('line', s.line?.on, '💛', 'A few words a day', `${from ? `One line from ${esc(from)}` : 'One kind line'}, right under your name`)}<div class="more"><p class="x-line"></p></div></div>
    <div class="card">${schalter('ten', s.ten?.on, '🫖', 'Ten minutes for you', 'A small idea for a quiet moment, wherever you are')}
      <div class="more"><fieldset class="picks"><legend>Shall I remind you?</legend>${Object.entries(TIMES).map(([t, l]) => `<label class="pick"><input type="radio" name="ten-at" value="${t}"${t === (s.ten?.at || '') ? ' checked' : ''}>${l}${t ? ` <small>${t}</small>` : ''}</label>`).join('')}</fieldset>
      <p class="note" id="ten-note"></p><button type="button" class="go" data-extra="ten">Try it now</button></div></div>
    <div class="card">${schalter('games', s.games?.on, '🎲', 'Games for the car', 'Bingo, riddles and silly questions for the road')}<div class="more"><button type="button" class="go" data-extra="games">Have a look</button></div></div>
    <p style="text-align:center"><button type="button" class="link" data-go="home">Back to home</button></p>`;
  const notiz = () => {
    const at = stand().ten?.at;
    $('#ten-note', el).innerHTML = at ? `When you open me after ${at}, I’ll ask once, quietly. Want a real reminder on your phone? <a href="/england/reminder?at=${encodeURIComponent(at)}&k=${encodeURIComponent(accessCode())}" target="_blank" rel="noopener">Put it in my calendar</a>. It repeats every day, and you can delete it there at any time.` : 'It’s simply there when you want it.';
  };
  notiz();
  el.onchange = (e) => {
    const k = e.target.dataset.on;
    if (k) { merke(k, { on: e.target.checked }); if (k === 'line' && !e.target.checked) write({ lines: null }); geholt = k === 'line' ? null : geholt; }
    if (e.target.name === 'ten-at') { merke('ten', { at: e.target.value, done: null }); notiz(); }
  };
  const l = await saetze();
  if (l && $('#x-line', el)) { $('#x-line', el).hidden = false; $('.x-line', el).textContent = `“${lineOf(l)}”`; }
}

// ---------- Vollbild ----------
function blatt(name) {
  const g = document.createElement('div');
  g.className = 'gate extra';
  g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.setAttribute('aria-label', name);
  document.body.append(g);
  const vorher = document.activeElement;
  const zu = () => { g.remove(); removeEventListener('keydown', taste); g.dispatchEvent(new Event('zu')); vorher?.focus?.(); dispatchEvent(new Event('extras-zu')); };
  const taste = (e) => { if (e.key === 'Escape') zu(); };
  addEventListener('keydown', taste);
  g.addEventListener('click', (e) => { if (e.target.closest('[data-zu]')) zu(); });
  const zeige = (html) => { g.innerHTML = `<div class="gate-in">${html}</div>`; g.scrollTop = 0; $('button', g)?.focus({ preventScroll: true }); };
  return { g, zeige };
}

// ---------- Ten minutes for you ----------
function zehn() {
  const { g, zeige } = blatt('Ten minutes for you');
  let uhr = 0;
  let wo = '';
  let ideen = [];
  const anfang = () => {
    clearInterval(uhr);
    zeige(`<p class="eyebrow">Ten minutes for you</p><h1>Where are you right now?</h1><div class="btns">${Object.entries(SPOTS).map(([k, s]) => `<button type="button" class="ghost" data-spot="${k}">${s.icon} ${s.label}</button>`).join('')}</div><button type="button" class="link" data-zu>Maybe later</button>`);
  };
  const idee = () => {
    if (!ideen.length) ideen = shuffle(SPOTS[wo].ideas);
    zeige(`<p class="eyebrow">${SPOTS[wo].icon} ${SPOTS[wo].label}</p><h1 class="idea">${ideen.pop()}</h1><div class="btns"><button type="button" class="go" data-start>Start my ten minutes</button><button type="button" class="ghost" data-next>Another idea</button>${wo === 'out' || wo === 'car' ? '<button type="button" class="ghost" data-near>A quiet spot near me</button><p class="note">Your phone may ask for your location. Nobody else can see it, and it isn’t saved.</p>' : ''}</div><div data-spots role="status"></div><button type="button" class="link" data-zu>Close</button>`);
  };
  const start = () => {
    merke('ten', { done: dayNo() });
    const ende = Date.now() + 600000;
    zeige('<div class="breathe" aria-hidden="true"><i></i></div><p class="eyebrow">Nothing to do</p><h1 data-rest>10 min</h1><p>If you like, breathe in as the circle grows and out as it gets smaller.</p><button type="button" class="link" data-zu>That’s enough for now</button>');
    uhr = setInterval(() => {
      const n = Math.ceil((ende - Date.now()) / 60000);
      if (n > 0) { const t = n === 1 ? 'Last minute' : `${n} min`; if ($('[data-rest]', g).textContent !== t) $('[data-rest]', g).textContent = t; return; }
      clearInterval(uhr);
      zeige('<p class="eyebrow">Ten minutes, just yours</p><h1>That was lovely.</h1><p>Stay a little longer if you like.</p><button type="button" class="go" data-zu>Done</button>');
    }, 1000);
  };
  g.addEventListener('zu', () => clearInterval(uhr));
  g.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.spot) { wo = b.dataset.spot; ideen = []; idee(); }
    if (b?.hasAttribute('data-next')) idee();
    if (b?.hasAttribute('data-start')) start();
    if (!b?.hasAttribute('data-near')) return;
    const out = $('[data-spots]', g);
    b.disabled = true;
    out.textContent = 'Having a look …';
    try {
      const { coord } = await here();
      const l = quietSpots((await near('ziele', [coord], 12)).items, coord);
      out.innerHTML = l.length ? `<ul class="list">${l.map((p) => `<li><span class="lead-i">🌿</span><div><strong>${esc(p.name)}</strong><p>${esc(p.what || '')} · ${milesText(p.offKm)} away</p></div><a class="nav" ${navAttrs([p])} aria-label="Directions to ${esc(p.name)}">➤</a></li>`).join('')}</ul>` : 'I don’t know a quiet spot close by. A bench will do just fine.';
    } catch (err) { out.textContent = err instanceof Oops ? err.message : 'Something went wrong. Please try again.'; } finally { b.disabled = false; }
  });
  // Die Navigation öffnet sich über der Seite, dieses Blatt würde darunter offen bleiben.
  g.addEventListener('click', (e) => { if (e.target.closest('a.nav')) setTimeout(() => g.remove()); });
  anfang();
}

// ---------- Spiele ----------
function spiele() {
  const { g, zeige } = blatt('Games for the car');
  let deck = '';
  let karten = [];
  let feld = [];
  let hit = new Set();
  const auswahl = () => zeige(`<p class="eyebrow">Games for the car</p><h1>What shall we play?</h1><p>Whoever is driving plays by ear. The phone goes to someone else.</p><div class="btns"><button type="button" class="ghost" data-bingo>🔎 Road trip bingo</button>${Object.entries(DECKS).map(([k, d]) => `<button type="button" class="ghost" data-deck="${k}">${d.icon} ${d.label}</button>`).join('')}</div><button type="button" class="link" data-zu>Close</button>`);
  const karte = () => {
    const d = DECKS[deck];
    if (!karten.length) karten = shuffle(d.cards);
    const k = karten.pop();
    const [frage, antwort] = Array.isArray(k) ? k : d.secret ? ['Ready? Don’t let anyone peek.', k] : [k];
    zeige(`<p class="eyebrow">${d.icon} ${d.label}</p><p>${d.how}</p><h1 class="idea">${frage}</h1>${antwort ? `<p class="answer" hidden>${antwort}</p>` : ''}<div class="btns">${antwort ? `<button type="button" class="ghost" data-answer>${d.secret ? 'Show me the secret' : 'Show the answer'}</button>` : ''}<button type="button" class="go" data-next>Next one</button></div><button type="button" class="link" data-games>Other games</button>`);
  };
  const tafel = () => {
    feld = shuffle(BINGO).slice(0, 16); hit = new Set();
    zeige(`<p class="eyebrow">🔎 Road trip bingo</p><p data-wort role="status">Tap what you spot. Four in a row wins!</p><div class="bingo">${feld.map((x, i) => { const [e, ...w] = x.split(' '); return `<button type="button" aria-pressed="false" data-feld="${i}"><span>${e}</span>${w.join(' ')}</button>`; }).join('')}</div><div class="btns"><button type="button" class="ghost" data-bingo>New card</button></div><button type="button" class="link" data-games>Other games</button>`);
  };
  g.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-games')) auswahl();
    if (b.hasAttribute('data-bingo')) tafel();
    if (b.dataset.deck) { deck = b.dataset.deck; karten = []; karte(); }
    if (b.hasAttribute('data-next')) karte();
    if (b.hasAttribute('data-answer')) { const a = $('.answer', g); a.hidden = !a.hidden; b.textContent = a.hidden ? 'Show it again' : 'Hide it'; }
    if (b.dataset.feld) {
      const i = Number(b.dataset.feld);
      if (!hit.delete(i)) hit.add(i);
      b.setAttribute('aria-pressed', String(hit.has(i)));
      $('[data-wort]', g).textContent = hit.size === 16 ? 'The whole card! You spotted everything.' : bingo(hit) ? 'Bingo! Four in a row. Can you fill the whole card?' : 'Tap what you spot. Four in a row wins!';
    }
  });
  auswahl();
}
