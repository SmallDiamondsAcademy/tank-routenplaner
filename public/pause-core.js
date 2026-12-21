// Rechenteil für Pausen gegen Müdigkeit (ohne DOM, damit testbar).
//
// Grundlage (Stand Dezember 2026):
//  - ADAC: „möglichst nicht länger als zwei Stunden am Stück fahren“; bei Müdigkeit 15–20 Min. Powernap.
//  - ACE: bei längeren Fahrten „alle zwei Stunden eine Pause“; Kurzschlaf 10 bis max. 20 Min.,
//    Koffein wirkt nach etwa 20–30 Min. (darum Kaffee vor dem Powernap).
//  - BG Nahrungsmittel und Gastgewerbe (BGN): Nachtfahrten zwischen 1 und 5 Uhr besonders gefährlich,
//    lange monotone Fahrten begünstigen Sekundenschlaf. ÖAMTC: Leistungstief etwa 2 bis 4 Uhr.
//  - Mittagstief 13–15 Uhr: verbreiteter Erfahrungswert der Schlafmedizin (schwächer als nachts).
//  - Berufskraftfahrer: EU-Verordnung (EG) Nr. 561/2006, Art. 6 und 7: nach 4,5 Std. Lenkzeit 45 Min. Pause
//    (teilbar in 15 + 30 Min., in dieser Reihenfolge), Tageslenkzeit 9 Std., zweimal pro Woche 10 Std.
// Wie stark Tageszeit und Verkehr zählen, ist unsere eigene Gewichtung (Erfahrungswerte, kein Messverfahren).

export const QUELLEN = [
  { name: 'ADAC: Müdigkeit und Sekundenschlaf am Steuer', url: 'https://www.adac.de/verkehr/verkehrssicherheit/verkehrsmedizin/muedigkeit-sekundenschlaf-auto/' },
  { name: 'ADAC: nicht länger als zwei Stunden am Stück fahren', url: 'https://www.adac.de/news/autofahren-frauen-pause/' },
  { name: 'ACE: Müdigkeit am Steuer', url: 'https://www.ace.de/verkehrssicherheit/tipps-sicheres-fahren/muedigkeit-am-steuer/' },
  { name: 'BGN: Aufgewacht! (Nachtfahrten 1–5 Uhr, Kurzschlaf 10–20 Min.)', url: 'https://www.bgn.de/praevention-arbeitshilfen/sicher-und-gesund/themenseite-verkehrssicherheit/praxishilfen/9-September-CD-Aufgewacht.pdf' },
  { name: 'EU-Lenk- und Ruhezeiten, VO (EG) 561/2006', url: 'https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:32006R0561' },
];

export const PAUSE_AB_MIN = 120; // Belastungs-Minuten bis zum Pausenvorschlag (ADAC/ACE: 2 Std.)
export const PAUSE_AB_KM = 200; // oder so viele km am Stück, je nachdem, was zuerst kommt
export const ERHOLT_MIN = 15; // so lange Stillstand gilt als Pause (Powernap 10–20 Min.)
export const STILL_KMH = 5;
export const STAU_KMH = 30;
export const MONOTON_KMH = 100;
export const MONOTON_AB_MIN = 45;
export const NACHFRAGE_MIN = 30; // nach „Später“ erneut fragen
export const NACHFRAGE_KM = 50;
export const VORAUS_KM = 40; // Pausenorte bis so weit voraus

const minuten = (ms) => ms / 60000;

/** Wie stark zählt eine Fahrminute zu dieser Uhrzeit? */
export function tageszeitFaktor(date) {
  const h = date.getHours();
  if (h >= 1 && h < 5) return { f: 1.6, grund: 'nacht' }; // Nachttief
  if (h >= 22 || h < 1 || h === 5) return { f: 1.3, grund: 'nacht' };
  if (h >= 13 && h < 15) return { f: 1.2, grund: 'mittag' }; // Mittagstief
  return { f: 1, grund: null };
}

/** Wie stark zählt eine Fahrminute bei dieser Verkehrslage? Stop-and-go strengt an, lange Monotonie macht müde. */
export function verkehrsFaktor(kmh, monotonMin) {
  if (kmh < STAU_KMH) return { f: 1.3, grund: 'stau' };
  if (kmh >= MONOTON_KMH && monotonMin >= MONOTON_AB_MIN) return { f: 1.15, grund: 'monoton' };
  return { f: 1, grund: null };
}

export function neueMuedigkeit(now) {
  return {
    belastung: 0, fahrMin: 0, fahrKm: 0, letzt: now, stillSeit: null, monotonSeit: null,
    naechste: PAUSE_AB_MIN, naechsteKm: PAUSE_AB_KM, hinweise: 0, gruende: {},
  };
}

/**
 * Ein Schritt der Müdigkeits-Bewertung. `kmDelta` = gefahrene km seit dem letzten Schritt,
 * `faktor` = Zeitraffer der Probefahrt. Liefert { p, ereignis } mit ereignis null | 'erholt' | 'pause'.
 */
export function muedigkeitTick(p, { now, kmDelta = 0, kmh = 0, faktor = 1, date = new Date(now) }) {
  const vorher = p.letzt;
  const dt = Math.max(0, minuten(now - vorher)) * faktor;
  p.letzt = now;
  // Lange nichts gehört und kaum bewegt (App zu, Handy aus, Pause gemacht): gilt als Pause.
  if (dt >= ERHOLT_MIN && kmDelta < 0.5) return { p: neueMuedigkeit(now), ereignis: p.fahrMin > 0 ? 'erholt' : null };
  if (kmh < STILL_KMH) {
    p.stillSeit ??= vorher; // stehen seit dem letzten Standort
    if (minuten(now - p.stillSeit) * faktor >= ERHOLT_MIN) return { p: neueMuedigkeit(now), ereignis: 'erholt' };
  } else {
    p.stillSeit = null;
  }
  if (kmh >= MONOTON_KMH) p.monotonSeit ??= now;
  else p.monotonSeit = null;
  const monotonMin = p.monotonSeit == null ? 0 : minuten(now - p.monotonSeit) * faktor;
  const z = tageszeitFaktor(date);
  const v = verkehrsFaktor(kmh, monotonMin);
  const plus = dt * z.f * v.f;
  p.belastung += plus;
  for (const g of [z, v]) if (g.grund) p.gruende[g.grund] = (p.gruende[g.grund] || 0) + dt * (g.f - 1);
  p.fahrMin += dt;
  p.fahrKm += kmDelta;
  if (p.belastung >= p.naechste || p.fahrKm >= p.naechsteKm) {
    p.hinweise += 1;
    p.naechste = p.belastung + NACHFRAGE_MIN;
    p.naechsteKm = p.fahrKm + NACHFRAGE_KM;
    return { p, ereignis: 'pause' };
  }
  return { p, ereignis: null };
}

/** „Später“ gedrückt: in 30 Belastungs-Minuten oder 50 km wieder fragen (passiert schon in muedigkeitTick). */

export function dauerText(min) {
  const m = Math.round(min);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r} Min.`;
  return r ? `${h} Std. ${r} Min.` : `${h} Std.`;
}

export function dauerGesprochen(min, dativ = false) {
  const m = Math.round(min / 5) * 5;
  const h = Math.floor(m / 60);
  const r = m % 60;
  const std = h === 1 ? (dativ ? 'einer Stunde' : 'eine Stunde') : `${h} Stunden`;
  if (!h) return `${r} Minuten`;
  return r ? `${std} und ${r} Minuten` : std;
}

/** Warum jetzt schon? Die Gründe, die mindestens 5 Minuten ausgemacht haben. */
export function gruendeText(p) {
  const g = p.gruende || {};
  const teile = [];
  if ((g.nacht || 0) >= 5) teile.push('nachts');
  if ((g.mittag || 0) >= 5) teile.push('im Mittagstief');
  if ((g.stau || 0) >= 5) teile.push('im Stop-and-go');
  if ((g.monoton || 0) >= 5) teile.push('auf langen gleichförmigen Strecken');
  if (!teile.length) return '';
  const liste = teile.length > 1 ? `${teile.slice(0, -1).join(', ')} und ${teile.at(-1)}` : teile[0];
  return `${liste[0].toUpperCase()}${liste.slice(1)} ermüdet man schneller.`;
}

export function pauseTitel(p) {
  const zeit = `Du fährst seit ${dauerText(p.fahrMin)}${p.fahrKm >= 30 ? ` (${Math.round(p.fahrKm)} km)` : ''}.`;
  return p.hinweise > 1 ? `${zeit} Bitte jetzt eine Pause machen.` : `${zeit} Zeit für eine kurze Pause?`;
}

// ---------- Berufskraftfahrer: EU-Lenkzeiten (Hilfe, ersetzt nicht den Fahrtenschreiber) ----------

export const BERUF_KEY = 'tankplaner-berufsfahrer';
export const LENK_KEY = 'tankplaner-lenkzeit';
export const LENK_MAX_MIN = 270; // 4,5 Std.
export const LENK_VORWARN_MIN = 240;
export const PAUSE_VOLL_MIN = 45;
export const PAUSE_TEIL1_MIN = 15;
export const PAUSE_TEIL2_MIN = 30;
export const TAG_MAX_MIN = 540; // 9 Std.
export const TAG_LANG_MIN = 600; // zweimal pro Woche 10 Std.
export const TAG_VORWARN_MIN = 510;
export const RUHE_MIN = 9 * 60; // verkürzte tägliche Ruhezeit: danach beginnt ein neuer Lenk-Tag

export function neueLenkzeit(now) {
  return { lenkMin: 0, tagMin: 0, teil15: false, stillSeit: null, letzt: now, gewarnt: [] };
}

/** Gespeicherten Stand übernehmen; die Zeit seit dem letzten Mal zählt als Pause bzw. Ruhezeit. */
export function lenkzeitLaden(raw, now) {
  const l = raw && typeof raw === 'object' ? raw : null;
  if (!l || !Number.isFinite(l.letzt)) return neueLenkzeit(now);
  const weg = minuten(now - l.letzt);
  if (weg >= RUHE_MIN) return neueLenkzeit(now);
  const neu = { ...neueLenkzeit(now), lenkMin: l.lenkMin || 0, tagMin: l.tagMin || 0, teil15: Boolean(l.teil15), gewarnt: (l.gewarnt || []).filter((x) => x.startsWith('tag')) };
  pauseWerten(neu, weg);
  return neu;
}

function pauseWerten(l, pauseMin) {
  if (pauseMin >= PAUSE_VOLL_MIN || (l.teil15 && pauseMin >= PAUSE_TEIL2_MIN)) {
    l.lenkMin = 0;
    l.teil15 = false;
    l.gewarnt = l.gewarnt.filter((x) => x.startsWith('tag'));
    return 'pause-erfuellt';
  }
  if (pauseMin >= PAUSE_TEIL1_MIN) l.teil15 = true;
  return null;
}

/** Ein Schritt der Lenkzeit. Liefert { l, ereignis } mit ereignis null | 'lenk-bald' | 'lenk-max' | 'tag-bald' | 'tag-max' | 'tag-lang' | 'pause-erfuellt'. */
export function lenkTick(l, { now, kmh = 0, kmDelta = 0, faktor = 1 }) {
  const vorher = l.letzt;
  const dt = Math.max(0, minuten(now - vorher)) * faktor;
  l.letzt = now;
  if (dt >= 2 && kmDelta < 0.5) {
    // Lücke ohne Bewegung (App im Hintergrund): Stillstand.
    l.stillSeit = null;
    return { l, ereignis: pauseWerten(l, dt) };
  }
  if (kmh < STILL_KMH) {
    l.stillSeit ??= vorher;
    const still = minuten(now - l.stillSeit) * faktor;
    // Sobald die Pause reicht, gleich Bescheid geben (einmal).
    if ((still >= PAUSE_VOLL_MIN || (l.teil15 && still >= PAUSE_TEIL2_MIN)) && l.lenkMin > 0) {
      l.stillSeit = null;
      return { l, ereignis: pauseWerten(l, still) };
    }
    return { l, ereignis: null };
  }
  if (l.stillSeit != null) {
    pauseWerten(l, minuten(now - l.stillSeit) * faktor);
    l.stillSeit = null;
  }
  l.lenkMin += dt;
  l.tagMin += dt;
  const stufe = l.tagMin >= TAG_LANG_MIN ? 'tag-lang' : l.tagMin >= TAG_MAX_MIN ? 'tag-max' : l.tagMin >= TAG_VORWARN_MIN ? 'tag-bald'
    : l.lenkMin >= LENK_MAX_MIN ? 'lenk-max' : l.lenkMin >= LENK_VORWARN_MIN ? 'lenk-bald' : null;
  if (stufe && !l.gewarnt.includes(stufe)) {
    l.gewarnt.push(stufe);
    return { l, ereignis: stufe };
  }
  // Lenkzeit-Warnungen kommen auch dann, wenn die Tages-Warnung schon kam.
  const lenk = l.lenkMin >= LENK_MAX_MIN ? 'lenk-max' : l.lenkMin >= LENK_VORWARN_MIN ? 'lenk-bald' : null;
  if (lenk && !l.gewarnt.includes(lenk)) {
    l.gewarnt.push(lenk);
    return { l, ereignis: lenk };
  }
  return { l, ereignis: null };
}

/** Text für ein Lenkzeit-Ereignis: { titel, gesprochen }. */
export function lenkText(ereignis, l) {
  const rest = Math.max(0, LENK_MAX_MIN - l.lenkMin);
  switch (ereignis) {
    case 'lenk-bald': return {
      titel: `Lenkzeit ${dauerText(l.lenkMin)}: noch ca. ${dauerText(rest)} bis zur Pflichtpause (45 Min.${l.teil15 ? ', bei dir reichen jetzt 30 Min.' : ''}).`,
      gesprochen: `Noch etwa ${dauerGesprochen(rest)} bis zur Pflichtpause. Hier sind Parkplätze voraus.`,
    };
    case 'lenk-max': return {
      titel: `4,5 Std. Lenkzeit erreicht: Jetzt ${l.teil15 ? '30' : '45'} Min. Pause vorgeschrieben.`,
      gesprochen: `Viereinhalb Stunden Lenkzeit erreicht. Jetzt ist eine Pause von ${l.teil15 ? '30' : '45'} Minuten vorgeschrieben.`,
    };
    case 'tag-bald': return {
      titel: `Tageslenkzeit ${dauerText(l.tagMin)}: noch ca. ${dauerText(Math.max(0, TAG_MAX_MIN - l.tagMin))} bis 9 Std.`,
      gesprochen: `Noch etwa ${dauerGesprochen(Math.max(0, TAG_MAX_MIN - l.tagMin))} bis zu neun Stunden Tageslenkzeit.`,
    };
    case 'tag-max': return {
      titel: '9 Std. Tageslenkzeit erreicht. Verlängern auf 10 Std. geht höchstens zweimal pro Woche.',
      gesprochen: 'Neun Stunden Tageslenkzeit erreicht. Verlängern auf zehn Stunden geht höchstens zweimal pro Woche.',
    };
    case 'tag-lang': return {
      titel: '10 Std. Tageslenkzeit erreicht: Für heute ist Schluss, tägliche Ruhezeit einlegen.',
      gesprochen: 'Zehn Stunden Tageslenkzeit erreicht. Für heute ist Schluss.',
    };
    case 'pause-erfuellt': return {
      titel: 'Pause reicht für die Lenkzeit-Regel. Die 4,5 Std. beginnen neu.',
      gesprochen: 'Die Pause reicht. Die Lenkzeit beginnt neu.',
    };
    default: return null;
  }
}

// ---------- Wohin zur Pause? ----------

/**
 * Beste Pausenorte voraus. `orte` mit routeKm auf der aktuellen Route.
 * Ohne Berufsfahrer-Modus: bis zu 3 Kaffee-Orte (kleine Cafés, Hofcafés, Bäckereien) und der nächste Rastplatz.
 * Mit: zuerst Rastplätze (dort darf man mit dem Lkw stehen), dazu ein Kaffee-Ort.
 */
export function pauseVorschlaege(orte, { progressKm = 0, avgKmh = 80, now = new Date(), beruf = false, offen = () => null, max = 4 } = {}) {
  const voraus = orte.filter((o) => o.routeKm >= progressKm + 1 && o.routeKm <= progressKm + VORAUS_KM);
  const min = (o) => ((o.routeKm - progressKm) / Math.max(40, avgKmh)) * 60;
  const kaffee = voraus
    .filter((o) => o.art !== 'rastplatz')
    .map((o) => ({ o, offen: offen(o.oeffnungszeiten, now) }))
    .filter((x) => x.offen !== false)
    .map(({ o, offen: auf }) => ({
      ...o,
      offenJetzt: auf,
      score: min(o) * 0.6 + o.umwegMin * 1.5 + (auf === null ? 4 : 0) + (o.art === 'baeckerei' ? 2 : 0) - (o.art === 'hofcafe' ? 3 : 0),
    }))
    .sort((a, b) => a.score - b.score);
  const rast = voraus.filter((o) => o.art === 'rastplatz')
    .sort((a, b) => (beruf ? (b.lkw ? 1 : 0) - (a.lkw ? 1 : 0) : 0) || a.routeKm - b.routeKm);
  const liste = beruf ? [...rast.slice(0, 3), ...kaffee.slice(0, 1)] : [...kaffee.slice(0, 3), ...rast.slice(0, 1)];
  return liste.slice(0, max).sort((a, b) => a.routeKm - b.routeKm);
}

export const ART_TEXT = { cafe: 'Café', hofcafe: 'Hofcafé', baeckerei: 'Bäckerei', rastplatz: 'Rastplatz' };
export const ART_ICON = { cafe: '☕', hofcafe: '🧺', baeckerei: '🥐', rastplatz: '🅿️' };

/** Kurze Zeile zu einem Pausenort. */
export function ortZeile(o, progressKm) {
  const km = Math.max(0, o.routeKm - progressKm);
  const bis = km < 1 ? 'gleich' : `in ${Math.round(km)} km`;
  if (o.art === 'rastplatz') return `${ART_TEXT.rastplatz} ${bis}${o.toiletten ? ' · WC' : ''}${o.lkw ? ' · Lkw' : ''}`;
  const weg = o.ausfahrt ? `${o.ausfahrt} ${bis}` : bis;
  return `${ART_TEXT[o.art]} · ${weg} · Umweg ca. ${o.umwegMin} Min.${o.offenJetzt === true ? ' · jetzt offen' : ''}`;
}

/** Gesprochener Vorschlag zum ersten Ort. */
export function ortGesprochen(o, progressKm) {
  if (!o) return '';
  const km = Math.max(1, Math.round(o.routeKm - progressKm));
  if (o.art === 'rastplatz') return `Ein Rastplatz kommt in ${km} Kilometern.`;
  return `Kaffee gibt es zum Beispiel bei ${o.name}${o.ausfahrt ? `, ${o.ausfahrt}` : ''}, in ${km} Kilometern.`;
}
