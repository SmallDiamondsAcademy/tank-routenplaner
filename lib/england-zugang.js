// Zugang zum geschützten englischen Bereich (/england). Er steht nirgends in der App, in der Sitemap oder in Suchmaschinen und
// öffnet sich nur mit einem Zugangscode aus dem persönlichen Link (?k=…). Im Code stehen nur die SHA-256-Prüfsummen der zufälligen
// Codes, daraus lässt sich der Code nicht zurückrechnen. Neuer Code: node scripts/england-code.mjs
export const GAST = ['2fa7a3494e67aba21fce74cb5eb2bc26c04f0dd9f6f483bbdee33c0936f3e605'];
export const ABSENDER = ['25e8f9602a20c63323b435e7f0624d0422c7805dcaf786ddb28e0d4fa341cd65']; // darf zusätzlich Überraschungen verschicken (/england/send)
const JAHR = 365 * 86400;

const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
export const pruefsumme = async (code) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`goldroute-england:${code}`)));

/** → 'gast', 'absender' oder null */
export async function rolle(code, { gast = GAST, absender = ABSENDER } = {}) {
  if (!/^[A-Za-z0-9]{20}$/.test(String(code ?? ''))) return null;
  const p = await pruefsumme(code);
  return absender.includes(p) ? 'absender' : gast.includes(p) ? 'gast' : null;
}
export const cookieWert = (request, name) => {
  const m = new RegExp(`(?:^|;\\s*)${name}=([^;]*)`).exec(request.headers.get('cookie') || '');
  return m ? m[1] : '';
};
const nurAbsender = (pfad) => /^\/england\/send(?:$|[./-])/.test(pfad);

/** Lässt eine Anfrage durch (dann mit Cookie für die nächsten Male) oder antwortet wie bei einer Seite, die es nicht gibt. */
export async function schuetze(request, weiter, codes) {
  const url = new URL(request.url);
  const ausLink = url.searchParams.get('k');
  const ausCookie = cookieWert(request, 'gr_england');
  const [link, cookie] = await Promise.all([rolle(ausLink, codes), rolle(ausCookie, codes)]);
  // Wer schon als Absender angemeldet ist, bleibt es, auch wenn er zum Ansehen den Link des Gastes öffnet.
  const wer = link === 'absender' || cookie === 'absender' ? 'absender' : link || cookie;
  const kopf = { 'x-robots-tag': 'noindex, nofollow, noarchive', 'cache-control': 'private, no-cache', 'referrer-policy': 'no-referrer' };
  if (!wer || (nurAbsender(url.pathname) && wer !== 'absender')) return new Response('Not found', { status: 404, headers: { ...kopf, 'content-type': 'text/plain; charset=utf-8' } });
  const res = await weiter({ wer, code: link ? ausLink : ausCookie });
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(kopf)) headers.set(k, v);
  if (res.ok && /^\/england\/img\/.+\.webp$/.test(url.pathname)) headers.set('cache-control', 'private, max-age=2592000'); // Kopfbilder, siehe scene.js
  if (link && !(cookie === 'absender' && link === 'gast')) headers.append('set-cookie', `gr_england=${ausLink}; Path=/england; Max-Age=${JAHR}; Secure; SameSite=Lax`);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/** Für den Startbildschirm: Code und Name stehen in der Startadresse, weil die iPhone-App den Speicher nicht mit Safari teilt. */
export function manifest(code, name) {
  let wer = '';
  try { wer = decodeURIComponent(name).slice(0, 90); } catch { /* unlesbar: dann ohne Namen */ }
  return {
    name: 'Goldroute England', short_name: 'Goldroute', description: 'Your drives, good food and days out.', lang: 'en-GB', id: '/england/',
    start_url: `/england/?k=${code}${wer ? `#${encodeURIComponent(wer)}` : ''}`, scope: '/england/', display: 'standalone', background_color: '#f3efe6', theme_color: '#112620',
    icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
  };
}
