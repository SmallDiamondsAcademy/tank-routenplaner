// Baut die Ladesäulen-Daten der App (public/laden/), einmal im Monat bei GitHub, siehe .github/workflows/ladesaeulen.yml.
// Aufruf: node scripts/laden-bauen.mjs <ordner> <register.csv> <stand JJJJ-MM-TT> <datei.geojsonseq> …
// Deutschland: Ladesäulenregister, Bundesnetzagentur.de, CC BY 4.0. Nachbarländer: © OpenStreetMap-Mitwirkende, ODbL.
import { createReadStream, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { ausOsm, ausRegister, ohneDoppelte, zusammenfassen } from '../lib/ladesaeulen.js';
import { kachel } from '../lib/orte.js';

const [ordner, registerDatei, stand, ...dateien] = process.argv.slice(2);

const roh = readFileSync(registerDatei);
let text;
try { text = new TextDecoder('utf-8', { fatal: true }).decode(roh); } catch { text = new TextDecoder('windows-1252').decode(roh); }
const { standorte, kopf } = ausRegister(text);
console.log('Spalten im Register:', kopf);
const de = zusammenfassen(standorte);
if (de.length < 20000) throw new Error(`Nur ${de.length} Standorte im Register gefunden, da stimmt etwas nicht. Die alten Daten bleiben.`);

const osm = [];
for (const datei of dateien) {
  const vorher = osm.length;
  for await (const zeile of createInterface({ input: createReadStream(datei) })) {
    const s = zeile.replace(/^\x1e/, '').trim();
    if (!s) continue;
    const f = JSON.parse(s);
    const punkte = [];
    const lauf = (c) => (typeof c[0] === 'number' ? punkte.push(c) : c.forEach(lauf));
    lauf(f.geometry.coordinates);
    const mitte = (i) => (Math.min(...punkte.map((p) => p[i])) + Math.max(...punkte.map((p) => p[i]))) / 2;
    const ort = ausOsm(f.properties, mitte(1), mitte(0));
    if (ort) osm.push(ort);
  }
  console.log(datei, osm.length - vorher);
}
const ausland = ohneDoppelte(de, zusammenfassen(osm));
if (ausland.length < 5000) throw new Error(`Nur ${ausland.length} Standorte in den Nachbarländern gefunden. Die alten Daten bleiben.`);

const alle = [...de, ...ausland];
const kacheln = new Map();
for (const s of alle.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
  const k = kachel(s[0], s[1]);
  if (!kacheln.has(k)) kacheln.set(k, []);
  kacheln.get(k).push(s);
}
rmSync(ordner, { recursive: true, force: true });
mkdirSync(ordner, { recursive: true });
for (const [k, l] of kacheln) writeFileSync(`${ordner}/${k}.json`, `[\n${l.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`);
writeFileSync(`${ordner}/index.json`, `${JSON.stringify({
  stand, quelle: 'Deutschland: Ladesäulenregister, Bundesnetzagentur.de, CC BY 4.0 (zusammengefasst). Nachbarländer: © OpenStreetMap-Mitwirkende, ODbL',
  anzahl: { register: de.length, osm: ausland.length },
  kacheln: Object.fromEntries([...kacheln].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, l]) => [k, l.length])),
}, null, 1)}\n`);
const anteil = (l, f) => `${Math.round((l.filter(f).length / l.length) * 100)} %`;
console.log({ register: de.length, osm: ausland.length, kacheln: kacheln.size, groessteKachel: Math.max(...[...kacheln.values()].map((l) => l.length)),
  leistungBekannt: { de: anteil(de, (s) => s[2]), osm: anteil(ausland, (s) => s[2]) }, schnell: { de: anteil(de, (s) => s[2] >= 50), osm: anteil(ausland, (s) => s[2] >= 50) } });
