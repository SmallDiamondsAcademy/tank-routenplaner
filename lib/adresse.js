// Die eine Adresse, unter der Suchmaschinen und geteilte Links die Goldroute kennen sollen.
// Die App läuft auch unter pages.dev weiter; ohne diese Zuordnung stünde jede Seite doppelt bei Google.
export const HAUPTADRESSE = 'https://goldroute.smalldiamonds.de';
const ZWEITADRESSE = 'https://tank-routenplaner.pages.dev';

export const hauptadresse = (origin) => (origin === ZWEITADRESSE ? HAUPTADRESSE : origin);
