// Wie man beim Erzeuger bezahlen kann. Höfe kreuzen es selbst an; bei Karteneinträgen kommt es aus den „payment:…“-Angaben
// von OpenStreetMap. Steht nichts da, sagt die App auch nichts. Läuft im Browser und auf dem Server.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const ZAHLUNG_HINWEIS_MAX = 80;
export const ZAHLARTEN = [
  { id: 'bar', icon: '💶', name: 'Bargeld' },
  { id: 'girocard', icon: '💳', name: 'Girocard (EC-Karte)', kurz: 'Girocard' },
  { id: 'kreditkarte', icon: '💳', name: 'Kreditkarte' },
  { id: 'handy', icon: '📱', name: 'Handy (Apple Pay, Google Pay)', kurz: 'Handy' },
  { id: 'paypal', icon: '📱', name: 'PayPal' },
  { id: 'wero', icon: '📱', name: 'Wero' },
  { id: 'rechnung', icon: '🧾', name: 'Rechnung oder Überweisung', kurz: 'Rechnung' },
];
const NAMEN = { ...Object.fromEntries(ZAHLARTEN.map((z) => [z.id, z.kurz || z.name])), karte: 'Karte' };
const REIHENFOLGE = ['bar', 'karte', ...ZAHLARTEN.map((z) => z.id).filter((id) => id !== 'bar')];
const KARTEN = ['karte', 'girocard', 'kreditkarte'];

/** Aus dem Formular: nur bekannte Kennungen, jede einmal, in fester Reihenfolge. */
export const zahlartenAus = (liste) => (Array.isArray(liste) ? ZAHLARTEN.map((z) => z.id).filter((id) => liste.includes(id)) : []);

// ---------- OpenStreetMap ----------
const OSM = {
  bar: ['cash', 'coins', 'notes'],
  girocard: ['girocard', 'debit_cards', 'maestro', 'v_pay'],
  kreditkarte: ['credit_cards', 'visa', 'mastercard', 'american_express'],
  handy: ['apple_pay', 'google_pay'],
  paypal: ['paypal'],
  wero: ['wero'],
  karte: ['cards', 'contactless'],
};
export const ZAHLUNG_FELDER = Object.values(OSM).flat().map((k) => `payment:${k}`);

/**
 * → { arten: [Kennungen], ohne: ['bar' | 'karte'], hinweis } oder null, wenn nichts eingetragen ist.
 * `ohne` = geht dort ausdrücklich nicht.
 */
export function zahlungAusOsm(t = {}) {
  const wert = (k) => String(t[`payment:${k}`] || '').trim().toLowerCase();
  const ja = (k) => Boolean(wert(k)) && wert(k) !== 'no';
  const nein = (k) => wert(k) === 'no';
  let arten = REIHENFOLGE.filter((id) => OSM[id]?.some(ja));
  if (arten.some((id) => id === 'girocard' || id === 'kreditkarte')) arten = arten.filter((id) => id !== 'karte');
  const ohne = [];
  if (!arten.includes('bar') && (nein('cash') || (nein('coins') && nein('notes')))) ohne.push('bar');
  if (!arten.some((id) => KARTEN.includes(id) || id === 'handy') && (nein('cards') || (nein('credit_cards') && (nein('debit_cards') || nein('girocard'))))) ohne.push('karte');
  if (!arten.length && !ohne.length) return null;
  const hinweis = ja('coins') && nein('notes') ? 'nur Münzen' : ja('notes') && nein('coins') ? 'nur Scheine' : '';
  return { arten, ohne, hinweis };
}

/** Vom Hof selbst angekreuzt: Die Liste ist vollständig, was fehlt, geht nicht. */
export function zahlungVomHof(d) {
  const arten = zahlartenAus(d?.zahlung);
  const hinweis = d?.zahlungHinweis || '';
  if (!arten.length) return hinweis ? { arten, ohne: [], hinweis } : null;
  const ohne = [];
  if (!arten.includes('bar')) ohne.push('bar');
  if (!arten.some((id) => KARTEN.includes(id) || id === 'handy')) ohne.push('karte');
  return { arten, ohne, hinweis };
}

// ---------- Anzeige ----------

/** Nur Bargeld, keine Karte: Das will man vor dem Losfahren wissen. */
export const nurBar = (h) => Boolean(h?.zahlung) && h.zahlung.arten.length === 1 && h.zahlung.arten[0] === 'bar' && h.zahlung.ohne.includes('karte');

/** „Nur Bargeld“, „Bargeld, Girocard · Karte ab 10 €“, „Kreditkarte, kein Bargeld“ oder ''. */
export function zahlungText(h) {
  const z = h?.zahlung;
  if (!z) return '';
  const namen = z.arten.map((id) => NAMEN[id]).filter(Boolean).join(', ');
  const ohne = [z.ohne.includes('bar') && 'kein Bargeld', z.ohne.includes('karte') && !(z.arten.includes('bar') && z.arten.length > 1) && 'keine Kartenzahlung'].filter(Boolean);
  const text = nurBar(h) ? 'Nur Bargeld, keine Kartenzahlung' : [namen, ...ohne].filter(Boolean).join(', ');
  const satz = text && text[0].toUpperCase() + text.slice(1);
  return [satz, z.hinweis].filter(Boolean).join(' · ');
}

/** Zeile für Karten, Listen und die Live-Fahrt, '' ohne Angaben. */
export function zahlungHtml(h) {
  const t = zahlungText(h);
  return t ? `<p class="meta hof-zahlung"><span aria-hidden="true">${nurBar(h) ? '💶' : '💳'}</span> Bezahlen: ${esc(t)}</p>` : '';
}
