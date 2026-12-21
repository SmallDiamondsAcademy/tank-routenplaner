// Preis-Ampel: Preisverlauf der letzten 7 Tage je Region und die Ansage „jetzt tanken“ oder „lieber warten“.
// Reine Logik ohne Netz, damit sie sich gut testen lässt. Datensammlung: lib/ampel-store.js.
import { haversineKm } from './geo.js';
import { berlinClock } from './alarm.js';

// Feste Messregionen. Pro Region eine Tankerkönig-Abfrage (25 km Umkreis, alle Sorten auf einmal).
export const REGIONS = [
  { id: 'ruhr', name: 'Ruhrgebiet', lat: 51.4818, lng: 7.2162 },
  { id: 'rheinland', name: 'Rheinland (Köln)', lat: 50.9375, lng: 6.9603 },
  { id: 'hannover', name: 'Hannover', lat: 52.3759, lng: 9.732 },
  { id: 'hamburg', name: 'Hamburg', lat: 53.5511, lng: 9.9937 },
  { id: 'berlin', name: 'Berlin', lat: 52.52, lng: 13.405 },
  { id: 'rhein-main', name: 'Rhein-Main (Frankfurt)', lat: 50.1109, lng: 8.6821 },
  { id: 'stuttgart', name: 'Stuttgart', lat: 48.7758, lng: 9.1829 },
  { id: 'muenchen', name: 'München', lat: 48.1351, lng: 11.582 },
];
export const REGION_RADIUS_KM = 25; // Höchstwert bei Tankerkönig
export const FUELS = ['diesel', 'e5', 'e10'];
export const KEEP_MS = 8 * 24 * 3600 * 1000; // etwas mehr als 7 Tage, damit die Grafik immer voll ist
export const WINDOW_MS = 7 * 24 * 3600 * 1000;
export const SAMPLE_GAP_MS = 50 * 60 * 1000; // eine Messung pro Region und Stunde reicht

export function regionById(id) {
  return REGIONS.find((r) => r.id === id) || null;
}

export function nearestRegion(lat, lng) {
  return REGIONS.map((r) => ({ r, d: haversineKm([lng, lat], [r.lng, r.lat]) })).sort((a, b) => a.d - b.d)[0].r;
}

// Tankerkönig-Antwort (type=all) → Messpunkt { t, diesel: [Median, Minimum], e5: […], e10: […] } in €/l.
// Nur geöffnete Tankstellen mit Preis. Median statt Durchschnitt, damit Ausreißer nicht stören.
export function summarize(stations, t) {
  const sample = { t };
  for (const fuel of FUELS) {
    const prices = stations
      .filter((s) => s.isOpen !== false && typeof s[fuel] === 'number' && s[fuel] > 0.5 && s[fuel] < 5)
      .map((s) => s[fuel])
      .sort((a, b) => a - b);
    if (prices.length < 3) continue;
    const mid = prices.length >> 1;
    const median = prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
    sample[fuel] = [round3(median), round3(prices[0])];
  }
  return sample;
}

// Messpunkt anhängen, ältere als KEEP_MS verwerfen.
export function addSample(series = [], sample, now = sample.t) {
  const cutoff = now - KEEP_MS;
  return [...series.filter((s) => s.t >= cutoff && s.t !== sample.t), sample].sort((a, b) => a.t - b.t);
}

// Welche Regionen sind dran? Die mit der ältesten Messung zuerst, höchstens `max`.
export function dueRegions(data, now, max) {
  return REGIONS
    .map((r) => ({ id: r.id, last: data?.[r.id]?.at(-1)?.t ?? 0 }))
    .filter((r) => now - r.last >= SAMPLE_GAP_MS)
    .sort((a, b) => a.last - b.last)
    .slice(0, max)
    .map((r) => r.id);
}

// Typischer Tagesverlauf in Deutschland (Abweichung vom Tagesmittel in €/l), Faustregel nach den
// Auswertungen von ADAC und Bundeskartellamt: morgens um 7 am teuersten, abends zwischen 19 und 22 Uhr
// am günstigsten, dazu kleinere Preisspitzen um die Mittagszeit. Gilt, bis genug eigene Messungen da sind.
export const TYPICAL_PROFILE = [
  0.05, 0.05, 0.05, 0.05, 0.05, 0.06, 0.07, 0.08, 0.06, 0.03, 0.01, 0.02,
  0.03, 0.01, 0.0, 0.01, -0.01, 0.0, -0.02, -0.04, -0.05, -0.05, 0.03, 0.05,
];

// Eigener Tagesverlauf aus den Messungen: pro Stunde die mittlere Abweichung vom jeweiligen Tagesmittel.
// Nur Tage mit genug Messungen zählen. Liefert null, wenn zu wenig Daten da sind.
export function hourProfile(points) {
  const byDay = new Map();
  for (const p of points) {
    const { date, hour } = berlinClock(new Date(p.t));
    if (!byDay.has(date)) byDay.set(date, []);
    byDay.get(date).push({ hour, price: p.price });
  }
  const sums = Array.from({ length: 24 }, () => ({ sum: 0, n: 0 }));
  for (const list of byDay.values()) {
    if (list.length < 12) continue;
    const mean = list.reduce((a, b) => a + b.price, 0) / list.length;
    for (const { hour, price } of list) {
      sums[hour].sum += price - mean;
      sums[hour].n++;
    }
  }
  if (sums.filter((s) => s.n >= 2).length < 16) return null;
  return sums.map((s, h) => (s.n ? s.sum / s.n : TYPICAL_PROFILE[h]));
}

// Ansage für jetzt. points: [{ t, price }] (Median der Region), aufsteigend sortiert.
// Ergebnis: { level: 'gruen' | 'gelb' | 'rot', title, text, profileSource, bestHour, gain, current, week }
export function verdict(points, now = Date.now()) {
  const recent = points.filter((p) => p.t >= now - WINDOW_MS && p.t <= now);
  const last = recent.at(-1);
  const current = last && now - last.t <= 3 * 3600 * 1000 ? last : null;
  const own = hourProfile(recent);
  const profile = own || TYPICAL_PROFILE;
  const profileSource = own ? 'messung' : 'faustregel';

  // Beste Tankzeit in den nächsten 22 Stunden (bis einschließlich zum nächsten Abend), nur zwischen 6 und 22 Uhr.
  const { hour: nowHour } = berlinClock(new Date(now));
  let best = { hour: nowHour, offset: profile[nowHour], inHours: 0 };
  for (let i = 1; i <= 22; i++) {
    const h = (nowHour + i) % 24;
    if (h < 6 || h >= 22) continue;
    if (profile[h] < best.offset - 0.0001) best = { hour: h, offset: profile[h], inHours: i };
  }
  const gain = round3(profile[nowHour] - best.offset);
  const tomorrow = best.inHours > 0 && nowHour + best.inHours >= 24;

  let week = null;
  if (recent.length >= 12 && recent[recent.length - 1].t - recent[0].t >= 24 * 3600 * 1000) {
    const prices = recent.map((p) => p.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
    const firstDay = recent.filter((p) => p.t < recent[0].t + 24 * 3600 * 1000);
    const lastDay = recent.filter((p) => p.t > last.t - 24 * 3600 * 1000);
    const mean = (list) => list.reduce((a, b) => a + b.price, 0) / list.length;
    week = { min: round3(min), max: round3(max), avg: round3(avg), trend: round3(mean(lastDay) - mean(firstDay)) };
  }

  const ct = (n) => Math.round(n * 100);
  const when = `${tomorrow ? 'morgen ' : ''}gegen ${best.hour} Uhr`;
  let level;
  let title;
  let text;
  if (gain >= 0.03) {
    level = 'rot';
    title = 'Lieber warten';
    text = `${when[0].toUpperCase()}${when.slice(1)} ist es hier meist rund ${ct(gain)} Cent pro Liter günstiger.`;
  } else if (gain < 0.015 && current && week && current.price <= week.min + Math.max(0.02, (week.max - week.min) * 0.3)) {
    level = 'gruen';
    title = 'Jetzt tanken';
    text = 'Der Preis liegt gerade im günstigsten Bereich der letzten 7 Tage.';
  } else if (!week && gain < 0.015) {
    level = 'gruen';
    title = 'Jetzt tanken';
    text = 'Jetzt ist eine der günstigsten Tageszeiten.';
  } else {
    level = 'gelb';
    title = 'Geht so';
    text = gain >= 0.01
      ? `Kein Schnäppchen. ${when[0].toUpperCase()}${when.slice(1)} wird es meist noch etwa ${ct(gain)} Cent günstiger.`
      : 'Kein Schnäppchen, aber heute wird es kaum noch günstiger.';
  }
  return {
    level, title, text, profileSource, bestHour: best.hour, gain,
    current: current ? { t: current.t, price: current.price } : null,
    week,
  };
}

// Messreihe einer Sorte für die Grafik: [{ t, price, min }].
export function fuelSeries(series = [], fuel) {
  return series.filter((s) => Array.isArray(s[fuel])).map((s) => ({ t: s.t, price: s[fuel][0], min: s[fuel][1] }));
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}
