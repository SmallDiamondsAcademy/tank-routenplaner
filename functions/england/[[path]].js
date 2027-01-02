// Diesen Bereich gibt es nicht mehr. Ohne diese Antwort zeigte Cloudflare unter alten Adressen die Startseite der App.
// Die beiden Cookies von früher werden dabei gelöscht.
export function onRequest() {
  const headers = new Headers({ 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' });
  for (const c of ['gr_england', 'gr_name']) headers.append('set-cookie', `${c}=; Path=/england; Max-Age=0; Secure; SameSite=Lax`);
  return new Response('Not found', { status: 404, headers });
}
