// Preise fürs Laden ohne Vertrag und frei/belegt für einzelne Schnelllader in Deutschland.
// Quelle: MobiData BW (NVBW), „OCPDB“: gesammelte Pflichtmeldungen der Betreiber, OCPI 3.0, ohne Anmeldung und kostenlos.
// Grundsatz: Ein Preis erscheint nur, wenn er eindeutig gemeldet ist. Sonst lieber „nicht bekannt“.
import { haversineKm } from '../public/live-core.js';

const BASIS = 'https://api.mobidata-bw.de/ocpdb/api/ocpi/3.0';
const TIMEOUT_MS = 8000;
const SEITE = 1000;
const MAX_SEITEN = 4;
const UMKREIS_M = 150;
const SCHNELL_W = 50_000;
const TAG = 86400000;

// Nur Quellen mit freier Lizenz (CC0 oder CC BY 4.0) laut /ocpdb/api/public/v1/sources, Stand 27.12.2026.
// Ohne Lizenzangabe und darum nicht dabei: Eulektro, Midorion, PBW, Heilbronn, Albwerk, OpenData Swiss.
const QUELLEN = new Set(['datex2_chargecloud', 'datex2_e_clearing_net', 'datex2_ecomovement', 'datex2_enbw', 'datex2_ewe',
  'datex2_inergia', 'datex2_smatrics', 'datex2_taubert', 'datex2_tesla', 'datex2_wirelane']);

async function hole(pfad, fetchImpl = fetch) {
  const res = await fetchImpl(`${BASIS}${pfad}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`MobiData BW antwortet mit ${res.status}`);
  return res.json();
}

const cent = (euro) => Math.round(euro * 100 + 1e-6);

// Preis samt Steuer in Euro, oder null, wenn nicht gesagt ist, ob die Steuer drin ist.
function brutto(teil, tarif) {
  const drin = typeof teil.tax_included === 'boolean' ? teil.tax_included : { YES: true, NO: false }[tarif.tax_included];
  if (drin === undefined) return null;
  if (drin) return teil.price;
  const satz = Number(teil.taxes?.find((t) => t.name === 'VAT')?.percentage ?? 19);
  // Manche melden 0.19 statt 19.
  return teil.price * (1 + (satz < 1 ? satz : satz / 100));
}

/**
 * Tarif → { ct, start, gebuehr: { abMin, ct } | null, am } oder null, wenn etwas unklar ist.
 * ct = Cent je kWh, start = Cent je Ladevorgang, gebuehr = Cent je Minute ab einer Standzeit, am = gemeldet am (JJJJ-MM-TT).
 */
export function klarerPreis(tarif, jetzt = Date.now()) {
  if (tarif?.currency !== 'EUR') return null;
  const am = Date.parse(tarif.last_updated);
  if (!(jetzt - am < 365 * TAG)) return null;
  const strom = new Set();
  const gebuehren = [];
  let start = 0;
  for (const el of tarif.elements || []) {
    const grenzen = Object.entries(el.restrictions || {}).filter(([, v]) => v != null && !(Array.isArray(v) && !v.length));
    for (const teil of el.price_components || []) {
      if (teil.price === 0 && teil.type !== 'ENERGY') continue;
      const preis = brutto(teil, tarif);
      if (!Number.isFinite(preis)) return null;
      if (teil.type === 'ENERGY' && !grenzen.length) strom.add(cent(preis));
      else if (teil.type === 'FLAT' && !grenzen.length) start += cent(preis);
      else if (teil.type === 'TIME' && grenzen.every(([k]) => k === 'min_duration' || k === 'max_duration')) {
        gebuehren.push({ abMin: Math.floor((el.restrictions?.min_duration || 0) / 60), ct: Math.round((preis / 60) * 1000) / 10 });
      } else return null; // z. B. nur zu bestimmten Uhrzeiten oder unbekannte Art
    }
  }
  if (strom.size !== 1 || gebuehren.length > 1) return null;
  const [ct] = strom;
  // 0 € und Fantasiewerte sind fast immer Platzhalter.
  if (ct < 10 || ct > 200) return null;
  return { ct, start, gebuehr: gebuehren[0] || null, am: new Date(am).toISOString().slice(0, 10) };
}

/** Alle eindeutigen Preise als { tarifId: preis }. */
export async function holePreise(fetchImpl) {
  const out = {};
  let offset = 0;
  for (let i = 0; i < MAX_SEITEN && offset != null; i++) {
    const seite = await hole(`/tariffs?limit=${SEITE}&offset=${offset}`, fetchImpl);
    for (const t of seite.items || []) {
      const p = QUELLEN.has(t.source) && t.original_id ? klarerPreis(t) : null;
      if (p) out[t.original_id] = p;
    }
    offset = seite.next_offset > offset ? seite.next_offset : null;
  }
  return out;
}

const FREI = new Set(['AVAILABLE']);
const BELEGT = new Set(['CHARGING', 'OCCUPIED', 'BLOCKED', 'RESERVED']);
const GESTOERT = new Set(['OUTOFORDER', 'INOPERATIVE']);

function zustand(evse, jetzt) {
  const alter = jetzt - Date.parse(evse.status_last_updated);
  // Wochenlang „frei“ oder tagelang „lädt“: Da meldet sich die Säule wohl nicht mehr.
  if (FREI.has(evse.status)) return alter < 30 * TAG ? 'frei' : null;
  if (BELEGT.has(evse.status)) return alter < 2 * TAG ? 'belegt' : null;
  return GESTOERT.has(evse.status) ? 'gestoert' : null;
}

/** Schnelllader rund um einen Ort, klein gemacht für den Zwischenspeicher: [{ lat, lon, name, punkte: [{ id, w, z, t }] }] */
export async function holeUmgebung(lat, lon, fetchImpl, jetzt = Date.now()) {
  const seite = await hole(`/locations?lat=${lat}&lon=${lon}&radius=${UMKREIS_M}&limit=100`, fetchImpl);
  return (seite.items || []).filter((o) => QUELLEN.has(o.source)).map((o) => ({
    lat: Number(o.coordinates?.latitude), lon: Number(o.coordinates?.longitude), name: String(o.operator?.name || '').slice(0, 80),
    punkte: (o.charging_pool || []).flatMap((p) => p.evses || []).filter((e) => e.presence !== 'REMOVED' && e.status !== 'REMOVED').map((e) => {
      const stecker = (e.connectors || []).filter((c) => c.max_electric_power >= SCHNELL_W);
      return {
        id: String(e.evse_id || e.uid || '').replace(/[^a-z0-9]/gi, '').toUpperCase(),
        w: Math.max(0, ...stecker.map((c) => c.max_electric_power)),
        z: zustand(e, jetzt),
        t: [...new Set(stecker.flatMap((c) => c.tariff_ids || []))],
      };
    }).filter((p) => p.w),
  })).filter((o) => o.punkte.length && Number.isFinite(o.lat) && Number.isFinite(o.lon));
}

const FUELL = /^(gmbh|mbh|co|kg|ag|se|und|the|deutschland|germany|stadtwerke|energie|laden|mobility|charging|infrastructure|network|holding|service|services|ladepartner|drive|europa|solutions|power|gruppe|group)$/;
const worte = (name) => String(name || '').toLowerCase().replace(/e\.\s?on\b/g, 'eon').split(/[^a-z0-9äöüß]+/).filter((w) => w.length > 2 && !FUELL.test(w));
// Im Register steht die Firma, in den Meldungen die Marke.
const MARKEN = [['bp', 'aral']];
function gleicherName(a, b) {
  const wa = worte(a);
  const wb = worte(b);
  if (wa.some((w) => wb.includes(w))) return true;
  const hat = (s, w) => new RegExp(`\\b${w}\\b`, 'i').test(s || '');
  return MARKEN.some(([x, y]) => (hat(a, x) && hat(b, y)) || (hat(a, y) && hat(b, x)));
}

/**
 * Ordnet einer Säule aus unserem Ladeplan die Meldung zu.
 * → { name, status: { frei, belegt, gestoert, gesamt } | null, preis | null } oder null, wenn nicht klar ist, welche gemeint ist.
 */
export function zuordnen({ lat, lng, kw, brand }, umgebung, preise) {
  const nah = umgebung.map((o) => ({ ...o, m: haversineKm([lng, lat], [o.lon, o.lat]) * 1000 })).filter((o) => o.m <= UMKREIS_M);
  let treffer = nah.filter((o) => gleicherName(brand, o.name));
  if (!treffer.length) {
    // Anderer Name: nur, wenn dort ein einziger Betreiber steht und die Leistung passt.
    const dicht = nah.filter((o) => o.m <= 80);
    const max = Math.max(0, ...dicht.flatMap((o) => o.punkte.map((p) => p.w)));
    if (new Set(nah.map((o) => o.name.toLowerCase())).size === 1 && Math.abs(max / 1000 - kw) <= kw * 0.15) treffer = dicht;
  }
  if (!treffer.length) return null;
  // Rastanlage gegenüber nicht mitzählen: nur, was etwa so nah liegt wie der beste Treffer.
  const naechster = Math.min(...treffer.map((o) => o.m));
  const orte = treffer.filter((o) => o.m <= naechster + 60);
  const alle = new Map(orte.flatMap((o) => o.punkte).map((p) => [p.id, p]));
  // Der Plan rechnet mit der stärksten Säule, darum zählen nur Ladepunkte in dieser Klasse.
  const stark = Math.max(...[...alle.values()].map((p) => p.w));
  const punkte = [...alle.values()].filter((p) => p.w >= stark * 0.8);
  const n = (z) => punkte.filter((p) => p.z === z).length;
  const bekannt = punkte.filter((p) => p.z).length;
  const tarife = punkte.map((p) => (p.t.length ? p.t.map((t) => preise?.[t] || null) : [null])).flat();
  const eindeutig = tarife.every(Boolean) && new Set(tarife.map((p) => `${p.ct}|${p.start}|${JSON.stringify(p.gebuehr)}`)).size === 1;
  const status = bekannt === punkte.length ? { frei: n('frei'), belegt: n('belegt'), gestoert: n('gestoert'), gesamt: punkte.length } : null;
  const preis = eindeutig ? tarife.reduce((a, b) => (a.am > b.am ? a : b)) : null;
  return { name: orte[0].name, status, preis };
}
