// Kopfbild: englische Hügel mit goldener Straße, Hecken, Eiche und Dorfkirche. Farben je nach Tageszeit (england.css, [data-light]).
export const light = (d = new Date()) => { const h = d.getHours(); return h < 5 || h >= 21 ? 'night' : h < 9 ? 'dawn' : h < 17 ? 'day' : 'dusk'; };
const sterne = Array.from({ length: 34 }, (_, i) => `<circle cx="${(i * 137) % 800}" cy="${(i * 53) % 170 + 8}" r="${i % 5 ? 0.9 : 1.6}"/>`).join('');
const baum = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-2 0h4l-1-20h-2z" fill="var(--trunk)"/><path d="M0-58c13-2 20 7 18 15 9 3 9 17-1 19-4 8-14 6-17 2-4 5-14 5-17-2-10-3-10-16-1-19-3-9 5-17 18-15z" fill="var(--tree)"/><path d="M4-55c10 0 14 7 13 13 7 4 5 13-2 15-3 4-8 4-11 2 7-8 7-21 0-30z" fill="var(--tree-2)"/></g>`;
const hecke = (d) => `<path d="${d}" fill="none" stroke="var(--tree)" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="1 4.4" opacity=".75"/>`;
const schaf = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse rx="5" ry="3.4" fill="var(--sheep)"/><circle cx="5" cy="-1.6" r="1.8" fill="#3a3a35"/><path d="M-2 3v2.6M2 3v2.6" stroke="#3a3a35" stroke-width=".9"/></g>`;

export const scene = () => `<svg class="scene" viewBox="0 0 800 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs>
    <linearGradient id="e-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--sky-1)"/><stop offset=".6" stop-color="var(--sky-2)"/><stop offset="1" stop-color="var(--sky-3)"/></linearGradient>
    <radialGradient id="e-glow"><stop offset="0" stop-color="var(--sun)" stop-opacity=".85"/><stop offset=".35" stop-color="var(--sun)" stop-opacity=".28"/><stop offset="1" stop-color="var(--sun)" stop-opacity="0"/></radialGradient>
    <linearGradient id="e-h1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--h1)"/><stop offset="1" stop-color="var(--h1b)"/></linearGradient>
    <linearGradient id="e-h2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--h2)"/><stop offset="1" stop-color="var(--h2b)"/></linearGradient>
    <linearGradient id="e-h3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--h3)"/><stop offset="1" stop-color="var(--h3b)"/></linearGradient>
    <linearGradient id="e-road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0c9"/><stop offset=".5" stop-color="#e9c97f"/><stop offset="1" stop-color="#bd9148"/></linearGradient>
  </defs>
  <rect width="800" height="420" fill="url(#e-sky)"/>
  <g class="stars" fill="#fff8e2">${sterne}</g>
  <circle class="glow" cx="560" cy="196" r="190" fill="url(#e-glow)"/><circle class="sun" cx="560" cy="196" r="27" fill="var(--sun)"/>
  <g class="cloud" fill="#fff" opacity="var(--cloud)"><path d="M90 92c4-16 26-20 34-8 10-9 28-4 28 9 14-1 18 13 6 16H84c-12-2-10-17 6-17z"/><path d="M640 62c3-11 18-14 24-5 7-6 20-3 20 6 10 0 12 10 4 12h-52c-9-2-7-13 4-13z"/></g>
  <g fill="none" stroke="var(--bird)" stroke-width="1.6" stroke-linecap="round"><path d="M424 104q6-7 11 0q5-7 11 0M462 88q4-5 8 0q4-5 8 0M452 122q4-5 7 0q4-5 7 0"/></g>
  <path d="M0 246c90-42 170-38 262-14s180-34 290-22 170 22 248-6v216H0z" fill="url(#e-h1)"/>
  <g transform="translate(214 226)" fill="var(--church)"><path d="M0 0v-17h9V0zM9 0v-10l11-6 11 6V0zM0-17l4.500-17 4.500 17z"/></g>
  ${baum(198, 229, 0.3)}${baum(252, 230, 0.34)}${baum(264, 233, 0.26)}
  <path d="M0 296c110-46 214-36 330-8s214-46 470-34v166H0z" fill="url(#e-h2)"/>
  ${hecke('M18 304C130 262 236 272 338 300')}${hecke('M560 268c60-9 140-14 236-10')}${hecke('M610 266c10 26 50 46 120 62')}
  ${schaf(642, 296)}${schaf(664, 302, 0.9)}${schaf(690, 294, 1.05)}${schaf(140, 306, 0.9)}${schaf(158, 311)}
  <path d="M0 372c150-64 290-52 420-26s236-28 380-34v108H0z" fill="url(#e-h3)"/>
  <path class="road" d="M452 236c-26 10-64 13-64 25s70 13 92 27-10 27-64 43-150 38-184 89h226c-6-42 24-62 58-82s34-42 0-56-84-14-84-25 28-12 30-21z" fill="url(#e-road)"/>
  ${baum(662, 342, 1.25)}${baum(724, 336, 0.8)}${baum(92, 366, 0.95)}
</svg>`;
