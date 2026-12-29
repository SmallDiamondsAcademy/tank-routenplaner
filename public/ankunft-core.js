// Ankunft am Hof, am Ausflugsziel und am Ziel der Fahrt, dazu Ersatz, wenn es etwas dort nicht gab.
// Reine Rechenlogik ohne Browser (auch in Node testbar). Koordinaten sind [lon, lat].
import { haversineKm, bearing, pointAt, spokenDistance } from './live-core.js';
import { treffer, offenJetzt, marktOffen, ROAD_FACTOR } from './hof-core.js';
import { hatAlkohol } from './hof-arten.js';

// Vorher Bescheid sagen: auf der Landstraße 500 m vorher (gut 20 Sekunden bei Tempo 80), im Ort genügen 250 m.
export const LANDSTRASSE_KMH = 60;
export const naeherungKm = (speedKmh) => (speedKmh > LANDSTRASSE_KMH ? 0.5 : 0.25);

/** Liegt `punkt` in Fahrtrichtung links oder rechts der Strecke bei `routeKm`? null, wenn es sich nicht klar sagen lässt. */
export function seiteAn(track, routeKm, punkt) {
  const hier = pointAt(track, routeKm).point;
  const vorher = pointAt(track, Math.max(0, routeKm - 0.04)).point;
  if (haversineKm(hier, punkt) < 0.012 || haversineKm(vorher, hier) < 0.01) return null;
  const diff = ((bearing(hier, punkt) - bearing(vorher, hier) + 540) % 360) - 180;
  if (Math.abs(diff) < 35 || Math.abs(diff) > 145) return null;
  return diff > 0 ? 'rechts' : 'links';
}

/**
 * Wie steht es um den nächsten Halt? → 'da', 'nah' (jetzt ankündigen) oder null.
 * `restKm`: Straßen-km bis zu der Stelle der Strecke, die dem Halt am nächsten liegt. `luftKm`: Luftlinie bis zum Halt.
 * `maxAbseitsKm`: so weit darf er neben der Straße liegen. `aufRoute`: false, solange die Strecke noch nicht zum Halt führt.
 */
export function ankunftStand({ restKm, luftKm, speedKmh = 0, maxAbseitsKm = 0.5, aufRoute = true, abbiegenKm = null }) {
  if (luftKm < 0.07 || (luftKm < 0.12 && speedKmh < 5)) return 'da';
  if (!aufRoute || luftKm > maxAbseitsKm + 0.5) return null;
  if (restKm <= 0.04 && luftKm <= maxAbseitsKm) return 'da';
  if (restKm > naeherungKm(speedKmh) || restKm < 0.08) return null;
  // Kommt davor noch eine Abzweigung, erst diese in Ruhe ansagen lassen.
  if (abbiegenKm != null && abbiegenKm < restKm - 0.04) return null;
  return 'nah';
}

const seitenText = (seite) => (seite ? `, auf der ${seite === 'rechts' ? 'rechten' : 'linken'} Seite` : '');

/** „In 250 Metern bist du da: Hof Müller, auf der rechten Seite.“ Ohne Namen ist das Ziel der Fahrt gemeint. */
export function naeherungText(name, restKm, seite = null) {
  const weit = spokenDistance(restKm);
  return name ? `${weit} bist du da: ${name}${seitenText(seite)}.` : `${weit} hast du dein Ziel erreicht${seitenText(seite)}.`;
}

/** Liegt der Halt ein Stück neben der Straße, das bei der Ankunft dazusagen. */
export function abseitsText(luftKm) {
  return luftKm > 0.15 ? ` Von hier sind es noch etwa ${Math.round(luftKm * 10) * 100} m.` : '';
}

// ---------- Ersatz, wenn es etwas nicht gab ----------

const ORTSTEMPO_KMH = 45;
const EINKAUF_MIN = 10;
const UNBEKANNT_KM = 15;

/**
 * Andere Erzeuger in der Nähe, die das Fehlende haben und bei der Ankunft nicht geschlossen sind.
 * `wunsch`: Set der fehlenden Produkte (leer = irgendein Hof), `weiter`: der nächste Punkt der Fahrt, `weg`: Set der
 * Kennungen, die nicht mehr in Frage kommen, `hier`: der Hof, bei dem es nichts gab.
 * Bleibt Platz, kommen Höfe dazu, deren Angebot nicht eingetragen ist (`unbekannt`), höchstens 15 km entfernt.
 * → [{ hof, produkte, km, umwegKm, offen, sicher, unbekannt }], beste zuerst.
 */
export function ersatzHoefe(hoefe, { point, weiter, wunsch = new Set(), weg = new Set(), hier = null, now = new Date(), max = 3 }) {
  const strasse = (a, b) => haversineKm(a, b) * ROAD_FACTOR;
  const direkt = strasse(point, weiter);
  const alle = (hoefe || [])
    .filter((h) => !weg.has(h.id) && !(hier && haversineKm([hier.lng, hier.lat], [h.lng, h.lat]) < 0.1))
    .map((h) => {
      const at = [h.lng, h.lat];
      const produkte = treffer(h, wunsch);
      const unbekannt = Boolean(wunsch.size) && !h.produkte.length && ['hofladen', 'automat'].includes(h.art);
      // Ohne Einkaufsliste nur, was nach Hofladen aussieht: kein Wochenmarkt, keine Winzer und Brennereien, kein Kaminholz.
      if (wunsch.size ? !produkte.length && !unbekannt : h.art === 'markt' || h.art === 'holz' || (h.art === 'getraenke' && hatAlkohol(h))) return null;
      const km = strasse(point, at);
      if (unbekannt && km > UNBEKANNT_KM) return null;
      const an = new Date(now.getTime() + (km / ORTSTEMPO_KMH) * 3600e3);
      const fertig = new Date(an.getTime() + EINKAUF_MIN * 60000);
      const offen = h.art === 'markt' ? marktOffen(h, an) : offenJetzt(h, an);
      if (offen === false || (h.art !== 'markt' && offenJetzt(h, fertig) === false)) return null;
      const umwegKm = Math.max(0, km + strasse(at, weiter) - direkt);
      const sicher = produkte.some((id) => id.startsWith('art-') || h.produkte.find((p) => p.id === id)?.sicher);
      // Mehr von der Liste ist einige Kilometer wert, sicher offen ebenso. Nur vermutetes Angebot steht hinten an.
      const punkte = umwegKm + km * 0.3 - produkte.length * 8 + (offen ? 0 : 12) + (wunsch.size && !sicher ? 6 : 0);
      return { hof: h, produkte, km, umwegKm, offen: offen === true, sicher, unbekannt, punkte };
    })
    .filter(Boolean)
    .sort((a, b) => a.unbekannt - b.unbekannt || a.punkte - b.punkte);
  return alle.slice(0, max);
}
