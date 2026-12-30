// Spritpreise aller britischen Tankstellen aus dem amtlichen „Fuel Finder“ (gov.uk, Open Government Licence v3.0) → public/uk/sprit/.
// Die CSV-Datei erscheint zweimal am Tag. Läuft über .github/workflows/england-sprit.yml.
// Aufruf: node scripts/england-sprit-holen.mjs <ordner> <datei.csv>
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { kachelnAus } from '../lib/england-sprit.js';

const [ordner, datei] = process.argv.slice(2);
const { kacheln, outcodes, anzahl } = kachelnAus(readFileSync(datei, 'utf8'));
if (anzahl < 4000) throw new Error(`Nur ${anzahl} Tankstellen mit Preis, da stimmt etwas nicht. Die alten Daten bleiben.`);
rmSync(ordner, { recursive: true, force: true });
mkdirSync(ordner, { recursive: true });
const index = {};
for (const [k, l] of [...kacheln].sort(([a], [b]) => (a < b ? -1 : 1))) {
  index[k] = l.length;
  writeFileSync(`${ordner}/${k}.json`, `[\n${l.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`);
}
writeFileSync(`${ordner}/outcodes.json`, `${JSON.stringify(outcodes)}\n`);
writeFileSync(`${ordner}/index.json`, `${JSON.stringify({ stand: new Date().toISOString(), anzahl, kacheln: index })}\n`);
console.log(anzahl, 'Tankstellen in', kacheln.size, 'Kacheln,', Object.keys(outcodes).length, 'Postleitzahl-Gebiete');
