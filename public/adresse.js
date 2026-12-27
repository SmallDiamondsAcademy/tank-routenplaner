// Die eine Adresse, die geteilte Links, Geschenkkarten, Hof-Seiten und Suchmaschinen kennen sollen.
// Zieht die Goldroute um: neue Adresse hier eintragen, die bisherige kommt zu FRUEHERE. Dort läuft die App ohne
// Umleitung weiter, weil gespeicherte Daten der Nutzer an ihr hängen. Danach zeigt test/adresse.test.js, was noch fehlt.
export const HAUPTADRESSE = 'https://goldroute.smalldiamonds.de';
export const FRUEHERE = ['https://tank-routenplaner.pages.dev'];

/** Adresse für Links nach außen. Vorschauen und lokale Server bleiben bei sich selbst. */
export const hauptadresse = (origin) => (FRUEHERE.includes(origin) ? HAUPTADRESSE : origin);
