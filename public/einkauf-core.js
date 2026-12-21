// Einkaufen an der Route: reine Rechenlogik ohne Browser-Abhängigkeiten (auch in Node testbar).
// Koordinaten sind [lon, lat].
import { haversineKm } from './live-core.js';

export const DEFAULT_BUDGET = 80;
// Wie lib/einkauf-route.js: Straße länger als Luftlinie.
const ROAD_FACTOR = 1.4;
// Laden gilt als „beim Tankstopp“, wenn er höchstens so weit von der Tankstelle entfernt ist.
export const NEAR_STOP_KM = 0.6;

const round2 = (n) => Math.round(n * 100) / 100;

// Durchschnittlicher Preisvorteil in NL (in %) für die Sachen auf der Einkaufsliste.
// Ohne Liste: Schnitt über alle Lebensmittel, die in NL günstiger sind.
export function basketSavingsPct(guenstiger, liste) {
  const withPct = (guenstiger || []).filter((i) => typeof i.ersparnis === 'number');
  const chosen = withPct.filter((i) => liste?.has?.(i.id));
  const use = chosen.length ? chosen : withPct;
  if (!use.length) return { pct: 0, fromList: false, items: [] };
  const pct = use.reduce((s, i) => s + i.ersparnis, 0) / use.length;
  return { pct: Math.round(pct * 10) / 10, fromList: chosen.length > 0, items: use.map((i) => i.was) };
}

// Bewertet die Läden: geschätzte Ersparnis beim Einkauf minus Spritkosten für den Umweg.
// stops: geplante Tankstopps in NL als [lon, lat]. Liegt ein Laden direkt daneben, zählt nur der Weg
// von der Tankstelle zum Laden als Umweg.
export function scoreShops(shops, { budget = DEFAULT_BUDGET, pct = 0, consumption = 6.5, fuelPrice = 2, stops = [] } = {}) {
  const out = (shops || []).map((s) => {
    const pos = [s.lng, s.lat];
    let stopKm = Infinity;
    for (const st of stops) stopKm = Math.min(stopKm, haversineKm(pos, st));
    const beimTankstopp = stopKm <= NEAR_STOP_KM;
    const detourKm = beimTankstopp ? Math.min(s.detourKm, Math.round(stopKm * 2 * ROAD_FACTOR * 10) / 10) : s.detourKm;
    const detourMin = beimTankstopp ? Math.max(1, Math.round((detourKm / 30) * 60)) : s.detourMin;
    const faktor = (1 - pct / 100) * (1 + (s.preisniveau ?? 0) / 100);
    const einkauf = round2(budget * (1 - faktor));
    const umweg = round2((detourKm * consumption) / 100 * fuelPrice);
    return {
      ...s,
      beimTankstopp,
      stopM: Number.isFinite(stopKm) ? Math.round(stopKm * 1000) : null,
      detourKm,
      detourMin,
      ersparnisEinkauf: einkauf,
      umwegKosten: umweg,
      netto: round2(einkauf - umweg),
    };
  });
  return out.sort((a, b) => b.netto - a.netto || a.detourKm - b.detourKm);
}

// Geplante Tankstopps in NL aus dem Tankplan der Preisabfrage.
export function nlStops(prices) {
  return (prices?.plan?.stops || [])
    .map((st) => st.station)
    .filter((s) => s?.country === 'NL' && typeof s.lat === 'number')
    .map((s) => [s.lng, s.lat]);
}

export function fuelPriceFor(prices) {
  return prices?.plan?.stops?.[0]?.station?.price ?? prices?.nl?.price ?? prices?.referencePrice ?? 2;
}
