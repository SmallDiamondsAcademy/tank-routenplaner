// Fahrt teilen: Link bauen und beim Öffnen wieder auslesen.
// Im Link stehen nur Ortsnamen, Restreichweite und Kraftstoff, nie Koordinaten.
// Ein Startort aus „Mein Standort“ kommt nur hinein, wenn der Nutzer das ausdrücklich will.

export const FUELS = ['diesel', 'e10', 'e5'];
const MAX_TEXT = 120;

const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_TEXT);

/** Baut die Teilen-Adresse, z. B. https://…/?von=Bochum&nach=Venlo&reichweite=180&sprit=diesel */
export function buildShareUrl(base, { start, end, rangeKm, fuel }) {
  const url = new URL('/', base);
  const von = clean(start);
  const nach = clean(end);
  if (von) url.searchParams.set('von', von);
  if (nach) url.searchParams.set('nach', nach);
  const r = Number(rangeKm);
  if (rangeKm !== '' && rangeKm != null && Number.isFinite(r) && r >= 0 && r <= 2000) {
    url.searchParams.set('reichweite', String(Math.round(r)));
  }
  if (FUELS.includes(fuel)) url.searchParams.set('sprit', fuel);
  return url.toString();
}

/** Liest eine geteilte Fahrt aus der Adresse. Gibt null zurück, wenn kein Ziel drinsteht. */
export function parseShareParams(search) {
  const p = new URLSearchParams(search);
  const end = clean(p.get('nach'));
  if (!end) return null;
  const start = clean(p.get('von'));
  const r = p.get('reichweite');
  const rangeNum = r == null || r === '' ? NaN : Number(r);
  const fuel = p.get('sprit');
  return {
    start,
    end,
    rangeKm: Number.isFinite(rangeNum) && rangeNum >= 0 && rangeNum <= 2000 ? Math.round(rangeNum) : null,
    fuel: FUELS.includes(fuel) ? fuel : null,
  };
}

const price = (n) => `${n.toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} €/l`;
const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const name = (s) => `${s.brand || s.name}${s.place ? ` (${s.place})` : ''}`;

/** Kurzer Text für WhatsApp & Co. mit Strecke und Tankplan. */
export function shareText({ startLabel, endLabel, distanceKm, fuelName, prices }) {
  const lines = [];
  lines.push(startLabel
    ? `⛽ Fahrt ${startLabel} → ${endLabel}, ${distanceKm.toLocaleString('de-DE')} km (${fuelName})`
    : `⛽ Fahrt nach ${endLabel} (${fuelName})`);
  const plan = prices?.plan;
  if (plan?.type === 'split') {
    const [a, b] = plan.stops;
    lines.push(`Tankplan: bei km ${a.station.routeKm} ${a.liters} l bei ${name(a.station)} für ${price(a.station.price)}, `
      + `dann bei km ${b.station.routeKm} ${b.liters} l bei ${name(b.station)} für ${b.station.estimated ? 'ca. ' : ''}${price(b.station.price)}.`);
  } else if (plan?.stops?.length) {
    const a = plan.stops[0];
    lines.push(`Tankplan: bei km ${a.station.routeKm} bei ${name(a.station)} volltanken, ${a.station.estimated ? 'ca. ' : ''}${price(a.station.price)}.`);
  } else if (prices?.stations?.[0]) {
    const s = prices.stations[0];
    lines.push(`Günstigste Tankstelle: ${name(s)}, ${price(s.price)}.`);
  }
  const v = prices?.verdict;
  if (v?.winner === 'NL') lines.push(`Tanken in den Niederlanden spart etwa ${eur(v.diff)}.`);
  else if (v?.winner === 'DE') lines.push(`In Deutschland tanken ist etwa ${eur(-v.diff)} günstiger.`);
  lines.push('Aktuelle Preise und Karte:');
  return lines.join('\n');
}
