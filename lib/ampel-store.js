// Preis-Ampel: Messungen sammeln und in Cloudflare KV ablegen (dasselbe Binding ALARME wie der Preis-Alarm).
// Alle Regionen liegen in einem Schlüssel, damit pro Lauf nur ein Schreibvorgang anfällt.
import { kv } from './alarm-store.js';
import { geradeAbgefragt, merkeAbfrage } from './tk-gebiet.js';
import { REGIONS, KEEP_MS, REGION_RADIUS_KM, SAMPLE_GAP_MS, addSample, dueRegions, regionById, summarize } from './ampel.js';

const TK = 'https://creativecommons.tankerkoenig.de/json/list.php';
const KEY = 'ampel:v1';
export const MIN_GAP_MS = 5 * 60 * 1000;
export const MAX_REGIONS_PER_RUN = 1; // Tankerkönig erlaubt höchstens eine Umkreissuche pro Minute
export const TK_GAP_MS = 60 * 1000;

export async function loadSeries(store) {
  return (await store.get(KEY, 'json')) || {};
}

// Alle Sorten einer Region mit einer Abfrage (type=all ist bei Tankerkönig immer nach Entfernung sortiert).
export async function regionPrices(region, apiKey, fetchImpl = fetch) {
  const url = new URL(TK);
  url.searchParams.set('lat', String(region.lat));
  url.searchParams.set('lng', String(region.lng));
  url.searchParams.set('rad', String(REGION_RADIUS_KM));
  url.searchParams.set('sort', 'dist');
  url.searchParams.set('type', 'all');
  url.searchParams.set('apikey', apiKey);
  await merkeAbfrage();
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Tankerkönig antwortet mit ${res.status}`);
  const data = await res.json();
  if (!data.ok) throw new Error(`Tankerkönig: ${data.message || 'unbekannter Fehler'}`);
  return data.stations || [];
}

// Hat die Ampel in der letzten Minute schon eine Region gemessen?
function gerade(data, now) {
  return REGIONS.some((r) => now - (data[r.id]?.at(-1)?.t ?? 0) < TK_GAP_MS);
}

async function measure(id, env, now) {
  const sample = summarize(await regionPrices(regionById(id), env.TANKERKOENIG_API_KEY), now);
  if (!sample.diesel && !sample.e5 && !sample.e10) throw new Error('keine Preise');
  return sample;
}

// Messreihe einer Region für die Anzeige. Ist die letzte Messung älter als SAMPLE_GAP_MS, wird diese eine Region
// gleich mitgemessen: So gibt es überall einen aktuellen Preis, auch wenn der Zeitplan bei GitHub Läufe auslässt.
// Klappt Messen oder Speichern nicht, bleibt es bei dem, was da ist.
export async function freshSeries(env, id, now = Date.now()) {
  const store = kv(env);
  const vorher = await loadSeries(store);
  const series = vorher[id] || [];
  if (!env.TANKERKOENIG_API_KEY || gerade(vorher, now) || now - (series.at(-1)?.t ?? 0) < SAMPLE_GAP_MS || await geradeAbgefragt()) return series;
  let sample;
  try {
    sample = await measure(id, env, now);
  } catch {
    return series;
  }
  const updated = addSample(series, sample, now);
  try {
    const data = await loadSeries(store); // neu lesen, damit parallele Messungen möglichst nicht verloren gehen
    data[id] = addSample(data[id], sample, now);
    data.gesehen = { ...data.gesehen, [id]: now }; // merkt nur die Region, damit der Zeitplan sie weiter misst
    await store.put(KEY, JSON.stringify(data));
  } catch { /* Anzeige geht trotzdem */ }
  return updated;
}

// Ein Sammel-Lauf: höchstens MAX_REGIONS_PER_RUN Regionen, die am längsten nicht gemessen wurden.
export async function collect(env, now = Date.now()) {
  const store = kv(env);
  const lauf = await store.get('meta:ampel-lauf', 'json');
  if (lauf?.at && now - lauf.at < MIN_GAP_MS) return { skipped: true };
  await store.put('meta:ampel-lauf', JSON.stringify({ at: now }));

  const data = await loadSeries(store);
  for (const r of REGIONS) if (data[r.id] && now - (data[r.id].at(-1)?.t ?? 0) > KEEP_MS) delete data[r.id];
  const due = gerade(data, now) ? [] : dueRegions(data, now, MAX_REGIONS_PER_RUN);
  const result = { measured: [], errors: 0 };
  for (const id of due) {
    try {
      data[id] = addSample(data[id], await measure(id, env, now), now);
      result.measured.push(id);
    } catch {
      result.errors++;
    }
  }
  if (result.measured.length) await store.put(KEY, JSON.stringify(data));
  return result;
}
