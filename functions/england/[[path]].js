import { kv } from '../../lib/alarm-store.js';

// Diesen Bereich gibt es nicht mehr. Ohne diese Antwort zeigte Cloudflare unter alten Adressen die Startseite der App.
// Die beiden Cookies von früher werden dabei gelöscht.
// Vorübergehend: DELETE räumt die alten Ablagen (england:…) weg, nur mit dem früheren Absender-Code. Hier steht nur dessen Prüfsumme.
const PRUEFSUMME = '25e8f9602a20c63323b435e7f0624d0422c7805dcaf786ddb28e0d4fa341cd65';
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

export async function onRequest({ request, env } = {}) {
  if (request?.method === 'DELETE') {
    const code = request.headers.get('x-code') || '';
    if (hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`goldroute-england:${code}`))) === PRUEFSUMME) {
      const { keys } = await kv(env).list({ prefix: 'england:', limit: 40 });
      for (const { name } of keys) await kv(env).delete(name);
      return Response.json({ geloescht: keys.map((k) => k.name) });
    }
  }
  const headers = new Headers({ 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' });
  for (const c of ['gr_england', 'gr_name']) headers.append('set-cookie', `${c}=; Path=/england; Max-Age=0; Secure; SameSite=Lax`);
  return new Response('Not found', { status: 404, headers });
}
