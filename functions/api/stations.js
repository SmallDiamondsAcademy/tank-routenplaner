import { samplePoints } from '../../lib/geo.js';
import { rankStations, compareWithNl, dedupeById } from '../../lib/cost.js';
import { stationsNear, FUELS } from '../../lib/tankerkoenig.js';
import { nlAveragePrices } from '../../lib/nl-price.js';
import { deAveragePrice } from '../../lib/de-price.js';
import { json, error, requireEnv, handleError } from '../../lib/http.js';
import { cached } from '../../lib/cache.js';
import { isCoord, clampNumber } from '../../lib/validate.js';
import { cumulativeKm, locateOnRoute, sliceRoute } from '../../lib/route-pos.js';
import { nlStationsAlong } from '../../lib/nl-stations.js';
import { markReachable, planTank, countryVerdict, reserveKm, startPrice } from '../../lib/tankplan.js';

// Body: { coords: [[lon,lat],...], fuel, liters, consumption, distanceKm?, rangeKm? }
// rangeKm = Restreichweite laut Bordcomputer. Ohne Angabe wird so gerechnet, als reiche der Tank für alles.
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
  const rangeKm = body.rangeKm == null || body.rangeKm === '' ? null : clampNumber(body.rangeKm, 0, 2000, null);
  const cum = cumulativeKm(coords, clampNumber(body.distanceKm, 0, 5000, 0));
  const routeKm = cum[cum.length - 1];
  // Preise nur dort abfragen, wo ein Stopp in Frage kommt: erreichbarer Teil plus Puffer fürs Vortanken.
  const searchCoords = rangeKm == null ? coords : sliceRoute(coords, cum, rangeKm + 150);

  // Ohne Tankerkönig-Schlüssel (Freischaltung dauert einige Tage) liefert die App trotzdem
  // Route, NL-Durchschnittspreise und Einkaufstipps, nur ohne Live-Preise für Deutschland.
  if (!env?.TANKERKOENIG_API_KEY) {
    const nl = await nlAverage();
    const nlPrice = nl[fuel] ?? null;
    const de = deAveragePrice(fuel);
    const nlStations = await loadNl(searchCoords, coords, cum, { nlPrice, fuel, liters, consumption });
    return json(
      {
        fuel,
        liters,
        consumption,
        ...planning(nlStations, [], { rangeKm, routeKm, liters, consumption }),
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
    // pro Suche, nacheinander und nur auf Knopfdruck. Damit viele Nutzer gleichzeitig suchen können,
    // landen die Punkte auf einem Raster (ca. 2 km) und jede Antwort liegt 5 Minuten im gemeinsamen
    // Zwischenspeicher. Wer kurz danach in derselben Gegend sucht, löst keine neue Anfrage aus.
    const points = samplePoints(searchCoords, 20, 6).map(snapToGrid);
    const found = [];
    const times = [];
    let missing = 0;
    for (const p of points) {
      try {
        const { value, cachedAt } = await cached(`tk:v1:${fuel}:${p[1]}:${p[0]}:${TK_RADIUS_KM}`, TK_CACHE_SECONDS, () =>
          stationsNear(p, { fuel, radiusKm: TK_RADIUS_KM, apiKey }),
        );
        found.push(...value);
        times.push(cachedAt);
      } catch (err) {
        if (/apikey|api-key|key/i.test(err.message)) throw err;
        // Einzelne Fehlschläge (z. B. Punkt in den Niederlanden oder Limit erreicht) überspringen.
        missing++;
      }
    }
    // Ältester Abrufzeitpunkt, damit die Anzeige nie frischer wirkt, als die Daten sind.
    const fetchedAt = times.length ? times.sort()[0] : new Date().toISOString();
    const ranked = rankStations(dedupeById(found), { coords, liters, consumption });
    const { referencePrice } = ranked;
    const stations = withRoutePos(ranked.stations, coords, cum).map((s) => ({ ...s, country: 'DE' }));
    const nl = await nlAverage();
    const nlPrice = nl[fuel] ?? null;
    const nlStations = await loadNl(searchCoords, coords, cum, { nlPrice, fuel, liters, consumption });
    return json(
      {
        fuel,
        liters,
        consumption,
        ...planning(nlStations, stations, { rangeKm, routeKm, liters, consumption }),
        referencePrice,
        startPrice: startPrice(stations),
        fetchedAt,
        dePartial: missing > 0 && missing < points.length,
        deUnavailable: missing > 0 && missing === points.length,
        stations: markReachable(stations, rangeKm ?? Infinity).slice(0, 15),
        nl: { ...nl, price: nlPrice },
        nlComparison: compareWithNl({ bestDePrice: stations[0]?.price, nlPrice, liters }),
      },
      { maxAge: 0 },
    );
  } catch (err) {
    return handleError(err);
  }
}

const TK_RADIUS_KM = 8;
export const TK_CACHE_SECONDS = 300;
const GRID = 0.02; // Grad, ca. 1,4 bis 2,2 km. Der Suchradius von 8 km deckt den Versatz locker ab.

export function snapToGrid([lng, lat]) {
  const snap = (n) => Math.round(Math.round(n / GRID) * GRID * 1000) / 1000;
  return [snap(lng), snap(lat)];
}

// CBS meldet den NL-Durchschnitt einmal täglich. Eine Stunde Zwischenspeicher reicht völlig.
async function nlAverage() {
  return (await cached('cbs:v1', 3600, () => nlAveragePrices())).value;
}

function withRoutePos(stations, coords, cum) {
  return stations.map((s) => ({ ...s, routeKm: Math.round(locateOnRoute([s.lng, s.lat], coords, cum).routeKm) }));
}

// Tankstellen in NL (OpenStreetMap) mit geschätztem Preis. Fehler dort sollen die Suche nicht kippen.
async function loadNl(searchCoords, coords, cum, { nlPrice, fuel, liters, consumption }) {
  if (typeof nlPrice !== 'number') return [];
  try {
    const found = await nlStationsAlong(searchCoords, { nlAverage: nlPrice, fuel });
    const { stations } = rankStations(found, { coords, liters, consumption });
    return withRoutePos(stations, coords, cum);
  } catch {
    return [];
  }
}

function planning(nlStations, deStations, { rangeKm, routeKm, liters, consumption }) {
  const all = [...deStations, ...nlStations];
  const range = rangeKm ?? Infinity;
  const opts = { rangeKm: range, liters, consumption };
  return {
    rangeKm,
    routeKm: Math.round(routeKm),
    reserveKm: rangeKm == null ? null : reserveKm(rangeKm),
    reachesDestination: rangeKm == null ? null : rangeKm - reserveKm(rangeKm) >= routeKm,
    plan: planTank(all, opts),
    verdict: countryVerdict(all, opts),
    nlStations: markReachable(nlStations, range).slice(0, 10),
  };
}
