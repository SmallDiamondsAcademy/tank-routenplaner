import { orteImUmkreis, parseHoflaeden, parseMaerkte } from '../../lib/hoflaeden.js';
import { eingetrageneHoefe, hoefeNahe, zusammenfuehren } from '../../lib/hoefe.js';
import { deAveragePrice } from '../../lib/de-price.js';
import { gemeldeteWaren } from '../../lib/markt-waren.js';
import { gemeldeteZeiten } from '../../lib/hof-zeiten.js';
import { json, error, handleError } from '../../lib/http.js';
import { isCoord, clampNumber } from '../../lib/validate.js';

// GET /api/hof-umkreis?lat=51.48&lon=7.22&km=20&fuel=diesel
// → { hoflaeden, maerkte, sprit } Erzeuger und Wochenmärkte im Umkreis (höchstens 30 km) für die Hoftour,
//   dazu der DE-Durchschnittspreis des Kraftstoffs für die Fahrtkosten. Keine Handelsketten.
export async function onRequestGet({ request, env }) {
  const params = new URL(request.url).searchParams;
  // Auf ~1 km runden: schont Overpass, und Nachbarn teilen sich den Zwischenspeicher.
  const point = [Number(params.get('lon')), Number(params.get('lat'))].map((n) => Math.round(n * 100) / 100);
  if (!params.get('lat') || !params.get('lon') || !isCoord(point)) return error('Startort fehlt.');
  const km = Math.round(clampNumber(params.get('km'), 3, 30, 20));
  const fuel = ['diesel', 'e5', 'e10'].includes(params.get('fuel')) ? params.get('fuel') : 'diesel';
  const sprit = deAveragePrice(fuel) || deAveragePrice('e5');
  try {
    const [value, index, gemeldet, zeiten] = await Promise.all([
      orteImUmkreis(point, km, { env, request }),
      eingetrageneHoefe(env),
      gemeldeteWaren(env),
      gemeldeteZeiten(env),
    ]);
    const eigene = hoefeNahe(index, [point], km);
    // Ein einzelner „Routenpunkt“ zu Hause: detourKm ist dann die Fahrt hin und zurück.
    const hoflaeden = parseHoflaeden(zusammenfuehren(value, eigene, index), [point], [0], { max: 120, maxAbstandKm: km, zeiten }).sort((a, b) => a.entfernungKm - b.entfernungKm);
    const maerkte = parseMaerkte(value, [point], [0], { maxAbstandKm: km, index, gemeldet }).sort((a, b) => a.entfernungKm - b.entfernungKm);
    return json({ hoflaeden, maerkte, sprit: sprit && { price: sprit.price, date: sprit.date, fuel }, quelle: 'OpenStreetMap' });
  } catch (err) {
    return handleError(err);
  }
}
