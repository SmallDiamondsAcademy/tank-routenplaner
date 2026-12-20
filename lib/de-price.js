// Durchschnittliche Tankstellenpreise in Deutschland, solange kein Tankerkönig-Schlüssel gesetzt ist.
// Quelle: EU Weekly Oil Bulletin der Europäischen Kommission (CC BY 4.0), über fuel-prices.eu.
// Wöchentlich erscheinend; der Wert hier wird von Hand nachgetragen.
// In Deutschland ist „Euro-Super 95“ im Bulletin Super E5. Für E10 weist das Bulletin keinen eigenen Wert aus.
export const DE_AVERAGE = {
  date: '2026-12-14',
  diesel: 2.08,
  e5: 1.925,
  e10: null,
  source: 'EU Weekly Oil Bulletin',
};

export function deAveragePrice(fuel) {
  const price = DE_AVERAGE[fuel];
  return typeof price === 'number' ? { ...DE_AVERAGE, price } : null;
}
