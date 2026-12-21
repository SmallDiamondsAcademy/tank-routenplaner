import { kv } from '../../lib/alarm-store.js';
import { loadHof, oeffentlich } from '../../lib/hoefe.js';
import { hofSeiteHtml, aushangHtml, einbettenHtml, qrSvg, nichtGefundenHtml } from '../../lib/hof-seite.js';
import { ausPfad, hofPfad, hofSlug, UNTERSEITEN } from '../../public/hof-seite-core.js';

// Öffentliche Seiten eines freigeschalteten Hofs:
//   GET /hof/<name>-<id>            Hof-Seite
//   GET /hof/<name>-<id>/aushang    A4-Aushang mit QR-Code zum Ausdrucken
//   GET /hof/<name>-<id>/einbetten  schlanke Ansicht zum Einbauen auf der eigenen Webseite (iframe)
//   GET /hof/<name>-<id>/qr.svg     nur der QR-Code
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

export async function onRequestGet({ request, env, params }) {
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
  if (!hof || hof.status !== 'aktiv') return html(nichtGefundenHtml(), { status: 404 });
  const h = { ...oeffentlich(hof), updatedAt: hof.updatedAt };
  const url = new URL(request.url);
  const origin = url.origin;
  // Alter Name oder Tippfehler im Pfad: auf die richtige Adresse weiterleiten (gedruckte QR-Codes bleiben gültig).
  if (ziel.slug !== hofSlug(h.name) || erster !== erster.toLowerCase()) {
    return Response.redirect(`${origin}${hofPfad(h)}${unter ? `/${unter}` : ''}${url.search}`, 301);
  }
  if (unter === 'qr.svg') {
    return new Response(qrSvg(`${origin}${hofPfad(h)}`), {
      headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=86400' },
    });
  }
  if (unter === 'aushang') return html(aushangHtml(h, { origin }));
  if (unter === 'einbetten') return html(einbettenHtml(h, { origin }), { rahmen: true });
  return html(hofSeiteHtml(h, { origin }));
}
