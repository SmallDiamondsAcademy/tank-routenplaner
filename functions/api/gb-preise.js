// GET /api/gb-preise → amtliche Spritpreise aller britischen Tankstellen als CSV (Fuel Finder, gov.uk, Open Government Licence v3.0).
// Die Quelle antwortet nur Anfragen aus Großbritannien. Darum fragt die App dort nur nach, wenn der Nutzer selbst in Großbritannien
// ist; sonst kommt 204 (kein Inhalt), und es gelten Durchschnittspreise. Die große Datei liest erst der Browser (public/gb-sprit.js).
export const QUELLE = 'https://www.fuel-finder.service.gov.uk/internal/v1.0.2/csv/get-latest-fuel-prices-csv';
const nichts = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

export async function onRequestGet({ request }) {
  if (request.cf?.country !== 'GB') return nichts();
  try {
    const res = await fetch(QUELLE, {
      headers: { accept: 'text/csv', 'user-agent': 'goldroute-spritpreise' }, signal: AbortSignal.timeout(15000),
      cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 1800, '300-599': 0 } },
    });
    if (!res.ok || !res.body) return nichts();
    return new Response(res.body, { headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'private, max-age=900' } });
  } catch { return nichts(); }
}
