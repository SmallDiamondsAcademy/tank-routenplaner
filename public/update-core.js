// Entscheidungen fürs automatische Update, ohne Browser testbar.

// Angezeigt wird „1.0“, „1.1“ …: 1.0 ist der Start als Goldroute (interne VERSION 49 in sw.js).
// Intern bleibt die ganze Zahl, damit Updates zuverlässig erkannt werden.
const GOLDROUTE_START = 49;
export const versionText = (n) => (n >= GOLDROUTE_START ? `1.${n - GOLDROUTE_START}` : `0.${n}`);

export const UPDATE_KEY = 'tankplaner-update-info'; // sessionStorage: { von, nach, at }
export const FORM_KEY = 'tankplaner-update-formular'; // sessionStorage: Eingaben und geplante Fahrt
export const FORM_EVENT = 'tankplaner:vor-update';
export const FORM_MAX_MS = 10 * 60 * 1000;
const SPERRE_MS = 30 * 60 * 1000;

/**
 * Neu laden, wenn der Server eine neuere Version hat. Hat ein Neuladen für genau diese Version
 * vor Kurzem schon nicht geholfen (z. B. Service Worker hängt), nicht in einer Schleife weiter versuchen.
 */
export function sollNeuLaden({ geladen, server, versucht = null, jetzt = Date.now() }) {
  if (!Number.isInteger(geladen) || !Number.isInteger(server) || server <= geladen) return false;
  if (versucht && versucht.nach === server && jetzt - (versucht.at || 0) < SPERRE_MS) return false;
  return true;
}

/** Gemerkte Eingaben nur kurz nach dem Update übernehmen. */
export function formularGueltig(f, jetzt = Date.now()) {
  return Boolean(f && typeof f === 'object' && typeof f.start === 'string' && jetzt - (f.at || 0) < FORM_MAX_MS);
}
