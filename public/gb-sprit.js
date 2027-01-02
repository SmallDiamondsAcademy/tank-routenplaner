// Echte Spritpreise in Großbritannien: liest im Browser die amtliche Liste (Fuel Finder, über functions/api/gb-preise.js) und
// behält die Tankstellen nahe der Strecke. Nur innerhalb Großbritanniens verfügbar, sonst bleibt die Liste leer.
import { inGb } from './gb-core.js';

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

const MAX_TAGE = 45;
const SORTEN = { E10: 'E10', E5: 'E5', B7: 'B7S', B7P: 'B7P' };
const klein = new Set(['and', 'of', 'the', 'on', 'at', 'in']);
/** „TESCO EXTRA, BIRMINGHAM“ → „Tesco Extra, Birmingham“; Kürzel wie BP, MFG, M6 bleiben. */
export function titel(s) {
  const x = String(s).replace(/\s+/g, ' ').trim();
  if (x !== x.toUpperCase()) return x;
  return x.split(' ').map((w, i) => (w === 'ST' ? 'St' : /^[A-Z]{1,3}\W?$/.test(w) && !/[AEIOU]/.test(w) ? w : /\d/.test(w) ? w : i && klein.has(w.toLowerCase()) ? w.toLowerCase() : w.toLowerCase().replace(/(^|[-(/])\p{L}/gu, (m) => m.toUpperCase()))).join(' ');
}
const inUK = (lat, lng) => lat > 49.8 && lat < 61 && lng > -8.7 && lng < 1.9;
/** Einige Betreiber vertauschen Länge und Breite. Nur übernehmen, was danach im Land liegt. */
export function lage(a, b) {
  const lat = Number(a);
  const lng = Number(b);
  if (!a || !b || Number.isNaN(lat) || Number.isNaN(lng)) return null;
  return inUK(lat, lng) ? [lat, lng] : inUK(lng, lat) ? [lng, lat] : null;
}

/** → [{ id, lat, lng, name, postcode, motorway, prices }] */
export function stationsFrom(text, now = Date.now()) {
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
  // Manche Preise gelten laut Datei seit Monaten: die stimmen an der Säule nicht mehr.
  const wann = (v, n) => [spalte(`${n}.${v.toLowerCase()}`)].filter((i) => i >= 0);
  const zeiten = Object.fromEntries(Object.entries(SORTEN).map(([k, v]) => [k, [...wann(v, 'price_submission_timestamp'), ...wann(v, 'price_change_effective_timestamp')]]));
  const alt = (z, k) => zeiten[k].some((i) => now - Date.parse(z[i].replace(/\s*\(.*$/, '')) > MAX_TAGE * 864e5);
  const out = [];
  const da = new Set();
  for (const z of zeilen) {
    const ort = lage(z[s.lat], z[s.lng]);
    const id = (z[s.id] || '').slice(0, 12);
    if (!ort || !id || da.has(id) || wahr(z, s.zu) || wahr(z, s.weg)) continue;
    const prices = {};
    // Pence je Liter. Manche Betreiber melden Pfund (1,459) oder Zehntelpence (1459).
    for (const [k, i] of Object.entries(preis)) { let p = i < 0 ? NaN : Number(z[i]); if (p > 0.8 && p < 3.5) p *= 100; else if (p > 800 && p < 3500) p /= 10; if (p > 80 && p < 350 && !alt(z, k)) prices[k] = Math.round(p * 10) / 10; }
    if (!Object.keys(prices).length) continue;
    da.add(id);
    const marke = titel(z[s.marke] || '');
    const name = titel(z[s.name] || '') || marke;
    out.push({ id, lat: ort[0], lng: ort[1], name: (marke && !name.toLowerCase().includes(marke.toLowerCase()) ? `${marke}, ${name}` : name).slice(0, 70), postcode: (z[s.plz] || '').toUpperCase().slice(0, 9), motorway: wahr(z, s.autobahn), prices });
  }
  return out;
}

// ---------- Für die Strecke ----------

const SORTE = { diesel: 'B7', e10: 'E10', e5: 'E5' };
const ALT_MS = 20 * 60000; // so lange gilt die geladene Liste
let geladen = null; // { am, liste: Promise }

function liste(now, fetchImpl) {
  if (!geladen || now - geladen.am > ALT_MS) {
    geladen = { am: now, liste: fetchImpl('/api/gb-preise', { signal: AbortSignal.timeout(20000) })
      .then(async (r) => (r.status === 200 ? stationsFrom(await r.text()) : []))
      .catch(() => { geladen = null; return []; }) };
  }
  return geladen.liste;
}

/** Zeilen für /api/stations: [id, lat, lng, Name, Postleitzahl, Raststätte, Pence], höchstens 400, die nächsten zuerst. */
export function naheStrecke(stationen, coords, fuel, km = 3) {
  const punkte = [];
  for (const c of coords) {
    const l = punkte[punkte.length - 1];
    if (!l || Math.abs(c[0] - l[0]) + Math.abs(c[1] - l[1]) > 0.008) punkte.push(c);
  }
  return stationen.flatMap((s) => {
    const pence = s.prices[SORTE[fuel]];
    if (!pence) return [];
    const kx = 111.3 * Math.cos((s.lat * Math.PI) / 180);
    let best = Infinity;
    for (let i = 0; i < punkte.length; i++) {
      const [ax, ay] = [(punkte[i][0] - s.lng) * kx, (punkte[i][1] - s.lat) * 110.6];
      const b = punkte[i + 1];
      const [dx, dy] = b ? [(b[0] - punkte[i][0]) * kx, (b[1] - punkte[i][1]) * 110.6] : [0, 0];
      const l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
    return best <= km ? [[best, [s.id, s.lat, s.lng, s.name, s.postcode, s.motorway ? 1 : 0, pence]]] : [];
  }).sort((a, b) => a[0] - b[0]).slice(0, 400).map(([, z]) => z);
}

/** Zusatz für die Anfrage an /api/stations: { gbPreise } oder {} (Strecke führt nicht durch Großbritannien, keine Preise da). */
export async function gbPreiseFuer(coords, fuel, { now = Date.now(), fetchImpl = (...a) => fetch(...a) } = {}) {
  const drueben = coords.filter(inGb);
  if (drueben.length < 2 || !SORTE[fuel]) return {};
  const zeilen = naheStrecke(await liste(now, fetchImpl), drueben, fuel);
  return zeilen.length ? { gbPreise: zeilen } : {};
}
