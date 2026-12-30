// Feuerwerk auf einer Zeichenfläche: Raketen steigen auf und platzen als Kugel, Ring, Goldregen oder Stern.
const FARBEN = ['#ffd98a', '#f4c25b', '#fff1c9', '#ff9db4', '#9fd0ff', '#c9a6ff', '#8fe3c0'];
const ARTEN = ['kugel', 'kugel', 'gold', 'gold', 'ring', 'stern'];
const BILD_MS = 1000 / 40; // 40 Bilder je Sekunde wirken weich und schonen den Akku
const FUNKEN_MAX = 900;
const zufall = (a, b) => a + Math.random() * (b - a);
const eins = (liste) => liste[Math.floor(Math.random() * liste.length)];

/**
 * @param canvas Zeichenfläche
 * @param {{pause: () => number, himmel: () => [number, number], davor?: (ctx: CanvasRenderingContext2D, s: number, b: number, h: number) => void}} opt
 *   pause = Sekunden bis zur nächsten Rakete, himmel = oberer und unterer Rand der Explosionen (0 bis 1), davor = zusätzlich zeichnen
 */
export function feuerwerk(canvas, { pause, himmel, davor }) {
  const ctx = canvas.getContext('2d');
  let [breite, hoehe, bild, zuletzt, warten] = [0, 0, 0, 0, 0.3];
  let raketen = [];
  let funken = [];
  let blitze = [];

  function groesse() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    [breite, hoehe] = [canvas.clientWidth, canvas.clientHeight];
    canvas.width = Math.round(breite * dpr);
    canvas.height = Math.round(hoehe * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function rakete(x = zufall(0.1, 0.9) * breite, y = zufall(...himmel()) * hoehe) {
    const dauer = zufall(0.8, 1.15);
    raketen.push({ x, y, von: Math.max(y + 60, hoehe * 0.62), seite: zufall(-26, 26), t: 0, dauer, farbe: eins(FARBEN) });
  }

  function platze({ x, y, farbe }) {
    const art = eins(ARTEN);
    const kraft = Math.min(260, Math.max(170, Math.min(breite, hoehe) * 0.42)) * zufall(0.8, 1.15);
    const zahl = Math.min(FUNKEN_MAX - funken.length, art === 'ring' ? 40 : 76);
    const zweite = art === 'gold' ? '#ffb84d' : eins(FARBEN);
    for (let i = 0; i < zahl; i += 1) {
      const w = (i / zahl) * Math.PI * 2 + zufall(-0.05, 0.05);
      let v = kraft;
      if (art === 'kugel' || art === 'gold') v *= Math.sqrt(Math.random()) * 0.95 + 0.08;
      else if (art === 'stern') v *= 0.45 + 0.55 * Math.abs(Math.cos(w * 2.5));
      else v *= zufall(0.92, 1);
      funken.push({
        x, y, vx: Math.cos(w) * v, vy: Math.sin(w) * v * (art === 'ring' ? 0.55 : 1),
        t: 0, dauer: art === 'gold' ? zufall(1.7, 2.6) : zufall(1, 1.7), bremse: art === 'gold' ? 1.7 : 2,
        farbe: i % 3 ? farbe : zweite, dick: zufall(1, 2), glitzert: art === 'gold', spur: [],
      });
    }
    blitze.push({ x, y, t: 0, r: kraft * 1.7, farbe });
  }

  function male(jetzt) {
    bild = requestAnimationFrame(male);
    const ms = jetzt - zuletzt;
    if (ms < BILD_MS - 2) return;
    zuletzt = jetzt;
    const s = Math.min(ms, 60) / 1000; // nach einer Pause nicht springen
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, breite, hoehe);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    davor?.(ctx, s, breite, hoehe);

    warten -= s;
    if (warten <= 0) { rakete(); warten = pause(); }

    blitze = blitze.filter((b) => (b.t += s) < 0.7);
    for (const b of blitze) {
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      g.addColorStop(0, b.farbe);
      g.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.34 * (1 - b.t / 0.7) ** 2;
      ctx.fillStyle = g;
      ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }

    raketen = raketen.filter((r) => {
      r.t += s;
      const wo = (t) => {
        const f = 1 - (1 - Math.min(1, Math.max(0, t / r.dauer))) ** 2;
        return [r.x + r.seite * (1 - f), r.von + (r.y - r.von) * f];
      };
      if (r.t >= r.dauer) { platze(r); return false; }
      for (let i = 0; i < 7; i += 1) {
        ctx.globalAlpha = 0.9 * (1 - i / 7);
        ctx.strokeStyle = i ? '#ffc766' : '#fff6da';
        ctx.lineWidth = 2.4 - i * 0.25;
        ctx.beginPath();
        ctx.moveTo(...wo(r.t - i * 0.03));
        ctx.lineTo(...wo(r.t - (i + 1) * 0.03));
        ctx.stroke();
      }
      return true;
    });

    funken = funken.filter((f) => {
      f.t += s;
      if (f.t >= f.dauer) return false;
      f.spur.push(f.x, f.y);
      if (f.spur.length > 10) f.spur.splice(0, 2);
      const halt = Math.exp(-f.bremse * s);
      f.vx *= halt;
      f.vy = f.vy * halt + 46 * s;
      f.x += f.vx * s;
      f.y += f.vy * s;
      const rest = 1 - f.t / f.dauer;
      ctx.globalAlpha = Math.min(1, rest * 1.6) * (f.glitzert && rest < 0.6 ? zufall(0.25, 1) : 1);
      ctx.strokeStyle = f.farbe;
      ctx.lineWidth = f.dick * (0.5 + rest * 0.6);
      ctx.beginPath();
      ctx.moveTo(f.spur[0], f.spur[1]);
      ctx.lineTo(f.x, f.y);
      ctx.stroke();
      return true;
    });
  }

  return {
    rakete,
    groesse,
    start() {
      if (bild) return;
      groesse();
      zuletzt = performance.now();
      bild = requestAnimationFrame(male);
    },
    stopp() {
      cancelAnimationFrame(bild);
      bild = 0;
      raketen = []; funken = []; blitze = [];
      ctx.clearRect(0, 0, breite, hoehe);
    },
  };
}
