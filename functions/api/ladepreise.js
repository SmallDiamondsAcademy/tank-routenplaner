import { holePreise, holeUmgebung, zuordnen } from '../../lib/ladepreise.js';
import { json, error, leseJson } from '../../lib/http.js';
import { cached } from '../../lib/cache.js';

const MAX_SAEULEN = 12;
const PREIS_TTL = 3600;
const STATUS_TTL = 60;

// Body: { saeulen: [{ id, lat, lng, kw, brand }] }, nur Ladestopps und ihre Ausweichsäulen, nie der Standort.
// Antwort: { saeulen: { [id]: { name, status, preis, stand } }, preiseFehlen, partial }
// Je Säule eine Unteranfrage, dazu alle Stunde die Preisliste (2 Seiten).
export async function onRequestPost({ request }) {
  const body = await leseJson(request, 5000);
  const saeulen = (Array.isArray(body?.saeulen) ? body.saeulen : []).filter(gueltig).slice(0, MAX_SAEULEN);
  if (!saeulen.length) return error('Keine Ladesäule übergeben.');
  let partial = false;
  const [preise, ...umgebungen] = await Promise.all([
    cached('ladepreise:v1', PREIS_TTL, () => holePreise()).then((r) => r.value).catch(() => null),
    ...saeulen.map((s) => {
      const [lat, lon] = [s.lat.toFixed(5), s.lng.toFixed(5)];
      return cached(`ladestatus:v1:${lat}:${lon}`, STATUS_TTL, () => holeUmgebung(lat, lon)).catch(() => { partial = true; return null; });
    }),
  ]);
  const out = {};
  saeulen.forEach((s, i) => {
    const u = umgebungen[i];
    const info = u && zuordnen(s, u.value, preise);
    if (info) out[s.id] = { ...info, stand: u.cachedAt };
  });
  return json({ saeulen: out, preiseFehlen: !preise, partial });
}

const zahl = (v, min, max) => typeof v === 'number' && v >= min && v <= max;
// Grob Deutschland: Nur dafür gibt es Meldungen.
function gueltig(s) {
  return s && typeof s.id === 'string' && s.id.length <= 60 && zahl(s.lat, 47.2, 55.1) && zahl(s.lng, 5.8, 15.1)
    && zahl(s.kw, 1, 2000) && typeof s.brand === 'string' && s.brand.length <= 200;
}
