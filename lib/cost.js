import { distanceToRouteKm } from './geo.js';

// Straßen sind länger als die Luftlinie; grober Zuschlag für den Umweg.
export const ROAD_FACTOR = 1.3;

// Berechnet für jede Tankstelle, was eine volle Tankfüllung inklusive Umweg kostet.
// stations: [{ id, name, lat, lng, price, ... }]
// opts: { coords, liters, consumption } (consumption in l/100 km)
export function rankStations(stations, { coords, liters, consumption }) {
  const priced = stations.filter((s) => typeof s.price === 'number' && s.price > 0);
  if (priced.length === 0) return { stations: [], referencePrice: null };

  const referencePrice = median(priced.map((s) => s.price));

  const ranked = priced.map((s) => {
    const offRouteKm = distanceToRouteKm([s.lng, s.lat], coords);
    const detourKm = round(offRouteKm * 2 * ROAD_FACTOR, 1);
    const detourCost = (detourKm * consumption) / 100 * s.price;
    const fillCost = liters * s.price;
    const total = fillCost + detourCost;
    const savings = liters * referencePrice - total;
    return {
      ...s,
      detourKm,
      detourCost: round(detourCost, 2),
      fillCost: round(fillCost, 2),
      total: round(total, 2),
      savings: round(savings, 2),
    };
  });

  ranked.sort((a, b) => a.total - b.total);
  return { stations: ranked, referencePrice: round(referencePrice, 3) };
}

// Lohnt sich das Tanken in den Niederlanden? Positiv = NL ist günstiger.
export function compareWithNl({ bestDePrice, nlPrice, liters }) {
  if (typeof bestDePrice !== 'number' || typeof nlPrice !== 'number') return null;
  const diff = round((bestDePrice - nlPrice) * liters, 2);
  return { bestDePrice, nlPrice, liters, savingsInNl: diff, worthIt: diff > 0 };
}

export function dedupeById(stations) {
  const seen = new Map();
  for (const s of stations) if (!seen.has(s.id)) seen.set(s.id, s);
  return [...seen.values()];
}

function median(values) {
  const v = [...values].sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

function round(n, digits) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}
