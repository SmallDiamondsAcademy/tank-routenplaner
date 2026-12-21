import { kv } from '../../lib/alarm-store.js';
import { loadHof, oeffentlich } from '../../lib/hoefe.js';
import { hofSeiteHtml, druckHtml, einbettenHtml, qrSvg, qrZiel, nichtGefundenHtml, kommtBaldHtml } from '../../lib/hof-seite.js';
import { zaehlen, QR_ARTEN } from '../../lib/hof-zaehler.js';
import { ausPfad, hofPfad, hofSlug, UNTERSEITEN } from '../../public/hof-seite-core.js';

// Öffentliche Seiten eines freigeschalteten Hofs:
//   GET /hof/<name>-<id>            Hof-Seite
//   GET /hof/<name>-<id>/aushang    Druckvorlage mit QR-Code (?format=a4|aufsteller|aufkleber)
//   GET /hof/<name>-<id>/einbetten  schlanke Ansicht zum Einbauen auf der eigenen Webseite (iframe)
//   GET /hof/<name>-<id>/qr.svg     nur der QR-Code
//   GET /hof/<name>-<id>?qr=a|t|k|f  gescannter QR-Code: anonym zählen, dann auf die saubere Adresse weiterleiten
// Gezeigt wird immer die freigegebene Fassung. Kurz zwischengespeichert, damit Änderungen nach etwa einer Minute da sind.
const MAX_AGE = 60;

const html = (body, { status = 200, rahmen = false } = {}) => new Response(body, {
  status,
  headers: {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': status === 200 ? `public, max-age=${MAX_AGE}` : 'no-store',
    // Die Einbau-Ansicht darf jede Webseite einrahmen, alle anderen Seiten niemand.
    'content-security-policy': `frame-ancestors ${rahmen ? '*' : "'self'"}`,
    'x-content-type-options': 'nosniff',
  },
});

export async function onRequestGet({ request, env, params, waitUntil }) {
  const teile = Array.isArray(params?.pfad) ? params.pfad : [params?.pfad].filter(Boolean);
  const [erster, unter, ...rest] = teile;
  const ziel = ausPfad(erster);
  if (!ziel || rest.length || (unter && !UNTERSEITEN.includes(unter))) return html(nichtGefundenHtml(), { status: 404 });
  let hof;
  try {
    hof = await loadHof(kv(env), ziel.id);
  } catch {
    hof = null;
  }
  const url = new URL(request.url);
  const origin = url.origin;
  const qr = url.searchParams.get('qr');
  // Gescannter QR-Code: nur eine Zahl hochzählen (keine IP, keine Uhrzeit), dann ohne ?qr weiter,
  // damit geteilte Links nicht mitgezählt werden. Gilt auch, solange der Hof noch geprüft wird.
  if (hof && hof.status !== 'abgelehnt' && QR_ARTEN[qr] && !unter) {
    const zaehlung = zaehlen(env.ALARME, hof.id, qr).catch(() => null);
    if (waitUntil) waitUntil(zaehlung); else await zaehlung;
    url.searchParams.delete('qr');
    return new Response(null, { status: 302, headers: { location: `${url.pathname}${url.search}`, 'cache-control': 'no-store' } });
  }
  if (hof?.status === 'pruefung' && !unter) return new Response(kommtBaldHtml(), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  if (!hof || hof.status !== 'aktiv') return html(nichtGefundenHtml(), { status: 404 });
  const h = { ...oeffentlich(hof), updatedAt: hof.updatedAt };
  // Alter Name oder Tippfehler im Pfad: auf die richtige Adresse weiterleiten (gedruckte QR-Codes bleiben gültig).
  if (ziel.slug !== hofSlug(h.name) || erster !== erster.toLowerCase()) {
    return Response.redirect(`${origin}${hofPfad(h)}${unter ? `/${unter}` : ''}${url.search}`, 301);
  }
  if (unter === 'qr.svg') {
    return new Response(qrSvg(qrZiel(h, origin, 'f')), {
      headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=86400' },
    });
  }
  if (unter === 'aushang') return html(druckHtml(h, { origin, format: url.searchParams.get('format') || 'a4' }));
  if (unter === 'einbetten') return html(einbettenHtml(h, { origin }), { rahmen: true });
  return html(hofSeiteHtml(h, { origin }));
}
