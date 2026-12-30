// Umschlag und Brief: gemeinsam für den Bereich selbst und die Seite, auf der eine Überraschung aufgeht.
import { hint, PLACES } from './core.js';
import { googleLink, navAttrs } from './nav-link.js';
import { OCCASIONS } from './surprise-core.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const ENVELOPE = `<div class="env" aria-hidden="true"><svg viewBox="0 0 330 220">
  <defs><linearGradient id="v-p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf3e1"/><stop offset="1" stop-color="#ead9b7"/></linearGradient><radialGradient id="v-s" cx=".38" cy=".32"><stop offset="0" stop-color="#f7e5b4"/><stop offset=".55" stop-color="#d3aa5c"/><stop offset="1" stop-color="#94692a"/></radialGradient></defs>
  <rect width="330" height="220" rx="9" fill="#d9c49a"/>
  <g class="sheet"><rect x="22" y="16" width="286" height="180" rx="4" fill="#fffdf7"/><path d="M52 52h226M52 74h226M52 96h160" stroke="#dcc794" stroke-width="2"/></g>
  <path d="M0 26v185a9 9 0 0 0 9 9h312a9 9 0 0 0 9-9V26L165 140z" fill="url(#v-p)"/><path d="M4 217L140 122M326 217L190 122" stroke="#d2b984" stroke-width="1.200"/>
  <path class="flap" d="M3 5a9 9 0 0 1 6-5h312a9 9 0 0 1 6 5L172 128q-7 5-14 0z" fill="#f3e6c9" stroke="#d2b984" stroke-width="1.200"/>
  <g class="seal"><circle cx="165" cy="124" r="29" fill="url(#v-s)"/><circle cx="165" cy="124" r="21" fill="none" stroke="#94692a" stroke-opacity=".5" stroke-width="1.500"/><path d="M165 136c-9-6-13-11-13-16 0-7 9-9 13-2 4-7 13-5 13 2 0 5-4 10-13 16z" fill="#7d5620" opacity=".75"/></g>
</svg></div>`;

export const letterHtml = (g, tag = 'h2') => `<article class="letter"><span class="occ">${OCCASIONS[g.occasion].icon}</span><${tag}>${g.to ? `${esc(g.to)}, ` : ''}${esc(g.to ? OCCASIONS[g.occasion].title.replace(/^A little/, 'a little') : OCCASIONS[g.occasion].title)}</${tag}>
  ${g.music ? '<div class="tune" data-music hidden></div>' : ''}${(g.pics || []).map((_, i) => `<figure class="pic" data-pic="${i}"><span>One moment …</span></figure>`).join('')}
  ${g.msg ? `<p class="words">${esc(g.msg)}</p>` : ''}${g.from ? `<p class="sign">${esc(g.from)}</p>` : ''}</article>`;

/** Stopps einer Überraschung. Geheime bleiben verdeckt, bis man sie einzeln aufdeckt (`seen` = aufgedeckte Nummern). */
export const stopsHtml = (g, seen = []) => (!g.stops.length ? '' : `<div class="card"><h2>${g.stops.length === 1 ? 'There’s a place in it' : `A route with ${g.stops.length} stops`}</h2>
  ${g.secret ? '<p class="lead">The stops are secret. Follow the way and find out, or peek if you can’t wait.</p>' : ''}
  <ol class="day">${g.stops.map((s, i) => {
    const zu = g.secret && !seen.includes(i);
    const p = PLACES[s.kind];
    return `<li><time>${i + 1}</time><div><strong>${zu ? `Surprise ${i + 1}` : `${p.icon} ${esc(s.name)}`}</strong><p${zu ? ' class="mask"' : ''}>${zu ? esc(hint(s.kind, s.name)) : p.label}</p>
      <p class="links"><a ${navAttrs([{ ...s, name: zu ? `surprise ${i + 1}` : s.name }])}>Take me there</a>${zu ? `<button type="button" data-peek="${i}">I’m here, show me</button>` : ''}</p></div></li>`;
  }).join('')}</ol>${g.stops.length > 1 ? `<a class="go" ${navAttrs(g.stops.map((s, i) => ({ ...s, name: g.secret && !seen.includes(i) ? `surprise ${i + 1}` : s.name })))}>Start the whole route</a><p>${googleLink(g.stops)}</p>` : ''}<p class="note">Please check opening times before you set off.</p></div>`);
/** Bilder und Musik nachladen. `hole(kennung)` liefert eine Adresse oder null. `spielen` = Musik gleich starten (nach einem Tipp). */
export async function fill(el, g, hole, spielen = false) {
  const m = el.querySelector('[data-music]');
  const musik = m && hole(g.music).then((url) => {
    if (!url) return;
    const a = document.createElement('audio');
    a.controls = true; a.src = url;
    m.replaceChildren(a); m.hidden = false;
    if (spielen) a.play().catch(() => { /* dann über den Abspielknopf */ });
  });
  await Promise.all([musik, ...[...el.querySelectorAll('[data-pic]')].map(async (f) => {
    const url = await hole(g.pics[f.dataset.pic]);
    if (!url) { f.innerHTML = '<span>This picture didn’t load. Please open the surprise again later.</span>'; return; }
    const i = new Image();
    i.alt = 'A picture for you'; i.src = url;
    f.replaceChildren(i);
  })]);
}
export const dateText = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
