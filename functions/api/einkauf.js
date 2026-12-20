import { EINKAUF_NL, naechsterGrenzort } from '../../lib/einkauf-nl.js';
import { haversineKm } from '../../lib/geo.js';
import { isCoord } from '../../lib/validate.js';
import { json } from '../../lib/http.js';

// GET /api/einkauf                    → Einkaufstipps für die Niederlande
// GET /api/einkauf?lat=51.48&lon=7.21 → zusätzlich der nächste Einkaufsort hinter der Grenze
export function onRequestGet({ request }) {
  const params = new URL(request?.url || 'https://x/').searchParams;
  const point = [Number(params.get('lon')), Number(params.get('lat'))];
  const grenzort = params.get('lat') && params.get('lon') && isCoord(point)
    ? naechsterGrenzort(point, haversineKm)
    : null;
  return json({ ...EINKAUF_NL, grenzort }, { maxAge: 3600 });
}
