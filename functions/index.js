import { mitVorschau, vorschau } from '../lib/vorschau.js';

// GET /: die normale Startseite, nur die Angaben für die Link-Vorschau werden passend zum Link eingesetzt (lib/vorschau.js).
// Geht dabei etwas schief, kommt die Seite unverändert.
export async function onRequestGet({ request, next }) {
  const seite = await next();
  if (seite.status !== 200 || !seite.headers.get('content-type')?.includes('text/html')) return seite;
  const html = await seite.text();
  const headers = new Headers(seite.headers);
  headers.delete('content-length');
  let fertig = html;
  try {
    fertig = mitVorschau(html, vorschau(new URL(request.url)));
    headers.delete('etag'); // gehört zur unveränderten Datei
  } catch { /* Seite ohne angepasste Vorschau */ }
  return new Response(fertig, { status: 200, headers });
}
