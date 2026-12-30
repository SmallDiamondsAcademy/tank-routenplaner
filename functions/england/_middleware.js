import { cookieWert, manifest, schuetze } from '../../lib/england-zugang.js';

// Alles unter /england nur mit Zugangscode, siehe lib/england-zugang.js.
export const onRequest = ({ request, next, data }) => schuetze(request, ({ code, wer }) => {
  data.wer = wer;
  if (new URL(request.url).pathname === '/england/app.webmanifest') {
    return new Response(JSON.stringify(manifest(code, cookieWert(request, 'gr_name'))), { headers: { 'content-type': 'application/manifest+json' } });
  }
  return next();
});
