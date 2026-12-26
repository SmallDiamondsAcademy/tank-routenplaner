import { route, routeVariants, NichtErreichbarError } from '../../lib/ors.js';
import { json, error, requireEnv, handleError } from '../../lib/http.js';
import { isCoord } from '../../lib/validate.js';
import { cached } from '../../lib/cache.js';

// openrouteservice erlaubt kostenlos etwa 2.000 Routen pro Tag. Gleiche Strecken (Start und Ziel auf
// ca. 100 m gerundet) werden deshalb einen Tag lang für alle Nutzer zwischengespeichert.
export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return error('Ungültige Anfrage.');
  }
  if (!isCoord(body?.start) || !isCoord(body?.end)) return error('Start und Ziel fehlen.');
  const round = ([lon, lat]) => [Math.round(lon * 1000) / 1000, Math.round(lat * 1000) / 1000];
  const start = round(body.start);
  const end = round(body.end);
  // Zwischenziele, z. B. die Tankstelle für die Navigation, die Höfe einer Einkaufstour oder die Stopps
  // einer Genussroute (höchstens 8).
  const via = Array.isArray(body.via) ? body.via.filter(isCoord).slice(0, 8).map(round) : [];
  // Stellen zum Umfahren, z. B. ein Stau für die Ausweichroute (höchstens 3).
  const avoid = Array.isArray(body.avoid) ? body.avoid.filter(isCoord).slice(0, 3).map(round) : [];
  // Nummern der Zwischenziele, durch die nur hindurchgefahren wird (Stützpunkte einer gewählten Route).
  const durch = Array.isArray(body.durch) ? body.durch.filter((i) => Number.isInteger(i) && i >= 0 && i < via.length) : [];
  const preference = ['fastest', 'shortest', 'recommended'].includes(body.preference) ? body.preference : 'fastest';
  // Genussroute: Ausflugsziele liegen oft abseits der Straße, dann zählt die nächste Straße im Umkreis.
  const umkreisM = body.ausflug === true ? 1500 : 0;
  try {
    const apiKey = requireEnv(env, 'ORS_API_KEY');
    // Auswahl mehrerer Routen (günstigste, schnellste, optimale) für die Planung.
    if (body.varianten === true && !via.length) {
      const key = `ors-varianten:v2:${start}:${end}${avoid.length ? `:ohne:${avoid.join(';')}` : ''}`;
      const { value } = await cached(key, avoid.length ? 900 : 86400, () => routeVariants(start, end, apiKey, fetch, { avoid }));
      // Oben die schnellste wie bisher, damit ältere Teile der App weiter funktionieren.
      return json({ ...value[0], varianten: value });
    }
    const key = `ors-route:v4:${preference}:${durch.join(',')}:${start}:${via.join(';')}:${end}${avoid.length ? `:ohne:${avoid.join(';')}` : ''}${umkreisM ? ':ausflug' : ''}`;
    // Umfahrungen nur 15 Minuten speichern: Staus lösen sich auf.
    const ttl = avoid.length ? 900 : 86400;
    const { value } = await cached(key, ttl, () => route(start, end, apiKey, fetch, { via, avoid, durch, preference, umkreisM }));
    return json(value);
  } catch (err) {
    // `punkt`: Nummer des Zwischenziels (0 = erstes), -1 = Start. Die Genussroute lässt es weg und plant neu.
    if (err instanceof NichtErreichbarError) return json({ error: err.message, punkt: err.punkt - 1 }, { status: 422 });
    return handleError(err);
  }
}
