// Preis-Alarm: entscheidet, wann ein Handy eine Push-Mitteilung zur günstigsten Tankstelle bekommt.
// Reine Logik ohne Netz, damit sie sich gut testen lässt.
import { haversineKm } from './geo.js';

export const RADIUS_OPTIONS = [3, 5, 10, 15];
export const QUERY_RADIUS_KM = 15; // Eine Tankerkönig-Abfrage pro Gebiet deckt alle Umkreise ab.
export const QUIET = { from: 22, to: 6 }; // Nachts keine Mitteilungen (Uhrzeit Deutschland).
const FUEL_NAMES = { diesel: 'Diesel', e10: 'Super E10', e5: 'Super E5' };

// Uhrzeit und Datum in Deutschland, unabhängig von der Server-Zeitzone.
export function berlinClock(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('de-DE', {
      timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(now).map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), time: `${parts.hour}:${parts.minute}` };
}

// Gebiete auf ein Raster von etwa 3 km runden: Nachbarn teilen sich eine Abfrage (und den Cache).
export function areaKey(alarm) {
  const r = (n) => (Math.round(n / 0.03) * 0.03).toFixed(2);
  return `${alarm.fuel}:${r(alarm.lat)}:${r(alarm.lng)}`;
}

export function areaCenter(key) {
  const [fuel, lat, lng] = key.split(':');
  return { fuel, lat: Number(lat), lng: Number(lng) };
}

// Günstigste geöffnete Tankstelle im Umkreis des Alarms.
export function cheapestFor(alarm, stations) {
  const near = stations
    .map((s) => ({ ...s, distKm: haversineKm([alarm.lng, alarm.lat], [s.lng, s.lat]) }))
    .filter((s) => s.distKm <= alarm.radiusKm)
    .sort((a, b) => a.price - b.price || a.distKm - b.distKm);
  return near.length ? { best: near[0], count: near.length } : null;
}

// Liefert { notify, kind, state }. kind: 'wunschpreis' | 'taeglich' | null.
// Regeln:
//  - Wunschpreis: Meldung, sobald der günstigste Preis ≤ Wunschpreis ist. Danach erst wieder,
//    wenn er um mindestens 2 Cent weiter fällt oder zwischendurch wieder über den Wunschpreis stieg.
//  - Täglicher Tipp: einmal am Tag ab der gewählten Stunde (bis 3 Stunden danach).
//  - Nachts (22 bis 6 Uhr) keine Meldungen.
export function decide(alarm, best, clock) {
  const state = { ...(alarm.state || {}) };
  if (!best) return { notify: false, kind: null, state };
  const p = best.price;
  let kind = null;

  if (typeof alarm.maxPrice === 'number') {
    if (p > alarm.maxPrice + 0.0049) {
      state.below = false;
    } else if (!state.below || typeof state.lastPrice !== 'number' || p <= state.lastPrice - 0.02) {
      kind = 'wunschpreis';
    }
  }
  if (!kind && Number.isInteger(alarm.dailyHour) && state.lastDaily !== clock.date
    && clock.hour >= alarm.dailyHour && clock.hour < alarm.dailyHour + 3) {
    kind = 'taeglich';
  }
  const quiet = clock.hour >= QUIET.from || clock.hour < QUIET.to;
  if (!kind || quiet) return { notify: false, kind: null, state };

  if (kind === 'wunschpreis') {
    state.below = true;
    state.lastPrice = p;
  }
  // Ein Wunschpreis-Treffer im Zeitfenster des Tagestipps ersetzt ihn, damit nicht zwei Meldungen kommen.
  if (Number.isInteger(alarm.dailyHour) && clock.hour >= alarm.dailyHour && clock.hour < alarm.dailyHour + 3) {
    state.lastDaily = clock.date;
  }
  state.lastNotifiedAt = clock.iso ?? new Date().toISOString();
  return { notify: true, kind, state };
}

const price3 = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const km1 = (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });

export function buildMessage(alarm, { best, count }, kind, clock) {
  const fuel = FUEL_NAMES[alarm.fuel] || alarm.fuel;
  const brand = best.brand || best.name || 'Tankstelle';
  const title = kind === 'wunschpreis'
    ? `⛽ ${fuel} ${price3(best.price)} € bei ${brand}`
    : kind === 'test'
      ? `⛽ So sieht dein Preis-Alarm aus: ${fuel} ${price3(best.price)} €`
      : `⛽ Günstigster ${fuel} jetzt: ${price3(best.price)} €`;
  const lines = [
    `${brand}, ${[best.address, best.place].filter(Boolean).join(', ')}`,
    `${km1(best.distKm)} km von ${alarm.label || 'deinem Ort'} · günstigste von ${count} im Umkreis ${alarm.radiusKm} km`,
  ];
  if (kind === 'wunschpreis') lines.push(`Unter deinem Wunschpreis von ${price3(alarm.maxPrice)} €.`);
  lines.push(`Stand ${clock.time} Uhr (Tankerkönig/MTS-K). Tippen zum Losfahren.`);
  return {
    title,
    body: lines.join('\n'),
    url: `https://www.google.com/maps/dir/?api=1&destination=${best.lat},${best.lng}`,
    price: best.price,
    station: { name: brand, lat: best.lat, lng: best.lng },
    at: clock.iso ?? new Date().toISOString(),
  };
}

// Prüft und säubert die Einstellungen aus dem Browser.
export function parseAlarmInput(body) {
  const lat = Number(body?.lat);
  const lng = Number(body?.lng);
  // Tankerkönig kennt nur Deutschland.
  if (!(lat >= 47.2 && lat <= 55.1 && lng >= 5.8 && lng <= 15.1)) return { error: 'Der Ort muss in Deutschland liegen.' };
  const radiusKm = RADIUS_OPTIONS.includes(Number(body.radiusKm)) ? Number(body.radiusKm) : 5;
  const fuel = ['diesel', 'e5', 'e10'].includes(body.fuel) ? body.fuel : 'diesel';
  let maxPrice = null;
  if (body.maxPrice !== null && body.maxPrice !== undefined && body.maxPrice !== '') {
    maxPrice = Number(String(body.maxPrice).replace(',', '.'));
    if (!(maxPrice >= 0.5 && maxPrice <= 4)) return { error: 'Wunschpreis bitte in Euro pro Liter angeben, z. B. 1,65.' };
    maxPrice = Math.round(maxPrice * 1000) / 1000;
  }
  let dailyHour = null;
  if (body.dailyHour !== null && body.dailyHour !== undefined && body.dailyHour !== '') {
    dailyHour = Number(body.dailyHour);
    if (!Number.isInteger(dailyHour) || dailyHour < QUIET.to || dailyHour >= QUIET.from) return { error: 'Uhrzeit für den täglichen Tipp ungültig.' };
  }
  if (maxPrice === null && dailyHour === null) return { error: 'Bitte einen Wunschpreis oder eine Uhrzeit für den täglichen Tipp wählen.' };
  const label = String(body.label || '').trim().slice(0, 80);
  return { value: { lat: Math.round(lat * 1e4) / 1e4, lng: Math.round(lng * 1e4) / 1e4, label, radiusKm, fuel, maxPrice, dailyHour } };
}

export function isValidSubscription(sub) {
  return (
    sub && typeof sub.endpoint === 'string' && /^https:\/\//.test(sub.endpoint) && sub.endpoint.length < 1000 &&
    typeof sub.keys?.p256dh === 'string' && sub.keys.p256dh.length < 200 &&
    typeof sub.keys?.auth === 'string' && sub.keys.auth.length < 100
  );
}
