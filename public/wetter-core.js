// Wetterwarnungen: reine Rechenlogik ohne Browser-Abhängigkeiten (auch auf dem Server und in Tests genutzt).

// Arten in Reihenfolge der Wichtigkeit, mit Tipp für die Fahrt.
export const ARTEN = {
  glaette: { icon: '🧊', name: 'Glätte', tipp: 'Langsam fahren, viel Abstand, sanft bremsen und lenken. Bei Glätte sind in Deutschland Winterreifen Pflicht.' },
  schnee: { icon: '❄️', name: 'Schnee', tipp: 'Mehr Zeit einplanen, Abstand halten. Bei Schnee sind in Deutschland Winterreifen Pflicht.' },
  hagel: { icon: '🌨️', name: 'Hagel', tipp: 'Tempo runter, Licht an. Wenn es geht, auf einem Parkplatz abwarten.' },
  gewitter: { icon: '⛈️', name: 'Gewitter', tipp: 'Mit Böen und Starkregen rechnen. Im Auto bist du vor Blitzen geschützt.' },
  sturm: { icon: '💨', name: 'Sturm', tipp: 'Vorsicht auf Brücken und beim Überholen von Lkw. Dachbox und Anhänger sind besonders gefährdet.' },
  nebel: { icon: '🌫️', name: 'Nebel', tipp: 'Abblendlicht an, Abstand nach Sicht. Unter 50 m Sicht höchstens 50 km/h, erst dann Nebelschlussleuchte.' },
  regen: { icon: '🌧️', name: 'Starkregen', tipp: 'Tempo runter, Aquaplaning möglich. Licht an und Spurrinnen meiden.' },
  hitze: { icon: '🥵', name: 'Hitze', tipp: 'Genug trinken, Pausen im Schatten. Kinder und Tiere nie im Auto lassen.' },
  kaelte: { icon: '🥶', name: 'Strenge Kälte', tipp: 'Decke und warme Kleidung mitnehmen, Frostschutz im Wischwasser prüfen.' },
  frostnah: { icon: '🌡️', name: 'Nahe am Gefrierpunkt', tipp: 'Auf Brücken und im Wald vorsichtig fahren.' },
};
export const STUFEN = ['info', 'warnung', 'gefahr'];
export const stufeRang = (s) => STUFEN.indexOf(s);

export const MAX_PUNKTE = 10;
const ABSTAND_KM = 30;

// Wenige Punkte entlang der Route, auf etwa 10 km gerundet: Mehr braucht das Wetter nicht,
// und die genaue Strecke verlässt das Gerät dafür nicht. Koordinaten [lon, lat].
export function wetterPunkte(coords, distanceKm, durationMin, startKm = 0) {
  if (!coords || coords.length < 2 || !(distanceKm > 0)) return [];
  const n = Math.min(MAX_PUNKTE, Math.max(2, Math.ceil(distanceKm / ABSTAND_KM) + 1));
  const out = [];
  for (let i = 0; i < n; i++) {
    const anteil = i / (n - 1);
    const [lon, lat] = punktBei(coords, anteil);
    out.push({
      lon: Math.round(lon * 10) / 10,
      lat: Math.round(lat * 10) / 10,
      km: Math.round(startKm + distanceKm * anteil),
      min: Math.round((durationMin > 0 ? durationMin : distanceKm * 0.75) * anteil),
    });
  }
  return out;
}

// Punkt der Route bei einem Anteil der Strecke (0 bis 1).
export function punktBei(coords, anteil) {
  const len = [0];
  for (let i = 1; i < coords.length; i++) {
    const kx = Math.cos((coords[i][1] * Math.PI) / 180);
    len.push(len[i - 1] + Math.hypot((coords[i][0] - coords[i - 1][0]) * kx, coords[i][1] - coords[i - 1][1]));
  }
  const ziel = Math.min(1, Math.max(0, anteil)) * len[len.length - 1];
  const i = len.findIndex((l) => l >= ziel);
  if (i <= 0) return coords[0];
  const t = (ziel - len[i - 1]) / (len[i] - len[i - 1] || 1);
  return [0, 1].map((k) => coords[i - 1][k] + (coords[i][k] - coords[i - 1][k]) * t);
}

const uhr = (iso) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

// „km 40 bis 95, etwa 14:10 bis 14:50 Uhr, Raum Kassel bis Göttingen“
export function woWann(w, totalKm = null) {
  const ganz = totalKm != null && w.vonKm <= 0 && w.bisKm >= Math.round(totalKm);
  const wo = ganz ? 'auf der ganzen Strecke' : w.vonKm <= 0 ? `am Start bis km ${w.bisKm}` : `km ${w.vonKm} bis ${w.bisKm}`;
  const zeit = uhr(w.von) === uhr(w.bis) ? `etwa ${uhr(w.von)} Uhr` : `etwa ${uhr(w.von)} bis ${uhr(w.bis)} Uhr`;
  const raum = !w.ort || ganz ? '' : w.bisOrt && w.bisOrt !== w.ort ? `, Raum ${w.ort} bis ${w.bisOrt}` : `, Raum ${w.ort}`;
  return `${wo}, ${zeit}${raum}`;
}

// Temperaturspanne: „3 bis 7 °C“, „−2 °C“.
export function tempText(temp) {
  if (!temp) return '';
  const g = (n) => String(Math.round(n)).replace('-', '−');
  return g(temp.min) === g(temp.max) ? `${g(temp.min)} °C` : `${g(temp.min)} bis ${g(temp.max)} °C`;
}

// ---------- Live-Fahrt ----------

// Neue Warnungen, die bald kommen oder schon gelten. `gemeldet`: Map Art → { stufe, at }.
// Dieselbe Art erst nach 90 Minuten wieder, außer sie wird gefährlicher. Bloße Hinweise bleiben still.
export function faelligeWarnungen(warnungen, progressKm, gemeldet, jetzt, vorausKm = 40) {
  return warnungen.filter((w) => {
    if (w.stufe === 'info' || w.vonKm - progressKm > vorausKm || w.bisKm < progressKm) return false;
    const alt = gemeldet.get(w.art);
    return !alt || stufeRang(w.stufe) > stufeRang(alt.stufe) || jetzt - alt.at > 90 * 60000;
  });
}

export const wetterAnsageArt = (w) => (w.stufe === 'gefahr' ? 'wetter-gefahr' : 'wetter');

const TIPP_KURZ = {
  glaette: 'Bitte langsam fahren und Abstand halten.',
  schnee: 'Bitte langsam fahren und Abstand halten.',
  hagel: 'Bitte Tempo verringern.',
  gewitter: 'Bitte vorsichtig fahren.',
  sturm: 'Vorsicht auf Brücken und beim Überholen.',
  nebel: 'Bitte Licht einschalten und Abstand halten.',
  regen: 'Bitte Tempo verringern, Aquaplaning möglich.',
  hitze: 'Bitte genug trinken.',
  kaelte: 'Bitte vorsichtig fahren.',
};

// „Achtung, Glätte in etwa 20 Kilometern. Bitte langsam fahren und Abstand halten.“
export function wetterAnsage(w, progressKm) {
  const d = Math.round(w.vonKm - progressKm);
  const wo = d < 5 ? 'auf den nächsten Kilometern' : `in etwa ${Math.round(d / 5) * 5} Kilometern`;
  return `Achtung, ${ARTEN[w.art].name} ${wo}. ${TIPP_KURZ[w.art] || ''}`.trim();
}
