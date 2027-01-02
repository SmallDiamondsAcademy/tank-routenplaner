// Tankplan: Welche Tankstelle(n) auf der Route sind mit der Restreichweite erreichbar,
// und lohnt es sich, kurz vorzutanken, um eine deutlich günstigere Tankstelle weiter vorne zu erreichen?
//
// Jede Station braucht: routeKm (Straßenkilometer ab Start), detourKm (Umweg hin und zurück), price.
// Einheiten: km, Liter, €/l. consumption in l/100 km.

export const MIN_RESERVE_KM = 30;
// Unter diesem Vorteil (in €) gilt ein Vorschlag als „etwa gleich“.
export const SIGNIFICANT_EUR = 1.5;

export function reserveKm(rangeKm) {
  return Math.max(MIN_RESERVE_KM, Math.round(rangeKm * 0.1));
}

// Kilometer, die man fahren muss, um eine Station von `fromKm` aus zu erreichen (inkl. halbem Umweg).
function kmTo(s, fromKm) {
  return s.routeKm - fromKm + s.detourKm / 2;
}

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

// Markiert erreichbare Stationen und hängt „Reserve bei Ankunft“ an.
export function markReachable(stations, rangeKm) {
  const limit = Number.isFinite(rangeKm) ? rangeKm - reserveKm(rangeKm) : Infinity;
  return stations.map((s) => {
    const needKm = kmTo(s, 0);
    return {
      ...s,
      reachable: needKm <= limit,
      rangeLeftKm: Number.isFinite(rangeKm) ? Math.round(rangeKm - needKm) : null,
    };
  });
}

// Liefert den besten Plan:
// { type: 'single'|'split', stops: [{ station, liters, cost }], total, savingsVsBestSingle, compare }
export function planTank(stations, { rangeKm = Infinity, liters, consumption }) {
  const reserve = Number.isFinite(rangeKm) ? reserveKm(rangeKm) : 0;
  const usable = Number.isFinite(rangeKm) ? rangeKm - reserve : Infinity;
  const fuelCost = (s, l) => l * s.price + (s.detourKm * consumption) / 100 * s.price;

  const reachable = stations.filter((s) => kmTo(s, 0) <= usable);
  if (reachable.length === 0) return null;

  const singles = reachable.map((s) => ({
    type: 'single',
    stops: [{ station: s, liters, cost: round(fuelCost(s, liters)) }],
    total: round(fuelCost(s, liters)),
  }));
  singles.sort((a, b) => a.total - b.total);
  const bestSingle = singles[0];

  // Vortanken: an A nur so viel, dass man B mit Reserve erreicht, dort den Rest.
  let bestSplit = null;
  for (const a of reachable) {
    const rangeAtA = usable - kmTo(a, 0); // Restreichweite (ohne Reserve) bei Ankunft an A
    for (const b of stations) {
      if (b.routeKm <= a.routeKm || b.price >= a.price) continue;
      const kmAtoB = b.routeKm - a.routeKm + a.detourKm / 2 + b.detourKm / 2;
      const missingKm = kmAtoB - rangeAtA;
      if (missingKm <= 0) continue; // B ist ohnehin erreichbar, dann genügt ein Stopp
      const atA = Math.max(5, Math.ceil((missingKm * consumption) / 100 / 5) * 5);
      if (atA >= liters) continue;
      const total = round(fuelCost(a, atA) + fuelCost(b, liters - atA));
      if (!bestSplit || total < bestSplit.total) {
        bestSplit = {
          type: 'split',
          stops: [
            { station: a, liters: atA, cost: round(fuelCost(a, atA)) },
            { station: b, liters: liters - atA, cost: round(fuelCost(b, liters - atA)) },
          ],
          total,
        };
      }
    }
  }

  const best = bestSplit && bestSingle.total - bestSplit.total >= SIGNIFICANT_EUR ? bestSplit : bestSingle;
  return {
    ...best,
    reserveKm: reserve,
    bestSingle,
    savingsVsBestSingle: best === bestSingle ? 0 : round(bestSingle.total - best.total),
  };
}

// Empfehlung Land: beste Füllung in DE gegen beste in NL auf der Strecke (jeweils inkl. Umweg).
// Die Restreichweite spielt hier keine Rolle, weil man eine Station weiter vorne durch Vortanken
// immer erreichen kann. Wie das geht, sagt der Tankplan.
export function countryVerdict(stations, { liters, consumption }) {
  const cost = (s) => round(liters * s.price + (s.detourKm * consumption) / 100 * s.price);
  const bestOf = (country) =>
    stations
      .filter((s) => (s.country || 'DE') === country)
      .map((s) => ({ station: s, total: cost(s) }))
      .sort((a, b) => a.total - b.total)[0] || null;
  const de = bestOf('DE');
  const nl = bestOf('NL');
  if (!de && !nl) return null;
  if (!nl) return { winner: 'DE', de, nl: null, diff: null };
  if (!de) return { winner: 'NL', de: null, nl, diff: null };
  const diff = round(de.total - nl.total); // positiv = NL günstiger
  const winner = Math.abs(diff) < SIGNIFICANT_EUR ? 'gleich' : diff > 0 ? 'NL' : 'DE';
  return { winner, de, nl, diff };
}

// Führt die Strecke nach Großbritannien: dort tanken oder vor der Überfahrt? diff positiv = drüben günstiger.
export function gbVerdict(stations, { liters, consumption }) {
  const beste = (liste) => liste.map((s) => ({ station: s, total: round(liters * s.price + (s.detourKm * consumption) / 100 * s.price) }))
    .sort((a, b) => a.total - b.total)[0] || null;
  const gb = beste(stations.filter((s) => s.country === 'GB'));
  const sonst = beste(stations.filter((s) => s.country !== 'GB'));
  if (!gb || !sonst) return null;
  const diff = round(sonst.total - gb.total);
  return { winner: Math.abs(diff) < SIGNIFICANT_EUR ? 'gleich' : diff > 0 ? 'GB' : 'sonst', gb, sonst, diff };
}

// Durchschnittspreis der Tankstellen am Startort (bis `withinKm` Straßen-km ab Start).
// Vergleichsbasis für „Deine Ersparnis“: Was hätte das Tanken direkt vor der Abfahrt gekostet?
export function startPrice(stations, withinKm = 10) {
  const near = stations.filter((s) => typeof s.price === 'number' && typeof s.routeKm === 'number' && s.routeKm <= withinKm);
  if (!near.length) return null;
  return { price: round(near.reduce((a, s) => a + s.price, 0) / near.length, 3), count: near.length, withinKm };
}
