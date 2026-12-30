// Ansagen der Navigation mit einer natürlichen, vorab aufgenommenen Stimme (voice-core.js, scripts/england-stimme.mjs). Kein fremder
// Dienst, nichts wird gesprochen verschickt. Klappt etwas nicht, spricht wie bisher die Stimme des Geräts.
import { needed } from './voice-core.js';

const RATE = 24000;
let ton; // ein einziges <audio>: Das iPhone erlaubt Ton nur einem Element, das beim Tippen angelaufen ist.
let nr = 0;
let url = '';
let vorher;
const roh = new Map(); // Paket oder Straße → Promise
const klang = new Map(); // 'Paket/Aufnahme' → Float32Array

function wav(teile) {
  const n = teile.reduce((a, t) => a + t.length, 0);
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  [0x52494646, 0, 0x57415645, 0x666d7420, 0, 0, 0, 0, 0, 0x64617461].forEach((x, i) => v.setUint32(i * 4, x));
  v.setUint32(4, 36 + n * 2, true); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); v.setUint32(40, n * 2, true);
  let o = 44;
  for (const t of teile) for (const x of t) { v.setInt16(o, Math.max(-1, Math.min(1, x)) * 32767, true); o += 2; }
  return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }));
}
function spiele(teile) {
  const alt = url;
  url = wav(teile);
  ton.src = url;
  if (alt) URL.revokeObjectURL(alt);
  return ton.play();
}
const sitzung = (type) => { try { if (navigator.audioSession) { vorher ??= navigator.audioSession.type; navigator.audioSession.type = type; } } catch { /* älteres iPhone */ } };

/** Direkt beim Tippen auf „Start“ aufrufen, sonst bleibt das iPhone stumm. */
export function wake() {
  sitzung('playback'); // auch hörbar, wenn das iPhone auf lautlos steht
  ton ||= new Audio();
  spiele([new Float32Array(RATE / 20)]).catch(() => { /* dann spricht das Gerät */ });
  if ('speechSynthesis' in window) speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(' '), { volume: 0 }));
  hol('talk').catch(() => {});
}
function hol(name) {
  if (!roh.has(name)) {
    const strasse = /^[AM]/.test(name);
    roh.set(name, fetch(`/england/voice/${name}.${strasse ? 'mp3' : 'json'}`, { signal: AbortSignal.timeout(20000) }).then((r) => { if (!r.ok) throw new Error('nicht da'); return strasse ? r.arrayBuffer() : r.json(); }).catch((e) => { roh.delete(name); throw e; }));
  }
  return roh.get(name);
}
/** Alles für diese Strecke schon beim Start laden, damit unterwegs auch ohne Netz angesagt wird. */
export const prepare = (steps) => { const { packs, roads } = needed(steps); for (const x of [...packs, ...roads]) hol(x).catch(() => {}); };

async function aufnahme([paket, name]) {
  const key = `${paket}/${name}`;
  if (!klang.has(key)) {
    const d = await hol(paket === 'road' ? name : paket);
    const bytes = paket === 'road' ? d.slice(0) : Uint8Array.from(atob(d[name]), (c) => c.charCodeAt(0)).buffer;
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    klang.set(key, (await new O(1, 1, RATE).decodeAudioData(bytes)).getChannelData(0));
  }
  return klang.get(key);
}
// Ersatz: die beste britische Stimme, die das Gerät dem Browser gibt.
const GUT = /premium|enhanced|natural|siri|google|serena|kate|stephanie|martha/i;
function geraet(text) {
  if (!text || !('speechSynthesis' in window)) return;
  const v = speechSynthesis.getVoices().filter((x) => /^en[-_]GB/i.test(x.lang));
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-GB';
  const b = v.find((x) => GUT.test(x.name)) || v[0];
  if (b) u.voice = b;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
/** `clips` = [[Paket, Aufnahme], …], `text` = dasselbe als Text für den Ersatz. Eine neue Ansage löst die alte ab. */
export async function say(clips, text) {
  const meine = ++nr;
  try {
    let frist;
    const teile = await Promise.race([Promise.all(clips.map(aufnahme)), new Promise((_, no) => { frist = setTimeout(() => no(new Error('zu spät')), 2500); })]).finally(() => clearTimeout(frist));
    if (meine !== nr) return;
    if (!ton) throw new Error('kein Ton');
    window.speechSynthesis?.cancel();
    await spiele(teile);
  } catch (e) { if (meine === nr && e?.name !== 'AbortError') geraet(text); }
}
export function hush() { nr++; ton?.pause(); window.speechSynthesis?.cancel(); }
/** Navigation zu Ende: Ton freigeben, damit Musik auf dem Handy wieder normal läuft. */
export function rest() { hush(); if (vorher !== undefined) { sitzung(vorher); vorher = undefined; } }
