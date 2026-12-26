import { orteImUmkreis, parseHoflaeden } from '../../lib/hoflaeden.js';
import { eingetrageneHoefe, hoefeNahe, zusammenfuehren } from '../../lib/hoefe.js';
import { umkreisBox, zieleImUmkreis, parseZiele } from '../../lib/ausflug.js';
import { gemeldeteZeiten } from '../../lib/hof-zeiten.js';
import { deAveragePrice } from '../../lib/de-price.js';
import { json, error } from '../../lib/http.js';
import { isCoord, clampNumber } from '../../lib/validate.js';

// GET /api/genuss?lat=51.48&lon=7.22&km=25&fuel=diesel
// → { hoflaeden, ziele, sprit } für eine Genussroute: Hofläden (OSM + selbst eingetragene, mit Specials und
//   Hoffesten) und Ausflugsziele (Natur, Kultur, Besonderes, auf Wunsch Tierparks und Action, keine Freizeitketten) im Umkreis.
// Fällt eine der beiden Quellen aus, kommt die andere trotzdem (mit Hinweis).
export async function onRequestGet({ env, request }) {
  const params = new URL(request.url).searchParams;
  const point = [Number(params.get('lon')), Number(params.get('lat'))].map((n) => Math.round(n * 100) / 100);
  if (!params.get('lat') || !params.get('lon') || !isCoord(point)) return error('Startort fehlt.');
  const km = Math.round(clampNumber(params.get('km'), 5, 40, 25));
  const fuel = ['diesel', 'e5', 'e10'].includes(params.get('fuel')) ? params.get('fuel') : 'diesel';
  const sprit = deAveragePrice(fuel) || deAveragePrice('e5');
  const box = umkreisBox(point, km);
  const [hofErg, zielErg, index, zeiten] = await Promise.allSettled([
    orteImUmkreis(point, km, { env, request }),
    zieleImUmkreis(box, { env, request }),
    eingetrageneHoefe(env),
    gemeldeteZeiten(env),
  ]);
  const { elements, fehlt, gruende } = zielErg.status === 'fulfilled' ? zielErg.value : { elements: [], fehlt: ['kultur', 'natur'], gruende: [zielErg.reason] };
  const eigene = hoefeNahe(index.status === 'fulfilled' ? index.value : [], [point], km);
  const osm = hofErg.status === 'fulfilled' ? hofErg.value : [];
  if (hofErg.status === 'rejected' && fehlt.length >= 2 && !eigene.length) {
    return error('OpenStreetMap-Daten sind gerade nicht erreichbar. Bitte später noch einmal versuchen.', 503);
  }
  const hoflaeden = parseHoflaeden(zusammenfuehren(osm, eigene, index.status === 'fulfilled' ? index.value : []), [point], [0], { max: 100, maxAbstandKm: km, zeiten: zeiten.value })
    .sort((a, b) => a.entfernungKm - b.entfernungKm);
  const ziele = parseZiele(elements, point, km);
  return json({
    hoflaeden,
    ziele,
    fehlt: [hofErg.status === 'rejected' && 'hoefe', ...fehlt].filter(Boolean),
    // Kurzer Grund, falls OpenStreetMap nicht antwortet (hilft bei der Fehlersuche, keine Nutzerdaten).
    grund: [hofErg.reason, ...gruende].filter(Boolean).map((r) => String(r.message || r).slice(0, 200)),
    sprit: sprit && { price: sprit.price, date: sprit.date, fuel },
    quelle: 'OpenStreetMap',
  });
}
