// Genussroute: Ausflug für einen halben Tag, einen Tag oder ein Wochenende ab Standort oder Wunschort.
// Verbindet 2–4 besondere Hofläden (Specials, Hoffeste, eigene Preisliste, Bio …) mit Unternehmungen
// in der Nähe (Aussicht, Burg, Museum, See, Natur) zu einer Rundfahrt mit Uhrzeiten.
// Rechenteil ohne DOM, damit testbar. Keine Handelsketten, keine kommerziellen Freizeitketten.
import { besonderheit, offenJetzt, rundfahrt, ROAD_FACTOR } from './hof-core.js';
import { festeAnTagen } from './hof-feste.js';
import { heute } from './hof-specials.js';
import { REGIONEN, jetztDort } from './regionen.js';

export const ARTEN = {
  aussicht: { label: 'Aussicht', icon: '🏞️', minuten: 25 },
  burg: { label: 'Burg & Schloss', icon: '🏰', minuten: 60 },
  museum: { label: 'Museum', icon: '🏛️', minuten: 75 },
  wasser: { label: 'See & Wasser', icon: '🌊', minuten: 45 },
  natur: { label: 'Natur & Wandern', icon: '🥾', minuten: 75 },
};

// Umkreis, Zahl der Höfe und Ausflugsziele, Zeitrahmen je Tag (Minuten), Startzeit.
export const DAUER = {
  halb: { label: 'Halber Tag', km: 15, hoefe: 2, ziele: 1, minuten: 270, startUhr: '13:00', tage: 1 },
  tag: { label: 'Ganzer Tag', km: 25, hoefe: 3, ziele: 2, minuten: 480, startUhr: '10:00', tage: 1 },
  wochenende: { label: 'Wochenende', km: 35, hoefe: 4, ziele: 2, minuten: 480, startUhr: '10:00', tage: 2 },
};

export const HOF_MINUTEN = 25;
export const FEST_MINUTEN = 90;
export const KMH_LAND = 45; // Landstraße und Dörfer
const MAX_KANDIDATEN_HOF = 9;
const MAX_KANDIDATEN_ZIEL = 12;
const KM_GEWICHT = 0.12; // ein Punkt Besonderheit ist etwa 8 km Fahrt wert

function luftKm([lon1, lat1], [lon2, lat2]) {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2
    + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}
const pos = (x) => [x.lng, x.lat];

// Datum + Uhrzeit als lokale Zeit (der Nutzer ist in Deutschland).
export function zeitpunkt(datum, uhr) {
  return new Date(`${datum}T${uhr}:00`);
}
const plusMin = (d, min) => new Date(d.getTime() + min * 60000);
export const uhrText = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// Ausflugstage: heute, nächster Samstag, nächster Sonntag; Wochenende = nächster Sa + So.
export function ausflugTage(wann, now = new Date()) {
  const d = heute(now);
  const tag = new Date(`${d}T12:00:00Z`).getUTCDay();
  const plus = (n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const bisSa = (6 - tag + 7) % 7; // heute Samstag → 0
  if (wann === 'wochenende') return tag === 0 ? [d] : [plus(bisSa), plus(bisSa + 1)];
  if (wann === 'samstag') return [plus(bisSa)];
  if (wann === 'sonntag') return [plus((7 - tag) % 7)];
  return [d];
}

// Hat der Hof an dem Tag zu? Probiert Vormittag und Nachmittag. null = unbekannt.
export function amTagZu(oh, datum) {
  if (!oh) return null;
  const morgens = offenJetzt(oh, zeitpunkt(datum, '11:00'));
  const mittags = offenJetzt(oh, zeitpunkt(datum, '15:00'));
  if (morgens === null || mittags === null) return null;
  return !morgens && !mittags;
}

// Wie lohnend ist ein Hof für diesen Ausflug? → { punkte, gruende, fest }
export function hofWert(h, datum) {
  const b = besonderheit(h, zeitpunkt(datum, '11:00'));
  let punkte = b.punkte;
  // „jetzt offen“ heißt hier: am Ausflugstag um 11 Uhr offen.
  const gruende = b.gruende.map((g) => (g === 'jetzt offen' ? 'an dem Tag offen' : g));
  const fest = festeAnTagen(h, [datum])[0] || null;
  if (fest) {
    punkte += 8;
    gruende.unshift(`🎪 ${fest.titel}`);
  }
  return { punkte, gruende, fest };
}

export function zielWert(z, interessen) {
  if (interessen && !interessen.has(z.art)) return null;
  return 2 + (z.bekannt || 0) + (z.art === 'burg' ? 0.5 : 0);
}

function* teilmengen(arr, k, startAt = 0, prefix = []) {
  if (prefix.length === k) { yield prefix; return; }
  for (let i = startAt; i < arr.length; i++) yield* teilmengen(arr, k, i + 1, [...prefix, arr[i]]);
}

// Billigste Stelle, um einen Punkt in die Rundfahrt einzufügen → { extraKm, index }.
export function einfuegen(start, reihenfolge, punkt) {
  const kette = [start, ...reihenfolge.map(pos), start];
  let best = { extraKm: Infinity, index: 0 };
  for (let i = 0; i < kette.length - 1; i++) {
    const extra = (luftKm(kette[i], punkt) + luftKm(punkt, kette[i + 1]) - luftKm(kette[i], kette[i + 1])) * ROAD_FACTOR;
    if (extra < best.extraKm) best = { extraKm: extra, index: i };
  }
  return best;
}

const aufenthalt = (st) => (st.typ === 'hof' ? (st.fest ? FEST_MINUTEN : HOF_MINUTEN) : ARTEN[st.item.art]?.minuten || 45);

// Uhrzeiten entlang der Reihenfolge: Ankunft, Aufenthalt, ob gerade offen. Liefert Stopps + Summen.
export function zeitplan(start, stopps, datum, startUhr) {
  let t = zeitpunkt(datum, startUhr);
  let p = start;
  let km = 0;
  const out = stopps.map((st) => {
    const leg = luftKm(p, pos(st.item)) * ROAD_FACTOR;
    km += leg;
    t = plusMin(t, Math.round((leg / KMH_LAND) * 60));
    const ankunft = t;
    const bleib = aufenthalt(st);
    t = plusMin(t, bleib);
    p = pos(st.item);
    return { ...st, ankunft: uhrText(ankunft), bleibMin: bleib, offen: offenJetzt(st.item.oeffnungszeiten, ankunft) };
  });
  const zurueck = luftKm(p, start) * ROAD_FACTOR;
  km += zurueck;
  t = plusMin(t, Math.round((zurueck / KMH_LAND) * 60));
  const fahrMin = Math.round((km / KMH_LAND) * 60);
  return { stopps: out, km: Math.round(km * 10) / 10, fahrMin, ende: uhrText(t), gesamtMin: Math.round((t - zeitpunkt(datum, startUhr)) / 60000) };
}

// Plant einen Ausflugstag. `start` = [lng, lat]. `ausschluss` = schon verplante Ids (Wochenende: Tag 2).
export function planeTag({ start, hoefe = [], ziele = [], datum, dauer = 'tag', interessen = null, ausschluss = new Set() }) {
  const d = DAUER[dauer] || DAUER.tag;
  // Höfe: am Ausflugstag sicher geschlossene nur, wenn dort kein Fest ist.
  const hofKand = hoefe
    .filter((h) => !ausschluss.has(h.id) && luftKm(start, pos(h)) <= d.km)
    .map((h) => ({ h, ...hofWert(h, datum) }))
    .filter((x) => x.fest || amTagZu(x.h.oeffnungszeiten, datum) !== true)
    .sort((a, b) => b.punkte - a.punkte || luftKm(start, pos(a.h)) - luftKm(start, pos(b.h)))
    .slice(0, MAX_KANDIDATEN_HOF);
  const k = Math.min(d.hoefe, hofKand.length);
  let auswahl = [];
  if (k > 0) {
    let best = null;
    for (const set of teilmengen(hofKand, k)) {
      const tour = rundfahrt(start, set.map((x) => x.h));
      const wert = set.reduce((s, x) => s + x.punkte, 0) - tour.km * KM_GEWICHT;
      if (!best || wert > best.wert) best = { wert, set, reihenfolge: tour.reihenfolge };
    }
    auswahl = best.reihenfolge.map((h) => {
      const x = best.set.find((y) => y.h === h);
      return { typ: 'hof', item: h, gruende: x.gruende, fest: x.fest };
    });
  }
  // Ausflugsziele dort einfügen, wo sie am wenigsten Umweg machen; möglichst verschiedene Arten.
  const zielKand = ziele
    .filter((z) => !ausschluss.has(z.id) && luftKm(start, pos(z)) <= d.km)
    // Museum an dem Tag zu? Raus. Burgen kann man meist auch von außen ansehen.
    .filter((z) => z.art !== 'museum' || amTagZu(z.oeffnungszeiten, datum) !== true)
    .map((z) => ({ z, wert: zielWert(z, interessen) }))
    .filter((x) => x.wert != null)
    .sort((a, b) => b.wert - a.wert)
    .slice(0, MAX_KANDIDATEN_ZIEL);
  const arten = new Set();
  for (let n = 0; n < d.ziele; n++) {
    let best = null;
    for (const { z, wert } of zielKand) {
      if (auswahl.some((s) => s.item.id === z.id)) continue;
      const ins = einfuegen(start, auswahl.map((s) => s.item), pos(z));
      if (ins.extraKm > d.km) continue;
      const v = wert - ins.extraKm * KM_GEWICHT - (arten.has(z.art) ? 2 : 0);
      if (!best || v > best.v) best = { v, z, ins };
    }
    if (!best) break;
    arten.add(best.z.art);
    auswahl.splice(best.ins.index, 0, { typ: 'ziel', item: best.z });
  }
  if (!auswahl.length) return { stopps: [], km: 0, fahrMin: 0, datum, leer: true };
  // Reihenfolge noch einmal ganz durchrechnen (höchstens 7 Stopps: 5.040 Möglichkeiten).
  if (auswahl.length <= 7) {
    const tour = rundfahrt(start, auswahl.map((s) => s.item));
    auswahl = tour.reihenfolge.map((item) => auswahl.find((s) => s.item === item));
  }
  // Fest mit Uhrzeit? Nicht zu früh ankommen ist hier zu fein; der Zeitrahmen zählt.
  let plan = zeitplan(start, auswahl, datum, d.startUhr);
  // Passt es nicht in den Tag: erst Ausflugsziele, dann Höfe (mindestens 2 bleiben) weglassen.
  while (plan.gesamtMin > d.minuten && auswahl.length > 2) {
    const ziel = [...auswahl].reverse().find((s) => s.typ === 'ziel');
    const weg = ziel || [...auswahl].filter((s) => !s.fest).pop();
    if (!weg) break;
    auswahl = auswahl.filter((s) => s !== weg);
    plan = zeitplan(start, auswahl, datum, d.startUhr);
  }
  return { ...plan, datum, startUhr: d.startUhr };
}

// Ganzer Ausflug: ein oder zwei Tage (Wochenende ohne doppelte Stopps).
export function planeGenussroute({ start, hoefe, ziele, wann = 'heute', dauer = 'tag', interessen = null, now = new Date() }) {
  const tage = dauer === 'wochenende' ? ausflugTage('wochenende', now) : ausflugTage(wann, now).slice(0, 1);
  const ausschluss = new Set();
  return tage.map((datum) => {
    const tag = planeTag({ start, hoefe, ziele, datum, dauer, interessen, ausschluss });
    for (const s of tag.stopps) ausschluss.add(s.item.id);
    return tag;
  });
}

// Regionale Spezialitäten rund um den Startort (siehe regionen.js): passt zum Einkauf beim Hof.
export function regionenBei(start, km, { now = new Date(), regionen = REGIONEN } = {}) {
  return regionen
    .map((r) => ({ region: r, dinge: jetztDort(r, now), abstand: luftKm(start, [r.lng, r.lat]) - r.km }))
    .filter((x) => x.abstand <= km)
    .sort((a, b) => a.abstand - b.abstand)
    .filter((x) => x.dinge.length)
    .slice(0, 3);
}

// Live-Fahrt: Stopps der Genussroute auf einer (neu berechneten) Strecke einordnen, der Reihe nach.
// `locate(point, track, hintIdx)` aus live-core.js. Liefert dieselben Stopps mit routeKm.
export function stoppsEinordnen(stopps, track, locate) {
  let idx = 0;
  return stopps.map((s) => {
    const r = locate([s.lng, s.lat], track, idx);
    idx = r.idx;
    return { ...s, routeKm: r.routeKm };
  });
}
