// Hoffeste und Veranstaltungen der Höfe: Hoffest, Tag des offenen Hofs, Kartoffelfest, Adventsmarkt auf dem Hof …
// Ein Hof trägt sie selbst ein (gratis): Titel, Datum (bis 3 Tage lang), Uhrzeit als kurzer Text, Beschreibung.
// Bei freigeschalteten Höfen gelten sie sofort, wie die Saison-Specials. Vorbei = fällt von selbst weg.
// Gemeinsam für Server (Prüfung beim Speichern) und App (Anzeige), deshalb ohne DOM.
import { heute } from './hof-specials.js';

export const FESTE_MAX = 4;
export const FEST_TITEL_MAX = 60;
export const FEST_TEXT_MAX = 200;
export const FEST_ZEIT_MAX = 30;
export const FEST_DAUER_MAX_TAGE = 3; // ein Fest, kein Dauerangebot
export const FEST_VORLAUF_TAGE = 45; // so lange vorher sehen Nutzer es schon an ihrer Route und in Genussrouten

const LINK = /(https?:\/\/|www\.|\b[\w-]+\.(de|com|net|org|nl|eu|ru|xyz|top|info|biz)\b)/i;
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const TAG_MS = 86400000;
const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const WOCHENTAG_LANG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

const zeile = (s, max) => String(s ?? '')
  .replace(/[\u0000-\u001f\u007f]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, max);

const tage = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / TAG_MS);
const gueltig = (d) => DATUM.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));
export const plusTage = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * TAG_MS).toISOString().slice(0, 10);
const wochentag = (d) => new Date(`${d}T12:00:00Z`).getUTCDay();

// Prüft die Feste aus dem Formular. Liefert { feste } oder { error }. Vorbei = fällt still weg.
export function pruefeFeste(liste, now = new Date()) {
  if (liste == null) return { feste: [] };
  if (!Array.isArray(liste)) return { error: 'Die Termine kamen in einem unbekannten Format an.' };
  const h = heute(now);
  const out = [];
  for (const [i, roh] of liste.entries()) {
    const nr = `Termin ${i + 1}`;
    const titel = zeile(roh?.titel, FEST_TITEL_MAX);
    const text = zeile(roh?.text, FEST_TEXT_MAX);
    const zeit = zeile(roh?.zeit, FEST_ZEIT_MAX);
    const datum = zeile(roh?.datum, 10);
    let bis = zeile(roh?.bis, 10);
    if (!titel && !text && !datum && !zeit) continue; // leere Zeile
    if (titel.length < 3) return { error: `${nr}: Bitte gib einen Titel an, z. B. „Hoffest“.` };
    if (!gueltig(datum)) return { error: `${nr}: Bitte gib das Datum an.` };
    if (!bis) bis = datum;
    if (!gueltig(bis)) return { error: `${nr}: Das Ende sieht nicht wie ein Datum aus.` };
    if (bis < datum) return { error: `${nr}: Das Ende liegt vor dem Anfang.` };
    if (tage(datum, bis) + 1 > FEST_DAUER_MAX_TAGE) return { error: `${nr}: Ein Fest dauert höchstens ${FEST_DAUER_MAX_TAGE} Tage.` };
    if (bis < h) continue; // schon vorbei
    if (tage(h, datum) > 365) return { error: `${nr}: Bitte höchstens ein Jahr im Voraus eintragen.` };
    for (const t of [titel, text, zeit]) {
      if (LINK.test(t)) return { error: `${nr}: Links bitte nur ins Feld „Webseite“.` };
    }
    out.push({
      id: typeof roh?.id === 'string' && /^[0-9a-z]{4,12}$/.test(roh.id) ? roh.id : Math.random().toString(36).slice(2, 10),
      titel, text, zeit, datum, bis,
    });
  }
  if (out.length > FESTE_MAX) return { error: `Höchstens ${FESTE_MAX} Termine gleichzeitig.` };
  return { feste: out.sort((a, b) => a.datum.localeCompare(b.datum)) };
}

// Nur, was noch nicht vorbei ist (für den öffentlichen Index).
export function festeNichtVorbei(liste, now = new Date()) {
  const d = heute(now);
  return (Array.isArray(liste) ? liste : []).filter((f) => f?.bis >= d);
}

// Feste, die Nutzer jetzt sehen: laufende und bald kommende (bis `tage` vorher), das nächste zuerst.
// Jedes bekommt `laeuft` dazu.
export function kommendeFeste(h, now = new Date(), { tage: vorlauf = FEST_VORLAUF_TAGE } = {}) {
  const liste = h?.feste;
  if (!Array.isArray(liste) || !liste.length) return [];
  const d = heute(now);
  return liste
    .filter((f) => f && gueltig(f.datum) && gueltig(f.bis) && f.bis >= d && tage(d, f.datum) <= vorlauf)
    .map((f) => ({ ...f, laeuft: f.datum <= d }))
    .sort((a, b) => a.datum.localeCompare(b.datum));
}

// Findet das Fest an einem bestimmten Tag statt?
export const festAm = (f, datum) => f.datum <= datum && f.bis >= datum;

// Feste eines Hofs an einem der Tage (z. B. Samstag und Sonntag des Ausflugs).
export function festeAnTagen(h, tageListe) {
  return (Array.isArray(h?.feste) ? h.feste : []).filter((f) => tageListe.some((t) => festAm(f, t)));
}

const kurz = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;

// „heute“, „morgen“, „am Samstag“ (bis 6 Tage), sonst „am Sa 12.07.“; mehrtägig „Sa 12.07. bis So 13.07.“
export function wannText(f, now = new Date()) {
  const d = heute(now);
  if (f.datum <= d && f.bis >= d) return f.bis === d ? 'heute' : `heute bis ${WOCHENTAG[wochentag(f.bis)]} ${kurz(f.bis)}`;
  const n = tage(d, f.datum);
  const start = n === 1 ? 'morgen' : n <= 6 ? `am ${WOCHENTAG_LANG[wochentag(f.datum)]}` : `am ${WOCHENTAG[wochentag(f.datum)]} ${kurz(f.datum)}`;
  return f.bis !== f.datum ? `${start} bis ${WOCHENTAG[wochentag(f.bis)]} ${kurz(f.bis)}` : start;
}

// Eine Zeile für Listen: „Hoffest · am Samstag · 11–17 Uhr“
export function festZeile(f, now = new Date()) {
  return [f.titel, wannText(f, now), f.zeit].filter(Boolean).join(' · ');
}

// Höfe der Liste mit einem Fest in den nächsten `tage` Tagen, das nächste Fest zuerst. Jeder Eintrag: { hof, fest }.
export function hoefeMitFesten(hoefe, { max = 3, now = new Date(), tage: vorlauf = FEST_VORLAUF_TAGE } = {}) {
  return (hoefe || [])
    .map((hof) => ({ hof, fest: kommendeFeste(hof, now, { tage: vorlauf })[0] }))
    .filter((x) => x.fest)
    .sort((a, b) => a.fest.datum.localeCompare(b.fest.datum) || (a.hof.detourKm ?? a.hof.entfernungKm ?? 0) - (b.hof.detourKm ?? b.hof.entfernungKm ?? 0))
    .slice(0, max);
}
