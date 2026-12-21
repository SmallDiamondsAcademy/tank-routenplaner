// Saison-Specials der Höfe: z. B. Weihnachtsgänse, Osterlamm, Spargel, Erdbeeren.
// Ein Hof trägt sie selbst ein (Titel, kurze Beschreibung, optional Preis, Zeitraum von–bis). Sie laufen von selbst ab.
// Gemeinsam für Server (Prüfung beim Speichern) und App (Anzeige), deshalb ohne DOM.

export const SPECIALS_MAX = 5;
export const TITEL_MAX = 60;
export const TEXT_MAX = 200;
export const EINHEIT_MAX = 20;
export const DAUER_MAX_TAGE = 120; // ein Special ist etwas Besonderes, kein Dauerangebot
export const VORLAUF_TAGE = 14; // so lange vor dem Start ist es schon als „ab …“ zu sehen (z. B. Gänse vorbestellen)

const LINK = /(https?:\/\/|www\.|\b[\w-]+\.(de|com|net|org|nl|eu|ru|xyz|top|info|biz)\b)/i;
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const TAG_MS = 86400000;

const zeile = (s, max) => String(s ?? '')
  .replace(/[\u0000-\u001f\u007f]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, max);

// Datum als „YYYY-MM-DD“ in deutscher Ortszeit (Höfe und Nutzer sind hier, Server läuft in UTC).
export function heute(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(now);
}

const tage = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / TAG_MS);
const gueltig = (d) => DATUM.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));

function preisZahl(p) {
  if (p === null || p === undefined || p === '') return null;
  const n = typeof p === 'number' ? p : Number(String(p).replace(/€/g, '').trim().replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

// Prüft die Specials aus dem Formular. Liefert { specials } oder { error }.
// Abgelaufene fallen beim Speichern still weg, damit ein alter Eintrag nie am Speichern hindert.
export function pruefeSpecials(liste, now = new Date()) {
  if (liste == null) return { specials: [] };
  if (!Array.isArray(liste)) return { error: 'Die Specials kamen in einem unbekannten Format an.' };
  const h = heute(now);
  const out = [];
  for (const [i, roh] of liste.entries()) {
    const nr = `Special ${i + 1}`;
    const titel = zeile(roh?.titel, TITEL_MAX);
    const text = zeile(roh?.text, TEXT_MAX);
    const einheit = zeile(roh?.einheit, EINHEIT_MAX);
    const von = zeile(roh?.von, 10);
    const bis = zeile(roh?.bis, 10);
    if (!titel && !text && !von && !bis) continue; // leere Zeile
    if (titel.length < 3) return { error: `${nr}: Bitte gib einen Titel an, z. B. „Weihnachtsgänse“.` };
    if (!gueltig(von) || !gueltig(bis)) return { error: `${nr}: Bitte gib an, von wann bis wann es das gibt.` };
    if (bis < von) return { error: `${nr}: Das Ende liegt vor dem Anfang.` };
    if (tage(von, bis) > DAUER_MAX_TAGE) return { error: `${nr}: Ein Special läuft höchstens ${DAUER_MAX_TAGE} Tage. Für Dauerangebote ist die Preisliste da.` };
    if (bis < h) continue; // schon vorbei
    if (tage(h, von) > 365) return { error: `${nr}: Bitte höchstens ein Jahr im Voraus eintragen.` };
    for (const t of [titel, text, einheit]) {
      if (LINK.test(t)) return { error: `${nr}: Links bitte nur ins Feld „Webseite“.` };
    }
    const preis = preisZahl(roh?.preis);
    if (Number.isNaN(preis) || (preis != null && (preis < 0 || preis > 10000))) return { error: `${nr}: Der Preis sieht nicht richtig aus (z. B. 14,90).` };
    out.push({
      id: typeof roh?.id === 'string' && /^[0-9a-z]{4,12}$/.test(roh.id) ? roh.id : Math.random().toString(36).slice(2, 10),
      titel, text, preis: preis == null ? null : Math.round(preis * 100) / 100, einheit: preis == null ? '' : einheit, von, bis,
    });
  }
  if (out.length > SPECIALS_MAX) return { error: `Höchstens ${SPECIALS_MAX} Specials gleichzeitig, damit sie etwas Besonderes bleiben.` };
  return { specials: out.sort((a, b) => a.von.localeCompare(b.von)) };
}

// Specials, die Nutzer gerade sehen: laufende und bald beginnende (bis VORLAUF_TAGE vorher), laufende zuerst.
// Jedes bekommt `laeuft` (true/false) dazu.
export function aktuelleSpecials(h, now = new Date()) {
  const liste = h?.specials;
  if (!Array.isArray(liste) || !liste.length) return [];
  const d = heute(now);
  return liste
    .filter((s) => s && gueltig(s.von) && gueltig(s.bis) && s.bis >= d && tage(d, s.von) <= VORLAUF_TAGE)
    .map((s) => ({ ...s, laeuft: s.von <= d }))
    .sort((a, b) => Number(b.laeuft) - Number(a.laeuft) || a.bis.localeCompare(b.bis));
}

// Nur die öffentlichen Felder und nur, was nicht abgelaufen ist (für den Index).
export function nichtAbgelaufen(liste, now = new Date()) {
  const d = heute(now);
  return (Array.isArray(liste) ? liste : []).filter((s) => s?.bis >= d);
}

const kurz = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;

// „bis 24.12.“, „ab 20.12.“ oder „nur heute“.
export function zeitraumText(s, now = new Date()) {
  const d = heute(now);
  if (s.von > d) return `ab ${kurz(s.von)}${s.bis !== s.von ? ` bis ${kurz(s.bis)}` : ''}`;
  if (s.bis === d) return 'nur noch heute';
  return `bis ${kurz(s.bis)}`;
}

export function preisText(s) {
  if (typeof s.preis !== 'number') return '';
  const p = s.preis.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  return s.einheit ? `${p} / ${s.einheit}` : p;
}

// Eine Zeile für Listen und Ansagen: „Weihnachtsgänse · 14,90 € / kg · bis 24.12.“
export function specialZeile(s, now = new Date()) {
  return [s.titel, preisText(s), zeitraumText(s, now)].filter(Boolean).join(' · ');
}
