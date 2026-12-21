import { json, error } from '../../../lib/http.js';
import { collect } from '../../../lib/ampel-store.js';
import { kachelnFuellen } from '../../../lib/nl-speicher.js';
import { fail } from '../alarm/index.js';

// POST /api/ampel/sammeln → misst die Preise der nächsten fälligen Regionen für die Preis-Ampel.
// Wird von einem zeitgesteuerten GitHub-Workflow aufgerufen (.github/workflows/preis-ampel.yml).
// Braucht keinen geheimen Schlüssel: höchstens ein Lauf pro 5 Minuten, je Lauf höchstens eine Abfrage
// an Tankerkönig und je Region höchstens eine Messung pro Stunde.
export async function onRequestPost({ env }) {
  try {
    if (!env.TANKERKOENIG_API_KEY) return error('Ohne Tankerkönig-Schlüssel gibt es keine Preise für die Ampel.', 503);
    const ergebnis = await collect(env);
    // Nebenbei die Standorte der Tankstellen in den Niederlanden auffüllen (OpenStreetMap, nicht Tankerkönig).
    if (ergebnis.skipped) return json(ergebnis);
    return json({ ...ergebnis, nlTankstellen: await kachelnFuellen(env.ALARME).catch((err) => ({ fehler: err.message })) });
  } catch (err) {
    return fail(err);
  }
}
