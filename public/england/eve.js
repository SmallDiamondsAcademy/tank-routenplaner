// Kopfbild am Silvesterabend: vorn das alte Jahr in Gold mit dem Countdown, am Ende der Straße das neue, noch verschwommen.
// Je näher Mitternacht rückt, desto klarer wird es.
const z = (i, k) => { const q = Math.sin((i + 1) * k) * 43758.5; return q - Math.floor(q); };
const reihe = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const f1 = (x) => x.toFixed(1);

const sterne = reihe(90, (i) => `<circle cx="${f1(z(i, 12.9) * 1400 - 505)}" cy="${f1(z(i, 78.2) * 300)}" r="${(0.5 + z(i, 37.7) * 1.1).toFixed(2)}" opacity="${(0.25 + z(i, 5.3) * 0.65).toFixed(2)}"/>`);
/** Feuerwerk: Strahlen, die nach außen heller werden, mit Funken an den Spitzen. */
const stern = (x, y, r, farbe, takt, n = 22) => `<g transform="translate(${x} ${y})"><g class="eve-burst" style="animation-delay:-${takt}s" stroke="${farbe}" fill="${farbe}">${reihe(n, (i) => {
  const w = (i / n) * Math.PI * 2 + z(i, 3.1) * 0.12; const l = r * (0.78 + z(i, 9.7) * 0.22); const [c, s] = [Math.cos(w), Math.sin(w)];
  return `<path d="M${f1(c * r * 0.24)} ${f1(s * r * 0.24)}Q${f1(c * l * 0.7)} ${f1(s * l * 0.7)} ${f1(c * l)} ${f1(s * l + r * 0.09)}" fill="none" stroke-width="1.1" stroke-linecap="round" opacity=".75"/><circle cx="${f1(c * l)}" cy="${f1(s * l + r * 0.09)}" r="1.7" stroke="none"/><circle cx="${f1(c * l * 0.55)}" cy="${f1(s * l * 0.55)}" r=".9" stroke="none"/>`;
})}</g></g>`;
const funken = reihe(34, (i) => `<circle class="eve-spark" cx="${f1(z(i, 7.3) * 390)}" cy="${f1(360 + z(i, 21.7) * 170)}" r="${(0.7 + z(i, 4.4) * 1.5).toFixed(2)}" style="animation-delay:-${f1(z(i, 15.1) * 6)}s;animation-duration:${f1(3.5 + z(i, 2.9) * 3)}s"/>`);
const lichter = reihe(64, (i) => `<circle cx="${f1(z(i, 31.3) * 1300 - 455)}" cy="${f1(337 + z(i, 17.9) * 15)}" r="${(0.7 + z(i, 8.1)).toFixed(2)}" opacity="${(0.35 + z(i, 6.7) * 0.6).toFixed(2)}"/>`);

/** `alt` und `neu` sind die beiden Jahre. Die Uhr füllt der Aufrufer (.clock). */
export const eve = (neu, alt = neu - 1) => `<div class="eve"><svg viewBox="0 0 390 660" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
  <defs>
    <radialGradient id="ev-glow"><stop offset="0" stop-color="#ffe2a0" stop-opacity=".85"/><stop offset=".35" stop-color="#e8a75c" stop-opacity=".34"/><stop offset="1" stop-color="#e8a75c" stop-opacity="0"/></radialGradient>
    <linearGradient id="ev-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffbe6"/><stop offset=".32" stop-color="#f3d993"/><stop offset=".52" stop-color="#c8963f"/><stop offset=".6" stop-color="#f7e3ab"/><stop offset="1" stop-color="#b57f2f"/></linearGradient>
    <linearGradient id="ev-road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0c4"/><stop offset=".22" stop-color="#d9a955"/><stop offset=".6" stop-color="#6b5128"/><stop offset="1" stop-color="#1b1c1a"/></linearGradient>
    <linearGradient id="ev-land" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d3b3a"/><stop offset="1" stop-color="#081214"/></linearGradient>
    <linearGradient id="ev-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <mask id="ev-mirror" maskUnits="userSpaceOnUse" x="-100" y="512" width="600" height="60"><rect x="-100" y="512" width="600" height="52" fill="url(#ev-fade)"/></mask>
    <filter id="ev-blur" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="ev-soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.2"/></filter>
  </defs>
  <g fill="#fff6da">${sterne}</g>
  <g filter="url(#ev-soft)" opacity=".8">${stern(84, 250, 40, '#e9b7a6', 1.2, 18)}${stern(300, 236, 46, '#f1cf86', 3.4, 20)}</g>
  <ellipse class="eve-glow" cx="195" cy="318" rx="250" ry="130" fill="url(#ev-glow)"/>
  <g filter="url(#ev-blur)" class="eve-next"><text x="195" y="334" text-anchor="middle" font-size="92" fill="#fff0c2">${neu}</text></g>
  <path d="M-600 344C-300 322-120 340 40 334s120 8 155 6 110-14 210-6 320-16 600 6v340H-600z" fill="url(#ev-land)"/>
  <g fill="#ffd98c">${lichter}</g>
  <path d="M189 339h12C216 380 330 470 520 680H-130C60 470 174 380 189 339z" fill="url(#ev-road)"/>
  <path d="M195 344V680" stroke="#fff1c9" stroke-width="3" stroke-dasharray="3 7 6 11 11 17 18 26 30 40" opacity=".55" fill="none"/>
  <path d="M189 339C174 380 60 470-130 680M201 339C216 380 330 470 520 680" stroke="#ffe3a3" stroke-width="1.6" opacity=".7" fill="none"/>
  <g class="eve-now" font-size="164">
    <g mask="url(#ev-mirror)"><text x="195" y="0" text-anchor="middle" fill="#f3d993" transform="translate(0 512) scale(1 -.5)">${alt}</text></g>
    <ellipse cx="195" cy="514" rx="190" ry="9" fill="#000" opacity=".45"/>
    ${reihe(9, (i) => `<text x="195" y="${f1(512 - (8 - i) * 1.1)}" text-anchor="middle" fill="${i < 8 ? '#6d4a1b' : 'url(#ev-gold)'}" transform="translate(${f1((8 - i) * 0.9)} 0)">${alt}</text>`)}
  </g>
  ${stern(36, 300, 27, '#ffe6a8', 0.4, 16)}${stern(358, 292, 30, '#ffd0b5', 2.6, 16)}
  <g fill="#ffe9b0">${funken}</g>
</svg><div class="eve-clock"><div class="clock" role="timer"></div><p>until ${neu}</p></div></div>`;

/** Je weniger Zeit, desto schärfer: abends noch ganz weich, in den letzten Minuten schon fast zu lesen. */
export const blurFor = (ms) => 1.6 + 4.4 * Math.min(1, Math.max(0, ms) / (8 * 3600000)) ** 0.5;
export function focus(el, ms) { el.querySelector('#ev-blur feGaussianBlur')?.setAttribute('stdDeviation', blurFor(ms).toFixed(2)); }
