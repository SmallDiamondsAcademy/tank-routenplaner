// Ladesäulen für „Laden und genießen“: liest das Ladesäulenregister der Bundesnetzagentur (Deutschland) und
// OpenStreetMap-Einträge (Nachbarländer) und fasst sie zu Standorten zusammen. Genutzt vom Monatslauf scripts/laden-bauen.mjs.
// Ein Standort ist [lat, lon, kW je Ladepunkt (höchste, 0 = unbekannt), Ladepunkte (0 = unbekannt), Betreiber].
import { inGb } from '../public/gb-core.js';

const zahl = (s) => {
  const n = parseFloat(String(s ?? '').trim().replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
const kwOk = (n) => (n >= 1 && n <= 1000 ? Math.round(n) : 0);
const r5 = (n) => Math.round(n * 1e5) / 1e5;
const imGebiet = (lat, lon) => (lat > 45 && lat < 58.5 && lon > 2 && lon < 18) || inGb([lon, lat]);
const kurz = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 48);

/** CSV mit Semikolon, auch mit Zeilenumbrüchen und Semikolons in Anführungszeichen. */
export function* csvZeilen(text) {
  let zeile = [];
  let feld = '';
  let zitat = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (zitat) {
      if (c !== '"') feld += c;
      else if (text[i + 1] === '"') { feld += '"'; i++; } else zitat = false;
    } else if (c === '"' && !feld) zitat = true;
    else if (c === ';') { zeile.push(feld); feld = ''; }
    else if (c === '\n') { zeile.push(feld.replace(/\r$/, '')); yield zeile; zeile = []; feld = ''; }
    else feld += c;
  }
  if (feld || zeile.length) yield [...zeile, feld];
}

/** Register als Text → { standorte, kopf }. Vor der Kopfzeile stehen dort einige Zeilen Erklärung. */
export function ausRegister(text) {
  const standorte = [];
  let kopf = null;
  let sp;
  for (const z of csvZeilen(text)) {
    if (!kopf) {
      if (!z.some((x) => /^Breitengrad/i.test(x.trim())) || !z.some((x) => /^Längengrad/i.test(x.trim()))) continue;
      kopf = z.map((x) => x.trim());
      const finde = (re) => kopf.findIndex((x) => re.test(x));
      sp = {
        lat: finde(/^Breitengrad/i), lon: finde(/^Längengrad/i), betreiber: finde(/^Betreiber/i), anzeige: finde(/^Anzeigename/i),
        status: finde(/^Status/i), punkte: finde(/^Anzahl Ladepunkte/i), leistung: finde(/^Nennleistung Ladeeinrichtung/i),
        stecker: kopf.flatMap((x, i) => (/^Nennleistung Stecker/i.test(x) ? [i] : [])),
      };
      continue;
    }
    const lat = zahl(z[sp.lat]);
    const lon = zahl(z[sp.lon]);
    if (!imGebiet(lat, lon)) continue;
    if (sp.status >= 0 && z[sp.status] && !/^in betrieb/i.test(z[sp.status].trim())) continue;
    const punkte = Math.max(1, Math.round(zahl(z[sp.punkte])));
    const jeStecker = sp.stecker.flatMap((i) => String(z[i] || '').split(/[;/|]/).map(zahl));
    // Ohne Angabe je Stecker: die Leistung der ganzen Säule auf ihre Ladepunkte verteilt, lieber zu wenig als zu viel versprochen.
    const kw = kwOk(Math.max(0, ...jeStecker)) || kwOk(zahl(z[sp.leistung]) / punkte);
    standorte.push([r5(lat), r5(lon), kw, punkte, kurz(z[sp.anzeige]) || kurz(z[sp.betreiber])]);
  }
  return { standorte, kopf };
}

/** OpenStreetMap-Eintrag → Standort oder null (nicht öffentlich, nur für Fahrräder, außer Betrieb). */
export function ausOsm(t = {}, lat, lon) {
  if (t.amenity !== 'charging_station' || !imGebiet(lat, lon)) return null;
  if (/^(private|no|employees|residents|permit)$/.test(t.access || '') || t.motorcar === 'no') return null;
  if (t.motorcar !== 'yes' && (t.bicycle === 'yes' || t.bicycle === 'designated' || t.hgv === 'only')) return null;
  const watt = (s) => Math.max(0, ...String(s).split(';').map((x) => (/\d\s*k\s*(w|va)/i.test(x) ? zahl(x) : zahl(x) >= 1000 ? zahl(x) / 1000 : zahl(x))));
  const kw = Math.max(0, ...Object.entries(t).filter(([k]) => /^socket:[^:]+:output$/.test(k) || k === 'charging_station:output' || k === 'maxpower').map(([, v]) => watt(v)));
  return [r5(lat), r5(lon), kwOk(kw), Math.min(200, Math.max(0, Math.round(zahl(t.capacity)))), kurz(t.brand || t.network || t.operator)];
}

const meter = (a, b) => Math.hypot((a[0] - b[0]) * 111000, (a[1] - b[1]) * 111000 * Math.cos((a[0] * Math.PI) / 180));

/** Säulen desselben Betreibers im Abstand bis `m` Meter sind ein Standort: höchste Leistung, Ladepunkte addiert. */
export function zusammenfassen(liste, m = 40) {
  const raster = new Map();
  const out = [];
  for (const s of [...liste].sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[4] < b[4] ? -1 : 1))) {
    const [x, y] = [Math.floor(s[1] * 1000), Math.floor(s[0] * 1000)];
    let da = null;
    for (let i = -1; i <= 1 && !da; i++) for (let j = -1; j <= 1 && !da; j++) da = (raster.get(`${x + i}_${y + j}`) || []).find((o) => o[4] === s[4] && meter(o, s) <= m);
    if (da) { da[2] = Math.max(da[2], s[2]); da[3] += s[3]; continue; }
    const neu = [...s];
    out.push(neu);
    const k = `${x}_${y}`;
    if (!raster.has(k)) raster.set(k, []);
    raster.get(k).push(neu);
  }
  return out;
}

/** `dazu` ohne alles, was höchstens `m` Meter neben einem Standort aus `basis` liegt (Grenzgebiete stehen in beiden Quellen). */
export function ohneDoppelte(basis, dazu, m = 80) {
  const raster = new Map();
  for (const s of basis) {
    const k = `${Math.floor(s[1] * 500)}_${Math.floor(s[0] * 500)}`;
    if (!raster.has(k)) raster.set(k, []);
    raster.get(k).push(s);
  }
  return dazu.filter((s) => {
    const [x, y] = [Math.floor(s[1] * 500), Math.floor(s[0] * 500)];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if ((raster.get(`${x + i}_${y + j}`) || []).some((o) => meter(o, s) <= m)) return false;
    return true;
  });
}
