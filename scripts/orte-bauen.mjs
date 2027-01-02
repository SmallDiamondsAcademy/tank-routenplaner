// Baut aus OpenStreetMap-Auszügen die Kartendaten der App (public/orte/): Hofläden, Hofautomaten, Imkereien,
// Manufakturen und Wochenmärkte, dazu die Ausflugsziele der Genussrouten (public/ziele/), Essen und Feierabend (public/einkehr/). Läuft einmal im Monat bei GitHub, siehe .github/workflows/kartendaten.yml.
// Aufruf: node scripts/orte-bauen.mjs <ordner-orte> <ordner-ziele> <datei.geojsonseq> …
// Mit GEBIET=gb nur Großbritannien (dazu die Standorte der Tankstellen in public/tanken/), sonst das Festland. Der jeweils andere Teil bleibt, wie er ist.
// Daten © OpenStreetMap-Mitwirkende, ODbL.
import { createReadStream, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { artAus, ergaenzeZeiten, FELDER, kachel } from '../lib/orte.js';
import { zahlungAusOsm } from '../public/zahlung.js';
import { istZiel, ZIEL_FELDER } from '../lib/ausflug.js';
import { keinMarktGb } from '../lib/gb.js';
import { EINKEHR_FELDER, auswahl, einkehrArt } from '../lib/einkehr.js';
import { haversineKm } from '../lib/geo.js';

const GB = process.env.GEBIET === 'gb';
// Westlich von 2° Ost liegt in unserem Gebiet nur Großbritannien.
const istGbKachel = (k) => Number(k.split('_')[0]) < 2;

const [ordnerOrte, ordnerZiele, ...dateien] = process.argv.slice(2);
// Wer nicht erscheinen möchte: Kennung hier eintragen, z. B. "node-123".
const ausnahmen = new Set(existsSync('scripts/orte-ausnahmen.json') ? JSON.parse(readFileSync('scripts/orte-ausnahmen.json', 'utf8')) : []);

// Erzeuger, die in OpenStreetMap fehlen, von Hand ergänzt (Angaben von der Webseite des Betriebs). Kennung „zusatz-<nummer>“.
const zusatz = JSON.parse(readFileSync(new URL('./orte-zusatz.json', import.meta.url), 'utf8'));

// Zeiten von den Webseiten der Betriebe (scripts/zeiten-holen.mjs).
const zeiten = existsSync('scripts/orte-zeiten.json') ? JSON.parse(readFileSync('scripts/orte-zeiten.json', 'utf8')) : {};

const orte = new Map();
const ziele = new Map();
const siedlungen = [];
const einkehr = new Map();
const tanken = [];
const raststaetten = [];

// osmium: n123, w123, a246 (Fläche: gerade = Weg × 2, ungerade = Relation × 2 + 1)
function kennung(id) {
  const n = Number(id.slice(1));
  if (id[0] === 'n') return `node-${n}`;
  if (id[0] === 'w') return `way-${n}`;
  return n % 2 ? `relation-${(n - 1) / 2}` : `way-${n / 2}`;
}

function mitte(geometry) {
  let [w, s, e, n] = [180, 90, -180, -90];
  const lauf = (c) => {
    if (typeof c[0] === 'number') { w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]); } else c.forEach(lauf);
  };
  lauf(geometry.coordinates);
  return [(w + e) / 2, (s + n) / 2].map((x) => Math.round(x * 1e5) / 1e5);
}

for (const datei of dateien) {
  for await (const roh of createInterface({ input: createReadStream(datei) })) {
    const zeile = roh.replace(/^\x1e/, '').trim();
    if (!zeile) continue;
    const f = JSON.parse(zeile);
    const t = f.properties;
    const [lon, lat] = mitte(f.geometry);
    if (/^(city|town|village|suburb)$/.test(t.place || '') && f.geometry.type === 'Point' && t.name) siedlungen.push({ name: t.name, lat, lon });
    if (GB !== istGbKachel(kachel(lat, lon))) continue;
    const art = GB && keinMarktGb(t) ? null : artAus(t);
    const id = kennung(f.id);
    if (GB && t.highway === 'services') raststaetten.push([lon, lat]);
    if (GB && t.amenity === 'fuel') {
      const name = t.brand || t.name || t.operator;
      if (name && !/^(private|no)$/.test(t.access || '') && t.hgv !== 'only') {
        tanken.push([id, lat, lon, String(name).slice(0, 60), [t['addr:postcode'], t['addr:city']].filter(Boolean).join(' ').slice(0, 60)]);
      }
      continue;
    }
    if (istZiel(t, f.id[0] === 'n', GB) && !ausnahmen.has(id)) {
      const tags = {};
      for (const k of ZIEL_FELDER) if (t[k]) tags[k] = String(t[k]).slice(0, k === 'description' ? 160 : 250);
      ziele.set(id, [id, lat, lon, tags]);
    }
    if (einkehrArt(t) && !ausnahmen.has(id)) {
      const tags = {};
      for (const k of EINKEHR_FELDER) if (t[k]) tags[k] = String(t[k]).slice(0, 200);
      einkehr.set(id, [id, lat, lon, tags]);
    }
    if (!art || ausnahmen.has(id) || t.access === 'private') continue;
    const tags = {};
    for (const k of FELDER) if (t[k]) tags[k] = String(t[k]).slice(0, k === 'description' ? 200 : 250);
    orte.set(id, { art, daten: [id, lat, lon, tags] });
  }
}
if (orte.size < (GB ? 1000 : 5000)) throw new Error(`Nur ${orte.size} Orte gefunden, da stimmt etwas nicht. Die alten Daten bleiben.`);
if (ziele.size < 5000) throw new Error(`Nur ${ziele.size} Ausflugsziele gefunden, da stimmt etwas nicht. Die alten Daten bleiben.`);

if (einkehr.size < 5000) throw new Error(`Nur ${einkehr.size} Gasthäuser gefunden, da stimmt etwas nicht. Die alten Daten bleiben.`);

// Kommt ein ergänzter Betrieb später auch in OpenStreetMap vor (gleiche Hausnummer, höchstens rund 100 m entfernt), bleibt nur unser Eintrag.
for (const daten of GB ? [] : zusatz) {
  const [id, lat, lon, tags] = daten;
  for (const [k, { art, daten: [, la, lo, t] }] of orte) {
    if (art !== 'markt' && Math.abs(la - lat) < 0.001 && Math.abs(lo - lon) < 0.0015
      && t['addr:street'] === tags['addr:street'] && t['addr:housenumber'] === tags['addr:housenumber']) orte.delete(k);
  }
  if (!ausnahmen.has(id)) orte.set(id, { art: artAus(tags), daten });
}

// Ohne Ort im Eintrag: die nächste Ortschaft bis 6 km dazuschreiben, damit man weiß, wo das ist.
const raster = new Map();
for (const p of siedlungen) {
  const k = `${Math.floor(p.lon * 10)}_${Math.floor(p.lat * 10)}`;
  if (!raster.has(k)) raster.set(k, []);
  raster.get(k).push(p);
}
function naechsteOrtschaft(lat, lon) {
  let best = null;
  const kx = 111 * Math.cos((lat * Math.PI) / 180);
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) {
    for (const p of raster.get(`${Math.floor(lon * 10) + x}_${Math.floor(lat * 10) + y}`) || []) {
      const d = Math.hypot((p.lon - lon) * kx, (p.lat - lat) * 111);
      if (d < 6 && (!best || d < best.d)) best = { d, name: p.name };
    }
  }
  return best?.name;
}

const kacheln = new Map(siedlungen.map((p) => [kachel(p.lat, p.lon), []])); // auch leere Kacheln gelten als abgedeckt
const anzahl = {};
const mit = {};
for (const [, { art, daten }] of [...orte].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const [, lat, lon, tags] = daten;
  if (!tags['addr:city'] && !tags['addr:place']) { const n = naechsteOrtschaft(lat, lon); if (n) tags.nahe = n; }
  ergaenzeZeiten(daten[0], tags, zeiten);
  const k = kachel(lat, lon);
  if (!kacheln.has(k)) kacheln.set(k, []);
  kacheln.get(k).push(daten);
  anzahl[art] = (anzahl[art] || 0) + 1;
  const m = (mit[art] ||= { zeiten: 0, telefon: 0, email: 0, webseite: 0, zahlung: 0 });
  if (tags.opening_hours) m.zeiten++;
  if (tags.phone || tags['contact:phone'] || tags.mobile || tags['contact:mobile']) m.telefon++;
  if (tags.email || tags['contact:email']) m.email++;
  if (tags.website || tags['contact:website']) m.webseite++;
  if (zahlungAusOsm(tags)) m.zahlung++;
}

// Kacheln und Angaben des anderen Gebiets aus dem letzten Lauf behalten.
function schreibe(ordner, neu, angaben) {
  const alt = existsSync(`${ordner}/index.json`) ? JSON.parse(readFileSync(`${ordner}/index.json`, 'utf8')) : { kacheln: {} };
  const kacheln = new Map(neu);
  for (const [k, zahl] of Object.entries(alt.kacheln)) if (istGbKachel(k) !== GB) kacheln.set(k, zahl ? JSON.parse(readFileSync(`${ordner}/${k}.json`, 'utf8')) : []);
  const { kacheln: _, gb, ...festland } = alt;
  const heute = { stand: new Date().toISOString().slice(0, 10), ...angaben };
  rmSync(ordner, { recursive: true, force: true });
  mkdirSync(ordner, { recursive: true });
  for (const [k, liste] of kacheln) if (liste.length) writeFileSync(`${ordner}/${k}.json`, `[\n${liste.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`);
  const sortiert = [...kacheln].sort(([a], [b]) => (a < b ? -1 : 1));
  writeFileSync(`${ordner}/index.json`, `${JSON.stringify({
    ...(GB ? festland : heute), quelle: '© OpenStreetMap-Mitwirkende, ODbL', ...(GB ? { gb: heute } : gb ? { gb } : {}),
    kacheln: Object.fromEntries(sortiert.map(([k, l]) => [k, l.length])),
  }, null, 1)}\n`);
}

const zielKacheln = new Map(siedlungen.map((p) => [kachel(p.lat, p.lon), []]));
for (const [, daten] of [...ziele].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const k = kachel(daten[1], daten[2]);
  if (!zielKacheln.has(k)) zielKacheln.set(k, []);
  zielKacheln.get(k).push(daten);
}
schreibe(ordnerOrte, kacheln, { anzahl, mit });
schreibe(ordnerZiele, zielKacheln, { anzahl: ziele.size });
const einkehrKacheln = new Map(siedlungen.map((p) => [kachel(p.lat, p.lon), []]));
const gewaehlt = auswahl(einkehr.values()).sort(([a], [b]) => (a < b ? -1 : 1));
for (const daten of gewaehlt) {
  const k = kachel(daten[1], daten[2]);
  if (!einkehrKacheln.has(k)) einkehrKacheln.set(k, []);
  einkehrKacheln.get(k).push(daten);
}
schreibe(ordnerOrte.replace(/orte\/?$/, 'einkehr'), einkehrKacheln, { anzahl: gewaehlt.length });
console.log(`${gewaehlt.length} von ${einkehr.size} Gasthäusern, Theatern, Kinos, Thermen`);
if (GB) {
  if (tanken.length < 4000) throw new Error(`Nur ${tanken.length} Tankstellen gefunden, da stimmt etwas nicht.`);
  // Fünftes Feld 1 = an einer Autobahn-Raststätte (dort ist Sprit deutlich teurer).
  const ordner = ordnerOrte.replace(/orte\/?$/, 'tanken');
  const k = new Map();
  for (const [id, lat, lon, name, ort] of tanken.sort(([a], [b]) => (a < b ? -1 : 1))) {
    const key = kachel(lat, lon);
    if (!k.has(key)) k.set(key, []);
    k.get(key).push([id, lat, lon, name, ort, raststaetten.some((p) => haversineKm(p, [lon, lat]) < 0.5) ? 1 : 0]);
  }
  schreibe(ordner, k, { anzahl: tanken.length });
  console.log(`${tanken.length} Tankstellen, ${raststaetten.length} Raststätten`);
}
console.log(anzahl, mit, `${ziele.size} Ausflugsziele`, `${kacheln.size} Kacheln`);
