// Kontakt und Zahlungsarten eines Hofs: Telefon (antippen = anrufen), E-Mail (antippen = schreiben), Webseite, Facebook und Instagram.
// Läuft im Browser und auf dem Server. Nur öffentliche Betriebsangaben (OpenStreetMap oder vom Hof selbst eingetragen).
import { zahlungHtml } from './zahlung.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// OSM erlaubt mehrere Angaben, mit Semikolon getrennt; wir nehmen die erste brauchbare.
const erste = (text, ok) => String(text ?? '').split(';').map((s) => s.trim()).find(ok) || null;

export const telefonAus = (text) => erste(text, (s) => s.length <= 40 && /^[+\d(][\d\s/().-]*$/.test(s) && s.replace(/\D/g, '').length >= 5);
export const emailAus = (text) => {
  const s = erste(String(text ?? '').replace(/mailto:/gi, ''), (x) => x.length <= 120 && /^[a-z0-9._+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(x));
  return s && s.toLowerCase();
};

// „+49 (0)234 123“ → tel:+49234123 (die eingeklammerte 0 wählt man mit Ländervorwahl nicht mit).
export function telHref(telefon) {
  const s = String(telefon).trim();
  return `tel:${(s.startsWith('+') ? s.replace(/\(0\)/g, '') : s).replace(/[^\d+]/g, '')}`;
}

export const webName = (url) => String(url).replace(/^https?:\/\/(www\.)?/, '').replace(/[/?#].*$/, '');

// ---------- Facebook und Instagram ----------
// Höfe tippen den Link aus der App, „facebook.com/meinhof“ oder nur „@meinhof“ ein. Gespeichert wird immer die saubere
// Adresse des Profils auf facebook.com bzw. instagram.com, ohne Tracking-Anhänge. So führt das Feld nie woandershin.
const NETZE = {
  facebook: {
    hosts: /^((www|m|mobile|web|[a-z]{2}-[a-z]{2})\.)?(facebook\.com|fb\.com|fb\.me)$/,
    start: 'https://www.facebook.com/',
    name: /^[a-z0-9.-]{3,80}$/i,
    // Seiten der Plattform, keine Profile
    gesperrt: /^(login|login\.php|l\.php|sharer|sharer\.php|share\.php|home\.php|photo|photo\.php|permalink\.php|story\.php|dialog|plugins|watch|reel|reels|stories|events|marketplace|search|hashtag|help|settings|messages|policies|privacy|gaming|groups|people|pages|share|p|pg|profile\.php)$/i,
  },
  instagram: {
    hosts: /^((www|m)\.)?(instagram\.com|instagr\.am)$/,
    start: 'https://www.instagram.com/',
    name: /^[a-z0-9._]{1,30}$/i,
    gesperrt: /^(p|reel|reels|tv|explore|stories|accounts|direct|share|about|legal|developer|s)$/i,
  },
};

// Facebook-Adressen mit mehreren Teilen: Seiten ohne eigenen Kurznamen, Gruppen und Links aus dem Teilen-Knopf.
function facebookLang(teile, url) {
  const [art, a = '', b = ''] = teile;
  const nr = /^\d{5,25}$/;
  const wort = /^[\p{L}\p{N}._-]{1,120}$/u;
  if (/^profile\.php$/i.test(art)) return nr.test(url.searchParams.get('id') || '') ? `profile.php?id=${url.searchParams.get('id')}` : null;
  if (/^(people|pages)$/i.test(art)) return wort.test(a) && nr.test(b) ? `${art.toLowerCase()}/${encodeURIComponent(a)}/${b}` : null;
  if (/^p$/i.test(art)) return wort.test(a) && /\d{5,}$/.test(a) ? `p/${encodeURIComponent(a)}/` : null;
  if (/^groups$/i.test(art)) return /^[a-z0-9.]{3,80}$/i.test(a) ? `groups/${a}` : null;
  if (/^share$/i.test(art)) return !b && /^[a-z0-9_-]{6,40}$/i.test(a) ? `share/${a}/` : null; // mit /p/, /r/, /v/ sind es einzelne Beiträge
  if (/^pg$/i.test(art)) return NETZE.facebook.name.test(a) ? a : null;
  return null;
}

// '' = leer gelassen, null = nicht als Profil erkennbar, sonst die Adresse. `netz`: 'facebook' oder 'instagram'.
export function profilUrl(netz, eingabe) {
  const n = NETZE[netz];
  const s = String(eingabe ?? '').trim();
  if (!s) return '';
  if (s.length > 300 || /\s/.test(s)) return null;
  const nurName = s.replace(/^@/, '');
  if (n.name.test(nurName) && !/^(https?|www\.)/i.test(nurName) && !/\.(com|de|net|org|am|me|at|ch|nl|be|eu|info|shop|bio)$/i.test(nurName)) return n.gesperrt.test(nurName) ? null : n.start + nurName;
  let url;
  let teile;
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    teile = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch { return null; }
  if (!n.hosts.test(url.hostname) || url.port || url.username || url.password || !teile.length) return null;
  const name = teile[0].replace(/^@/, '');
  if (n.gesperrt.test(name)) {
    const lang = netz === 'facebook' ? facebookLang(teile, url) : null;
    return lang && n.start + lang;
  }
  return n.name.test(name) ? n.start + name : null;
}

// Kurzer Name zum Anzeigen: „@meinhof“ bei Instagram, bei Facebook der Kurzname, sonst nur „Facebook“.
export function profilName(netz, url) {
  const rest = String(url).replace(/^https:\/\/www\.(facebook|instagram)\.com\//, '');
  if (netz === 'instagram') return `@${rest}`;
  return /^[a-z0-9.-]+$/i.test(rest) ? rest : 'Facebook';
}

// Zahlungsarten und Zeile mit Kontakt-Links, '' ohne Angaben.
export function kontaktHtml(h) {
  const links = [
    h?.telefon && `<a href="${esc(telHref(h.telefon))}" aria-label="Anrufen: ${esc(h.telefon)}"><span aria-hidden="true">📞</span> ${esc(h.telefon)}</a>`,
    h?.email && `<a href="mailto:${esc(h.email)}" aria-label="E-Mail an ${esc(h.email)}"><span aria-hidden="true">✉️</span> ${esc(h.email)}</a>`,
    h?.website && `<a href="${esc(h.website)}" target="_blank" rel="noopener" aria-label="Webseite ${esc(webName(h.website))}"><span aria-hidden="true">🌐</span> ${esc(webName(h.website))}</a>`,
    h?.facebook && `<a href="${esc(h.facebook)}" target="_blank" rel="noopener" aria-label="Facebook-Seite von ${esc(h.name || 'diesem Hof')}"><span aria-hidden="true">👍</span> Facebook</a>`,
    h?.instagram && `<a href="${esc(h.instagram)}" target="_blank" rel="noopener" aria-label="Instagram-Profil von ${esc(h.name || 'diesem Hof')}"><span aria-hidden="true">📸</span> Instagram</a>`,
  ].filter(Boolean);
  return zahlungHtml(h) + (links.length ? `<div class="hof-kontakt">${links.join('')}</div>` : '');
}
