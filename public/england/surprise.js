// Eine Überraschung auspacken: Umschlag antippen, Brief lesen, Stopps nach und nach aufdecken.
import { dateText, ENVELOPE, esc, fill, letterHtml, stopsHtml } from './letter.js';
import { installCard, linkManifest } from './install.js';
import { mediaUrl } from './media.js';
import { isoDay } from './core.js';
import { light, scene } from './scene.js';
import { change, cleanUrl, keep, nameCookie, read, write } from './store.js';
import { load, locked } from './surprise-core.js';

const $ = (s) => document.querySelector(s);
cleanUrl();
linkManifest();
document.body.dataset.light = light();
$('#scene').innerHTML = scene();
const gate = $('#gate');
const heim = '<p><a href="/england/">Go to my page</a></p>';
const sage = (titel, text, mehr = heim) => { gate.hidden = false; gate.innerHTML = `<div class="gate-in"><h1>${titel}</h1><p>${text}</p>${mehr}</div>`; };

function zeige(e, spielen = false) {
  gate.hidden = true;
  $('#out').innerHTML = `${letterHtml(e.gift, 'h1')}<div id="stops">${stopsHtml(e.gift, e.seen)}</div><div id="install"></div><p style="text-align:center"><a class="link" href="/england/">To my page</a></p>`;
  // Kam der Brief vor dem ersten Besuch, kennt der Bereich den Namen von hier.
  if (!read().name && e.gift.to) { write({ name: e.gift.to, from: e.gift.from }); nameCookie(); }
  installCard($('#install'), { small: Boolean(read().installLater), iphonePage: '/england/#install' });
  fill($('#out'), e.gift, mediaUrl, spielen);
}
$('#out').addEventListener('click', (ev) => {
  const n = ev.target.dataset.peek;
  if (n == null) return;
  const code = location.hash.slice(1);
  const e = (read().gifts || []).find((x) => x.code === code) || jetzt;
  e.seen = [...new Set([...(e.seen || []), Number(n)])];
  jetzt = e;
  change(code, { seen: e.seen });
  $('#stops').innerHTML = stopsHtml(e.gift, e.seen);
});

let jetzt = null;
async function los() {
  const code = location.hash.slice(1);
  $('#out').innerHTML = '';
  jetzt = (read().gifts || []).find((x) => x.code === code) || null;
  if (!jetzt) {
    sage('One moment …', 'Your surprise is on its way.', '');
    let g;
    try { g = await load(code); } catch { sage('You seem to be offline', 'Your surprise is still there.', '<button type="button" class="go">Try again</button>'); $('#gate .go').addEventListener('click', los); return; }
    if (code !== location.hash.slice(1)) return;
    if (!g) { sage('There’s nothing here', 'The link may be incomplete, or the surprise has expired.'); return; }
    jetzt = keep(code, g);
  }
  if (locked(jetzt.gift, isoDay(new Date()))) { sage('Not yet …', `This one opens on <strong>${dateText(jetzt.gift.opens)}</strong>. It’s safely kept on your page.`); return; }
  if (jetzt.opened) { zeige(jetzt); return; }
  gate.hidden = false;
  gate.innerHTML = `<div class="gate-in"><button type="button" class="envelope">${ENVELOPE}<h1>${jetzt.gift.to ? `For ${esc(jetzt.gift.to)}` : 'For you'}</h1>${jetzt.gift.from ? `<p>from ${esc(jetzt.gift.from)}</p>` : ''}<p class="eyebrow" style="color:var(--gold)">Tap to open</p></button></div>`;
  $('.envelope').addEventListener('click', (ev) => {
    ev.currentTarget.classList.add('open');
    change(code, { opened: true });
    setTimeout(() => { zeige(jetzt, true); scrollTo({ top: 0 }); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1300);
  }, { once: true });
}
addEventListener('hashchange', los);
los();
