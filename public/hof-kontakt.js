// Kontakt eines Hofs: Telefon (antippen = anrufen), E-Mail (antippen = schreiben) und Webseite.
// Läuft im Browser und auf dem Server. Nur öffentliche Betriebsangaben (OpenStreetMap oder vom Hof selbst eingetragen).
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

// Zeile mit Kontakt-Links, '' ohne Angaben.
export function kontaktHtml(h) {
  const links = [
    h?.telefon && `<a href="${esc(telHref(h.telefon))}" aria-label="Anrufen: ${esc(h.telefon)}"><span aria-hidden="true">📞</span> ${esc(h.telefon)}</a>`,
    h?.email && `<a href="mailto:${esc(h.email)}" aria-label="E-Mail an ${esc(h.email)}"><span aria-hidden="true">✉️</span> ${esc(h.email)}</a>`,
    h?.website && `<a href="${esc(h.website)}" target="_blank" rel="noopener" aria-label="Webseite ${esc(webName(h.website))}"><span aria-hidden="true">🌐</span> ${esc(webName(h.website))}</a>`,
  ].filter(Boolean);
  return links.length ? `<div class="hof-kontakt">${links.join('')}</div>` : '';
}
