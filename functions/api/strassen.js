import { holeUeberblick } from '../../lib/wetter.js';
import { json, error } from '../../lib/http.js';
import { cached } from '../../lib/cache.js';

// Zehn Minuten gemeinsamer Speicher: eine Abfrage reicht für alle. Kein Ort, keine Angaben vom Gerät.
const TTL = 600;

// Antwort: { arten: [{ art, stufe, laender: [{ name, oertlich }] }], stand }
export async function onRequestGet() {
  try {
    const { value, cachedAt } = await cached('strassen:v1', TTL, () => holeUeberblick());
    return json({ arten: value, stand: cachedAt });
  } catch {
    return error('Die Straßenwarnungen sind gerade nicht erreichbar.', 503);
  }
}
