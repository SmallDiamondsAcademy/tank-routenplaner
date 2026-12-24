// Baut lib/autobahn-daten.js (Lage der deutschen Autobahnen) aus einem OpenStreetMap-Auszug.
// Läuft bei GitHub, siehe .github/workflows/autobahnen.yml. Aufruf: node scripts/autobahnen-bauen.mjs <datei.geojsonseq>
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { zellenEntlang } from '../lib/autobahn-lage.js';

const netz = new Map();
for await (const roh of createInterface({ input: createReadStream(process.argv[2]) })) {
  const zeile = roh.replace(/^\x1e/, '').trim();
  if (!zeile) continue;
  const f = JSON.parse(zeile);
  if (f.geometry.type !== 'LineString') continue;
  for (const m of String(f.properties.ref || '').matchAll(/(?:^|;)\s*A\s?(\d{1,3})(?=\s*(?:;|$))/g)) {
    const road = `A${Number(m[1])}`;
    if (!netz.has(road)) netz.set(road, new Set());
    for (const c of zellenEntlang(f.geometry.coordinates)) netz.get(road).add(c);
  }
}
if (netz.size < 80) throw new Error(`Nur ${netz.size} Autobahnen gefunden, da stimmt etwas nicht.`);
const zeilen = [...netz].sort(([a], [b]) => a.slice(1) - b.slice(1)).map(([road, z]) => `  ${road}: '${[...z].sort().join('')}',`);
writeFileSync('lib/autobahn-daten.js', `// Automatisch gebaut von scripts/autobahnen-bauen.mjs, nicht von Hand ändern.
// © OpenStreetMap-Mitwirkende, ODbL. Stand ${new Date().toISOString().slice(0, 10)}. Format: siehe lib/autobahn-lage.js
export const AUTOBAHNEN = {
${zeilen.join('\n')}
};
`);
console.log(`${netz.size} Autobahnen, ${[...netz.values()].reduce((s, z) => s + z.size, 0)} Zellen`);
