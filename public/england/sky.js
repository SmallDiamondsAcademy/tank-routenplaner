// Der Himmel: zeichnet, was score.js vorgibt. Leuchtspuren entstehen, weil jedes Bild das vorige nur etwas verblassen lässt.
const MAX = 1700;
const zu = (a, b) => a + Math.random() * (b - a);
const eins = (l) => l[Math.floor(Math.random() * l.length)];

/** Figur als Punktewolke, Mitte bei 0/0, Höhe ungefähr 1. */
function punkte(male, schritt = 5) {
  const c = document.createElement('canvas');
  c.width = 420; c.height = 300;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.lineWidth = 6; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = x.fillStyle = '#fff';
  male(x);
  const d = x.getImageData(0, 0, 420, 300).data;
  const out = [];
  for (let i = 0; i < 300; i += schritt) for (let j = 0; j < 420; j += schritt) if (d[(i * 420 + j) * 4 + 3] > 120) out.push([(j - 210) / 300, (i - 150) / 300]);
  return out;
}
const FIGUREN = {
  cat: () => punkte((x) => {
    x.beginPath(); x.moveTo(112, 118); x.lineTo(104, 32); x.lineTo(166, 72); x.quadraticCurveTo(210, 60, 254, 72); x.lineTo(316, 32); x.lineTo(308, 118); x.bezierCurveTo(342, 190, 290, 262, 210, 262); x.bezierCurveTo(130, 262, 78, 190, 112, 118); x.stroke();
    for (const a of [160, 260]) { x.beginPath(); x.ellipse(a, 148, 14, 19, 0, 0, 7); x.stroke(); x.beginPath(); x.ellipse(a, 148, 3, 13, 0, 0, 7); x.fill(); }
    x.beginPath(); x.moveTo(199, 186); x.lineTo(221, 186); x.lineTo(210, 199); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(210, 199); x.quadraticCurveTo(206, 222, 182, 218); x.moveTo(210, 199); x.quadraticCurveTo(214, 222, 238, 218); x.stroke();
    x.lineWidth = 4; for (const s of [-1, 1]) for (const [a, b] of [[178, 166], [196, 196], [214, 226]]) { x.beginPath(); x.moveTo(210 + s * 62, a); x.lineTo(210 + s * 164, b); x.stroke(); }
  }),
  dino: () => punkte((x) => {
    x.beginPath(); x.moveTo(20, 196); x.bezierCurveTo(62, 214, 82, 160, 134, 134); x.bezierCurveTo(178, 112, 222, 128, 246, 108); x.bezierCurveTo(266, 92, 262, 40, 312, 30); x.bezierCurveTo(362, 24, 392, 54, 384, 78); x.bezierCurveTo(378, 98, 330, 90, 318, 104);
    x.bezierCurveTo(302, 128, 312, 166, 282, 194); x.lineTo(284, 262); x.lineTo(246, 262); x.lineTo(240, 218); x.quadraticCurveTo(202, 230, 168, 218); x.lineTo(164, 262); x.lineTo(126, 262); x.lineTo(122, 208); x.bezierCurveTo(84, 226, 40, 230, 20, 196); x.stroke();
    x.beginPath(); x.arc(332, 56, 6, 0, 7); x.fill(); x.beginPath(); x.moveTo(346, 78); x.quadraticCurveTo(362, 80, 374, 72); x.stroke();
    for (const [a, b] of [[112, 136], [146, 114], [182, 104], [218, 100], [248, 82]]) { x.beginPath(); x.moveTo(a - 11, b + 4); x.lineTo(a - 3, b - 18); x.lineTo(a + 13, b - 2); x.stroke(); }
  }),
  year: (text) => punkte((x) => { x.font = '700 168px Fraunces, Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 5; x.strokeText(text, 210, 155, 410); }, 5),
};

export function sky(canvas, { score, year, bang = () => {} }) {
  const c = canvas.getContext('2d');
  let [w, h, i, letzt] = [0, 0, 0, null];
  let raketen = [];
  let funken = [];
  let blitze = [];
  const figur = {};
  const form = (n) => (figur[n] ||= FIGUREN[n](String(year)));

  function size() {
    const d = Math.min(2, devicePixelRatio || 1);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
    c.setTransform(d, 0, 0, d, 0, 0);
  }
  const massstab = () => Math.min(250, Math.max(150, Math.min(w, h * 0.7) * 0.44));
  const funke = (o) => { if (funken.length < MAX) funken.push({ t: 0, brake: 2, g: 46, thick: 1.6, glitter: false, ...o }); };
  const stern = (x, y, n, v, o) => { for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + zu(-0.06, 0.06); const s = v(k, a); funke({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, ...o(k) }); } };

  function platze(e) {
    const x = e.x * w; const y = e.y * h; const m = massstab() * e.size;
    const f = eins(e.colours); const f2 = eins(e.colours);
    blitze.push({ x, y, t: 0, r: m * (e.shape ? 2.1 : 1.7), f });
    if (e.bang) bang(e.bang, e.x * 2 - 1);
    if (e.shape) {
      const b = Math.min(m * 1.15, w * 0.62);
      for (const [px, py] of form(e.shape)) funke({ x, y, zx: x + px * b + zu(-1, 1), zy: y + py * b + zu(-1, 1), sx: x, sy: y, vx: zu(-7, 7), vy: zu(-4, 8), life: zu(3.4, 4.6), c: Math.random() < 0.75 ? f : f2, thick: 2, g: 34, glitter: true });
      return;
    }
    const kugel = () => m * 2 * (Math.sqrt(Math.random()) * 0.92 + 0.08);
    if (e.kind === 'willow') stern(x, y, 84, () => m * 1.75 * (0.35 + 0.65 * Math.sqrt(Math.random())), () => ({ c: Math.random() < 0.8 ? '#ffc766' : '#fff1c9', life: zu(2.6, 3.9), brake: 1.55, g: 62, thick: 1.5, glitter: true }));
    else if (e.kind === 'ring') stern(x, y, 46, () => m * 1.95 * zu(0.96, 1.02), () => ({ c: f, life: zu(1.2, 1.7) }));
    else if (e.kind === 'palm') stern(x, y, 14, () => m * zu(1.8, 2.3), () => ({ c: f, life: zu(1.9, 2.5), brake: 1.7, g: 70, thick: 3.4 }));
    else if (e.kind === 'double') { stern(x, y, 48, () => m * 2 * zu(0.88, 1), () => ({ c: f, life: zu(1.3, 1.9) })); stern(x, y, 30, () => m * zu(0.8, 0.98), () => ({ c: f2, life: zu(1.2, 1.7), thick: 2 })); }
    else if (e.kind === 'glitter') stern(x, y, 46, kugel, () => ({ c: '#fff6da', life: zu(1.4, 2.4), brake: 2.6, g: 26, thick: 1.2, glitter: true }));
    else stern(x, y, 78, kugel, (k) => ({ c: k % 3 ? f : f2, life: zu(1.1, 1.9), knister: e.kind === 'crackle' && k % 2 === 0 }));
  }
  const DAUER = 0.95;
  function starte(e) {
    if (e.instant) platze(e);
    else raketen.push({ e, t: 0, x0: e.x * w + zu(-34, 34), y0: h * 1.02 });
  }

  /** Ein Bild. `t` = Zeit im Stück in Sekunden. Steht die Musik, steht der Himmel. */
  function frame(t) {
    const s = letzt === null ? 0.016 : Math.min(0.06, Math.max(0, t - letzt));
    if (letzt !== null && t < letzt - 0.5) { i = 0; raketen = []; funken = []; blitze = []; }
    letzt = t;
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = `rgba(0,0,0,${1 - Math.exp(-s * 6.5)})`;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    while (i < score.length && score[i].t - (score[i].instant ? 0 : DAUER) <= t) { if (score[i].t > t - 1) starte(score[i]); i++; }

    blitze = blitze.filter((b) => (b.t += s) < 0.5);
    for (const b of blitze) {
      const g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      g.addColorStop(0, b.f); g.addColorStop(1, 'transparent');
      c.globalAlpha = Math.min(1, s * 7) * 0.5 * (1 - b.t / 0.5) ** 2;
      c.fillStyle = g; c.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }
    raketen = raketen.filter((r) => {
      const wo = (q) => { const f = 1 - (1 - Math.min(1, q / DAUER)) ** 2.1; return [r.x0 + (r.e.x * w - r.x0) * f, r.y0 + (r.e.y * h - r.y0) * f]; };
      const [ax, ay] = wo(r.t); r.t += s; const [bx, by] = wo(r.t);
      c.globalAlpha = 0.95; c.strokeStyle = '#ffe2a6'; c.lineWidth = r.e.comet ? 3.6 : 2.2;
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
      if (Math.random() < 0.55) funke({ x: bx, y: by, vx: zu(-12, 12), vy: zu(10, 40), c: '#ffc766', life: zu(0.25, 0.6), thick: 1, glitter: true });
      if (r.t < DAUER) return true;
      if (!r.e.comet) platze(r.e);
      return false;
    });
    const neu = [];
    const lebt = [];
    for (const f of funken) {
      f.t += s;
      if (f.t >= f.life) { if (f.knister) for (let k = 0; k < 3; k++) neu.push({ x: f.x, y: f.y, vx: zu(-90, 90), vy: zu(-90, 90), c: '#fffbe8', life: zu(0.12, 0.34), thick: 1.3, brake: 4 }); continue; }
      lebt.push(f);
      const ax = f.x; const ay = f.y;
      if (f.zx !== undefined && f.t < 2.1) {
        const e = 1 - (1 - Math.min(1, f.t / 0.75)) ** 3;
        f.x = f.sx + (f.zx - f.sx) * e; f.y = f.sy + (f.zy - f.sy) * e;
      } else {
        const b = Math.exp(-f.brake * s);
        f.vx *= b; f.vy = f.vy * b + f.g * s; f.x += f.vx * s; f.y += f.vy * s;
      }
      const rest = 1 - f.t / f.life;
      c.globalAlpha = Math.min(1, rest * 1.7) * (f.glitter && (rest < 0.62 || f.zx !== undefined) ? zu(0.3, 1) : 1);
      c.strokeStyle = f.c; c.lineWidth = f.thick * (0.55 + rest * 0.6);
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(f.x + 0.01, f.y); c.stroke();
    }
    funken = lebt;
    for (const n of neu) funke(n);
  }
  return { size, frame, count: () => funken.length, add(x, y) { starte({ t: 0, x: x / w, y: Math.min(0.6, y / h), size: 0.9, bang: 0.25, kind: eins(['peony', 'crackle', 'palm', 'willow']), colours: ['#ffd98a', '#5fb4ff', '#ff9db4', '#8fe3c0'] }); } };
}
