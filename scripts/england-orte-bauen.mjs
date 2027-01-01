// Baut die Kartendaten für /england: Läden zum gesunden Einkaufen (public/uk/orte/), Ausflugsziele (public/uk/ziele/) und
// Tankstellen (public/uk/tanken/, ohne Preise).
// Läuft monatlich bei GitHub (.github/workflows/england-karten.yml). Daten © OpenStreetMap-Mitwirkende, ODbL.
// Aufruf: node scripts/england-orte-bauen.mjs <ordner> <datei.geojsonseq>
import { createReadStream, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fame, placeKind, safeUrl, shopKind } from '../lib/england.js';
import { tile } from '../public/england/core.js';

const JE_ART = 40; // höchstens so viele Ziele je Art und Kachel, die bekanntesten zuerst
const [ordner, datei] = process.argv.slice(2);
const orte = new Map();
const ziele = new Map();
const tanken = new Map();
const plz = new Map(); // Postleitzahl-Gebiet („B15“) → Lagen, für die Ortssuche

function mitte(geometry) {
  let [w, s, e, n] = [180, 90, -180, -90];
  const lauf = (c) => {
    if (typeof c[0] === 'number') { w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]); } else c.forEach(lauf);
  };
  lauf(geometry.coordinates);
  return [(w + e) / 2, (s + n) / 2].map((x) => Math.round(x * 1e5) / 1e5);
}
const ohneLeere = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null && v !== false));
const lege = (m, k, x) => { if (!m.has(k)) m.set(k, []); m.get(k).push(x); };

for await (const roh of createInterface({ input: createReadStream(datei) })) {
  const zeile = roh.replace(/^\x1e/, '').trim();
  if (!zeile) continue;
  const f = JSON.parse(zeile);
  const t = f.properties;
  const gebiet = /^([A-Z]{1,2}\d[A-Z\d]?)\s*\d[A-Z]{2}$/i.exec(String(t['addr:postcode'] || '').trim());
  if (gebiet) { const o = gebiet[1].toUpperCase(); if (!plz.has(o)) plz.set(o, []); plz.get(o).push(mitte(f.geometry)); }
  if (t.amenity === 'fuel' && (t.brand || t.name || t.operator) && !/^(private|no)$/.test(t.access || '')) {
    const [lng, lat] = mitte(f.geometry);
    lege(tanken, tile(lat, lng), { id: f.id, name: String(t.brand || t.name || t.operator).slice(0, 60), lat, lng });
    continue;
  }
  const laden = shopKind(t);
  const ziel = laden ? null : placeKind(t);
  if (!laden && !ziel) continue;
  const [lng, lat] = mitte(f.geometry);
  const basis = {
    id: f.id, name: String(t.name).slice(0, 80), lat, lng, hours: String(t.opening_hours || '').slice(0, 200),
    web: safeUrl(t.website || t['contact:website']),
  };
  if (laden) {
    lege(orte, tile(lat, lng), ohneLeere({ ...basis, kind: laden, tel: String(t.phone || t['contact:phone'] || '').slice(0, 40), town: String(t['addr:city'] || t['addr:village'] || '').slice(0, 40), organic: /^(yes|only)$/.test(t.organic || '') }));
  } else {
    const fee = { no: 'no', donation: 'no', yes: 'yes' }[t.fee];
    lege(ziele, tile(lat, lng), ohneLeere({ ...basis, ...ziel, fee, fame: fame(t), info: String(t.description || '').slice(0, 160) }));
  }
}

function schreibe(name, m, mindestens) {
  const zahl = [...m.values()].reduce((n, l) => n + l.length, 0);
  if (zahl < mindestens) throw new Error(`Nur ${zahl} Einträge für ${name}, da stimmt etwas nicht. Die alten Daten bleiben.`);
  const ziel = `${ordner}/${name}`;
  rmSync(ziel, { recursive: true, force: true });
  mkdirSync(ziel, { recursive: true });
  const kacheln = {};
  for (const [k, l] of [...m].sort(([a], [b]) => (a < b ? -1 : 1))) {
    kacheln[k] = l.length;
    writeFileSync(`${ziel}/${k}.json`, `[\n${l.sort((a, b) => (a.id < b.id ? -1 : 1)).map((x) => JSON.stringify(x)).join(',\n')}\n]\n`);
  }
  writeFileSync(`${ziel}/index.json`, `${JSON.stringify({ stand: new Date().toISOString().slice(0, 10), anzahl: zahl, kacheln })}\n`);
  console.log(name, zahl, 'in', m.size, 'Kacheln');
}
for (const [k, l] of ziele) {
  const n = {};
  const da = new Set();
  ziele.set(k, l.sort((a, b) => (b.fame || 0) - (a.fame || 0)).filter((z) => {
    const sorte = z.kind === 'kinder' ? z.what : z.kids ? 'kids-museum' : z.kind; // jede Sorte für Kinder zählt für sich
    const name = `${z.kind}:${z.name.toLowerCase()}`; // Seen und Parks bestehen oft aus vielen Teilen
    if (da.has(name)) return false;
    da.add(name);
    n[sorte] = (n[sorte] || 0) + 1;
    return n[sorte] <= JE_ART;
  }));
}
schreibe('orte', orte, 1000);
schreibe('ziele', ziele, 3000);
schreibe('tanken', tanken, 4000);
// Mitte (Median) der bekannten Adressen eines Gebiets
const med = (l) => l.sort((a, b) => a - b)[Math.floor(l.length / 2)];
writeFileSync(`${ordner}/orte/outcodes.json`, `${JSON.stringify(Object.fromEntries([...plz].sort(([a], [b]) => (a < b ? -1 : 1)).map(([o, l]) => [o, [med(l.map((x) => x[1])), med(l.map((x) => x[0]))]])))}\n`);
