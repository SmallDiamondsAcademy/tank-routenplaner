import { rankStations, compareWithNl, dedupeById } from '../../lib/cost.js';
import { FUELS } from '../../lib/tankerkoenig.js';
import { LimitError, gebiet, mittelpunkte, naheRoute, preiseFuer } from '../../lib/tk-gebiet.js';
import { nlAveragePrices } from '../../lib/nl-price.js';
import { sucheErlaubt } from '../../lib/tageslimit.js';
import { deAveragePrice } from '../../lib/de-price.js';
import { json, error, requireEnv, handleError } from '../../lib/http.js';
import { peek, remember } from '../../lib/cache.js';
import { isCoord, clampNumber } from '../../lib/validate.js';
import { cumulativeKm, locateOnRoute, sliceRoute } from '../../lib/route-pos.js';
import { nlStationsAlong } from '../../lib/nl-stations.js';
import { gbAverage, inEuro } from '../../lib/gb-price.js';
import { gbStationsAlong, gbTeil } from '../../lib/gb-stations.js';
import { inGb } from '../../public/gb-core.js';
import { markReachable, planTank, countryVerdict, gbVerdict, reserveKm, startPrice } from '../../lib/tankplan.js';

// Body: { coords: [[lon,lat],...], fuel, liters, consumption, distanceKm?, rangeKm?, gbPreise? }
// gbPreise = echte Preise nahe der Strecke, wenn der Nutzer gerade in Großbritannien ist (public/gb-sprit.js).
// rangeKm = Restreichweite laut Bordcomputer. Ohne Angabe wird so gerechnet, als reiche der Tank für alles.
export async function onRequestPost(context) {
  const { request, env } = context;
  const imHintergrund = context.waitUntil && ((p) => context.waitUntil(p));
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

  const gb = await ladeGb(searchCoords, coords, cum, { fuel, liters, consumption, live: body.gbPreise, env, request });
  // Für Strecken, die ganz in Großbritannien liegen, gibt es in Deutschland nichts abzufragen.
  const festland = gb.teil ? searchCoords.filter((c) => !inGb(c)) : searchCoords;
  const nurGb = gb.teil > 0 && festland.length < 2;
  // Auf dem Weg dorthin geht es lange durch Belgien und Frankreich: die wenigen Abfragen nur für den deutschen Teil nutzen.
  const deTeil = gb.teil ? festland.filter(([lon]) => lon > 5.85) : festland;

  // Ohne Tankerkönig-Schlüssel (Freischaltung dauert einige Tage) liefert die App trotzdem
  // Route, NL-Durchschnittspreise und Einkaufstipps, nur ohne Live-Preise für Deutschland.
  const ohneLivePreise = async (extra, maxAge) => {
    const nl = await nlAverage();
    const nlPrice = nl[fuel] ?? null;
    const de = deAveragePrice(fuel);
    const nlStations = await loadNl(searchCoords, coords, cum, { nlPrice, fuel, liters, consumption, store: env?.ALARME, imHintergrund });
    return json(
      {
        fuel,
        liters,
        consumption,
        ...planning(nlStations, [], gb, { rangeKm, routeKm, liters, consumption }),
        dePricesUnavailable: true,
        ...extra,
        deAverage: de,
        referencePrice: de?.price ?? null,
        stations: [],
        nl: { ...nl, price: nlPrice },
        nlComparison: compareWithNl({ bestDePrice: de?.price, nlPrice, liters }),
      },
      { maxAge },
    );
  };
  if (!env?.TANKERKOENIG_API_KEY && !nurGb) return ohneLivePreise({}, 300);

  try {
    const apiKey = nurGb ? '' : requireEnv(env, 'TANKERKOENIG_API_KEY');
    // Höchstens 3 Abfragen pro Suche, nur auf Knopfdruck und für alle Nutzer geteilt (siehe lib/tk-gebiet.js).
    const points = nurGb || !deTeil.length ? [] : mittelpunkte(deTeil);
    const found = [];
    const times = [];
    let missing = 0;
    let deLimit = false;
    let erlaubt; // Jede Suche zählt höchstens einmal, und nur, wenn sie neue Preise holt.
    const darfNeu = () => (erlaubt ??= sucheErlaubt(env.ALARME));
    for (const p of points) {
      try {
        const { value, cachedAt } = await gebiet(p, apiKey, fetch, darfNeu);
        found.push(...preiseFuer(naheRoute(value, deTeil), fuel));
        times.push(cachedAt);
      } catch (err) {
        if (/apikey|api-key|key/i.test(err.message)) throw err;
        // Einzelne Fehlschläge (z. B. Punkt in den Niederlanden oder Limit erreicht) überspringen.
        if (err instanceof LimitError) deLimit = true;
        missing++;
      }
    }
    if (deLimit && !found.length) return ohneLivePreise({ deLimit }, 0);
    // Ältester Abrufzeitpunkt, damit die Anzeige nie frischer wirkt, als die Daten sind.
    const fetchedAt = times.length ? times.sort()[0] : new Date().toISOString();
    const ranked = rankStations(dedupeById(found), { coords, liters, consumption });
    const { referencePrice } = ranked;
    const stations = withRoutePos(ranked.stations, coords, cum).map((s) => ({ ...s, country: 'DE' }));
    const nl = await nlAverage();
    const nlPrice = nl[fuel] ?? null;
    const nlStations = await loadNl(searchCoords, coords, cum, { nlPrice, fuel, liters, consumption, store: env?.ALARME, imHintergrund });
    return json(
      {
        fuel,
        liters,
        consumption,
        ...planning(nlStations, stations, gb, { rangeKm, routeKm, liters, consumption }),
        referencePrice: referencePrice ?? gb.referencePrice,
        nurGb,
        startPrice: startPrice([...stations, ...gb.stations]),
        fetchedAt,
        deLimit,
        dePartial: missing > 0 && missing < points.length,
        deUnavailable: missing > 0 && missing === points.length,
        stations: markReachable(stations, rangeKm ?? Infinity).slice(0, 15),
        nl: { ...nl, price: nlPrice },
        nlComparison: nurGb ? null : compareWithNl({ bestDePrice: stations[0]?.price, nlPrice, liters }),
      },
      { maxAge: 0 },
    );
  } catch (err) {
    return handleError(err);
  }
}

// CBS veröffentlicht den NL-Durchschnitt einmal pro Woche. Eine Stunde Zwischenspeicher reicht völlig,
// den Rückfallwert nur kurz behalten.
async function nlAverage() {
  const hit = await peek('cbs:v2');
  if (hit) return hit.value;
  const value = await nlAveragePrices();
  await remember('cbs:v2', value, value.source === 'CBS' ? 3600 : 600);
  return value;
}

function withRoutePos(stations, coords, cum) {
  return stations.map((s) => ({ ...s, routeKm: Math.round(locateOnRoute([s.lng, s.lat], coords, cum).routeKm) }));
}

// Tankstellen in NL (OpenStreetMap) mit geschätztem Preis. Fehler dort sollen die Suche nicht kippen.
async function loadNl(searchCoords, coords, cum, { nlPrice, fuel, liters, consumption, store, imHintergrund }) {
  if (typeof nlPrice !== 'number') return [];
  try {
    const found = await nlStationsAlong(searchCoords, { nlAverage: nlPrice, fuel, store, imHintergrund });
    const { stations } = rankStations(found, { coords, liters, consumption });
    return withRoutePos(stations, coords, cum);
  } catch {
    return [];
  }
}

// Tankstellen in Großbritannien. Fehler dort sollen die Suche nicht kippen.
// teil = Zahl der Streckenpunkte drüben, 0 = die Strecke führt nicht hin.
async function ladeGb(searchCoords, coords, cum, { fuel, liters, consumption, live, env, request }) {
  const teil = gbTeil(searchCoords);
  const leer = { teil: teil.length, stations: [], referencePrice: null, info: null };
  if (teil.length < 2) return { ...leer, teil: 0 };
  try {
    const schnitt = await peek('gb-schnitt:v1').then((h) => h?.value) || await gbAverage().then(async (v) => {
      await remember('gb-schnitt:v1', v, v.grund ? 600 : 21600);
      return v;
    });
    const info = { pence: schnitt.pence[fuel], price: inEuro(schnitt.pence[fuel], schnitt.kurs), date: schnitt.date, kurs: schnitt.kurs, kursDate: schnitt.kursDate, source: schnitt.source, ...(schnitt.grund ? { grund: schnitt.grund } : {}) };
    try {
      const found = await gbStationsAlong(teil, { schnitt, fuel, live, env, request });
      const r = rankStations(found, { coords, liters, consumption });
      return { ...leer, referencePrice: r.referencePrice, info: { ...info, live: found.length > 0 && !found[0].estimated }, stations: withRoutePos(r.stations, coords, cum) };
    } catch {
      return { ...leer, info };
    }
  } catch {
    return leer;
  }
}

function planning(nlStations, deStations, gb, { rangeKm, routeKm, liters, consumption }) {
  const all = [...deStations, ...nlStations, ...gb.stations];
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
    ...(gb.teil ? { gb: gb.info, gbVerdict: gbVerdict(all, opts), gbStations: markReachable(gb.stations, range).slice(0, 15) } : {}),
  };
}
