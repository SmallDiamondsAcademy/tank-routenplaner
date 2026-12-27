// Kurzer Geschenk-Link: /geschenk#Ab3… mit 16 Zeichen. Das Geschenk liegt verschlüsselt auf dem Server. Kennung und Schlüssel
// werden beide aus dem Code hinter dem # berechnet, und den schickt ein Browser nie mit. Der Server kennt also nur eine
// Kennung und unlesbare Daten; lesen kann das Geschenk nur, wer den Link hat. Klappt das Ablegen nicht, gilt der lange Link.
import { entpacke, kartenLink, packe } from './geschenk-core.js';

const ZEICHEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const LAENGE = 16; // rund 95 Bit, nicht zu erraten
const WARTEN_MS = 3500; // Danach erlaubt der Browser das Teilen-Menü womöglich nicht mehr

export const istKurz = (code) => /^[A-Za-z0-9]{16}$/.test(String(code ?? ''));

export function neuerCode() {
  let c = '';
  while (c.length < LAENGE) for (const b of crypto.getRandomValues(new Uint8Array(LAENGE))) if (b < 248 && c.length < LAENGE) c += ZEICHEN[b % 62]; // 248 = 4 × 62, sonst wären manche Zeichen häufiger
  return c;
}

const zuText = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const zuBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0));
const hash = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

export const kennung = async (code) => zuText(await hash(`goldroute-geschenk-kennung:${code}`)).slice(0, 22);
const schluessel = async (code) => crypto.subtle.importKey('raw', await hash(`goldroute-geschenk-schluessel:${code}`), 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function verschluessele(code, g) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const inhalt = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await schluessel(code), new TextEncoder().encode(packe(g))));
  return zuText(new Uint8Array([...iv, ...inhalt]));
}

/** Geschenk oder null, wenn Code und Daten nicht zusammenpassen. */
export async function entschluessele(code, daten) {
  try {
    const b = zuBytes(daten);
    const klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await schluessel(code), b.slice(12));
    return entpacke(new TextDecoder().decode(klar));
  } catch { return null; }
}

const fertig = new Map(); // gleicher Inhalt, gleicher Link: nichts doppelt ablegen

/** Link zum Verschicken: kurz, wenn das Ablegen klappt, sonst der lange. */
export async function linkFuer(base, g, hole = fetch) {
  const inhalt = packe(g);
  if (fertig.has(inhalt)) return fertig.get(inhalt);
  try {
    const code = neuerCode();
    const body = JSON.stringify({ id: await kennung(code), daten: await verschluessele(code, g) });
    const res = await hole('/api/geschenk', { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(WARTEN_MS) });
    if (!res.ok) throw new Error('nicht abgelegt');
    const link = `${new URL('/geschenk', base).href}#${code}`;
    fertig.set(inhalt, link);
    return link;
  } catch { return kartenLink(base, g); }
}

/** Geschenk zum kurzen Code. null = gibt es nicht (mehr). Ohne Netz wirft es einen Fehler. */
export async function holeGeschenk(code, hole = fetch) {
  const res = await hole(`/api/geschenk?id=${await kennung(code)}`, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('nicht erreichbar');
  return entschluessele(code, (await res.json()).daten);
}
