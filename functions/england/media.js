import { json, error } from '../../lib/http.js';
import { kv } from '../../lib/alarm-store.js';

// Foto, Film, Song und die Sätze für den Tag („lines“) des geschützten Bereichs. Sie liegen verschlüsselt im KV-Speicher, nie im Repository: Der Schlüssel entsteht im
// Browser aus dem Zugangscode (public/england/media.js). Lesen darf, wer den Link hat (_middleware.js), ablegen nur der Absender.
const NAMEN = new Set(['photo', 'photo2', 'voice', 'film', 'song', 'midnight', 'lines']);
const BEILAGE = /^g-[a-z0-9]{20}$/; // Bild oder Musik zu einer einzelnen Überraschung
const MAX = 24 * 1024 * 1024; // ein KV-Wert darf höchstens 25 MB groß sein
const key = (name) => `england:${name}`;
const nameAus = (request) => { const n = new URL(request.url).searchParams.get('name'); return NAMEN.has(n) || BEILAGE.test(n) ? n : null; };

export async function onRequestGet({ request, env }) {
  const name = nameAus(request);
  if (!name) {
    // Was ist da? Nur Name und Zeitpunkt, damit die Seite passende Knöpfe zeigt.
    const da = {};
    for (const n of NAMEN) { const { value, metadata } = await kv(env).getWithMetadata(key(n), 'stream'); await value?.cancel(); if (value) da[n] = metadata || {}; }
    return json(da);
  }
  const { value: daten, metadata } = await kv(env).getWithMetadata(key(name), 'stream');
  return daten ? new Response(daten, { headers: { 'content-type': 'application/octet-stream', 'x-typ': metadata?.typ || '' } }) : error('Not found', 404);
}

export async function onRequestPut({ request, env, data }) {
  if (data?.wer !== 'absender') return error('Not found', 404);
  const name = nameAus(request);
  const typ = request.headers.get('x-typ') || '';
  if (!name || !(name === 'lines' ? typ === 'application/json' : /^(image|audio|video)\/[\w.+-]{1,40}$/.test(typ))) return error('Diese Datei passt nicht.');
  if (Number(request.headers.get('content-length') || 0) > MAX) return error('Die Datei ist zu groß (höchstens 24 MB).', 413);
  const daten = await request.arrayBuffer();
  if (daten.byteLength < 100 || daten.byteLength > MAX) return error('Die Datei ist leer oder zu groß (höchstens 24 MB).', 413);
  await kv(env).put(key(name), daten, { metadata: { typ, stand: Date.now() } });
  return json({ ok: true });
}

export async function onRequestDelete({ request, env, data }) {
  const name = nameAus(request);
  if (data?.wer !== 'absender' || !name) return error('Not found', 404);
  await kv(env).delete(key(name));
  return json({ ok: true });
}
