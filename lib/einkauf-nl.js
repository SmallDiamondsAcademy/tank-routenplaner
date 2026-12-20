// Was lohnt sich beim Einkauf in den Niederlanden? Stand Dezember 2026.
// Quellen: Eurostat-Preisniveaus 2025 via monsterdealz.de/magazin/einkaufen-in-holland,
// GIGA (Kaffee). Bitte regelmäßig prüfen und aktualisieren.
export const EINKAUF_NL = {
  stand: '2026-12',
  guenstiger: [
    { was: 'Fisch und Meeresfrüchte', hinweis: 'rund 25 % günstiger' },
    { was: 'Kaffee', hinweis: 'keine Kaffeesteuer in den Niederlanden, Angebote bei Albert Heijn & Jumbo' },
    { was: 'Brot und Backwaren', hinweis: 'etwa 10 % günstiger' },
    { was: 'Obst und Nüsse', hinweis: 'etwa 13 % günstiger' },
    { was: 'Gemüse', hinweis: 'etwa 8 % günstiger' },
    { was: 'Kleidung und Schuhe', hinweis: 'etwa 9 % günstiger' },
  ],
  teurer: [
    { was: 'Drogerieartikel', hinweis: 'im Test mehr als doppelt so teuer' },
    { was: 'Softdrinks', hinweis: 'Zuckersteuer und Pfand, etwa 20 % teurer' },
    { was: 'Alkohol und Tabak', hinweis: 'etwa 30 % teurer' },
    { was: 'Kraftstoff', hinweis: 'vorher in Deutschland volltanken' },
    { was: 'Fahrräder und E-Bikes', hinweis: 'im Schnitt 300 bis 350 € teurer' },
    { was: 'Käse und Milchprodukte', hinweis: 'entgegen dem Ruf leicht teurer' },
  ],
  quellen: [
    'https://www.monsterdealz.de/magazin/einkaufen-in-holland',
    'https://www.giga.de/sparen/preisschock-bei-kaffee-warum-sich-der-einkauf-in-den-niederlanden-jetzt-wieder-richtig-lohnt--01KXZYGG9PNQS7DBH8RSQ8C4KN',
  ],
};
