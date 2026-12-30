// Spricht die Ansagen der englischen Navigation einmalig vor und legt sie in public/england/voice/ ab. Läuft nur auf dem Rechner des
// Entwicklers, nie auf der Seite. Stimme: Kokoro-82M „bf_emma“ (hexgrad, Apache-2.0).
// Vorbereitung in einem leeren Ordner: npm i onnxruntime-node phonemizer kokoro-js kokoro-q8-shards, die sechs Teile von
// kokoro-q8-shards zu k.onnx zusammenfügen, bf_emma.bin aus kokoro-js/voices kopieren und vocab.json (Zeichentabelle „vocab“ aus
// der config.json des Modells) ablegen. ffmpeg mit libmp3lame muss da sein.
// Aufruf: node scripts/england-stimme.mjs <Ordner>
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CARRY, DISTANCES, TURNS } from '../public/england/voice-core.js';

const von = resolve(process.argv[2]);
const hole = createRequire(join(von, 'x.js'));
const ort = hole('onnxruntime-node');
const { phonemize } = await import(pathToFileURL(join(von, 'node_modules/phonemizer/dist/phonemizer.js')).href);
const nach = new URL('../public/england/voice/', import.meta.url).pathname;
const VOCAB = JSON.parse(readFileSync(join(von, 'vocab.json')));
const STIL = new Float32Array(new Uint8Array(readFileSync(join(von, 'bf_emma.bin'))).buffer);
const modell = await ort.InferenceSession.create(join(von, 'k.onnx'));
const RATE = 24000;

// Lautschrift von eSpeak in die Schreibweise, mit der das Modell gelernt hat.
const LAUTE = [['aɪ', 'I'], ['aʊ', 'W'], ['eɪ', 'A'], ['ɔɪ', 'Y'], ['əʊ', 'Q'], ['dʒ', 'ʤ'], ['tʃ', 'ʧ'], ['eə', 'ɛː'], ['ɪə', 'iə'], ['ɐ', 'ə'], ['r', 'ɹ'], ['ʲ', ''], ['x', 'k']];
async function laute(text) {
  const teile = text.split(/([.,])\s*/).filter(Boolean);
  let p = '';
  for (const t of teile) p += /^[.,]$/.test(t) ? `${t} ` : (await phonemize(t, 'en')).join(' ').trim();
  for (const [a, b] of LAUTE) p = p.replaceAll(a, b);
  return p.trim();
}
async function sprich(text) {
  const p = await laute(text);
  const ids = [...p].map((c) => { if (!(c in VOCAB)) throw new Error(`Laut ${c} fehlt: ${text} → ${p}`); return VOCAB[c]; });
  const { data } = Object.values(await modell.run({
    input_ids: new ort.Tensor('int64', BigInt64Array.from([0, ...ids, 0].map(BigInt)), [1, ids.length + 2]),
    style: new ort.Tensor('float32', STIL.slice(256 * ids.length, 256 * ids.length + 256), [1, 256]),
    speed: new ort.Tensor('float32', Float32Array.of(0.95), [1]),
  }))[0];
  let [a, b] = [0, data.length - 1];
  while (a < b && Math.abs(data[a]) < 0.006) a++;
  while (b > a && Math.abs(data[b]) < 0.006) b--;
  const x = data.slice(Math.max(0, a - 480), Math.min(data.length, b + 1200));
  // Alle Ansagen gleich laut (gemessen an den lauten Stellen), ohne zu übersteuern.
  const laut = [...x].map(Math.abs).sort((m, n) => n - m);
  const f = Math.min(0.95 / laut[0], 0.45 / laut[Math.floor(laut.length * 0.02)]);
  return mp3(x.map((v) => v * f));
}
function mp3(x) {
  const pcm = Buffer.alloc(x.length * 2);
  x.forEach((v, i) => pcm.writeInt16LE(Math.round(v * 32767), i * 2));
  return execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 's16le', '-ar', RATE, '-ac', 1, '-i', '-', '-c:a', 'libmp3lame', '-b:a', '40k', '-map_metadata', -1, '-f', 'mp3', '-'], { input: pcm });
}
const paket = async (name, saetze) => {
  const out = {};
  for (const [k, t] of Object.entries(saetze)) out[k] = (await sprich(t)).toString('base64');
  writeFileSync(join(nach, `${name}.json`), JSON.stringify(out));
  console.log(name, Object.keys(out).length);
};
const gross = (t) => t.replace(/^./, (c) => c.toUpperCase());

rmSync(nach, { recursive: true, force: true });
mkdirSync(nach, { recursive: true });
for (const [p, t] of Object.entries(TURNS)) {
  const s = { now: p === '10' ? 'You’re almost there.' : /^7|^9/.test(p) ? `${gross(t)}.` : `${gross(t)} now.` };
  if (p !== '10' && p !== '9') s['now+'] = `${gross(t)},`;
  for (const [k, d] of Object.entries(DISTANCES)) { s[k] = `In ${d}, ${t}.`; if (s['now+']) s[`${k}+`] = `In ${d}, ${t},`; }
  await paket(p, s);
}
const meilen = (v) => (v < 12 && v % 4 ? `${Math.floor(v / 4)} and ${['', 'a quarter', 'a half', 'three quarter'][v % 4]} miles` : `${v / 4} miles`);
await paket('talk', {
  go: 'Let’s go. Have a lovely drive.', end: 'You have arrived. Have a lovely time.', stop: 'You have arrived. Enjoy it, and take your time.',
  ...Object.fromEntries(CARRY.map((v) => [`c${v}`, `Carry on for ${meilen(v)}.`])),
});
const strassen = [...Array.from({ length: 99 }, (_, i) => [`A${i + 1}`, `A${i + 1}`]), ...[1, 3, 38, 48, 57, 58, 64, 66, 74].map((n) => [`A${n}M`, `A${n} M`]),
  ...[1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 18, 20, 23, 25, 26, 27, 32, 33, 40, 42, 45, 48, 49, 50, 53, 54, 55, 56, 57, 58, 60, 61, 62, 65, 66, 67, 69, 73, 74, 77, 80, 90].map((n) => [`M${n}`, `M${n}`])];
for (const [k, t] of strassen) writeFileSync(join(nach, `${k}.mp3`), await sprich(`onto the ${t}.`));
