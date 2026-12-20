import { samplePoints } from '../../lib/geo.js';
import { rankStations, compareWithNl, dedupeById } from '../../lib/cost.js';
import { stationsNear, FUELS } from '../../lib/tankerkoenig.js';
import { nlAveragePrices } from '../../lib/nl-price.js';
import { deAveragePrice } from '../../lib/de-price.js';
import { json, error, requireEnv, handleError } from '../../lib/http.js';
import { isCoord, clampNumber } from '../../lib/validate.js';

// Body: { coords: [[lon,lat],...], fuel, liters, consumption }
export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return error('Ungültige Anfrage.');
  }
  const coords = Array.isArray(body?.coords) ? body.coords.filter(isCoord).slice(0, 2000) : [];
  if (coords.length < 2) return error('Keine Route übergeben.');
  const fuel = FUELS.includes(body.fuel) ? body.fuel : 'diesel';
  const liters = clampNumber(body.liters, 5, 150, 50);
  const consumption = clampNumber(body.consumption, 2, 30, 6.5);

  // Ohne Tankerkönig-Schlüssel (Freischaltung dauert einige Tage) liefert die App trotzdem
  // Route, NL-Durchschnittspreise und Einkaufstipps, nur ohne Live-Preise für Deutschland.
  if (!env?.TANKERKOENIG_API_KEY) {
    const nl = await nlAveragePrices();
    const nlPrice = nl[fuel] ?? null;
    const de = deAveragePrice(fuel);
    return json(
      {
        fuel,
        liters,
        consumption,
        dePricesUnavailable: true,
        deAverage: de,
        referencePrice: de?.price ?? null,
        stations: [],
        nl: { ...nl, price: nlPrice },
        nlComparison: compareWithNl({ bestDePrice: de?.price, nlPrice, liters }),
      },
      { maxAge: 300 },
    );
  }

  try {
    const apiKey = requireEnv(env, 'TANKERKOENIG_API_KEY');
    // Tankerkönig bittet darum, die kostenlose API sparsam zu nutzen. Daher höchstens 6 Abfragepunkte
    // pro Suche, nacheinander und nur auf Knopfdruck. Die Preise kommen live von der MTS-K.
    const points = samplePoints(coords, 20, 6);
    const fetchedAt = new Date().toISOString();
    const found = [];
    for (const p of points) {
      try {
        found.push(...(await stationsNear(p, { fuel, radiusKm: 8, apiKey })));
      } catch (err) {
        if (/apikey|api-key|key/i.test(err.message)) throw err;
        // Einzelne Fehlschläge (z. B. Punkt in den Niederlanden) überspringen.
      }
    }
    const { stations, referencePrice } = rankStations(dedupeById(found), { coords, liters, consumption });
    const nl = await nlAveragePrices();
    const nlPrice = nl[fuel] ?? null;
    return json(
      {
        fuel,
        liters,
        consumption,
        referencePrice,
        fetchedAt,
        stations: stations.slice(0, 15),
        nl: { ...nl, price: nlPrice },
        nlComparison: compareWithNl({ bestDePrice: stations[0]?.price, nlPrice, liters }),
      },
      { maxAge: 0 },
    );
  } catch (err) {
    return handleError(err);
  }
}
