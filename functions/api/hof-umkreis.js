import { umkreisQuery, pointsKey, fetchHofElements, parseHoflaeden } from '../../lib/hoflaeden.js';
import { eingetrageneHoefe, hoefeNahe, zusammenfuehren } from '../../lib/hoefe.js';
import { deAveragePrice } from '../../lib/de-price.js';
import { cached } from '../../lib/cache.js';
import { json, error, handleError } from '../../lib/http.js';
import { isCoord, clampNumber } from '../../lib/validate.js';

// GET /api/hof-umkreis?lat=51.48&lon=7.22&km=20&fuel=diesel
// → { hoflaeden, sprit } Hofläden und Hofautomaten im Umkreis (höchstens 30 km) für die Einkaufstour,
//   dazu der DE-Durchschnittspreis des Kraftstoffs für die Fahrtkosten.
export async function onRequestGet({ request, env }) {
  const params = new URL(request.url).searchParams;
  // Auf ~1 km runden: schont Overpass, und Nachbarn teilen sich den Zwischenspeicher.
  const point = [Number(params.get('lon')), Number(params.get('lat'))].map((n) => Math.round(n * 100) / 100);
  if (!params.get('lat') || !params.get('lon') || !isCoord(point)) return error('Startort fehlt.');
  const km = Math.round(clampNumber(params.get('km'), 3, 30, 20));
  const fuel = ['diesel', 'e5', 'e10'].includes(params.get('fuel')) ? params.get('fuel') : 'diesel';
  const sprit = deAveragePrice(fuel) || deAveragePrice('e5');
  try {
    const [{ value }, index] = await Promise.all([
      cached(`osm-hof-umkreis:v1:${pointsKey([point])}:${km}`, 7 * 86400,
        () => fetchHofElements([point], { query: umkreisQuery(point, km * 1000) })),
      eingetrageneHoefe(env),
    ]);
    const eigene = hoefeNahe(index, [point], km);
    // Ein einzelner „Routenpunkt“ zu Hause: detourKm ist dann die Fahrt hin und zurück.
    // Höchstens 60 Höfe und die 6 nächsten Discounter, damit die Stadt nicht nur aus Discountern besteht.
    const alle = parseHoflaeden(zusammenfuehren(value, eigene), [point], [0], { max: Infinity }).sort((a, b) => a.entfernungKm - b.entfernungKm);
    const hoflaeden = [
      ...alle.filter((h) => h.art !== 'discounter').slice(0, 60),
      ...alle.filter((h) => h.art === 'discounter').slice(0, 6),
    ];
    return json({ hoflaeden, sprit: sprit && { price: sprit.price, date: sprit.date, fuel }, quelle: 'OpenStreetMap' });
  } catch (err) {
    return handleError(err);
  }
}
