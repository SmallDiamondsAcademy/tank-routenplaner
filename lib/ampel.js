// Preis-Ampel: Preisverlauf der letzten 7 Tage je Region und die Ansage „jetzt tanken“ oder „lieber warten“.
// Reine Logik ohne Netz, damit sie sich gut testen lässt. Datensammlung: lib/ampel-store.js.
import { REGIONS, regionById, nearestRegion } from '../public/ampel-regionen.js';
import { berlinClock } from './alarm.js';

export { REGIONS, regionById, nearestRegion };
export const REGION_RADIUS_KM = 25; // Höchstwert bei Tankerkönig
export const FUELS = ['diesel', 'e5', 'e10'];
export const KEEP_MS = 8 * 24 * 3600 * 1000; // etwas mehr als 7 Tage, damit die Grafik immer voll ist
export const WINDOW_MS = 7 * 24 * 3600 * 1000;
export const GESEHEN_MS = 7 * 24 * 3600 * 1000;
export const SAMPLE_GAP_MS = 50 * 60 * 1000; // eine Messung pro Region und Stunde reicht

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

// Welche Regionen misst der Zeitplan? Nur solche, die in den letzten Tagen jemand angesehen hat (data.gesehen:
// { Region: Zeitpunkt }, ohne Bezug zu Personen), dazu das Ruhrgebiet als Startregion der App. Tankerkönig erlaubt
// kein flächendeckendes Abrufen. Die mit der ältesten Messung zuerst, höchstens `max`.
export function dueRegions(data, now, max) {
  return REGIONS
    .filter((r) => r.id === 'ruhr' || now - (data?.gesehen?.[r.id] ?? 0) < GESEHEN_MS)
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

// Bis Ende 2026 dürfen Tankstellen nur einmal am Tag erhöhen, um 12 Uhr. Verlauf aus den eigenen Messungen im
// Ruhrgebiet (Diesel, 22. bis 25.12.2026): Sprung um rund 21 Cent, danach fällt der Preis bis kurz vor 12 am nächsten Tag.
export const MITTAG_PROFILE = [
  -0.025, -0.025, -0.025, -0.025, -0.025, -0.025, -0.025, -0.03, -0.03, -0.035, -0.04, -0.045,
  0.17, 0.155, 0.125, 0.06, 0.02, 0.01, 0.0, -0.01, -0.015, -0.025, -0.025, -0.025,
];
// Zum Jahreswechsel enden 12-Uhr-Regel und Tankrabatt (rund 17 Cent): Davor nie zum Warten darüber hinaus raten,
// und danach den Tagesverlauf aus der Zeit davor nicht mehr verwenden.
export const NEUJAHR_2027 = Date.parse('2027-01-01T00:00:00+01:00');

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
  const mittagsregel = now < NEUJAHR_2027;
  const own = hourProfile(mittagsregel ? recent : recent.filter((p) => p.t >= NEUJAHR_2027));
  const profile = own || (mittagsregel ? MITTAG_PROFILE : TYPICAL_PROFILE);
  const profileSource = own ? 'messung' : 'faustregel';

  // Beste Tankzeit in den nächsten 22 Stunden (bis einschließlich zum nächsten Abend), nur zwischen 6 und 22 Uhr.
  const { hour: nowHour } = berlinClock(new Date(now));
  let best = { hour: nowHour, offset: profile[nowHour], inHours: 0 };
  for (let i = 1; i <= 22; i++) {
    if (mittagsregel && now - (now % 3600e3) + i * 3600e3 >= NEUJAHR_2027) break;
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
    level, title, text, profileSource, mittagsregel, bestHour: best.hour, gain,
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
