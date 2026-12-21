// Dauerhafter Speicher für die Standorte der niederländischen Tankstellen (OpenStreetMap), in Kacheln von
// etwa 35 × 28 km im KV-Binding ALARME ("nltank:<x>:<y>"). Overpass fällt oft aus; so erscheinen die Tankstellen
// trotzdem. Der Zeitplan der Preis-Ampel füllt und erneuert die Kacheln, zuerst rund um Venlo.
// Gespeichert werden nur öffentliche Kartendaten, keine Preise und nichts über Nutzer.
import { peek, remember } from './cache.js';
import { overpass } from './overpass.js';

const BREITE = 0.5;
const HOEHE = 0.25;
const RAND = [0.04, 0.025]; // knapp 3 km: Tankstellen kurz hinter der Kachelgrenze zählen mit
const PREFIX = 'nltank:';
const ERNEUERN_MS = 30 * 864e5;
const JE_LAUF = 4;
const WARTE_MS = 4000;
const VENLO = [6.17, 51.37];
const TAGS = ['amenity', 'highway', 'brand', 'name', 'operator', 'self_service', 'automated', 'hgv', 'fuel:diesel',
  'addr:street', 'addr:housenumber', 'addr:postcode', 'addr:city'];

// Grobe Umrandung der europäischen Niederlande. Nur wenn die Route sie berührt, werden Tankstellen gesucht.
export const NL_BBOX = { minLon: 3.3, maxLon: 7.25, minLat: 50.74, maxLat: 53.6 };

export const inNlBox = ([lon, lat]) => lon >= NL_BBOX.minLon && lon <= NL_BBOX.maxLon && lat >= NL_BBOX.minLat && lat <= NL_BBOX.maxLat;
const kachel = (lon, lat) => `${Math.floor(lon / BREITE)}:${Math.floor(lat / HOEHE)}`;
const ecke = (k) => { const [x, y] = k.split(':').map(Number); return [x * BREITE, y * HOEHE]; };

export function kachelnFuer(coords) {
  const out = new Set();
  for (const [lon, lat] of coords.filter(inNlBox)) {
    for (const dx of [-RAND[0], RAND[0]]) for (const dy of [-RAND[1], RAND[1]]) out.add(kachel(lon + dx, lat + dy));
  }
  return [...out];
}

export function alleKacheln() {
  const out = [];
  for (let x = Math.floor(NL_BBOX.minLon / BREITE); x * BREITE < NL_BBOX.maxLon; x++) {
    for (let y = Math.floor(NL_BBOX.minLat / HOEHE); y * HOEHE < NL_BBOX.maxLat; y++) out.push(`${x}:${y}`);
  }
  const abstand = (k) => { const [lon, lat] = ecke(k); return Math.hypot((lon + BREITE / 2 - VENLO[0]) * 0.62, lat + HOEHE / 2 - VENLO[1]); };
  return out.sort((a, b) => abstand(a) - abstand(b));
}

// Die letzte Zeile gibt das Gebiet selbst mit aus: Fehlt es, kennt der Server gerade keine Landesgrenzen
// und eine leere Antwort wäre falsch.
export function kachelQuery(kacheln) {
  const teile = kacheln.map((k) => {
    const [w, s] = ecke(k);
    const box = `(${s},${w},${s + HOEHE},${w + BREITE})`;
    return `  nwr["amenity"="fuel"]${box}(area.nl);\n  nwr["highway"="services"]${box}(area.nl);`;
  });
  return `[out:json][timeout:25];
area["ISO3166-1"="NL"]["admin_level"="2"]->.nl;
(
${teile.join('\n')}
);
out center tags;
.nl out ids;`;
}

// Holt Kacheln bei Overpass und legt sie ab. Liefert Map Kachel → Elemente.
async function laden(store, kacheln, now, optionen) {
  const roh = await overpass(kachelQuery(kacheln), { ...optionen, pruefe: (e) => e.some((x) => x.type === 'area') });
  const neu = new Map(kacheln.map((k) => [k, []]));
  for (const el of roh) {
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;
    const tags = Object.fromEntries(TAGS.filter((t) => el.tags?.[t]).map((t) => [t, el.tags[t]]));
    neu.get(kachel(lon, lat))?.push({ type: el.type, id: el.id, lat, lon, tags });
  }
  if (store) {
    // Ein Schreibfehler (z. B. Tageslimit) darf die Suche nicht stören.
    await Promise.allSettled([...neu].map(([k, elemente]) => store.put(PREFIX + k, JSON.stringify(elemente), { metadata: { t: now } })));
  }
  return neu;
}

// Elemente aller Kacheln an der Route. Fehlende Kacheln werden nachgeladen. Overpass braucht dafür oft
// über 10 Sekunden: So lange wartet die Suche nicht, sie zeigt nach WARTE_MS, was da ist. Mit imHintergrund
// (waitUntil von Cloudflare) läuft das Laden weiter, die nächste Suche hat die Tankstellen dann.
export async function elementeAn(coords, { store, fetchImpl = fetch, now = Date.now(), imHintergrund, warteMs = WARTE_MS } = {}) {
  const kacheln = kachelnFuer(coords);
  const da = await Promise.all(kacheln.map((k) => store?.get(PREFIX + k, 'json').catch(() => null)));
  const elemente = da.filter(Boolean).flat();
  const fehlen = kacheln.filter((_, i) => !da[i]);
  // Lädt gerade schon eine andere Suche, nicht noch einmal fragen.
  if (!fehlen.length || (store && await peek('nltank:laeuft'))) return elemente;
  if (store) await remember('nltank:laeuft', 1, 60);
  const lauf = laden(store, fehlen, now, { fetchImpl, timeoutMs: 25000 }).then((neu) => [...neu.values()].flat(), () => []);
  imHintergrund?.(lauf);
  let uhr;
  const zeit = new Promise((r) => { uhr = setTimeout(r, warteMs, []); });
  const neu = await Promise.race([lauf, zeit]);
  clearTimeout(uhr);
  return elemente.concat(neu);
}

// Für den Zeitplan: füllt je Lauf ein paar fehlende oder über 30 Tage alte Kacheln.
export async function kachelnFuellen(store, { fetchImpl = fetch, now = Date.now() } = {}) {
  const { keys } = await store.list({ prefix: PREFIX });
  const stand = new Map(keys.map((k) => [k.name.slice(PREFIX.length), k.metadata?.t ?? 0]));
  const faellig = alleKacheln().filter((k) => now - (stand.get(k) ?? 0) > ERNEUERN_MS);
  if (!faellig.length) return { offen: 0 };
  // Reihum in den vordersten Gruppen, damit eine hartnäckig scheiternde Gruppe nicht alles aufhält.
  const gruppen = Math.min(3, Math.ceil(faellig.length / JE_LAUF));
  const ab = (Math.floor(now / 9e5) % gruppen) * JE_LAUF;
  const dran = faellig.slice(ab, ab + JE_LAUF);
  try {
    await laden(store, dran, now, { fetchImpl, timeoutMs: 25000 });
    return { offen: faellig.length - dran.length };
  } catch (err) {
    return { offen: faellig.length, fehler: err.message };
  }
}
