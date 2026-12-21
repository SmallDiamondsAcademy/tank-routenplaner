// Gemeinsamer Zwischenspeicher für alle Nutzer, über die Cache API von Cloudflare.
// Läuft ohne Einrichtung und kostenlos, auch auf *.pages.dev. Gilt pro Cloudflare-Rechenzentrum,
// d. h. alle Nutzer aus derselben Region teilen sich die Einträge.
// Außerhalb von Cloudflare (Tests, lokal ohne Cache API) wird ein Speicher im Prozess genutzt.
const memory = new Map();

function store() {
  const c = globalThis.caches?.default;
  if (c) return c;
  return {
    async match(key) {
      const hit = memory.get(key);
      if (!hit || hit.expires <= Date.now()) return undefined;
      return new Response(hit.body);
    },
    async put(key, res) {
      const ttl = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1] || 0);
      memory.set(key, { body: await res.text(), expires: Date.now() + ttl * 1000 });
    },
  };
}

export function clearMemoryCache() {
  memory.clear();
}

// Liefert { value, cachedAt, hit }. producer() wird nur bei leerem oder abgelaufenem Eintrag aufgerufen.
// Fehler von producer() werden nicht gespeichert.
export async function cached(key, ttlSeconds, producer) {
  const cache = store();
  const url = `https://cache.tank-routenplaner.internal/${encodeURIComponent(key)}`;
  try {
    const hit = await cache.match(url);
    if (hit) {
      const { value, cachedAt } = await hit.json();
      return { value, cachedAt, hit: true };
    }
  } catch {
    // Cache defekt oder nicht verfügbar: einfach frisch laden.
  }
  const value = await producer();
  const cachedAt = new Date().toISOString();
  try {
    await cache.put(
      url,
      new Response(JSON.stringify({ value, cachedAt }), {
        headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${ttlSeconds}` },
      }),
    );
  } catch {
    // Speichern ist nur ein Bonus.
  }
  return { value, cachedAt, hit: false };
}
