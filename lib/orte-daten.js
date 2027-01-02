// Eigene Kartendaten statt Overpass: Hofläden, Hofautomaten, Imkereien, Manufakturen und Wochenmärkte liegen als kleine
// Dateien in public/orte/, Ausflugsziele in public/ziele/ (monatlich aus OpenStreetMap, siehe scripts/orte-bauen.mjs). Das ist schnell, fällt nicht aus,
// und kein Startort verlässt unseren Server. Nur außerhalb der abgedeckten Länder fragt die App noch Overpass.
import { kachel, kachelnFuer } from './orte.js';

const hole = async (env, request, ordner, datei) => {
  const res = await env.ASSETS.fetch(new URL(`/${ordner}/${datei}`, request.url));
  if (!res.ok) throw new Error(`${ordner}/${datei}: ${res.status}`);
  return res.json();
};
// Kurz nach dem Veröffentlichen fehlt manchmal für einen Moment eine Datei: einmal nachfassen, statt gleich fremde Server zu fragen.
const lade = (...a) => hole(...a).catch(async () => {
  await new Promise((r) => setTimeout(r, 250));
  return hole(...a);
});

const element = ([id, lat, lon, tags]) => {
  const [type, nr] = id.split('-');
  return { type, id: Number(nr), lat, lon, tags };
};

// Rohe Zeilen aller Kacheln, die ein Rechteck berühren (für die Tankstellen in Großbritannien, public/tanken/).
export async function kachelnInBoxen(boxes, { env, request, ordner }) {
  if (!env?.ASSETS || !boxes.length) return [];
  const { kacheln } = await lade(env, request, ordner, 'index.json');
  const namen = [...new Set(boxes.flatMap(kachelnFuer))].filter((k) => kacheln[k]);
  return (await Promise.all(namen.map((k) => lade(env, request, ordner, `${k}.json`)))).flat();
}

// boxes: [[süd, west, nord, ost], …] → { elements, offen } ; offen = Rechtecke ohne eigene Daten.
export async function orteInBoxen(boxes, { env, request, ordner = 'orte' } = {}) {
  if (!env?.ASSETS) return { elements: [], offen: boxes };
  try {
    const { kacheln } = await lade(env, request, ordner, 'index.json');
    const offen = boxes.filter(([s, w, n, e]) => !(kachel((s + n) / 2, (w + e) / 2) in kacheln));
    const da = boxes.filter((b) => !offen.includes(b));
    const namen = [...new Set(da.flatMap(kachelnFuer))].filter((k) => kacheln[k]);
    const teile = await Promise.all(namen.map((k) => lade(env, request, ordner, `${k}.json`)));
    const elements = teile.flat()
      .filter(([, lat, lon]) => da.some(([s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e))
      .map(element);
    return { elements, offen };
  } catch {
    return { elements: [], offen: boxes }; // Daten fehlen: wie früher über Overpass
  }
}
