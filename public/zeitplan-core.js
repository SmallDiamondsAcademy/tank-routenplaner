// „Wann willst du da sein?“: rückwärts rechnen, wann man spätestens losfahren sollte. Reine Rechenlogik, ohne Browser testbar.
// Die Zuschläge sind Erfahrungswerte der Goldroute, keine amtlichen Werte.
import { nurGefahren } from './strassen-core.js';

export const STOPP_MIN = 10; // Tanken samt kurzem Umweg
export const EINKAUF_MIN = 15;
// So viel länger dauert es auf betroffenen Abschnitten.
const LANGSAMER = {
  glaette: { gefahr: 0.3, warnung: 0.12 }, schnee: { gefahr: 0.3, warnung: 0.12 }, nebel: { gefahr: 0.15, warnung: 0.05 },
  regen: { gefahr: 0.12, warnung: 0.05 }, sturm: { gefahr: 0.08, warnung: 0.03 }, hagel: { gefahr: 0.1, warnung: 0.05 },
};

/** Mehr Zeit wegen Glätte, Schnee, Nebel usw., höchstens 40 % der Fahrzeit. */
export function wetterZuschlag(warnungen, distanceKm, fahrMin) {
  if (!warnungen?.length || !(distanceKm > 0)) return 0;
  const anteil = nurGefahren(warnungen).reduce((s, w) => s + LANGSAMER[w.art][w.stufe] * Math.min(1, Math.max(0, w.bisKm - w.vonKm) / distanceKm), 0);
  return Math.round(fahrMin * Math.min(0.4, anteil));
}

/** Pausen: 15 Minuten nach je zwei Stunden (ADAC, wenige Minuten darüber brauchen keine), beruflich 45 Minuten nach je 4,5 Stunden Lenkzeit (EU). */
export function pausenMin(fahrMin, beruf = false) {
  const mal = (min, spiel = 0) => Math.max(0, Math.ceil((fahrMin - spiel) / min) - 1);
  return beruf ? Math.max(mal(270) * 45, mal(120, 20) * 15) : mal(120, 20) * 15;
}

/** Alles, was zwischen Abfahrt und Ankunft Zeit kostet: { teile: [{ name, min }], gesamt, ohnePuffer } */
export function zeitbedarf({ fahrMin, distanceKm = 0, stauMin = 0, tankStopps = 0, ladeMin = 0, einkauf = false, beruf = false, warnungen = [] }) {
  const fahrt = Math.round(fahrMin);
  // Wer lädt, macht dabei Pause.
  const pause = Math.max(0, pausenMin(fahrt, beruf) - ladeMin);
  const teile = [
    { name: 'Fahrzeit', min: fahrt },
    { name: 'Stau', min: Math.round(stauMin) },
    { name: 'Langsamer wegen des Wetters', min: wetterZuschlag(warnungen, distanceKm, fahrt) },
    { name: tankStopps > 1 ? `${tankStopps} Tankstopps` : 'Tankstopp', min: tankStopps * STOPP_MIN },
    { name: 'Laden', min: Math.round(ladeMin) },
    { name: 'Einkauf beim Hof', min: einkauf ? EINKAUF_MIN : 0 },
    { name: 'Pausen', min: pause },
  ].filter((t) => t.min > 0);
  const ohnePuffer = teile.reduce((s, t) => s + t.min, 0);
  const puffer = Math.min(20, Math.max(5, Math.round(fahrt * 0.05)));
  return { teile: [...teile, { name: 'Puffer', min: puffer }], ohnePuffer, gesamt: ohnePuffer + puffer };
}

/** Späteste Abfahrt in ms, auf volle 5 Minuten nach vorn gerundet. */
export const spaetesteAbfahrt = (ankunftMs, gesamtMin) => Math.floor((ankunftMs - gesamtMin * 60000) / 300000) * 300000;

/** „17:30“ → nächster Zeitpunkt mit dieser Uhrzeit (ms, Ortszeit). */
export function naechsteUhrzeit(hhmm, jetzt = Date.now()) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(jetzt);
  d.setHours(h, m, 0, 0);
  if (d <= jetzt) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** ms → Wert für datetime-local (Ortszeit). */
export const lokalWert = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
