// Routenwahl: aus mehreren Routen die günstigste, die schnellste und eine empfohlene „optimale“ bestimmen.
// Reine Rechenlogik ohne Browser, damit sie sich testen lässt.
import { deutlichSicherer } from './strassen-core.js';

// Was eine Minute Fahrzeit „wert“ ist, wenn Zeit und Geld gegeneinander abgewogen werden.
// 12 € pro Stunde = 20 ct pro Minute. Eine Route, die 10 Minuten länger dauert, muss also mehr als 2 € Sprit
// sparen, damit sie als optimale Route empfohlen wird.
export const ZEITWERT_EUR_H = 12;
// Preis für die Auswahl, bevor die Preise der Strecke bekannt sind. Die Reihenfolge der Routen hängt kaum davon ab.
export const RICHTPREIS = 1.75;

// Mehr Umweg schlägt die App wegen des Wetters nicht vor.
export const MAX_UMWEG_MIN = 45;

export const ART_TEXT = {
  optimal: 'Empfohlen',
  guenstig: 'Günstigste',
  schnell: 'Schnellste',
};

const round2 = (n) => Math.round(n * 100) / 100;

// Spritkosten einer Route in € (Liter × Preis).
export function spritKosten(distanceKm, consumption, price) {
  return round2((distanceKm * consumption) / 100 * price);
}

// varianten: [{ distanceKm, durationMin, preference, steps, coords }]
// Liefert [{ index, distanceKm, durationMin, liter, kosten, arten: ['optimal', 'guenstig', 'schnell'], ueber }],
// sortiert: empfohlene zuerst, dann die günstigste, die schnellste, der Rest nach Fahrzeit.
// gefahr: je Route die Wettergefahr in „Minuten“ (strassen-core.js) oder null, wenn sie nicht für alle bekannt ist.
// Ist eine andere Route deutlich ungefährlicher, wird sie empfohlen und nennt in `statt` die sonst empfohlene.
export function bewerteRouten(varianten, { consumption = 6.5, price = RICHTPREIS, zeitwert = ZEITWERT_EUR_H, gefahr = null } = {}) {
  if (!Array.isArray(varianten) || !varianten.length) return [];
  const liste = varianten.map((v, index) => {
    const liter = Math.round((v.distanceKm * consumption) / 100 * 10) / 10;
    const kosten = spritKosten(v.distanceKm, consumption, price);
    return {
      index,
      distanceKm: v.distanceKm,
      durationMin: v.durationMin,
      preference: v.preference || 'fastest',
      liter,
      kosten,
      wert: kosten + (v.durationMin * zeitwert) / 60,
      ueber: hauptStrassen(v.steps),
      arten: [],
    };
  });
  const min = (f) => liste.reduce((a, b) => (f(b) < f(a) ? b : a));
  // Bei gleichen Kosten die schnellere, bei gleicher Zeit die günstigere nehmen.
  const guenstig = min((r) => r.kosten * 1000 + r.durationMin / 1000);
  const schnell = min((r) => r.durationMin * 1000 + r.kosten / 1000);
  const ohneWetter = min((r) => r.wert);
  let optimal = ohneWetter;
  if (gefahr) {
    for (const r of liste) r.gefahr = gefahr[r.index];
    const kandidat = min((r) => r.wert + (r.gefahr * zeitwert) / 60);
    if (kandidat !== ohneWetter && sichererAls(kandidat, ohneWetter)) {
      optimal = kandidat;
      optimal.statt = ohneWetter.index;
    }
  }
  optimal.arten.push('optimal');
  guenstig.arten.push('guenstig');
  schnell.arten.push('schnell');
  const rang = (r) => (r.arten.includes('optimal') ? 0 : r.arten.includes('guenstig') ? 1 : r.arten.includes('schnell') ? 2 : 3);
  return liste.sort((a, b) => rang(a) - rang(b) || a.durationMin - b.durationMin).slice(0, 4);
}

const sichererAls = (neu, alt) => deutlichSicherer(neu.gefahr, alt.gefahr) && neu.durationMin - alt.durationMin <= MAX_UMWEG_MIN;

// Ist die empfohlene Route deutlich ungefährlicher als die gewählte? Dann diese, sonst null.
export function sichererVorschlag(bewertet, index) {
  const an = bewertet.find((r) => r.index === index);
  const empfohlen = bewertet.find((r) => r.arten.includes('optimal'));
  if (!an || !empfohlen || an === empfohlen || an.gefahr == null) return null;
  return sichererAls(empfohlen, an) ? empfohlen : null;
}

// Welche Route ist ausgewählt? Gespeicherte Vorliebe ('optimal' | 'guenstig' | 'schnell'), sonst die empfohlene.
export function waehle(bewertet, vorliebe = 'optimal') {
  if (!bewertet.length) return null;
  return bewertet.find((r) => r.arten.includes(vorliebe)) || bewertet.find((r) => r.arten.includes('optimal')) || bewertet[0];
}

// Unterschied zur ausgewählten Route in Worten, z. B. „+12 min · 1,80 € günstiger“.
export function unterschied(r, basis, eur = (n) => `${n.toFixed(2).replace('.', ',')} €`) {
  if (!basis || r === basis) return '';
  const teile = [];
  const dMin = r.durationMin - basis.durationMin;
  if (Math.abs(dMin) >= 1) teile.push(`${dMin > 0 ? '+' : '−'}${Math.abs(dMin)} min`);
  const dEur = round2(r.kosten - basis.kosten);
  if (Math.abs(dEur) >= 0.05) teile.push(`${eur(Math.abs(dEur))} ${dEur < 0 ? 'günstiger' : 'teurer'}`);
  return teile.join(' · ') || 'etwa gleich';
}

// Die zwei längsten Straßen mit Nummer (A 40, B 1, N 271, E 34) in Fahrtreihenfolge, z. B. ['A 40', 'A 61'].
export function hauptStrassen(steps = []) {
  const laenge = new Map(); // in Fahrtreihenfolge
  for (let i = 0; i < steps.length - 1; i++) {
    const name = strassenNummer(steps[i].name);
    if (!name) continue;
    laenge.set(name, (laenge.get(name) || 0) + (steps[i + 1].km - steps[i].km));
  }
  const top = [...laenge.entries()].filter(([, km]) => km >= 3).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n]) => n);
  return [...laenge.keys()].filter((n) => top.includes(n));
}

function strassenNummer(name = '') {
  const m = /\b([ABNE])\s?(\d{1,3})\b/.exec(name);
  return m ? `${m[1]} ${m[2]}` : '';
}

// Stützpunkt: Punkt der gewählten Route, der am weitesten von der Bezugsroute (meist der schnellsten) weg liegt.
// Unterwegs führt die Neuberechnung durch diesen Punkt, damit die gewählte Strecke erhalten bleibt.
// null, wenn die Routen höchstens `minKm` auseinander liegen.
export function stuetzpunkt(coords, bezug, { minKm = 1 } = {}) {
  if (!coords?.length || !bezug?.length) return null;
  const probe = auswahl(bezug, 400);
  let best = null;
  const kandidaten = auswahl(coords, 200);
  for (const p of kandidaten) {
    let d = Infinity;
    for (const q of probe) d = Math.min(d, km(p, q));
    if (!best || d > best.d) best = { at: p, d };
  }
  return best && best.d >= minKm ? best.at : null;
}

function auswahl(coords, max) {
  if (coords.length <= max) return coords;
  const step = (coords.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => coords[Math.round(i * step)]);
}

function km([lon1, lat1], [lon2, lat2]) {
  const r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}
