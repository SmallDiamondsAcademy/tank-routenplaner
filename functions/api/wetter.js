import { holeWetter, volleStunde, warnungenAn, fasseZusammen, lageUm } from '../../lib/wetter.js';
import { json, error, leseJson } from '../../lib/http.js';
import { peek, remember } from '../../lib/cache.js';
import { MAX_PUNKTE } from '../../public/wetter-core.js';

// Eine Viertelstunde gemeinsamer Speicher je Ort und Stunde; unvollständige Antworten nur kurz.
const TTL = 900;
const TTL_TEIL = 60;
const TAG = 86400000;

// Body: { punkte: [{ lon, lat, km, min }], abfahrt?: ISO }  (min = Fahrzeit ab Abfahrt bis zu diesem Punkt)
// Antwort: { warnungen: [...], temp: { min, max } | null, abfahrt, partial, unavailable?, fetchedAt }
// Höchstens 10 Punkte × 4 Unteranfragen, Cloudflare erlaubt kostenlos 50 pro Aufruf.
export async function onRequestPost({ request }) {
  const body = await leseJson(request, 5000);
  const punkte = (Array.isArray(body?.punkte) ? body.punkte : []).filter(gueltig).slice(0, MAX_PUNKTE).sort((a, b) => a.km - b.km);
  if (!punkte.length) return error('Keine Route übergeben.');
  const jetzt = Date.now();
  const wunsch = Date.parse(body.abfahrt);
  if (wunsch > jetzt + 9 * TAG) return error('So weit reicht die Wettervorhersage nicht. Bitte höchstens 9 Tage im Voraus.');
  const start = Number.isFinite(wunsch) ? Math.max(jetzt, wunsch) : jetzt;

  // Gerundete Punkte können zusammenfallen: gleicher Ort und gleiche Stunde nur einmal abfragen.
  const abrufe = new Map();
  const laden = (lon, lat, stunde) => {
    const key = `wetter:v1:${lon}:${lat}:${stunde / 3600000}`;
    if (!abrufe.has(key)) abrufe.set(key, ladeOrt(key, lon, lat, stunde).catch(() => null));
    return abrufe.get(key);
  };
  const orte = await Promise.all(punkte.map(async (p) => {
    const ms = start + p.min * 60000;
    const wetter = await laden(runde(p.lon), runde(p.lat), volleStunde(ms));
    return { km: p.km, ms, wetter };
  }));
  const da = orte.filter((o) => o.wetter);
  const basis = { abfahrt: new Date(start).toISOString(), fetchedAt: new Date(jetzt).toISOString() };
  if (!da.length) return json({ warnungen: [], temp: null, partial: true, unavailable: true, ...basis });

  const lagen = da.map((o) => lageUm(o.wetter.stunden, o.ms)).filter((l) => l?.tempMin != null);
  return json({
    warnungen: fasseZusammen(da.map((o) => ({ km: o.km, ms: o.ms, ort: o.wetter.ort, warnungen: warnungenAn(o.wetter, o.ms) }))),
    temp: lagen.length ? { min: Math.min(...lagen.map((l) => l.tempMin)), max: Math.max(...lagen.map((l) => l.tempMax)) } : null,
    partial: da.length < orte.length || da.some((o) => o.wetter.teil || !lageUm(o.wetter.stunden, o.ms)),
    ...basis,
  });
}

async function ladeOrt(key, lon, lat, stunde) {
  const hit = await peek(key);
  if (hit) return hit.value;
  const wert = await holeWetter(lon, lat, stunde);
  await remember(key, wert, wert.teil ? TTL_TEIL : TTL);
  return wert;
}

const runde = (n) => Math.round(n * 10) / 10;
const zahl = (v, min, max) => typeof v === 'number' && v >= min && v <= max;
function gueltig(p) {
  return p && zahl(p.lon, -180, 180) && zahl(p.lat, -90, 90) && zahl(p.km, 0, 10000) && zahl(p.min, 0, 10000);
}
