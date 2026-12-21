import { json, error } from '../../../lib/http.js';
import { collect } from '../../../lib/ampel-store.js';
import { fail } from '../alarm/index.js';

// POST /api/ampel/sammeln → misst die Preise der nächsten fälligen Regionen für die Preis-Ampel.
// Wird von einem zeitgesteuerten GitHub-Workflow aufgerufen (.github/workflows/preis-ampel.yml).
// Braucht keinen geheimen Schlüssel: höchstens ein Lauf pro 5 Minuten, je Lauf höchstens eine Abfrage
// an Tankerkönig und je Region höchstens eine Messung pro Stunde.
export async function onRequestPost({ env }) {
  try {
    if (!env.TANKERKOENIG_API_KEY) return error('Ohne Tankerkönig-Schlüssel gibt es keine Preise für die Ampel.', 503);
    return json(await collect(env));
  } catch (err) {
    return fail(err);
  }
}
