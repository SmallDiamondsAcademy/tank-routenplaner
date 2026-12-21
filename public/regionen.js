// Regionale Spezialitäten: was es in einer Gegend typischerweise direkt beim Erzeuger (Hofladen, Hofautomat,
// Imkerei, Fischzucht, Weingut) zu kaufen gibt. Kommt man in der Live-Fahrt in eine Region, blendet die Karte
// das kurz ein; bei der Planung stehen die Regionen der Route über den Hofläden. Nur Erzeugnisse, keine Ketten.
// Jede Region ist ein Kreis (Mittelpunkt, Radius in km). `monate` = Saison (1 = Januar); ohne `monate` ganzjährig.
// Diese Liste ist handgepflegt und darf wachsen.

const FRUEHJAHR_SPARGEL = [4, 5, 6];

export const REGIONEN = [
  { id: 'niederrhein', name: 'Niederrhein', lat: 51.62, lng: 6.35, km: 35, dinge: [
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'limburg-nl', name: 'Nord-Limburg (Venlo)', lat: 51.42, lng: 6.12, km: 22, dinge: [
    { icon: '🌱', text: 'Limburger Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍄', text: 'Champignons' },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7, 8] },
  ] },
  { id: 'muensterland', name: 'Münsterland', lat: 51.96, lng: 7.55, km: 40, dinge: [
    { icon: '🥓', text: 'Westfälischer Knochenschinken' },
    { icon: '🍞', text: 'Pumpernickel vom Hofbäcker' },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'sauerland', name: 'Sauerland', lat: 51.22, lng: 8.15, km: 40, dinge: [
    { icon: '🐟', text: 'Forellen aus Teichwirtschaften' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
    { icon: '🥩', text: 'Sauerländer Schinken und Wurst' },
  ] },
  { id: 'ammerland', name: 'Ammerland', lat: 53.2, lng: 7.95, km: 25, dinge: [
    { icon: '🥓', text: 'Ammerländer Schinken' },
    { icon: '🐟', text: 'Räucheraal' },
  ] },
  { id: 'altes-land', name: 'Altes Land', lat: 53.52, lng: 9.7, km: 20, dinge: [
    { icon: '🍎', text: 'Äpfel direkt vom Obsthof', monate: [8, 9, 10, 11, 12, 1, 2, 3, 4] },
    { icon: '🍒', text: 'Kirschen', monate: [6, 7] },
    { icon: '🧃', text: 'Apfelsaft und Obstbrand' },
  ] },
  { id: 'vierlande', name: 'Vier- und Marschlande', lat: 53.45, lng: 10.15, km: 12, dinge: [
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🥬', text: 'Gemüse vom Feld', monate: [5, 6, 7, 8, 9, 10] },
  ] },
  { id: 'dithmarschen', name: 'Dithmarschen', lat: 54.12, lng: 9.05, km: 30, dinge: [
    { icon: '🥬', text: 'Kohl (größtes Kohlanbaugebiet Europas)', monate: [9, 10, 11, 12, 1, 2] },
    { icon: '🐑', text: 'Lammfleisch vom Deich' },
  ] },
  { id: 'heide', name: 'Lüneburger Heide', lat: 53.1, lng: 10.0, km: 40, dinge: [
    { icon: '🍯', text: 'Heidehonig', monate: [8, 9, 10, 11, 12, 1, 2, 3, 4, 5] },
    { icon: '🐑', text: 'Heidschnucken-Fleisch' },
    { icon: '🥔', text: 'Heide-Kartoffeln', monate: [7, 8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🫐', text: 'Heidelbeeren', monate: [7, 8] },
  ] },
  { id: 'teltow', name: 'Teltow', lat: 52.4, lng: 13.27, km: 10, dinge: [
    { icon: '🥕', text: 'Teltower Rübchen', monate: [10, 11, 12, 1, 2, 3] },
  ] },
  { id: 'beelitz', name: 'Beelitz', lat: 52.24, lng: 12.97, km: 15, dinge: [
    { icon: '🌱', text: 'Beelitzer Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
  ] },
  { id: 'werder', name: 'Werder (Havel)', lat: 52.38, lng: 12.93, km: 10, dinge: [
    { icon: '🍒', text: 'Kirschen', monate: [6, 7] },
    { icon: '🍎', text: 'Obst und Obstwein' },
  ] },
  { id: 'spreewald', name: 'Spreewald', lat: 51.87, lng: 14.0, km: 25, dinge: [
    { icon: '🥒', text: 'Spreewälder Gurken' },
    { icon: '🫒', text: 'Leinöl aus der Ölmühle' },
    { icon: '🌶️', text: 'Meerrettich' },
  ] },
  { id: 'lausitz', name: 'Oberlausitz', lat: 51.25, lng: 14.55, km: 30, dinge: [
    { icon: '🐟', text: 'Lausitzer Teichkarpfen', monate: [9, 10, 11, 12, 1, 2, 3] },
  ] },
  { id: 'aischgrund', name: 'Aischgrund', lat: 49.68, lng: 10.72, km: 20, dinge: [
    { icon: '🐟', text: 'Aischgründer Spiegelkarpfen', monate: [9, 10, 11, 12, 1, 2, 3, 4] },
  ] },
  { id: 'fraenkische-schweiz', name: 'Fränkische Schweiz', lat: 49.75, lng: 11.3, km: 25, dinge: [
    { icon: '🍒', text: 'Kirschen (großes Kirschanbaugebiet)', monate: [6, 7] },
    { icon: '🥃', text: 'Obstbrände' },
  ] },
  { id: 'franken-wein', name: 'Weinfranken', lat: 49.8, lng: 10.05, km: 30, dinge: [
    { icon: '🍷', text: 'Silvaner im Bocksbeutel vom Winzer' },
  ] },
  { id: 'thueringen', name: 'Thüringer Wald', lat: 50.65, lng: 10.8, km: 40, dinge: [
    { icon: '🌭', text: 'Thüringer Rostbratwurst und Leberwurst vom Hofmetzger' },
    { icon: '🫐', text: 'Heidelbeeren', monate: [7, 8] },
  ] },
  { id: 'rhoen', name: 'Rhön', lat: 50.45, lng: 9.95, km: 30, dinge: [
    { icon: '🐑', text: 'Rhönschaf' },
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
  ] },
  { id: 'mosel', name: 'Mosel', lat: 49.95, lng: 7.1, km: 30, dinge: [
    { icon: '🍷', text: 'Riesling direkt vom Weingut' },
    { icon: '🍑', text: 'Weinbergpfirsich', monate: [8, 9] },
  ] },
  { id: 'rheinhessen', name: 'Rheinhessen', lat: 49.85, lng: 8.1, km: 25, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'pfalz', name: 'Pfalz', lat: 49.3, lng: 8.1, km: 35, dinge: [
    { icon: '🌰', text: 'Esskastanien („Keschde“)', monate: [10, 11] },
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🥩', text: 'Saumagen vom Hofmetzger' },
  ] },
  { id: 'schwetzingen', name: 'Schwetzingen', lat: 49.38, lng: 8.57, km: 15, dinge: [
    { icon: '🌱', text: 'Schwetzinger Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'buehl', name: 'Bühl (Baden)', lat: 48.7, lng: 8.13, km: 10, dinge: [
    { icon: '🫐', text: 'Bühler Zwetschgen', monate: [8, 9] },
  ] },
  { id: 'kaiserstuhl', name: 'Kaiserstuhl', lat: 48.1, lng: 7.67, km: 15, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🍑', text: 'Obst', monate: [6, 7, 8, 9, 10] },
  ] },
  { id: 'schwarzwald', name: 'Schwarzwald', lat: 48.1, lng: 8.2, km: 55, dinge: [
    { icon: '🥓', text: 'Schwarzwälder Schinken' },
    { icon: '🍒', text: 'Kirschwasser vom Hofbrenner' },
    { icon: '🐟', text: 'Schwarzwaldforellen' },
  ] },
  { id: 'bodensee', name: 'Bodensee', lat: 47.65, lng: 9.4, km: 30, dinge: [
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3, 4] },
    { icon: '🐟', text: 'Felchen vom Fischer' },
    { icon: '🥃', text: 'Obstbrand' },
  ] },
  { id: 'allgaeu', name: 'Allgäu', lat: 47.7, lng: 10.3, km: 45, dinge: [
    { icon: '🧀', text: 'Allgäuer Bergkäse und Emmentaler aus Hofkäsereien' },
    { icon: '🥛', text: 'Heumilch' },
  ] },
  { id: 'schrobenhausen', name: 'Schrobenhausener Land', lat: 48.56, lng: 11.26, km: 15, dinge: [
    { icon: '🌱', text: 'Schrobenhausener Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'ruegen', name: 'Rügen und Ostseeküste', lat: 54.4, lng: 13.4, km: 40, dinge: [
    { icon: '🍊', text: 'Sanddorn (Saft, Öl, Fruchtaufstrich)' },
    { icon: '🐟', text: 'Räucherfisch vom Fischer' },
  ] },
];

const R = 6371;
function km([lng1, lat1], [lng2, lat2]) {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Was es dort jetzt gibt: Saisonware (gerade Saison) zuerst, dann Ganzjähriges. Außerhalb der Saison nichts.
export function jetztDort(region, now = new Date()) {
  const m = now.getMonth() + 1;
  const saison = region.dinge.filter((d) => d.monate?.includes(m)).map((d) => ({ ...d, saison: true }));
  const immer = region.dinge.filter((d) => !d.monate).map((d) => ({ ...d, saison: false }));
  return [...saison, ...immer];
}

// Region, in die man gerade hineinfährt: Punkt bis `vorKm` vor dem Rand, noch nicht gezeigt, und es gibt jetzt etwas.
export function regionBei(punkt, { gezeigt = new Set(), vorKm = 3, now = new Date(), regionen = REGIONEN } = {}) {
  return regionen
    .map((r) => ({ r, d: km(punkt, [r.lng, r.lat]) - r.km }))
    .filter(({ r, d }) => d <= vorKm && !gezeigt.has(r.id) && jetztDort(r, now).length)
    .sort((a, b) => a.d - b.d)[0]?.r || null;
}

// Regionen entlang einer Route (Koordinaten [lng, lat]) in Fahrtrichtung, nur mit etwas, das es jetzt gibt.
export function regionenDerRoute(coords, { now = new Date(), regionen = REGIONEN } = {}) {
  const step = Math.max(1, Math.floor(coords.length / 300));
  const treffer = new Map();
  for (let i = 0; i < coords.length; i += step) {
    for (const r of regionen) {
      if (!treffer.has(r.id) && km(coords[i], [r.lng, r.lat]) <= r.km) treffer.set(r.id, { region: r, i });
    }
  }
  return [...treffer.values()].sort((a, b) => a.i - b.i).map((t) => t.region).filter((r) => jetztDort(r, now).length);
}

// Hofläden der Route, die in der Region liegen.
export function hoefeInRegion(region, hoefe) {
  return hoefe.filter((h) => km([h.lng, h.lat], [region.lng, region.lat]) <= region.km);
}
