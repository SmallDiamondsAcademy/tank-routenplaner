// Überraschungen für den englischen Bereich: Inhalt prüfen, verschlüsselt ablegen, kurzen Link bauen.
// Ablage und Kennung wie bei „Zeit verschenken“ (geschenk-kurz.js, /api/geschenk): Der Schlüssel steht nur hinter dem # und
// kommt nie beim Server an. Klappt die Ablage nicht, steht alles im (langen) Link selbst, auch dort nur hinter dem #.
import { istKurz, kennung, neuerCode } from '../geschenk-kurz.js';
import { PLACES } from './core.js';

export const MAX_STOPS = 6;
export const MAX_PICS = 4;
const BEILAGE = /^g-[a-z0-9]{20}$/;
export const OCCASIONS = {
  justso: { icon: '💛', title: 'A little surprise for you' },
  birthday: { icon: '🎂', title: 'Happy birthday' },
  valentine: { icon: '🌹', title: "Happy Valentine's Day" },
  goodluck: { icon: '🍀', title: 'Good luck' },
  thanks: { icon: '💐', title: 'Thank you' },
  weekend: { icon: '☀️', title: 'Have a lovely weekend' },
  newyear: { icon: '🎆', title: 'Happy New Year' },
};
const zeile = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
const text = (s, max) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max).trim();
const runde = (n) => Math.round(n * 1e5) / 1e5;

/** Bringt eine Überraschung in Form; der Inhalt eines Links kann von jedem stammen. null = leer. */
export function check(g) {
  if (!g || typeof g !== 'object') return null;
  const stops = (Array.isArray(g.stops) ? g.stops : []).slice(0, MAX_STOPS).map((s) => {
    const name = zeile(s?.name, 80);
    if (!name || typeof s.lat !== 'number' || typeof s.lng !== 'number' || !(s.lat > 49 && s.lat < 61.5) || !(s.lng > -9 && s.lng < 2.5)) return null;
    return { name, kind: Object.hasOwn(PLACES, s.kind) ? s.kind : 'kurios', lat: runde(s.lat), lng: runde(s.lng) };
  }).filter(Boolean);
  const msg = text(g.msg, 500);
  // Bilder und Musik liegen verschlüsselt in /england/media, hier stehen nur ihre Kennungen („song“ = der eigene Song des Bereichs).
  const pics = (Array.isArray(g.pics) ? g.pics : []).filter((x) => BEILAGE.test(x)).slice(0, MAX_PICS);
  const music = g.music === 'song' || BEILAGE.test(g.music) ? g.music : '';
  if (!stops.length && !msg && !pics.length && !music) return null;
  return {
    to: zeile(g.to, 40), from: zeile(g.from, 40), msg, occasion: Object.hasOwn(OCCASIONS, g.occasion) ? g.occasion : 'justso',
    secret: g.secret === true, opens: /^20\d\d-[01]\d-[0-3]\d$/.test(g.opens) ? g.opens : '', stops, pics, music,
  };
}

const zuText = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const zuBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0));
export const pack = (g) => `x${zuText(new TextEncoder().encode(JSON.stringify(check(g))))}0`;
export function unpack(code) {
  if (!/^x[\w-]{10,8000}0$/.test(String(code))) return null;
  try { return check(JSON.parse(new TextDecoder().decode(zuBytes(code.slice(1, -1))))); } catch { return null; }
}

const schluessel = async (code) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`goldroute-england-key:${code}`)), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function encrypt(code, g) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const inhalt = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await schluessel(code), new TextEncoder().encode(pack(g))));
  return zuText(new Uint8Array([...iv, ...inhalt]));
}
export async function decrypt(code, daten) {
  try {
    const b = zuBytes(daten);
    return unpack(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await schluessel(code), b.slice(12))));
  } catch { return null; }
}

/** → { link, short } */
export async function makeLink(base, g, hole = fetch) {
  const url = (code) => `${new URL('/england/surprise', base).href}#${code}`;
  try {
    const code = neuerCode();
    const body = JSON.stringify({ id: await kennung(code), daten: await encrypt(code, g) });
    const res = await hole('/api/geschenk', { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error('nicht abgelegt');
    return { link: url(code), short: true };
  } catch { return { link: url(pack(g)), short: false }; }
}

/** Code aus Link oder Text („…/england/surprise#abc“) oder ''. */
export const codeFrom = (s) => /(?:#|^)([\w-]{12,8010})\s*$/.exec(String(s ?? '').trim())?.[1] || '';
/** null = gibt es nicht (mehr). Ohne Netz wirft es einen Fehler. */
export async function load(code, hole = fetch) {
  if (!istKurz(code)) return unpack(code);
  const res = await hole(`/api/geschenk?id=${await kennung(code)}`, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('nicht erreichbar');
  return decrypt(code, (await res.json()).daten);
}
export const locked = (g, today) => Boolean(g.opens && g.opens > today);
