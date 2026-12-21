// Gemeinsamer Zugang zu Overpass (OpenStreetMap-Daten), mit Ausweich-Servern.
// Der Hauptserver overpass-api.de ist seit 2026 stark überlastet, sperrt Apps mit vielen Anfragen
// (406/429) und ist laut seinen Regeln nicht für Apps gedacht. Deshalb fragen wir zuerst öffentliche
// Server ohne Anfragegrenze und nehmen bei einem Fehler den nächsten.
// Liste: https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances
export const OVERPASS_SERVER = [
  'https://overpass.private.coffee/api/interpreter',
  'https://ovp.dresel.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];
const TIMEOUT_MS = 20000;
const HEADERS = {
  'content-type': 'application/x-www-form-urlencoded',
  accept: 'application/json',
  'user-agent': 'tank-routenplaner/1.0 (+https://goldroute.smalldiamonds.de)',
  referer: 'https://goldroute.smalldiamonds.de/',
};

// pruefe(elemente) === false: Antwort unbrauchbar, nächster Server.
// Führt die Abfrage aus und liefert die Elemente. Wirft erst, wenn kein Server eine brauchbare Antwort gibt.
export async function overpass(query, { fetchImpl = fetch, server = OVERPASS_SERVER, timeoutMs = TIMEOUT_MS, pruefe = () => true } = {}) {
  const fehler = [];
  for (const url of server) {
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: HEADERS,
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        fehler.push(`${new URL(url).hostname} ${res.status}`);
        continue;
      }
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        // Overpass meldet Überlast und Abfragefehler als XML/HTML-Seite, manchmal mit Status 200.
        fehler.push(`${new URL(url).hostname} ${fehlerText(text)}`);
        continue;
      }
      // Bei Zeitüberschreitung antwortet Overpass mit 200, leerer Liste und einer „remark“.
      if (!Array.isArray(data.elements) || (!data.elements.length && /error|timeout|timed out/i.test(data.remark || ''))) {
        fehler.push(`${new URL(url).hostname} ${String(data.remark || 'ohne Daten').slice(0, 60)}`);
        continue;
      }
      if (!pruefe(data.elements)) {
        fehler.push(`${new URL(url).hostname} unvollständig`);
        continue;
      }
      return data.elements;
    } catch (err) {
      fehler.push(`${new URL(url).hostname} ${err.name === 'TimeoutError' ? 'Zeitüberschreitung' : err.message}`);
    }
  }
  throw new OverpassError(fehler);
}

// Kurzer Grund aus einer Overpass-Fehlerseite, z. B. „runtime error: Query timed out“.
export function fehlerText(body) {
  const remark = /<remark>([\s\S]*?)<\/remark>/i.exec(body)?.[1]
    || /<strong[^>]*>Error<\/strong>:([\s\S]*?)<\/p>/i.exec(body)?.[1]
    || body.replace(/<[^>]+>/g, ' ');
  return remark.replace(/\s+/g, ' ').trim().slice(0, 90) || 'leere Antwort';
}

export class OverpassError extends Error {
  constructor(fehler) {
    super(`OpenStreetMap-Daten sind gerade nicht erreichbar (${fehler.join('; ')}). Bitte später noch einmal versuchen.`);
    this.name = 'OverpassError';
  }
}
