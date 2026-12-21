export function json(data, { status = 200, maxAge = 0 } = {}) {
  const headers = { 'content-type': 'application/json; charset=utf-8' };
  if (maxAge > 0) headers['cache-control'] = `public, max-age=${maxAge}`;
  return new Response(JSON.stringify(data), { status, headers });
}

export function error(message, status = 400) {
  return json({ error: message }, { status });
}

// JSON-Body mit Größengrenze: Riesige Anfragen werden gar nicht erst verarbeitet. Unlesbar oder zu groß → null.
export async function leseJson(request, maxZeichen = 60_000) {
  if (Number(request.headers.get('content-length')) > maxZeichen * 4) return null;
  try {
    const text = await request.text();
    return text.length > maxZeichen ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

export function requireEnv(env, name) {
  const value = env && env[name];
  if (!value) throw new MissingEnvError(name);
  return value;
}

export class MissingEnvError extends Error {
  constructor(name) {
    super(`Die Umgebungsvariable ${name} fehlt. Bitte in Cloudflare Pages unter Settings > Variables and Secrets eintragen.`);
    this.name = 'MissingEnvError';
  }
}

export function handleError(err) {
  if (err instanceof MissingEnvError) return error(err.message, 500);
  if (err?.name === 'QuotaError') return error(err.message, 503);
  if (err?.name === 'OverpassError') return error(err.message, 503);
  return error(`Interner Fehler: ${err.message}`, 502);
}
