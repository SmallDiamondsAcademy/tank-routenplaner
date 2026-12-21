// Getankt erkennen und Ersparnis merken.
// Erhöht jemand die Restreichweite um mindestens REFUEL_MIN_KM, gilt das als Tankvorgang.
// Reicht die neue Reichweite (mit Reserve) bis zum Ziel, braucht die Fahrt keinen Tankstopp mehr.
// Tankvorgänge bleiben nur auf diesem Gerät (localStorage), nie auf dem Server.

export const REFUEL_MIN_KM = 40;
export const LOG_KEY = 'tankplaner-tankvorgaenge';
export const LOG_MAX = 300;
// Tankstellen „am Startort“: bis so viele Straßen-km ab Start.
export const START_KM = 10;

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

// Reserve wie im Tankplan (lib/tankplan.js): 10 % der Reichweite, mindestens 30 km.
export function reserveKm(rangeKm) {
  return Math.max(30, Math.round(rangeKm * 0.1));
}

// beforeKm: bisherige Restreichweite (null = unbekannt), afterKm: neue Angabe,
// remainingKm: noch zu fahrende Strecke bis zum Ziel (null = keine Fahrt geplant).
// Liefert null, wenn die Angabe nicht nach Tanken aussieht.
export function detectRefuel({ beforeKm, afterKm, remainingKm = null }) {
  if (!Number.isFinite(afterKm) || afterKm <= 0) return null;
  if (!Number.isFinite(beforeKm)) return null;
  const gainedKm = afterKm - beforeKm;
  if (gainedKm < REFUEL_MIN_KM) return null;
  return { gainedKm: Math.round(gainedKm), ...reach(afterKm, remainingKm) };
}

// Reicht die Reichweite (mit Reserve) für die restliche Strecke?
export function reach(rangeKm, remainingKm) {
  const reserve = reserveKm(rangeKm);
  if (!Number.isFinite(remainingKm)) return { reaches: null, reserveKm: reserve, spareKm: null };
  return {
    reaches: rangeKm - reserve >= remainingKm,
    reserveKm: reserve,
    spareKm: Math.round(rangeKm - remainingKm),
  };
}

// Getankte Liter schätzen: gewonnene Reichweite × Verbrauch, höchstens ein voller Tank.
export function estimateLiters(gainedKm, { consumption, tankL }) {
  const l = (gainedKm * consumption) / 100;
  return Math.max(1, Math.round(Math.min(tankL || Infinity, l)));
}

// Vergleichspreis „am Startort“: Durchschnitt der deutschen Tankstellen bis START_KM ab Start.
// Ohne solche Stationen (oder ohne Live-Preise) gilt der Durchschnitt aller Stationen bzw. der DE-Schnitt.
export function startReference(prices) {
  const de = (prices?.stations || []).filter((s) => (s.country || 'DE') === 'DE' && typeof s.price === 'number');
  if (typeof prices?.startPrice?.price === 'number') {
    return { price: prices.startPrice.price, label: 'Tankstellen am Startort' };
  }
  const near = de.filter((s) => typeof s.routeKm === 'number' && s.routeKm <= START_KM);
  if (near.length) return { price: round(near.reduce((a, s) => a + s.price, 0) / near.length, 3), label: 'Tankstellen am Startort' };
  if (typeof prices?.deAverage?.price === 'number') return { price: prices.deAverage.price, label: 'DE-Durchschnitt' };
  if (typeof prices?.referencePrice === 'number') return { price: prices.referencePrice, label: 'Durchschnitt an der Strecke' };
  return null;
}

// Ersparnis eines Tankvorgangs: (Vergleichspreis − bezahlter Preis) × Liter − Kosten des Umwegs.
export function savedEur({ liters, price, refPrice, detourKm = 0, consumption = 0 }) {
  if (![liters, price, refPrice].every(Number.isFinite)) return null;
  const detourCost = ((detourKm || 0) * consumption) / 100 * price;
  return round((refPrice - price) * liters - detourCost);
}

export function buildEntry({ beforeKm, afterKm, auto, station = null, ref = null, trip = '', at = new Date(), assumed = false }) {
  const gainedKm = Math.round(afterKm - (beforeKm ?? 0));
  const liters = estimateLiters(gainedKm, auto);
  const e = {
    id: `${at.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    at: at.toISOString(),
    beforeKm: beforeKm == null ? null : Math.round(beforeKm),
    afterKm: Math.round(afterKm),
    liters,
    litersEstimated: true,
    consumption: auto.consumption,
    fuel: auto.fuel,
    station: station ? {
      name: station.brand || station.name || 'Tankstelle',
      place: station.place || '',
      country: station.country || 'DE',
      estimated: Boolean(station.estimated),
    } : null,
    stationAssumed: Boolean(station && assumed),
    price: typeof station?.price === 'number' ? station.price : null,
    detourKm: station?.detourKm || 0,
    refPrice: ref?.price ?? null,
    refLabel: ref?.label ?? null,
    trip: String(trip || '').slice(0, 120),
  };
  return withSaving(e);
}

export function withSaving(e) {
  return { ...e, savedEur: savedEur({ liters: e.liters, price: e.price, refPrice: e.refPrice, detourKm: e.detourKm, consumption: e.consumption }) };
}

// ---------- Speicher ----------

export function loadLog(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(LOG_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((e) => e && typeof e.at === 'string') : [];
  } catch {
    return [];
  }
}

function saveLog(list, storage) {
  try { storage.setItem(LOG_KEY, JSON.stringify(list.slice(-LOG_MAX))); } catch { /* privater Modus */ }
}

export function addEntry(entry, storage = globalThis.localStorage) {
  const list = loadLog(storage);
  list.push(entry);
  saveLog(list, storage);
  return entry;
}

// Liter oder Preis von Hand korrigieren. Ersparnis wird neu gerechnet.
export function updateEntry(id, changes, storage = globalThis.localStorage) {
  const list = loadLog(storage);
  const i = list.findIndex((e) => e.id === id);
  if (i < 0) return null;
  const next = { ...list[i] };
  if (Number.isFinite(changes.liters) && changes.liters > 0 && changes.liters <= 200) {
    next.liters = round(changes.liters, 1);
    next.litersEstimated = false;
  }
  if (Number.isFinite(changes.price) && changes.price > 0.5 && changes.price < 5) {
    next.price = round(changes.price, 3);
    next.stationAssumed = false;
  }
  list[i] = withSaving(next);
  saveLog(list, storage);
  return list[i];
}

export function removeEntry(id, storage = globalThis.localStorage) {
  saveLog(loadLog(storage).filter((e) => e.id !== id), storage);
}

// Summen für diesen Monat, dieses Jahr und insgesamt.
export function summarize(list, now = new Date()) {
  const sum = (arr) => round(arr.reduce((a, e) => a + (e.savedEur || 0), 0));
  const liters = (arr) => round(arr.reduce((a, e) => a + (e.liters || 0), 0), 0);
  const d = (e) => new Date(e.at);
  const year = list.filter((e) => d(e).getFullYear() === now.getFullYear());
  const month = year.filter((e) => d(e).getMonth() === now.getMonth());
  return {
    month: { eur: sum(month), count: month.length, liters: liters(month) },
    year: { eur: sum(year), count: year.length, liters: liters(year) },
    total: { eur: sum(list), count: list.length, liters: liters(list) },
    unknown: list.filter((e) => e.savedEur == null).length,
  };
}

// Nächste Tankstelle zu einem Punkt [lon, lat] (bis maxKm Luftlinie), z. B. „wo bin ich gerade?“.
export function nearestStation(stations, [lon, lat], maxKm = 1.5) {
  let best = null;
  for (const s of stations || []) {
    if (typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;
    const dx = (s.lng - lon) * 111.32 * Math.cos((lat * Math.PI) / 180);
    const dy = (s.lat - lat) * 110.57;
    const km = Math.hypot(dx, dy);
    if (km <= maxKm && (!best || km < best.km)) best = { station: s, km };
  }
  return best?.station || null;
}

// ---------- Nachtanken unterwegs ----------

export const TOPUP_MIN_L = 15; // erst ab so viel freiem Platz im Tank lohnt ein Stopp
export const TOPUP_MIN_EUR = 2; // so viel muss ein Nachtank-Stopp mindestens sparen
export const TOPUP_MIN_CENT = 0.05; // und so viel unter dem üblichen Preis der Strecke liegen (€/l)

// Wie viel passt gerade in den Tank? (Tankgröße minus Restreichweite × Verbrauch)
export function freeLiters(rangeLeftKm, { tankL, consumption }) {
  if (!Number.isFinite(rangeLeftKm)) return 0;
  return Math.max(0, Math.round(tankL - (rangeLeftKm * consumption) / 100));
}

// Erreichbare Tankstellen vor mir (mit Reserve), günstigste Füllung zuerst.
export function stationsAhead(stations, { progressKm, rangeLeftKm, liters, consumption, skip = new Set() }) {
  const usable = Number.isFinite(rangeLeftKm) ? rangeLeftKm - reserveKm(rangeLeftKm) : Infinity;
  const cost = (s) => s.price * liters + ((s.detourKm || 0) * consumption) / 100 * s.price;
  return (stations || [])
    .filter((s) => typeof s.price === 'number' && typeof s.routeKm === 'number' && s.routeKm > progressKm + 0.8)
    .filter((s) => !skip.has(s.id || `${s.lat},${s.lng}`))
    .filter((s) => s.routeKm - progressKm + (s.detourKm || 0) / 2 <= usable)
    .map((s) => ({ ...s, fillCost: round(cost(s)) }))
    .sort((a, b) => a.fillCost - b.fillCost);
}

// Lohnt sich unterwegs Nachtanken, obwohl die Reichweite bis zum Ziel reicht?
// Ja, wenn eine Tankstelle vor mir deutlich unter dem üblichen Preis der Strecke (Median) liegt
// und die Füllung samt Umweg mindestens TOPUP_MIN_EUR spart. Geschätzte NL-Preise zählen nicht.
export function topUpOffer(stations, { progressKm, rangeLeftKm, tankL, consumption, skip }) {
  const liters = freeLiters(rangeLeftKm, { tankL, consumption });
  if (liters < TOPUP_MIN_L) return null;
  const ahead = stationsAhead((stations || []).filter((s) => !s.estimated), { progressKm, rangeLeftKm, liters, consumption, skip });
  if (ahead.length < 3) return null;
  const prices = ahead.map((s) => s.price).sort((a, b) => a - b);
  const mid = prices.length >> 1;
  const typical = prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
  const best = ahead[0];
  const saving = round((typical - best.price) * liters - ((best.detourKm || 0) * consumption) / 100 * best.price);
  if (typical - best.price < TOPUP_MIN_CENT || saving < TOPUP_MIN_EUR) return null;
  return { station: best, liters, savingEur: saving, typicalPrice: round(typical, 3) };
}
