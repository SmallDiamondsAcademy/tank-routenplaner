import { eingetrageneHoefe, alsElement } from '../../lib/hoefe.js';
import { parseHoflaeden } from '../../lib/hoflaeden.js';
import { json, handleError } from '../../lib/http.js';

// GET /api/spezialitaeten → { hoefe } alle öffentlichen, selbst eingetragenen Höfe, die etwas Genaueres anbieten
// (Saison-Special, Preisliste oder weitere Produkte), für den Reiter „Regional“. Gleiche Felder wie bei /api/hof-umkreis,
// aber ohne Entfernung: Die rechnet der Browser, damit kein Standort übertragen wird.
export async function onRequestGet({ env }) {
  try {
    const index = (await eingetrageneHoefe(env)).filter((h) => h.specials?.length || h.sortiment?.length || h.mehr);
    const hoefe = parseHoflaeden(index.map(alsElement), [[10, 51]], [0], { max: 1000 })
      .map(({ routeKm, entfernungKm, detourKm, detourMin, ...h }) => h);
    return json({ hoefe }, { maxAge: 60 });
  } catch (err) {
    return handleError(err);
  }
}
