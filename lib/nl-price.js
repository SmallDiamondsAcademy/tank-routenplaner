// Durchschnittliche Tankstellenpreise in den Niederlanden.
// Quelle: CBS (Centraal Bureau voor de Statistiek), Tabelle 80416ned: Tagespreise, die einmal pro Woche erscheinen.
// Für die Niederlande gibt es keine offene Preis-API pro Tankstelle.
const TABELLE = 'https://opendata.cbs.nl/ODataApi/odata/80416ned/TypedDataSet';
const TABELLE_V4 = 'https://datasets.cbs.nl/odata/v1/CBS/80416ned/Observations'; // neuere Schnittstelle, andere Adresse
const MESSWERTE_V4 = { A047220: 'BenzineEuro95', A019275: 'Diesel' };
const FENSTER_TAGE = 28;

// Rückfallwerte, wenn CBS nicht erreichbar ist. Stand: CBS, 14.12.2026.
export const FALLBACK = { date: '2026-12-14', diesel: 2.048, e10: 2.082, e5: null, source: 'Rückfallwert' };

// Nach Datum filtern statt sortieren: $orderby wird von CBS nicht zuverlässig beachtet.
export async function nlAveragePrices(fetchImpl = fetch, now = new Date()) {
  const ab = new Date(now - FENSTER_TAGE * 864e5).toISOString().slice(0, 10).replaceAll('-', '');
  const gruende = [];
  for (const [tabelle, zeilen] of [[TABELLE, (v) => v], [TABELLE_V4, zeilenV4]]) {
    try {
      const url = new URL(tabelle);
      url.searchParams.set('$filter', `Perioden ge '${ab}'`);
      const res = await fetchImpl(url.href.replaceAll('+', '%20'), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const parsed = zeilen((await res.json()).value || []).map(parseCbsRow).filter(Boolean)
        .sort((a, b) => a.date.localeCompare(b.date)).at(-1);
      if (!parsed || parsed.date.replaceAll('-', '') < ab) throw new Error('keine aktuellen Werte');
      return parsed;
    } catch (err) {
      gruende.push(`${new URL(tabelle).hostname}: ${err.message}`);
    }
  }
  return { ...FALLBACK, grund: gruende.join('; ') };
}

// Neuere Schnittstelle: eine Zeile pro Messwert, hier zu einer Zeile pro Tag zusammengefasst.
function zeilenV4(werte) {
  const tage = new Map();
  for (const { Measure, Value, Perioden } of werte) {
    const spalte = MESSWERTE_V4[Measure];
    if (spalte) tage.set(Perioden, { ...tage.get(Perioden), Perioden, [spalte]: Value });
  }
  return [...tage.values()];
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
