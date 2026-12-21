import { umkreisQuery, pointsKey, fetchHofElements, parseHoflaeden } from '../../lib/hoflaeden.js';
import { eingetrageneHoefe, hoefeNahe, zusammenfuehren } from '../../lib/hoefe.js';
import { umkreisBox, fetchZiele, parseZiele } from '../../lib/ausflug.js';
import { deAveragePrice } from '../../lib/de-price.js';
import { cached } from '../../lib/cache.js';
import { json, error } from '../../lib/http.js';
import { isCoord, clampNumber } from '../../lib/validate.js';

// GET /api/genuss?lat=51.48&lon=7.22&km=25&fuel=diesel
// → { hoflaeden, ziele, sprit } für eine Genussroute: Hofläden (OSM + selbst eingetragene, mit Specials und
//   Hoffesten) und Ausflugsziele (Natur und Kultur, keine kommerziellen Freizeitketten) im Umkreis.
// Fällt eine der beiden Quellen aus, kommt die andere trotzdem (mit Hinweis).
export async function onRequestGet({ env, request }) {
  const params = new URL(request.url).searchParams;
  const point = [Number(params.get('lon')), Number(params.get('lat'))].map((n) => Math.round(n * 100) / 100);
  if (!params.get('lat') || !params.get('lon') || !isCoord(point)) return error('Startort fehlt.');
  const km = Math.round(clampNumber(params.get('km'), 5, 40, 25));
  const fuel = ['diesel', 'e5', 'e10'].includes(params.get('fuel')) ? params.get('fuel') : 'diesel';
  const sprit = deAveragePrice(fuel) || deAveragePrice('e5');
  const box = umkreisBox(point, km);
  const [hofErg, kulturErg, naturErg, index] = await Promise.allSettled([
    cached(`osm-hof-umkreis:v3:${pointsKey([point])}:${km}`, 7 * 86400,
      () => fetchHofElements([point], { query: umkreisQuery(point, km * 1000) })),
    cached(`osm-ausflug-kultur:v1:${box.join(',')}`, 14 * 86400, () => fetchZiele(box, { teil: 'kultur' })),
    cached(`osm-ausflug-natur:v1:${box.join(',')}`, 14 * 86400, () => fetchZiele(box, { teil: 'natur' })),
    eingetrageneHoefe(env),
  ]);
  const zielTeile = [kulturErg, naturErg];
  const zielErg = zielTeile.some((r) => r.status === 'fulfilled')
    ? { status: 'fulfilled', value: { value: zielTeile.flatMap((r) => (r.status === 'fulfilled' ? r.value.value : [])) } }
    : { status: 'rejected' };
  const eigene = hoefeNahe(index.status === 'fulfilled' ? index.value : [], [point], km);
  const osm = hofErg.status === 'fulfilled' ? hofErg.value.value : [];
  if (hofErg.status === 'rejected' && zielErg.status === 'rejected' && !eigene.length) {
    return error('OpenStreetMap-Daten sind gerade nicht erreichbar. Bitte später noch einmal versuchen.', 503);
  }
  const hoflaeden = parseHoflaeden(zusammenfuehren(osm, eigene, index), [point], [0], { max: 80 })
    .sort((a, b) => a.entfernungKm - b.entfernungKm);
  const ziele = zielErg.status === 'fulfilled' ? parseZiele(zielErg.value.value, point, km) : [];
  return json({
    hoflaeden,
    ziele,
    fehlt: [hofErg.status === 'rejected' && 'hoefe', kulturErg.status === 'rejected' && 'kultur', naturErg.status === 'rejected' && 'natur'].filter(Boolean),
    // Kurzer Grund, falls OpenStreetMap nicht antwortet (hilft bei der Fehlersuche, keine Nutzerdaten).
    grund: [hofErg, kulturErg, naturErg].filter((r) => r.status === 'rejected').map((r) => String(r.reason?.message || r.reason).slice(0, 200)),
    sprit: sprit && { price: sprit.price, date: sprit.date, fuel },
    quelle: 'OpenStreetMap',
  });
}
