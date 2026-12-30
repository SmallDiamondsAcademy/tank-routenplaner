// CSV des britischen Fuel Finder lesen → Kacheln für den englischen Bereich.
import { tile } from '../public/england/core.js';

export function csv(text) {
  const out = [];
  let zeile = [];
  let feld = '';
  let q = false;
  const t = text.replace(/^\ufeff/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c !== '"') feld += c;
      else if (t[i + 1] === '"') { feld += '"'; i++; } else q = false;
    } else if (c === '"') q = true;
    else if (c === ',') { zeile.push(feld); feld = ''; }
    else if (c === '\n') { zeile.push(feld.replace(/\r$/, '')); out.push(zeile); zeile = []; feld = ''; }
    else feld += c;
  }
  if (feld || zeile.length) { zeile.push(feld); out.push(zeile); }
  return out;
}

const SORTEN = { E10: 'E10', E5: 'E5', B7: 'B7S', B7P: 'B7P' };
const klein = new Set(['and', 'of', 'the', 'on', 'at', 'in']);
/** „TESCO EXTRA, BIRMINGHAM“ → „Tesco Extra, Birmingham“; Kürzel wie BP, MFG, M6 bleiben. */
export function titel(s) {
  const x = String(s).replace(/\s+/g, ' ').trim();
  if (x !== x.toUpperCase()) return x;
  return x.split(' ').map((w, i) => (/^[A-Z]{1,3}\W?$/.test(w) && !/[AEIOU]/.test(w) ? w : /\d/.test(w) ? w : i && klein.has(w.toLowerCase()) ? w.toLowerCase() : w.toLowerCase().replace(/(^|[-(/])\p{L}/gu, (m) => m.toUpperCase()))).join(' ');
}
const inUK = (lat, lng) => lat > 49.8 && lat < 61 && lng > -8.7 && lng < 1.9;
/** Einige Betreiber vertauschen Länge und Breite. Nur übernehmen, was danach im Land liegt. */
export function lage(a, b) {
  const lat = Number(a);
  const lng = Number(b);
  if (!a || !b || Number.isNaN(lat) || Number.isNaN(lng)) return null;
  return inUK(lat, lng) ? [lat, lng] : inUK(lng, lat) ? [lng, lat] : null;
}
const r5 = (n) => Math.round(n * 1e5) / 1e5;

export function kachelnAus(text) {
  const [kopf, ...zeilen] = csv(text);
  const namen = kopf.map((k) => k.trim().toLowerCase());
  const spalte = (...enden) => {
    for (const e of enden) { const i = namen.findIndex((n) => n === e || n.endsWith(`.${e}`)); if (i >= 0) return i; }
    return -1;
  };
  const s = {
    id: spalte('node_id'), name: spalte('trading_name'), marke: spalte('brand_name'), plz: spalte('postcode'), lat: spalte('latitude'), lng: spalte('longitude'),
    autobahn: spalte('is_motorway_service_station'), zu: spalte('temporary_closure'), weg: spalte('permanent_closure'),
  };
  for (const k of ['id', 'name', 'plz', 'lat', 'lng']) if (s[k] < 0) throw new Error(`Spalte für „${k}“ fehlt. Vorhanden: ${namen.slice(0, 60).join(', ')}`);
  const preis = Object.fromEntries(Object.entries(SORTEN).map(([k, v]) => [k, spalte(`fuel_price.${v.toLowerCase()}`, v.toLowerCase())]));
  if (preis.E10 < 0 || preis.B7 < 0) throw new Error(`Preisspalten fehlen. Vorhanden: ${namen.slice(0, 60).join(', ')}`);
  const wahr = (z, i) => i >= 0 && /^(true|1|yes)$/i.test(z[i] || '');
  const kacheln = new Map();
  const plz = new Map();
  const da = new Set();
  for (const z of zeilen) {
    const ort = lage(z[s.lat], z[s.lng]);
    const id = (z[s.id] || '').slice(0, 12);
    if (!ort || !id || da.has(id) || wahr(z, s.zu) || wahr(z, s.weg)) continue;
    const preise = {};
    // Pence je Liter. Manche Betreiber melden Pfund (1,459) oder Zehntelpence (1459).
    for (const [k, i] of Object.entries(preis)) { let p = i < 0 ? NaN : Number(z[i]); if (p > 0.8 && p < 3.5) p *= 100; else if (p > 800 && p < 3500) p /= 10; if (p > 80 && p < 350) preise[k] = Math.round(p * 10) / 10; }
    const vorn = /^([A-Z]{1,2}\d[A-Z\d]?)\s*\d[A-Z]{2}$/i.exec((z[s.plz] || '').trim());
    if (vorn) { const o = vorn[1].toUpperCase(); if (!plz.has(o)) plz.set(o, []); plz.get(o).push(ort); }
    if (!Object.keys(preise).length) continue;
    da.add(id);
    const marke = titel(z[s.marke] || '');
    const name = titel(z[s.name] || '') || marke;
    const k = tile(...ort);
    if (!kacheln.has(k)) kacheln.set(k, []);
    kacheln.get(k).push([id, r5(ort[0]), r5(ort[1]), (marke && !name.toLowerCase().includes(marke.toLowerCase()) ? `${marke}, ${name}` : name).slice(0, 70), (z[s.plz] || '').toUpperCase().slice(0, 9), wahr(z, s.autobahn) ? 1 : 0, preise]);
  }
  for (const l of kacheln.values()) l.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  // Mitte (Median) der Tankstellen eines Gebiets: reicht als Startpunkt, wenn die Ortssuche die Postleitzahl nicht kennt.
  const med = (l) => l.sort((a, b) => a - b)[Math.floor(l.length / 2)];
  const outcodes = Object.fromEntries([...plz].sort(([a], [b]) => (a < b ? -1 : 1)).map(([o, l]) => [o, [r5(med(l.map((x) => x[0]))), r5(med(l.map((x) => x[1])))]]));
  return { kacheln, outcodes, anzahl: da.size };
}
