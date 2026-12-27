// „Zeit verschenken“: eine Genussroute als Geschenkkarte. Rechenteil ohne DOM, damit testbar.
// Alles steht im Link hinter dem #, oder verschlüsselt auf dem Server mit dem Schlüssel hinter dem # (geschenk-kurz.js).
// Diesen Teil schickt ein Browser nie an einen Server: Namen und Gruß sehen nur die Leute, die den Link haben. Der Startort des Schenkenden kommt nie hinein, nur die Stopps
// (öffentliche Orte). Der Inhalt eines Links kann von jedem stammen, deshalb wird beim Lesen alles geprüft.
import { ARTEN, DAUER } from './genuss-core.js';
import { REGIONEN } from './regionen.js';
import { THEMEN, gueltigeThemen } from './ueberraschung-core.js';
import { ostersonntag } from './hof-maerkte.js';

export const NAME_MAX = 40;
export const GRUSS_MAX = 300;
const MAX_STOPPS = 8; // je Tag, so viele Zwischenziele erlaubt /api/route
const MAX_LINK = 6000;

export const ANLAESSE = {
  weihnachten: { label: 'Weihnachten', icon: '🎄', titel: 'Frohe Weihnachten' },
  geburtstag: { label: 'Geburtstag', icon: '🎂', titel: 'Alles Gute zum Geburtstag' },
  valentinstag: { label: 'Valentinstag', icon: '🌹', titel: 'Alles Liebe zum Valentinstag' },
  muttertag: { label: 'Muttertag', icon: '💐', titel: 'Alles Liebe zum Muttertag' },
  vatertag: { label: 'Vatertag', icon: '🧭', titel: 'Alles Gute zum Vatertag' },
  jahrestag: { label: 'Jahrestag', icon: '💞', titel: 'Auf uns' },
  einfachso: { label: 'Einfach so', icon: '💛', titel: 'Eine kleine Freude für dich' },
};

export const GRUESSE = {
  weihnachten: 'Dieses Jahr schenke ich dir Zeit. Wir fahren zusammen raus, schauen bei den Höfen vorbei und machen uns einen schönen Tag.',
  geburtstag: 'Zu deinem Geburtstag schenke ich dir einen gemeinsamen Tag. Such dir aus, wann wir losfahren.',
  valentinstag: 'Zum Valentinstag schenke ich dir einen Tag nur für uns zwei. Handy weg, Sonnenbrille auf, und los.',
  muttertag: 'Danke für alles, Mama. Ich schenke dir einen ganzen Tag mit mir. Du musst dich um nichts kümmern.',
  vatertag: 'Danke für alles, Papa. Ich schenke dir einen Ausflug mit mir. Such dir aus, wann wir losfahren.',
  jahrestag: 'So viele schöne Tage liegen hinter uns. Hier kommt der nächste, nur für uns.',
  einfachso: 'Wir haben lange nichts mehr zusammen unternommen. Such dir einen Tag aus, ich freue mich auf dich.',
};

const zeile = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
const text = (s, max) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
  .replace(/\n{3,}/g, '\n\n').trim().slice(0, max).trim();
const runde = (n) => Math.round(n * 1e5) / 1e5;

/** Bringt ein Geschenk (eigenes oder aus einem Link) in Form. null, wenn kein Stopp übrig bleibt. */
export function pruefeGeschenk(g) {
  if (!g || typeof g !== 'object') return null;
  const tage = (Array.isArray(g.tage) ? g.tage : []).slice(0, 2).map((tag) => (Array.isArray(tag) ? tag : []).slice(0, MAX_STOPPS).map((s) => {
    const lat = Number(s?.lat);
    const lng = Number(s?.lng);
    const name = zeile(s?.name, 80);
    if (!name || s.lat == null || s.lng == null || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) return null;
    const art = Object.hasOwn(ARTEN, s.art) ? s.art : 'hof';
    return { id: /^[\w-]{1,60}$/.test(s.id) ? s.id : '', name, art, lat: runde(lat), lng: runde(lng) };
  }).filter(Boolean)).filter((t) => t.length);
  if (!tage.length) return null;
  return {
    von: zeile(g.von, NAME_MAX),
    fuer: zeile(g.fuer, NAME_MAX),
    gruss: text(g.gruss, GRUSS_MAX),
    anlass: Object.hasOwn(ANLAESSE, g.anlass) ? g.anlass : 'einfachso',
    dauer: Object.hasOwn(DAUER, g.dauer) ? g.dauer : 'tag',
    gegend: zeile(g.gegend, 60),
    // Überraschungstag: Themen, und ob die Stopps bis zur Fahrt verdeckt bleiben.
    ...(gueltigeThemen(g.themen).length ? { themen: gueltigeThemen(g.themen) } : {}),
    ...(g.geheim ? { geheim: true } : {}),
    tage,
  };
}

/** Geschenk → kurzer Text für den Link (base64url). Das „0“ am Ende schützt vor Apps, die „-“ oder „_“ am Linkende abschneiden. */
export function packe(geschenk) {
  const g = pruefeGeschenk(geschenk);
  if (!g) return '';
  const kurz = [1, g.von, g.fuer, g.gruss, g.anlass, g.dauer, g.gegend, g.tage.map((t) => t.map((s) => [s.id, s.name, s.art, s.lat, s.lng])),
    ...(g.themen || g.geheim ? [g.themen || [], g.geheim ? 1 : 0] : [])];
  const bytes = new TextEncoder().encode(JSON.stringify(kurz));
  return `${btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}0`;
}

/** Text aus dem Link → Geschenk, oder null bei kaputten oder fremden Links. */
export function entpacke(code) {
  const c = String(code ?? '');
  if (c.length < 10 || c.length > MAX_LINK || !/^[\w-]+0$/.test(c)) return null;
  try {
    const roh = atob(c.slice(0, -1).replace(/-/g, '+').replace(/_/g, '/'));
    const kurz = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(roh, (x) => x.charCodeAt(0))));
    if (!Array.isArray(kurz) || kurz[0] !== 1) return null;
    const [, von, fuer, gruss, anlass, dauer, gegend, tage, themen, geheim] = kurz;
    return pruefeGeschenk({
      von, fuer, gruss, anlass, dauer, gegend, themen, geheim: geheim === 1,
      tage: Array.isArray(tage) ? tage.map((t) => (Array.isArray(t) ? t.map((s) => (Array.isArray(s) ? { id: s[0], name: s[1], art: s[2], lat: s[3], lng: s[4] } : null)) : [])) : [],
    });
  } catch {
    return null;
  }
}

export const kartenLink = (base, g) => `${new URL('/geschenk', base).href}#${packe(g)}`;
export const planLink = (g) => `/#geschenk=${packe(g)}`;
export const ausHash = (hash) => entpacke(/^#?geschenk=([\w-]+)$/.exec(String(hash ?? ''))?.[1]);

function luftKm(a, b) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export function mitte(stopps) {
  return { lat: stopps.reduce((s, x) => s + x.lat, 0) / stopps.length, lng: stopps.reduce((s, x) => s + x.lng, 0) / stopps.length };
}

/** Umkreis um die Mitte, in dem alle Stopps liegen (für frische Öffnungszeiten), 5 bis 40 km. */
export function umkreis(stopps) {
  const m = mitte(stopps);
  return { ...m, km: Math.min(40, Math.max(5, Math.ceil(Math.max(...stopps.map((s) => luftKm(m, s)))) + 2)) };
}

/** Name der Gegend, in der die Stopps liegen. Leer, wenn keine passt. */
export function gegendVon(stopps, regionen = REGIONEN) {
  const m = mitte(stopps);
  const best = regionen.map((r) => ({ r, d: luftKm(m, r) })).filter((x) => x.d <= x.r.km).sort((a, b) => a.d - b.d)[0];
  return best?.r.name || '';
}

/** Geplante Genussroute → Geschenk. Der Startort wird bewusst nicht übernommen. */
export function ausTour({ start, tage, dauer, themen }, { von, fuer, gruss, anlass, geheim } = {}) {
  const stopps = tage.map((t) => t.stopps.map((s) => ({ id: s.item.id, name: s.item.name, art: s.typ === 'hof' ? 'hof' : s.item.art, lat: s.item.lat, lng: s.item.lng })));
  const alle = stopps.flat();
  if (!alle.length) return null;
  return pruefeGeschenk({ von, fuer, gruss, anlass, dauer, gegend: start?.region ? start.label : gegendVon(alle), tage: stopps, themen, geheim });
}

/** „Romantik und Genuss“ */
export const themenText = (g) => (g.themen || []).map((id) => THEMEN[id].label).join(', ').replace(/, ([^,]*)$/, ' und $1');

/** Frische Daten (Öffnungszeiten, Specials, Kontakt) zu den Stopps suchen; sonst bleibt, was im Link steht. */
export function mitFrischenDaten(stopps, { hoflaeden = [], ziele = [] } = {}) {
  return stopps.map((s) => {
    const hof = s.art === 'hof';
    const frisch = s.id && (hof ? hoflaeden : ziele).find((x) => x.id === s.id);
    return { typ: hof ? 'hof' : 'ziel', item: frisch || { id: s.id, name: s.name, lat: s.lat, lng: s.lng, art: hof ? 'hofladen' : s.art } };
  });
}

/** Muttertag (zweiter Sonntag im Mai) und Vatertag (Christi Himmelfahrt), dazu Valentinstag. */
export function festtage(jahr) {
  const mai = new Date(jahr, 4, 1).getDay();
  const ostern = ostersonntag(jahr);
  return {
    valentinstag: new Date(jahr, 1, 14),
    muttertag: new Date(jahr, 4, 1 + ((7 - mai) % 7) + 7),
    vatertag: new Date(ostern.getFullYear(), ostern.getMonth(), ostern.getDate() + 39),
  };
}

/** Steht einer dieser Tage in den nächsten drei Wochen an? → { id, datum, tage } */
export function baldAnlass(d = new Date()) {
  const heute = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Object.entries(festtage(d.getFullYear()))
    .map(([id, datum]) => ({ id, datum, tage: Math.round((datum - heute) / 86400000) }))
    .filter((x) => x.tage >= 0 && x.tage <= 21)
    .sort((a, b) => a.tage - b.tage)[0] || null;
}

export function anlassHeute(d = new Date()) {
  const weihnachten = d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
  return weihnachten ? 'weihnachten' : baldAnlass(d)?.id || 'einfachso';
}

const DAUER_TEXT = { halb: 'ein halber Tag', tag: 'ein ganzer Tag', wochenende: 'ein Wochenende' };
export const dauerText = (g) => DAUER_TEXT[g.dauer] || DAUER_TEXT.tag;

/** Nachricht für WhatsApp & Co.: verrät noch nicht, wohin es geht. */
export function nachricht(g, url) {
  return `🎁 ${g.fuer ? `${g.fuer}, ein` : 'Ein'} Geschenk für dich${g.von ? ` von ${g.von}` : ''}. Zum Auspacken antippen:\n${url}`;
}
export const whatsappLink = (t) => `https://wa.me/?text=${encodeURIComponent(t)}`;
export const mailLink = (t) => `mailto:?subject=${encodeURIComponent('Ein Geschenk für dich 🎁')}&body=${encodeURIComponent(t)}`;

/** Stopps auf eine Zeichenfläche legen (Norden oben, Seitenverhältnis bleibt). → [{ x, y }] */
export function skizze(stopps, { breite = 320, hoehe = 190, rand = 34 } = {}) {
  const m = mitte(stopps);
  const cos = Math.cos((m.lat * Math.PI) / 180);
  const p = stopps.map((s) => ({ x: (s.lng - m.lng) * cos, y: m.lat - s.lat }));
  const xs = p.map((q) => q.x);
  const ys = p.map((q) => q.y);
  const dx = Math.max(...xs) - Math.min(...xs);
  const dy = Math.max(...ys) - Math.min(...ys);
  const f = Math.min(dx ? (breite - 2 * rand) / dx : Infinity, dy ? (hoehe - 2 * rand) / dy : Infinity);
  const faktor = Number.isFinite(f) ? f : 0;
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  return p.map((q) => ({ x: Math.round((breite / 2 + (q.x - cx) * faktor) * 10) / 10, y: Math.round((hoehe / 2 + (q.y - cy) * faktor) * 10) / 10 }));
}

/** Weiche Linie durch die Punkte (Catmull-Rom als Bézier). */
export function linie(p) {
  if (p.length < 2) return '';
  const r = (n) => Math.round(n * 10) / 10;
  let d = `M${p[0].x} ${p[0].y}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i];
    const b = p[i];
    const c = p[i + 1];
    const e = p[i + 2] || c;
    d += ` C${r(b.x + (c.x - a.x) / 6)} ${r(b.y + (c.y - a.y) / 6)} ${r(c.x - (e.x - b.x) / 6)} ${r(c.y - (e.y - b.y) / 6)} ${c.x} ${c.y}`;
  }
  return d;
}
