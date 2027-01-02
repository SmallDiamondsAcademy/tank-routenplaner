// Foto, Film und Song: im Browser ver- und entschlüsseln. Der Schlüssel kommt aus dem Zugangscode des persönlichen Links.
import { accessCode } from './store.js';

const schluessel = async (code) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`goldroute-england-media:${code}`)), 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function seal(bytes, code = accessCode()) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const inhalt = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await schluessel(code), bytes));
  const out = new Uint8Array(12 + inhalt.length);
  out.set(iv); out.set(inhalt, 12);
  return out;
}
export async function unseal(bytes, code = accessCode()) {
  const b = new Uint8Array(bytes);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await schluessel(code), b.slice(12));
}

let liste;
/** Was liegt bereit? → { photo?: { typ }, film?: …, song?: … } ; ohne Netz {} */
export const media = () => (liste ||= fetch('/england/media').then((r) => (r.ok ? r.json() : {})).catch(() => { liste = null; return {}; }));
const fertig = new Map();
/** Adresse zum Anzeigen (nur in diesem Browser gültig) oder null. */
export function mediaUrl(name) {
  if (!fertig.has(name)) {
    fertig.set(name, (async () => {
      const res = await fetch(`/england/media?name=${name}`);
      if (!res.ok) throw new Error('nicht da');
      return URL.createObjectURL(new Blob([await unseal(await res.arrayBuffer())], { type: res.headers.get('x-typ') || '' }));
    })().catch(() => { fertig.delete(name); return null; }));
  }
  return fertig.get(name);
}
/** Abgelegte Angaben lesen; nicht vorhanden → null, ohne Netz ein Fehler. */
export async function jsonOf(name, code) {
  const res = await fetch(`/england/media?name=${name}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('gerade nicht erreichbar');
  return JSON.parse(new TextDecoder().decode(await unseal(await res.arrayBuffer(), code)));
}
/** Kennung für ein Bild oder eine Musik, die zu einer einzelnen Überraschung gehört. */
export const newId = () => `g-${Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => (b % 36).toString(36)).join('')}`;
export async function upload(name, file, code) {
  const res = await fetch(`/england/media?name=${name}`, { method: 'PUT', headers: { 'x-typ': file.type }, body: await seal(await file.arrayBuffer(), code) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Das hat nicht geklappt.');
}
