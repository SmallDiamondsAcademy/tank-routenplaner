// Durchschnittliche Tankstellenpreise in den Niederlanden.
// Quelle: CBS (Centraal Bureau voor de Statistiek), Tabelle 80416ned, täglich aktualisiert.
// Für die Niederlande gibt es keine offene Preis-API pro Tankstelle.
const CBS = 'https://opendata.cbs.nl/ODataApi/odata/80416ned/TypedDataSet?$orderby=Perioden%20desc&$top=1';

// Rückfallwerte, wenn CBS nicht erreichbar ist. Stand: Woche bis 07.12.2026 (fuel-prices.eu).
export const FALLBACK = { date: '2026-12-07', diesel: 2.15, e10: 2.08, e5: 2.2, source: 'Rückfallwert' };

export async function nlAveragePrices(fetchImpl = fetch) {
  try {
    const res = await fetchImpl(CBS);
    if (!res.ok) throw new Error(String(res.status));
    const row = (await res.json()).value?.[0];
    const parsed = parseCbsRow(row);
    if (!parsed) throw new Error('unerwartetes Format');
    return parsed;
  } catch {
    return FALLBACK;
  }
}

// Spaltennamen bei CBS tragen Suffixe (z. B. "BenzineEuro95_1"), daher Suche per Präfix.
export function parseCbsRow(row) {
  if (!row) return null;
  const pick = (prefix) => {
    const key = Object.keys(row).find((k) => k.toLowerCase().startsWith(prefix));
    const v = key ? Number(row[key]) : NaN;
    return Number.isFinite(v) && v > 0 ? v : null;
  };
  const euro95 = pick('benzineeuro95');
  const diesel = pick('diesel');
  if (!euro95 || !diesel) return null;
  // In den Niederlanden ist Euro95 seit 2019 ein E10-Kraftstoff. Super Plus (E5) liegt meist ca. 0,10-0,15 € höher.
  return { date: formatPeriod(row.Perioden), diesel, e10: euro95, e5: null, source: 'CBS' };
}

function formatPeriod(p) {
  // CBS-Format: "2026MM12DD20" oder ähnlich; Ziffern herausziehen.
  const m = String(p || '').match(/(\d{4})\D*(\d{2})\D*(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : String(p || '');
}
