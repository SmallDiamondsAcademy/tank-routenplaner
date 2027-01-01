// Erlebnistag für Kinder: welcher Ort zu welchem Alter und Wetter passt. Rechenteil ohne DOM und ohne weitere Skripte,
// damit ihn Genussrouten, „Lass dich leiten“ und der Server nutzen können.
// Die Altersangaben sind Richtwerte für die Auswahl, keine Vorgaben der Betreiber. Steht ein Mindestalter in der Karte, gilt das.

export const ALTER = {
  klein: { label: 'bis 3', jahre: 2 },
  kita: { label: '4 bis 6', jahre: 5 },
  grund: { label: '7 bis 10', jahre: 8 },
  gross: { label: 'ab 11', jahre: 12 },
};
export const WETTER = { egal: 'Egal', drinnen: 'Lieber drinnen', draussen: 'Lieber draußen' };

// je Sorte: Alter von/bis, Aufenthalt in Minuten, drinnen, frei zugänglich, nur im Sommer, Gruppe (davon höchstens eins am Tag)
const o = (ab, bis, minuten, mehr = {}) => ({ ab, bis, minuten, ...mehr });
const ORTE = {
  Indoorspielplatz: o(1, 11, 150, { drinnen: true, gruppe: 'halle' }),
  Abenteuerspielplatz: o(4, 14, 90),
  'Besonderer Spielplatz': o(1, 11, 60, { frei: true }),
  Wasserspielplatz: o(1, 11, 75, { frei: true, sommer: true }),
  Schwimmbad: o(0, 99, 120, { drinnen: true, gruppe: 'bad' }),
  Erlebnisbad: o(0, 99, 150, { drinnen: true, gruppe: 'bad' }),
  Freibad: o(0, 99, 150, { sommer: true, gruppe: 'bad' }),
  Freizeitpark: o(3, 99, 240, { gruppe: 'park' }),
  Märchenpark: o(1, 9, 150, { gruppe: 'park' }),
  Dinopark: o(3, 12, 150, { gruppe: 'park' }),
  Planetarium: o(5, 99, 75, { drinnen: true }),
  Parkeisenbahn: o(1, 11, 45),
  Modellbahn: o(3, 99, 90, { drinnen: true }),
  Barfußpfad: o(3, 99, 60, { frei: true, sommer: true }),
  Erlebnispfad: o(4, 99, 75, { frei: true }),
  Erlebnismuseum: o(4, 99, 90, { drinnen: true }),
  // Tiere und Action aus den übrigen Ausflugszielen
  Tierpark: o(0, 99, 120, { gruppe: 'tiere' }),
  Wildpark: o(1, 99, 120, { gruppe: 'tiere' }),
  Streichelzoo: o(0, 11, 75, { gruppe: 'tiere' }),
  Falknerei: o(5, 99, 75),
  Aquarium: o(1, 99, 75, { drinnen: true }),
  Eisbahn: o(4, 99, 120, { drinnen: true }),
  Minigolf: o(5, 99, 90),
  Trampolinhalle: o(4, 99, 120, { drinnen: true, gruppe: 'halle' }),
  Sommerrodelbahn: o(4, 99, 60),
  Kletterwald: o(7, 99, 150),
  Seilrutsche: o(8, 99, 60),
  Kartbahn: o(8, 99, 90),
  Kanufahren: o(8, 99, 120),
  'Escape Room': o(10, 99, 90, { drinnen: true }),
  // Bezeichnungen aus den britischen Kartendaten (lib/england.js)
  'Indoor play': o(1, 11, 150, { drinnen: true, gruppe: 'halle' }),
  'Adventure playground': o(1, 14, 75, { frei: true }),
  'Water play': o(1, 11, 75, { frei: true, sommer: true }),
  'Swimming pool': o(0, 99, 120, { drinnen: true, gruppe: 'bad' }),
  'Water park': o(0, 99, 150, { drinnen: true, gruppe: 'bad' }),
  Lido: o(0, 99, 120, { sommer: true, gruppe: 'bad' }),
  'Family park': o(3, 99, 240, { gruppe: 'park' }),
  'Miniature railway': o(1, 11, 45),
  'Family trail': o(3, 99, 75, { frei: true }),
  'Family museum': o(4, 99, 90, { drinnen: true }),
  'Zoo or wildlife park': o(0, 99, 150, { gruppe: 'tiere' }),
  'Farm park': o(0, 11, 120, { gruppe: 'tiere' }),
  'Petting farm': o(0, 11, 75, { gruppe: 'tiere' }),
  'Ice rink': o(4, 99, 120, { drinnen: true }),
  'Mini golf': o(5, 99, 90),
  'Trampoline park': o(4, 99, 120, { drinnen: true, gruppe: 'halle' }),
  'Treetop adventure': o(7, 99, 150),
  'Zip line': o(8, 99, 60),
  Karting: o(8, 99, 90),
  Canoeing: o(8, 99, 120),
  'Escape room': o(10, 99, 90, { drinnen: true }),
};
const GRATIS_BONUS = 5; // mehr als ein bekannter Name (3) und die Streuung beim Würfeln (3) im Mittel ausmachen
const NAH = 0.08; // Punkte je km Luftlinie, zusätzlich zum Umweg, den die Planung schon zählt
const KINDER_ARTEN = new Set(['kinder', 'tiere', 'action']);
/** Angaben zu einem Ort, null bei allem, was nicht zu Kindern, Tieren oder Action gehört. */
export const kinderInfo = (z) => (KINDER_ARTEN.has(z?.art) && Object.hasOwn(ORTE, z.was ?? '') ? ORTE[z.was] : null);

/** Im Sommer (Mai bis September) da, sonst leer oder zu: Freibad, Wasserspielplatz, Barfußpfad. */
export const ausserSaison = (z, monat) => Boolean(kinderInfo(z)?.sommer) && (monat < 4 || monat > 8);

/** Was kostet es? true = kostet nichts, false = Eintritt, null = nicht bekannt. Angaben aus der Karte gehen vor. */
export function kostenlos(z) {
  if (z.eintritt === false) return true;
  if (z.eintritt) return false;
  const i = kinderInfo(z);
  if (i?.frei || z.was === 'Abenteuerspielplatz') return true;
  return i && (i.gruppe || i.drinnen) ? false : null;
}
/** Kurz für die Anzeige; was nur aus der Sorte abgeleitet ist, steht mit „meist“ da. */
export function preisText(z) {
  const k = kostenlos(z);
  if (k == null || !kinderInfo(z)) return '';
  const sicher = z.eintritt != null;
  return k ? (sicher ? 'kostenlos' : 'meist kostenlos') : sicher ? 'kostet Eintritt' : 'meist mit Eintritt';
}

export const gueltigesAlter = (liste) => [...new Set(Array.isArray(liste) ? liste : [])].filter((id) => Object.hasOwn(ALTER, id));

/** Passt der Ort für alle Kinder? Ohne Angabe zum Alter zählt alles. */
export function passtAlter(z, alter = []) {
  const i = kinderInfo(z);
  if (!i) return false;
  return gueltigesAlter(alter).every((id) => ALTER[id].jahre >= (z.ab ?? i.ab) && ALTER[id].jahre <= i.bis);
}

/** Museen für Kinder zählen hier als Ort für Kinder, mit eigener Bezeichnung. */
export const alsKinderort = (z, was = 'Erlebnismuseum') => (z.art === 'museum' && z.kind ? { ...z, art: 'kinder', was } : z);

/**
 * Ausflugsziele für einen Kindertag aussuchen: nur, was zu Alter und Wetterwunsch passt, mit Zusatzpunkten (`bonus`).
 * Kostenlose und nahe Ziele kommen zuerst (Carsten, 1.1.2027: für Familien, die aufs Geld schauen).
 * Ohne Wetterwunsch hat in der kalten Jahreszeit Drinnen Vorrang, im Sommer Draußen.
 */
export function kinderZiele(ziele, { alter = [], wetter = 'egal', gratis = false, datum, museum = 'Erlebnismuseum' } = {}) {
  const monat = datum ? Number(datum.slice(5, 7)) - 1 : 6;
  const kalt = monat <= 2 || monat >= 10;
  return ziele.map((z) => alsKinderort(z, museum)).filter((z) => {
    if (!passtAlter(z, alter) || ausserSaison(z, monat) || (gratis && kostenlos(z) !== true)) return false;
    const drinnen = Boolean(kinderInfo(z).drinnen);
    return wetter === 'egal' || (wetter === 'drinnen') === drinnen;
  }).map((z) => {
    const i = kinderInfo(z);
    return { ...z, bonus: (z.bonus || 0) + (kostenlos(z) ? GRATIS_BONUS : 0) - (z.entfernungKm || 0) * NAH + (wetter === 'egal' && Boolean(i.drinnen) === kalt ? 1.5 : 0) };
  });
}

/** Was man für die Kinder einpackt. */
export function packliste(stopps) {
  const was = new Set(stopps.filter((s) => s.typ !== 'hof').map((s) => s.item.was));
  const hat = (...n) => n.some((x) => was.has(x));
  return [
    hat('Schwimmbad', 'Erlebnisbad', 'Freibad') && 'Badesachen und Handtücher',
    hat('Indoorspielplatz', 'Trampolinhalle') && 'rutschfeste Socken',
    hat('Eisbahn') && 'Handschuhe',
    hat('Abenteuerspielplatz', 'Besonderer Spielplatz', 'Wasserspielplatz', 'Erlebnispfad', 'Barfußpfad') && 'Wechselkleidung',
    'etwas zu trinken und einen Snack',
  ].filter(Boolean);
}
