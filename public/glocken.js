// Hinweistöne der Live-Fahrt: sanfte Glocken und Marimba im Stil der Goldroute-Musik (D-Dur-Pentatonik).
// Alles wird im Gerät erzeugt: keine Tondatei, funktioniert ohne Netz, keine Fremdrechte.

const A4 = 440, H4 = 493.88, D5 = 587.33, E5 = 659.26, FIS5 = 739.99, A5 = 880, H5 = 987.77, D6 = 1174.66;

// Je Anlass eine kleine Melodie: [Tonhöhe in Hz, Einsatz in Sekunden, Stärke 0–1].
// Einladendes steigt, Warnendes fällt. Der letzte Einsatz liegt unter 0,9 s, danach beginnt die Ansage.
export const KLAENGE = {
  vorschau: [[A4, 0, 0.8], [D5, 0.2, 0.9]],
  bald: [[A4, 0, 0.8], [D5, 0.19, 0.9], [FIS5, 0.38, 1]],
  jetzt: [[D5, 0, 0.9], [FIS5, 0.17, 0.9], [A5, 0.34, 1], [D5, 0.6, 0.8], [D6, 0.6, 1]],
  tempo: [[A5, 0, 1], [E5, 0.22, 1]],
  warnung: [[FIS5, 0, 1], [D5, 0.2, 0.9], [H4, 0.4, 0.9]],
  ankunft: [[D5, 0, 0.8], [A5, 0.2, 0.9], [FIS5, 0.4, 0.9]],
  nachtanken: [[E5, 0, 0.8], [H5, 0.2, 0.9]],
  an: [[D5, 0, 0.7], [A5, 0.15, 0.7]],
};

// Teiltöne einer Glocke: [Vielfaches, Lautstärke, Ausklang in Sekunden]. Hohe Anteile sind leise und
// verklingen schnell, sonst klingt es blechern. Der leicht verstimmte zweite Ton lässt sie schweben.
const TEILTOENE = [
  [1, 0.6, 1.5],
  [1.003, 0.24, 1.7],
  [0.5, 0.16, 0.5],
  [2, 0.17, 0.75],
  [3.01, 0.05, 0.28],
];
const ANSCHLAG_S = 0.008;
const LAUTSTAERKE = 0.62;

const ausgaenge = new WeakMap();

// Gemeinsamer Ausgang mit kurzem, weichem Nachhall. Wird je Tonausgabe nur einmal aufgebaut.
function ausgang(ctx) {
  if (ausgaenge.has(ctx)) return ausgaenge.get(ctx);
  const summe = ctx.createGain();
  summe.gain.value = LAUTSTAERKE;
  summe.connect(ctx.destination);
  const echo = ctx.createDelay(0.5);
  echo.delayTime.value = 0.13;
  const weich = ctx.createBiquadFilter();
  weich.type = 'lowpass';
  weich.frequency.value = 1400;
  const zurueck = ctx.createGain();
  zurueck.gain.value = 0.26;
  summe.connect(echo).connect(weich).connect(zurueck);
  zurueck.connect(echo);
  zurueck.connect(ctx.destination);
  ausgaenge.set(ctx, summe);
  return summe;
}

export function spieleKlang(ctx, name) {
  const ziel = ausgang(ctx);
  const start = ctx.currentTime + 0.05;
  for (const [hz, nach, staerke] of KLAENGE[name]) {
    const t = start + nach;
    for (const [faktor, laut, dauer] of TEILTOENE) {
      const osc = ctx.createOscillator();
      const huelle = ctx.createGain();
      osc.frequency.value = hz * faktor;
      huelle.gain.setValueAtTime(0, t);
      huelle.gain.linearRampToValueAtTime(laut * staerke, t + ANSCHLAG_S);
      huelle.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
      osc.connect(huelle).connect(ziel);
      osc.start(t);
      osc.stop(t + dauer + 0.02);
    }
  }
}
