// Fahrspuren und Ausfahrten in der Live-Fahrt: reine Rechenlogik ohne Browser (auch in Node testbar).
// Daten: OpenStreetMap (turn:lanes, destination) über dieselben Kacheln wie das Tempolimit (/api/tempo).
// Grundsatz: Nur zeigen, was eingetragen ist und zum Manöver passt. Fehlt etwas oder widerspricht es sich,
// gibt es keine Spuranzeige. Geraten wird nicht.
import { matchWay } from './tempo-core.js';
import { pointAt, bearing } from './live-core.js';

const SCHRITT_KM = 0.02; // alle 20 m nachsehen, auf welchem Straßenstück die Route liegt
const RICHTUNGEN = new Set(['left', 'slight_left', 'sharp_left', 'through', 'right', 'slight_right', 'sharp_right', 'reverse']);
export const GESPERRT = 'x'; // Bus- oder Radspur (setzt lib/tempo.js)

// "left|through;right|" → [['left'], ['through','right'], []]. Gesperrte Spuren werden null.
export function spurenAus(text) {
  if (!text) return null;
  const spuren = String(text).split('|').map((l) => (l === GESPERRT ? null
    : l.split(';').map((d) => d.trim()).filter((d) => RICHTUNGEN.has(d) || /^merge_to_/.test(d))));
  return spuren.length >= 2 && spuren.length <= 12 ? spuren : null;
}

// ORS-Manöver → passende Pfeile. Die erste Gruppe, die irgendwo eingetragen ist, gilt.
const PASST = {
  0: [['left'], ['slight_left', 'sharp_left']],
  2: [['sharp_left'], ['left']],
  4: [['slight_left'], ['left']],
  12: [['slight_left'], ['left'], ['through']],
  1: [['right'], ['slight_right', 'sharp_right']],
  3: [['sharp_right'], ['right']],
  5: [['slight_right'], ['right']],
  13: [['slight_right'], ['right'], ['through']],
  9: [['reverse'], ['left']],
  gerade: [['through']],
};

// Richtige Spuren für ein Manöver. Liefert [{ pfeile, gut, aktiv }] oder null, wenn die Angaben nicht passen.
export function spurWahl(spuren, art, autobahn = false) {
  if (!spuren) return null;
  const gruppe = (PASST[art] || []).find((g) => spuren.some((l) => l?.some((d) => g.includes(d))));
  if (!gruppe) return null;
  // Beim Halten ohne eigenen Pfeil muss es daneben eine Spur geben, die auf die andere Seite führt.
  if (art === 12 || art === 13) {
    // „Links halten“ an einer Kreuzung mit Linksabbieger- und Geradeausspur ist nicht eindeutig.
    if (!autobahn && ['left', 'right'].includes(gruppe[0]) && spuren.some((l) => l?.includes('through'))) return null;
  }
  if (gruppe[0] === 'through' && (art === 12 || art === 13)) {
    const andere = art === 12 ? ['right', 'slight_right', 'sharp_right'] : ['left', 'slight_left', 'sharp_left'];
    if (!spuren.some((l) => l?.some((d) => andere.includes(d)))) return null;
  }
  return spuren.map((l) => {
    const treffer = (l || []).find((d) => gruppe.includes(d)) || null;
    // Eine Spur ohne Pfeil führt geradeaus weiter, eine endende Spur nicht.
    const gerade = !treffer && gruppe[0] === 'through' && l && !l.length;
    return { pfeile: l || [], gesperrt: l === null, gut: Boolean(treffer || gerade), aktiv: treffer || (gerade ? 'through' : null) };
  });
}

// „Rechte Spur“, „Die 2 linken Spuren“, „Mittlere Spur“. null, wenn alle Spuren passen oder es sich nicht kurz sagen lässt.
export function spurText(wahl) {
  const l = (wahl || []).filter((x) => !x.gesperrt);
  const gut = l.map((x, i) => (x.gut ? i : -1)).filter((i) => i >= 0);
  const n = l.length;
  const k = gut.length;
  if (!k || k === n) return null;
  if (gut[k - 1] - gut[0] !== k - 1) return null;
  if (gut[k - 1] === n - 1) return k === 1 ? 'Rechte Spur' : `Die ${k} rechten Spuren`;
  if (gut[0] === 0) return k === 1 ? 'Linke Spur' : `Die ${k} linken Spuren`;
  if (k === 1) return n === 3 ? 'Mittlere Spur' : `${gut[0] + 1}. Spur von links`;
  return gut[0] === n - 1 - gut[k - 1] ? `Die ${k} mittleren Spuren` : `Spur ${gut[0] + 1} bis ${gut[k - 1] + 1} von links`;
}

// Spurangabe eines Wegs in Fahrtrichtung.
export const spurAngabe = (hit) => (hit ? hit.way[hit.forward ? 'sf' : 'sb'] || null : null);

/**
 * Straßenstück unter der Route an einer Stelle, mit Gedächtnis je 20 m (`speicher`: Map, je Route neu).
 * `wege(punkt)` liefert die geladenen Straßen dort oder null, solange die Kachel fehlt.
 * Rückgabe: { way, forward }, null (keine Straße gefunden) oder undefined (noch nicht geladen).
 */
export function wegBei(track, km, wege, speicher) {
  const nr = Math.round(km / SCHRITT_KM);
  if (nr < 0 || nr * SCHRITT_KM > track.totalKm) return null;
  if (speicher.has(nr)) return speicher.get(nr);
  const hier = nr * SCHRITT_KM;
  const { point } = pointAt(track, hier);
  const liste = wege(point);
  if (!liste) return undefined;
  // Fahrtrichtung aus den Metern davor und danach. An Abzweigen entscheidet, was näher an der Route liegt.
  const kurs = bearing(pointAt(track, Math.max(0, hier - 0.008)).point, pointAt(track, Math.min(track.totalKm, hier + 0.008)).point);
  const hit = matchWay(liste, point, kurs, 5);
  const wert = hit && hit.distM <= 15 ? { way: hit.way, forward: hit.forward } : null;
  speicher.set(nr, wert);
  return wert;
}

const AUTOBAHN = /^(motorway|trunk)$/;
const RECHTS = new Set([1, 3, 5, 13]);
const alle = (t) => (t ? String(t).split(/[;|]/).map((x) => x.trim()).filter(Boolean) : []);
const erste = (t) => (t ? String(t).split(/[;|]/)[0].trim() : '');

// Was OpenStreetMap über ein Manöver weiß: Ist es eine Ausfahrt, und was steht auf dem Schild?
// Liefert { abfahrt: 'rechts' | null, strasse, richtung } oder undefined, solange Kacheln fehlen.
export function abfahrtInfo(track, step, wege, speicher) {
  if (![0, 1, 4, 5, 12, 13].includes(step.type)) return {};
  let davor = null;
  for (const m of [0.06, 0.1, 0.14]) {
    const w = wegBei(track, step.km - m, wege, speicher);
    if (w === undefined) return undefined;
    if (w) { davor = w; break; }
  }
  if (!davor) return {};
  for (const m of [0.04, 0.08, 0.12, 0.16]) {
    const w = wegBei(track, step.km + m, wege, speicher);
    if (w === undefined) return undefined;
    if (!w || w.way === davor.way) continue;
    const link = /_link$/.test(w.way.h);
    // Links führt fast nie eine Ausfahrt ab, dort gabelt sich die Autobahn: Es bleibt bei „Links halten“.
    const abfahrt = link && AUTOBAHN.test(davor.way.h) && RECHTS.has(step.type) ? 'rechts' : null;
    if (!link && !AUTOBAHN.test(w.way.h)) return {};
    return { abfahrt, strasse: erste(w.way.dr), richtung: erste(w.way.d), ziele: alle(w.way.d), strassen: alle(w.way.dr) };
  }
  return {};
}

// Teilt sich die Ausfahrt gleich wieder, gilt das erste Ziel auf dem Schild oft nicht für mich (Autobahnkreuz:
// „A 3 Richtung Köln“, ich bleibe aber links Richtung Venlo). Dann nennen, wohin es wirklich geht, falls es auf dem
// ersten Schild steht, sonst nur „Rechts abfahren“.
export function schildFuerMich(step, folge) {
  if (!folge || folge.km - step.km > 1 || !(folge.richtung || folge.strasse)) return step;
  const passt = (liste, wert) => (wert && liste?.includes(wert) ? wert : '');
  return { ...step, richtung: passt(step.ziele, folge.richtung), strasse: passt(step.strassen, folge.strasse) };
}

/**
 * Fahrspuren, die jetzt zählen: vor dem nächsten Manöver, sonst geradeaus durch eine Kreuzung oder an einer Ausfahrt vorbei.
 * Liefert { spuren, text, geradeaus, abKm } oder null.
 */
export function spurHilfe({ track, progressKm, turn, wege, speicher, imKreis = false }) {
  const bei = (km) => wegBei(track, km, wege, speicher);
  const distKm = turn ? turn.km - progressKm : Infinity;
  if (turn && turn.type !== 10 && turn.type !== 7 && turn.type !== 8 && distKm <= 2) {
    const vor = spurenVorManoever({ track, progressKm, turn, bei });
    if (vor) return vor;
    if (distKm <= 0.5) return null;
  }
  if (imKreis) return null; // im Kreisverkehr sagen die Pfeile nichts über „geradeaus“
  return spurenGeradeaus({ track, progressKm, turn, bei });
}

// Vom Manöver rückwärts gehen: Die Spuren direkt davor gelten für dieses Manöver. Weiter zurück zählt nur,
// was ohne Lücke dazugehört, sonst wären es die Pfeile einer anderen Kreuzung.
function spurenVorManoever({ track, progressKm, turn, bei }) {
  const nah = bei(turn.km - 0.04);
  const schnell = nah ? AUTOBAHN.test(nah.way.h) : false;
  const maxKm = schnell ? 2 : 0.6;
  if (turn.km - progressKm > maxKm) return null;
  let gefunden = null; let text = null; let ab = turn.km;
  for (let km = turn.km - 0.01; km > Math.max(0, progressKm - SCHRITT_KM); km -= SCHRITT_KM) {
    const angabe = spurAngabe(bei(km));
    if (!gefunden) {
      if (!angabe) { if (turn.km - km > (schnell ? 0.12 : 0.05)) return null; continue; }
    } else if (!angabe || (!schnell && angabe !== text)) break;
    const wahl = spurWahl(spurenAus(angabe), turn.type, schnell);
    if (!wahl) break;
    gefunden = wahl; text = angabe; ab = km;
  }
  if (!gefunden || ab - progressKm > (schnell ? 1 : 0.4)) return null;
  return { spuren: gefunden, text: spurText(gefunden), geradeaus: false, abKm: ab };
}

// Kein Manöver in der Nähe, aber vor mir gibt es Abbiegespuren: zeigen, welche Spuren weiter geradeaus führen.
function spurenGeradeaus({ track, progressKm, turn, bei }) {
  const hier = bei(progressKm);
  if (!hier) return null;
  const vorausKm = AUTOBAHN.test(hier.way.h) ? 0.6 : 0.25;
  let start = null; let angabe = null;
  for (let km = progressKm; km <= progressKm + vorausKm; km += SCHRITT_KM) {
    const a = spurAngabe(bei(km));
    if (a) { start = km; angabe = a; break; }
  }
  if (!angabe) return null;
  let ende = start;
  while (ende < start + 1.5 && spurAngabe(bei(ende + SCHRITT_KM)) === angabe) ende += SCHRITT_KM;
  // Endet das Stück erst am nächsten Manöver, gelten die Pfeile dafür und nicht fürs Geradeausfahren.
  if (turn && turn.km - ende < 0.08) return null;
  // Knickt die Route dahinter ab (abknickende Vorfahrt), passt „geradeaus“ nicht: lieber nichts zeigen.
  const kurs = (km) => bearing(pointAt(track, km).point, pointAt(track, Math.min(track.totalKm, km + 0.03)).point);
  if (ende + 0.09 > track.totalKm) return null;
  const knick = Math.abs(((kurs(ende + 0.05) - kurs(Math.max(0, ende - 0.04)) + 540) % 360) - 180);
  if (knick > 25) return null;
  const wahl = spurWahl(spurenAus(angabe), 'gerade');
  const text = spurText(wahl);
  if (!wahl || !wahl.some((l) => !l.gut && !l.gesperrt)) return null;
  return { spuren: wahl, text, geradeaus: true, abKm: start };
}

// „Rechts einordnen“ ohne eingetragene Pfeile: nur, wo es mehrere Spuren in Fahrtrichtung gibt und die Seite klar ist.
export function einordnen(track, turn, wege, speicher) {
  if (!turn) return null;
  const seite = turn.abfahrt || ([1, 3].includes(turn.type) ? 'rechts' : [0, 2, 9].includes(turn.type) ? 'links' : null);
  if (!seite) return null;
  const w = wegBei(track, turn.km - 0.1, wege, speicher);
  if (!w) return null;
  const mehrspurig = AUTOBAHN.test(w.way.h) && w.way.o ? true : Boolean(w.way.o) && Number(w.way.l) >= 2;
  return mehrspurig ? `${seite === 'rechts' ? 'Rechts' : 'Links'} einordnen` : null;
}
