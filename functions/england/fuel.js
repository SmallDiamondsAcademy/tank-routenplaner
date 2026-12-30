import { error } from '../../lib/http.js';

// Amtliche Spritpreise aller britischen Tankstellen (Fuel Finder, gov.uk, Open Government Licence v3.0) unverändert durchreichen.
// Die Quelle antwortet nur Anfragen aus Großbritannien. Von dort klappt es, von anderswo kommt eine klare Absage, und die Seite
// zeigt dann Tankstellen ohne Preis. Gelesen wird die Datei erst im Browser (public/england/fuel-csv.js).
export const QUELLE = 'https://www.fuel-finder.service.gov.uk/internal/v1.0.2/csv/get-latest-fuel-prices-csv';

export async function onRequestGet() {
  try {
    const res = await fetch(QUELLE, { headers: { accept: 'text/csv', 'user-agent': 'goldroute-spritpreise' }, signal: AbortSignal.timeout(15000), cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 7200, '300-599': 0 } } });
    if (!res.ok || !res.body) return error('Prices are not available here right now.', 503);
    return new Response(res.body, { headers: { 'content-type': 'text/csv; charset=utf-8' } });
  } catch { return error('Prices are not available here right now.', 503); }
}
