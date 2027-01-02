// Schneefall über der App in der Weihnachtszeit und Eisglitzer im Januar, mit Schneeflocken-Knopf im Kopfbereich zum Ausschalten.
// In der Live-Fahrt schneit es nie: Dort darf nichts von der Straße ablenken.
import { SCHNEE_KEY, istSchneezeit, schneitEs, flockenZahl } from './schnee-core.js';

const BILD_MS = 1000 / 30; // 30 Bilder je Sekunde reichen und schonen den Akku
const wenigerBewegung = matchMedia('(prefers-reduced-motion: reduce)');
const dunkel = matchMedia('(prefers-color-scheme: dark)');

let canvas;
let ctx;
let kopf;
let flocken = [];
let breite = 0;
let hoehe = 0;
let bild = 0;
let zuletzt = 0;

function lies() {
  try { return localStorage.getItem(SCHNEE_KEY); } catch { return null; }
}

function merke(wahl) {
  try { localStorage.setItem(SCHNEE_KEY, wahl); } catch { /* ohne Speicher gilt die Wahl bis zum Neuladen */ }
}

function neueFlocke(oben) {
  const nah = Math.random(); // 0 = weit weg (klein, langsam), 1 = nah (groß, schnell)
  return {
    x: Math.random() * breite,
    y: oben ? -8 : Math.random() * hoehe,
    r: 1.1 + nah * 2.3,
    tempo: 22 + nah * 38,
    schwung: 8 + Math.random() * 16,
    phase: Math.random() * Math.PI * 2,
    deckung: 0.45 + nah * 0.45,
  };
}

function groesse() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const vorher = breite;
  breite = innerWidth;
  hoehe = innerHeight;
  canvas.width = Math.round(breite * dpr);
  canvas.height = Math.round(hoehe * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const zahl = flockenZahl(breite, hoehe);
  if (vorher) flocken.forEach((f) => { f.x *= breite / vorher; });
  while (flocken.length < zahl) flocken.push(neueFlocke(false));
  flocken.length = zahl;
}

function male(jetzt) {
  bild = requestAnimationFrame(male);
  const ms = jetzt - zuletzt;
  if (ms < BILD_MS - 2) return;
  zuletzt = jetzt;
  const s = Math.min(ms, 100) / 1000; // nach einer Pause nicht springen
  const kante = kopf.getBoundingClientRect().bottom;
  // Weiß sieht man nur auf dunklem Grund; auf Elfenbein fallen die Flocken in zartem Eisblau.
  // An Silvester rieselt Goldglitzer statt Schnee.
  if (document.documentElement.classList.contains('januar')) { glitzern(jetzt / 1000, s, kante); return; }
  const gold = document.documentElement.classList.contains('silvester');
  const unten = gold ? '#d3a23f' : dunkel.matches ? '#ffffff' : '#8fa9b8';
  ctx.clearRect(0, 0, breite, hoehe);
  for (let i = 0; i < flocken.length; i += 1) {
    let f = flocken[i];
    f.y += f.tempo * s;
    f.phase += s * 0.9;
    if (f.y > hoehe + 8) { f = neueFlocke(true); flocken[i] = f; }
    const imKopf = f.y < kante;
    ctx.globalAlpha = imKopf ? f.deckung : f.deckung * 0.6;
    ctx.fillStyle = !imKopf ? unten : gold ? '#ffe3a0' : '#ffffff';
    ctx.beginPath();
    ctx.arc(f.x + Math.sin(f.phase) * f.schwung, f.y, f.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Im Januar: Diamantstaub. Feine Eiskristalle schweben über dem Winterbild und funkeln, die Karten darunter bleiben frei. */
function glitzern(t, s, kante) {
  ctx.clearRect(0, 0, breite, hoehe);
  if (kante <= 0) return;
  for (let i = 0; i < flocken.length; i += 1) {
    const f = flocken[i];
    f.y += f.tempo * s * 0.3;
    if (f.y > kante) { f.y = -8; f.x = Math.random() * breite; }
    const x = f.x + Math.sin(f.phase + t * 0.4) * f.schwung;
    const funkeln = Math.max(0, Math.sin(f.phase * 7 + t * (0.7 + f.schwung / 16))) ** 10;
    const rand = Math.min(1, (kante - f.y) / 60);
    ctx.fillStyle = i % 3 ? '#ffffff' : '#ffe7b0';
    ctx.globalAlpha = rand * (0.28 + 0.72 * funkeln);
    ctx.beginPath();
    ctx.arc(x, f.y, f.r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    if (funkeln < 0.05) continue;
    const l = f.r * 3.4 * funkeln; // vierzackiger Lichtblitz
    const d = f.r * 0.3;
    ctx.beginPath();
    ctx.moveTo(x, f.y - l); ctx.lineTo(x + d, f.y - d); ctx.lineTo(x + l, f.y); ctx.lineTo(x + d, f.y + d);
    ctx.lineTo(x, f.y + l); ctx.lineTo(x - d, f.y + d); ctx.lineTo(x - l, f.y); ctx.lineTo(x - d, f.y - d);
    ctx.fill();
  }
}

function start() {
  if (bild) return;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'schnee';
    canvas.setAttribute('aria-hidden', 'true');
    ctx = canvas.getContext('2d');
    document.body.append(canvas);
    addEventListener('resize', () => { if (bild) groesse(); });
  }
  canvas.hidden = false;
  groesse();
  zuletzt = performance.now();
  bild = requestAnimationFrame(male);
}

function stopp() {
  cancelAnimationFrame(bild);
  bild = 0;
  if (canvas) canvas.hidden = true;
}

function setup() {
  const knopf = document.querySelector('#schnee-knopf');
  kopf = document.querySelector('.top');
  if (!knopf || !kopf || !istSchneezeit()) return;
  let wahl = lies();

  const anwenden = () => {
    const an = schneitEs(wahl, wenigerBewegung.matches);
    knopf.setAttribute('aria-pressed', String(an));
    const kleid = document.documentElement.classList;
    const was = kleid.contains('silvester') ? 'Feuerwerk und Goldglitzer' : kleid.contains('januar') ? 'Eisglitzer' : 'Schnee';
    knopf.title = `${was} ${an ? 'aus' : 'ein'}schalten`;
    knopf.setAttribute('aria-label', was);
    document.documentElement.classList.toggle('schneit', an);
    if (an && !document.body.classList.contains('live-on')) start();
    else stopp();
    window.dispatchEvent(new CustomEvent('tankplaner:schnee'));
  };

  knopf.hidden = false;
  knopf.addEventListener('click', () => {
    wahl = schneitEs(wahl, wenigerBewegung.matches) ? 'aus' : 'an';
    merke(wahl);
    anwenden();
  });
  wenigerBewegung.addEventListener('change', anwenden);
  window.addEventListener('tankplaner:live', anwenden);
  anwenden();
}

setup();
