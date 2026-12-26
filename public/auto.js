// „Mein Auto“: Kraftstoff, Tankgröße und Verbrauch jedes Nutzers, bei E-Autos Akku, Stromverbrauch und Ladeleistung.
// Gespeichert wird nur im eigenen Browser (localStorage), nie auf dem Server.

import { ANHAENGER, REIFEN } from './gespann-core.js';

export const AUTO_KEY = 'tankplaner-settings';
export const FUELS = ['diesel', 'e10', 'e5', 'elektro'];
export const DEFAULT_AUTO = { name: '', fuel: 'diesel', tankL: 50, consumption: 6.5 };
// Eigene Felder, damit die Liter-Werte beim Umschalten erhalten bleiben.
export const DEFAULT_AKKU = { akkuKwh: 60, kwh100: 18, ladeKw: 120 };
export const AKKU_GRENZEN = { akkuKwh: [10, 250], kwh100: [8, 80], ladeKw: [20, 500] };
// Ohne Restreichweite nehmen wir an, dass noch etwa so viel im Tank ist (Reservelampe).
export const ASSUMED_LEFT_SHARE = 0.1;
export const MIN_FILL_L = 5;

// Anhänger und Reifen gibt es nur, wenn sie eingetragen sind.
function zusatz(r) {
  const out = {};
  if (Object.hasOwn(ANHAENGER, r.anhaenger ?? '')) {
    out.anhaenger = r.anhaenger;
    if (r.tempo100 === true) out.tempo100 = true;
  }
  if (Object.hasOwn(REIFEN, r.reifenKmh ?? '')) out.reifenKmh = Number(r.reifenKmh);
  return out;
}

const num = (v, min, max, fallback) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
};

// Akku-Werte gibt es nur bei E-Autos oder wenn sie schon einmal eingetragen waren.
function akku(r) {
  if (r.fuel !== 'elektro' && r.akkuKwh == null) return {};
  const wert = (k, stellen) => Math.round(num(r[k], ...AKKU_GRENZEN[k], DEFAULT_AKKU[k]) * stellen) / stellen;
  return { akkuKwh: wert('akkuKwh', 10), kwh100: wert('kwh100', 10), ladeKw: wert('ladeKw', 1) };
}

export const istElektro = (auto) => auto?.fuel === 'elektro';

// Macht aus beliebigen (auch alten) gespeicherten Daten ein gültiges Auto.
// Alte Versionen speicherten { fuel, liters, consumption }; liters war die Tankmenge.
export function normalizeAuto(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    name: String(r.name ?? '').trim().slice(0, 40),
    fuel: FUELS.includes(r.fuel) ? r.fuel : DEFAULT_AUTO.fuel,
    tankL: Math.round(num(r.tankL ?? r.liters, 10, 150, DEFAULT_AUTO.tankL)),
    consumption: Math.round(num(r.consumption, 2, 30, DEFAULT_AUTO.consumption) * 10) / 10,
    ...akku(r),
    ...zusatz(r),
  };
}

export function loadAuto(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(AUTO_KEY) || 'null');
    return raw ? { ...normalizeAuto(raw), saved: true } : { ...DEFAULT_AUTO, saved: false };
  } catch {
    return { ...DEFAULT_AUTO, saved: false };
  }
}

export function saveAuto(auto, storage = globalThis.localStorage) {
  const a = normalizeAuto(auto);
  try { storage.setItem(AUTO_KEY, JSON.stringify(a)); } catch { /* privater Modus */ }
  return a;
}

// Wie viele Liter passen beim nächsten Tanken rein?
// Mit Restreichweite: Tankgröße minus das, was laut Bordcomputer noch drin ist.
// Ohne: Tank bis auf die Reserve leer angenommen.
export function fillLiters(auto, rangeKm) {
  const a = normalizeAuto(auto);
  const hasRange = Number.isFinite(rangeKm) && rangeKm >= 0;
  const leftL = hasRange ? (rangeKm * a.consumption) / 100 : a.tankL * ASSUMED_LEFT_SHARE;
  const liters = Math.max(MIN_FILL_L, Math.min(a.tankL, Math.round(a.tankL - leftL)));
  return { liters, leftL: Math.round(leftL), estimated: !hasRange };
}

// Volle Reichweite des Autos, z. B. als Hinweis im Formular.
export function fullRangeKm(auto) {
  const a = normalizeAuto(auto);
  if (istElektro(a)) return Math.round((a.akkuKwh / a.kwh100) * 100);
  return Math.round((a.tankL / a.consumption) * 100);
}
