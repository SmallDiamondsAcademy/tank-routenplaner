// Was lohnt sich beim Einkauf in den Niederlanden? Stand Dezember 2026.
// Quellen siehe `quellen`. Bitte etwa halbjährlich prüfen und aktualisieren
// (Eurostat-Preisniveaus erscheinen jährlich, die Consumentenbond-Prijspeiling mehrmals im Jahr).
//
// `id` muss stabil bleiben: Die App speichert damit die Einkaufsliste im Browser.
// `ersparnis`: grob geschätzter Preisvorteil in NL in Prozent (Eurostat-Preisniveaus; Kaffee aus der
// Kaffeesteuer von 2,19 €/kg, ohne Angebote; Schokolade vorsichtig angesetzt). Nutzt der Einkaufsort an der Route.
export const EINKAUF_NL = {
  stand: '2026-12',
  guenstiger: [
    {
      id: 'kaffee',
      ersparnis: 20,
      was: 'Kaffee',
      hinweis: 'In NL gibt es keine Kaffeesteuer. In DE sind es 2,19 € pro kg Röstkaffee, bei löslichem Kaffee fast 5 € pro kg. Markenkaffee wie Nescafé oder Senseo-Pads ist in NL günstiger.',
      beispiel: 'Lavazza 450 g bei Albert Heijn im Angebot 6,99 €, in DE rund 11 €',
    },
    {
      id: 'fisch',
      ersparnis: 25,
      was: 'Fisch und Meeresfrüchte',
      hinweis: 'rund 25 % günstiger als in DE',
      beispiel: 'Preisniveau NL 87 zu DE 117 (EU = 100)',
    },
    {
      id: 'schokolade',
      ersparnis: 10,
      was: 'Markenschokolade',
      hinweis: 'Milka und Ritter Sport sind laut Consumentenbond in NL günstiger als in DE',
    },
    {
      id: 'obst',
      ersparnis: 13,
      was: 'Obst und Nüsse',
      hinweis: 'etwa 13 % günstiger',
    },
    {
      id: 'brot',
      ersparnis: 12,
      was: 'Brot und Backwaren',
      hinweis: 'etwa 12 % günstiger',
    },
    {
      id: 'gemuese',
      ersparnis: 8,
      was: 'Gemüse',
      hinweis: 'etwa 8 % günstiger',
    },
    {
      id: 'kleidung',
      was: 'Kleidung und Schuhe',
      hinweis: 'etwa 9 % günstiger',
    },
    {
      id: 'spezialitaeten',
      was: 'Niederländische Spezialitäten',
      hinweis: 'Stroopwafels, Hagelslag, Vla, Pindakaas und Kroketten gibt es in DE kaum oder nur teuer',
    },
  ],
  teurer: [
    {
      id: 'drogerie',
      was: 'Drogerieartikel',
      hinweis: '13 gleiche Markenprodukte kosteten bei Kruidvat 161,69 €, bei dm 73,75 €. Auch mit 1+1-Aktionen blieb NL 27 % teurer.',
    },
    {
      id: 'softdrinks',
      was: 'Softdrinks',
      hinweis: 'Zuckersteuer: rund 20 % teurer, Fanta 2,61 € statt 1,64 €',
    },
    {
      id: 'alkohol',
      was: 'Alkohol und Tabak',
      hinweis: 'etwa 30 % teurer',
    },
    {
      id: 'markenartikel',
      was: 'Markenartikel allgemein',
      hinweis: 'im Schnitt etwa 25 % teurer als in DE. Über alle Produkte ist DE rund 15 % günstiger.',
    },
    {
      id: 'kaese',
      was: 'Käse und Milchprodukte',
      hinweis: 'entgegen dem Ruf in DE leicht günstiger',
    },
    {
      id: 'fahrrad',
      was: 'Fahrräder und E-Bikes',
      hinweis: 'im Schnitt 300 bis 350 € teurer',
    },
  ],
  // Günstigste Supermarktketten in NL (Consumentenbond-Prijspeiling, Mai 2026, ohne Aktionen,
  // Abweichung vom Durchschnitt in Prozent). `match` wird gegen brand/name aus OpenStreetMap geprüft.
  ketten: [
    { name: 'Dirk', match: ['dirk'], abweichung: -9 },
    { name: 'Nettorama', match: ['nettorama'], abweichung: -9 },
    { name: 'Lidl', match: ['lidl'], abweichung: -6 },
    { name: 'Aldi', match: ['aldi'], abweichung: -5 },
    { name: 'Albert Heijn', match: ['albert heijn', 'ah to go'], abweichung: 0 },
    { name: 'Jumbo', match: ['jumbo'], abweichung: 1 },
    { name: 'PLUS', match: ['plus'], abweichung: 1 },
  ],
  // Größere Einkaufsorte nahe der Grenze, [lon, lat]. Die App schlägt den nächstgelegenen (Luftlinie) vor.
  // Bewusst nur Orte mit großer Auswahl an Supermärkten, damit z. B. Bochum Venlo statt Winterswijk bekommt.
  grenzorte: [
    { name: 'Venlo', coord: [6.1683, 51.3704] },
    { name: 'Roermond', coord: [5.9875, 51.1942] },
    { name: 'Kerkrade', coord: [6.0647, 50.8656] },
    { name: 'Vaals', coord: [6.0186, 50.7706] },
    { name: 'Nijmegen', coord: [5.8528, 51.8426] },
    { name: 'Enschede', coord: [6.8937, 52.2215] },
    { name: 'Emmen', coord: [6.9061, 52.7792] },
    { name: 'Nieuweschans', coord: [7.2142, 53.1828] },
  ],
  tipps: [
    'Sonntags offen ist Sache der Gemeinde. In Venlo haben Supermärkte sonntags meist geöffnet, in kleineren Orten oft nicht. Vorher die Filiale prüfen.',
    'Werktags haben viele Supermärkte bis 21 oder 22 Uhr geöffnet.',
    'Pfand gilt nur im jeweiligen Land: NL 15 ct für kleine Flaschen und Dosen, 25 ct ab 1 Liter. Niederländisches Leergut vor der Heimfahrt dort abgeben.',
    'Achte auf die Wochenangebote (Bonus bei Albert Heijn, Aanbiedingen bei Jumbo). Bei Kaffee sind 1+1 gratis und 50 % keine Seltenheit.',
    'Eine Girocard ohne Maestro-, Visa- oder Mastercard-Logo funktioniert im Ausland nicht. Prüf deine Karte oder nimm eine Kredit- oder Debitkarte mit.',
  ],
  quellen: [
    { titel: 'monsterdealz: Einkaufen in Holland 2026 (Eurostat-Preisniveaus 2025)', url: 'https://www.monsterdealz.de/magazin/einkaufen-in-holland' },
    { titel: 'Consumentenbond: Boodschappen over de grens', url: 'https://www.consumentenbond.nl/prijsvergelijking/boodschappen-over-de-grens-12-20-goedkoper' },
    { titel: 'Verbraucherzentrale: Keine Maestro-Funktion mehr für Girokarten', url: 'https://www.verbraucherzentrale.de/wissen/geld-versicherungen/sparen-und-anlegen/keine-maestrofunktion-mehr-fuer-girokarten-66548' },
    { titel: 'GIGA: Kaffee in den Niederlanden', url: 'https://www.giga.de/sparen/preisschock-bei-kaffee-warum-sich-der-einkauf-in-den-niederlanden-jetzt-wieder-richtig-lohnt--01KXZYGG9PNQS7DBH8RSQ8C4KN' },
  ],
};

// Nächster Einkaufsort hinter der Grenze für einen Punkt [lon, lat].
export function naechsterGrenzort(point, haversine) {
  let best = null;
  for (const g of EINKAUF_NL.grenzorte) {
    const km = haversine(point, g.coord);
    if (!best || km < best.km) best = { ...g, km: Math.round(km) };
  }
  return best;
}

// Ordnet einen Laden aus OpenStreetMap einer bekannten Kette zu.
export function matchKette(brand, name) {
  const text = `${brand || ''} ${name || ''}`.toLowerCase();
  return EINKAUF_NL.ketten.find((k) => k.match.some((m) => new RegExp(`\\b${m}\\b`).test(text))) || null;
}
