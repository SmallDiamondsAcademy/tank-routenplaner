// „Goldroute teilen“: Adresse und Text zum Weiterempfehlen der App (nicht einer Fahrt, das macht share.js).
// Die Links tragen keine Kennung und keinen Zähler, nichts über den Absender. Aus einem Bereich heraus geteilt steht
// nur der Bereich dabei (teilen-bereiche.js), damit das passende Vorschaubild erscheint.
import { HAUPTADRESSE } from './adresse.js';

// Wunsch-Adresse zuerst. Lädt sie nicht, wird die Ersatz-Adresse geteilt. Zu jeder Adresse gehört ein fertiger
// QR-Code; test/empfehlen.test.js prüft, dass Adresse und Code zusammenpassen.
export const APP_URL = { url: `${HAUPTADRESSE}/`, qr: '/icons/qr-goldroute.svg' };
export const ERSATZ_URL = { url: 'https://tank-routenplaner.pages.dev/', qr: '/icons/qr-ersatz.svg' };

export const TITEL = 'Goldroute: Günstig tanken. Direkt vom Hof.';
export const TEXT = 'Kennst du schon die Goldroute? Sie zeigt dir günstige Tankstellen auf deiner Strecke, auch in Holland, '
  + 'und Hofläden direkt am Weg. Kostenlos, anonym und ohne Anmeldung:';

/** Wählt die Adresse. `laedt(url)` meldet, ob die Seite dort erreichbar ist. */
export async function waehleAdresse(origin, laedt) {
  if (origin === new URL(APP_URL.url).origin) return APP_URL;
  return (await laedt(APP_URL.url).catch(() => false)) ? APP_URL : ERSATZ_URL;
}

export const nachricht = (url) => `${TEXT}\n${url}`;
export const whatsappLink = (url) => `https://wa.me/?text=${encodeURIComponent(nachricht(url))}`;
export const mailLink = (url) => `mailto:?subject=${encodeURIComponent(TITEL)}&body=${encodeURIComponent(nachricht(url))}`;
