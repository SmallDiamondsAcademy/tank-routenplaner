import { HAUPTADRESSE } from '../lib/adresse.js';
import { eingetrageneHoefe } from '../lib/hoefe.js';
import { hofPfad } from '../public/hof-seite-core.js';

// GET /sitemap.xml: Seitenliste für Suchmaschinen. Neue Höfe stehen automatisch mit drin, sobald sie sichtbar sind.
const SEITEN = ['/', '/anleitung', '/verschenken', '/hof-eintragen', '/hof-anleitung'];

export async function onRequestGet({ env }) {
  const pfade = [...SEITEN, ...(await eingetrageneHoefe(env)).map(hofPfad)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pfade.map((p) => `  <url><loc>${HAUPTADRESSE}${p}</loc></url>`).join('\n')}
</urlset>
`;
  return new Response(xml, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
}
