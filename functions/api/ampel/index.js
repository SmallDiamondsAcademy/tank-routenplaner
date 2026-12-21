import { json, error, handleError } from '../../../lib/http.js';
import { cached } from '../../../lib/cache.js';
import { loadSeries } from '../../../lib/ampel-store.js';
import { FUELS, REGIONS, WINDOW_MS, fuelSeries, nearestRegion, regionById, verdict } from '../../../lib/ampel.js';

// GET /api/ampel?region=ruhr&fuel=diesel  (oder ?lat=…&lng=… für die nächstgelegene Region)
// → Preisverlauf der letzten 7 Tage und die Ansage „jetzt tanken“ / „lieber warten“.
export async function onRequestGet({ request, env }) {
  try {
    const q = new URL(request.url).searchParams;
    const fuel = q.get('fuel') || 'diesel';
    if (!FUELS.includes(fuel)) return error('Unbekannter Kraftstoff.');
    let region = regionById(q.get('region') || '');
    if (!region) {
      const lat = Number(q.get('lat'));
      const lng = Number(q.get('lng'));
      region = q.has('lat') && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
        ? nearestRegion(lat, lng)
        : REGIONS[0];
    }

    let points = [];
    let collecting = Boolean(env?.ALARME);
    if (collecting) {
      const { value } = await cached(`ampel:v1:${region.id}`, 300, async () => (await loadSeries(env.ALARME))[region.id] || []);
      points = fuelSeries(value, fuel);
    }
    const now = Date.now();
    const series = points.filter((p) => p.t >= now - WINDOW_MS);
    return json({
      region: { id: region.id, name: region.name },
      regions: REGIONS.map(({ id, name }) => ({ id, name })),
      fuel,
      collecting,
      series,
      verdict: verdict(points, now),
    });
  } catch (err) {
    return handleError(err);
  }
}
