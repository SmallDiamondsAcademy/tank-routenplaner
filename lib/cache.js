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

const urlOf = (key) => `https://cache.tank-routenplaner.internal/${encodeURIComponent(key)}`;

// Gespeicherter Eintrag { value, cachedAt } oder null. Lädt nichts nach.
export async function peek(key) {
  try {
    const hit = await store().match(urlOf(key));
    return hit ? await hit.json() : null;
  } catch {
    return null; // Cache defekt oder nicht verfügbar: einfach frisch laden.
  }
}

// Eintrag speichern oder ersetzen. Liefert { value, cachedAt }.
export async function remember(key, value, ttlSeconds) {
  const cachedAt = new Date().toISOString();
  try {
    await store().put(
      urlOf(key),
      new Response(JSON.stringify({ value, cachedAt }), {
        headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${ttlSeconds}` },
      }),
    );
  } catch {
    // Speichern ist nur ein Bonus.
  }
  return { value, cachedAt };
}

// Liefert { value, cachedAt, hit }. producer() wird nur bei leerem oder abgelaufenem Eintrag aufgerufen.
// Fehler von producer() werden nicht gespeichert.
export async function cached(key, ttlSeconds, producer) {
  const hit = await peek(key);
  if (hit) return { ...hit, hit: true };
  return { ...await remember(key, await producer(), ttlSeconds), hit: false };
}
