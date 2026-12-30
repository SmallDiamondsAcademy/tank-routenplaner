// Choreografie zum Klavierstück: 110 Schläge je Minute, alle zwei Takte ein neuer Akkord. Zeit 0 = erster Akkord = Mitternacht.
// Reine Rechnung ohne Browser, damit sie sich prüfen lässt: score() → Raketen mit dem Zeitpunkt, an dem sie platzen.
export const BEAT = 60 / 110;
export const BAR = 4 * BEAT;
export const AUDIO_START = 1.68; // so lange ist die Aufnahme am Anfang still
export const at = (bar, beat = 0) => bar * BAR + beat * BEAT;
/** Bilder: [Name, von Takt, bis Takt]. Dazwischen gehört der Himmel dem Feuerwerk. */
export const SCENES = [['title', 0, 6], ['his', 8, 21], ['hers', 32, 46], ['both', 56, 71], ['finale', 89, 107], ['end', 107, Infinity]];
export const sceneAt = (t) => SCENES.find(([, a, b]) => t >= at(a) - (a ? 0.3 : 0) && t < at(b))?.[0] || '';
export const FINALE = at(88);
export const VOICE = at(96); // nur noch lange, leise Akkorde: Platz für eine Stimme
export const LENGTH = at(107);

const GOLD = ['#ffd98a', '#f4c25b', '#fff1c9'];
const BLAU = ['#5fb4ff', '#9fd8ff', '#fff1c9', '#58e0d0'];
const WARM = ['#ffb35c', '#ff9db4', '#ffe0a8', '#ff7f6b'];
const ALLE = ['#ffd98a', '#5fb4ff', '#ff9db4', '#8fe3c0', '#c9a6ff', '#ff8a5c', '#fff1c9'];

export function score(seed = 7) {
  let z = seed;
  const r = () => { z = (z * 1664525 + 1013904223) >>> 0; return z / 2 ** 32; };
  const eins = (l) => l[Math.floor(r() * l.length)];
  const out = [];
  let seite = 1;
  /** Während ein Bild zu sehen ist, platzt es darüber und an den Rändern. */
  const burst = (t, o = {}) => {
    const bild = ['his', 'hers', 'both'].includes(sceneAt(t));
    seite = -seite;
    out.push({ t, x: 0.5 + seite * (bild ? 0.16 + r() * 0.3 : 0.05 + r() * 0.36), y: bild ? 0.05 + r() * 0.16 : 0.12 + r() * 0.38, size: 1, bang: 0.12, kind: 'peony', colours: GOLD, ...o });
  };
  // Mitternacht: drei auf einmal, dann kracht es zwei Takte lang.
  burst(0, { x: 0.5, y: 0.24, size: 1.5, bang: 1, kind: 'willow', instant: true });
  burst(0.12, { x: 0.2, y: 0.34, size: 1.1, bang: 0.8, kind: 'peony', colours: ALLE, instant: true });
  burst(0.22, { x: 0.8, y: 0.32, size: 1.1, bang: 0.8, kind: 'peony', colours: ALLE, instant: true });
  for (let i = 3; i < 16; i++) burst(i * BEAT / 2, { kind: eins(['peony', 'crackle', 'ring', 'palm']), colours: ALLE, bang: 0.75 - i * 0.035, size: 0.9 + r() * 0.3, y: 0.08 + r() * 0.42 });
  // Leiser Anfang: auf jedem Akkord eine große goldene Weide, dazwischen ein Glitzern.
  for (let b = 2; b < 16; b += 2) { if (b !== 6) burst(at(b), { kind: 'willow', size: 1.2, bang: 0.16 }); burst(at(b + 1), { kind: 'glitter', size: 0.7, bang: 0.05 }); }
  burst(at(6), { shape: 'dino', x: 0.5, y: 0.36, size: 1.25, colours: BLAU, bang: 0.3 });
  // Hauptteil: vier Steigerungen.
  for (let b = 16; b < 88; b++) {
    const phase = b < 32 ? 1 : b < 56 ? 2 : b < 72 ? 3 : 4;
    const colours = b < 31 ? BLAU : b < 48 ? WARM : b < 72 ? [...BLAU, ...WARM] : ALLE;
    const akkord = b % 2 === 0;
    if (b === 30) { burst(at(b), { shape: 'cat', x: 0.5, y: 0.34, size: 1.25, colours: WARM, bang: 0.3 }); continue; }
    if (b === 31) continue; // die Katze darf ausglühen
    if (b === 72 || b === 80) { burst(at(b), { shape: 'year', x: 0.5, y: 0.3, size: 1.45, colours: GOLD, bang: 0.5 }); for (const s of [0.12, 0.88]) burst(at(b), { x: s, y: 0.52, kind: 'palm', colours: GOLD, bang: 0.2 }); continue; }
    const leise = phase === 4 ? 0.3 : 0.1 + phase * 0.02;
    burst(at(b), { kind: akkord ? eins(['willow', 'palm', 'double']) : eins(['peony', 'crackle']), size: akkord ? 1.2 : 1, colours: akkord && phase < 4 ? GOLD : colours, bang: leise * (akkord ? 1.5 : 1) });
    if (phase >= 3 && akkord) burst(at(b), { kind: 'peony', colours, bang: leise });
    burst(at(b, 2), { kind: eins(['peony', 'ring', 'double']), colours, bang: leise });
    if (phase >= 2) { burst(at(b, 1), { kind: eins(['glitter', 'peony']), size: 0.75, colours, bang: leise * 0.6 }); burst(at(b, 3), { kind: eins(['crackle', 'ring']), size: 0.8, colours, bang: leise * 0.6 }); }
    if (phase === 4) for (const s of [0.5, 1.5, 2.5, 3.5]) if (b >= 76 || s > 2) burst(at(b, s), { kind: eins(['peony', 'crackle', 'double', 'palm']), size: 0.85, colours, bang: leise * 0.7 });
    if (phase >= 3 && b % 4 === 3) for (let i = 0; i < 5; i++) out.push({ t: at(b, i * 0.5), comet: true, x: 0.1 + i * 0.2, y: 0.55, size: 1, bang: 0, colours: GOLD });
  }
  // Finale: Der ganze Himmel auf einmal, danach nur noch goldener Regen zum leisen Schluss.
  for (let i = 0; i < 8; i++) burst(at(86) + i * BEAT, { kind: eins(['crackle', 'palm', 'double']), colours: ALLE, size: 1.1, bang: 0.45 + i * 0.05, x: 0.12 + (i % 4) * 0.25, y: 0.1 + r() * 0.45 });
  for (let i = 0; i < 9; i++) burst(FINALE + (i % 3) * 0.09, { x: 0.14 + (i % 3) * 0.36, y: 0.12 + Math.floor(i / 3) * 0.2, kind: i % 2 ? 'willow' : 'crackle', colours: i % 2 ? GOLD : ALLE, size: 1.35, bang: i < 4 ? 1 : 0 });
  for (let b = 90; b < 104; b += 2) { burst(at(b), { kind: 'willow', size: 1.15, bang: 0.1, y: 0.08 + r() * 0.14 }); if (b < 97) burst(at(b + 1), { kind: 'glitter', size: 0.7, bang: 0.04 }); }
  return out.sort((a, b) => a.t - b.t);
}
