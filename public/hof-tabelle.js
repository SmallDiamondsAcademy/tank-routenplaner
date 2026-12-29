// Produkt-Tabelle für Hofläden: Vorlage zum Herunterladen (CSV, öffnet sich in Excel, Numbers, LibreOffice),
// ausfüllen, wieder hochladen. Wird im Browser (Lesen der Datei) und auf dem Server (Prüfen) gleich genutzt.
import { PRODUKTE } from './hof-produkte.js';
import { LINK } from './wortfilter.js';

export const MAX_ZEILEN = 80;
export const SPALTEN = ['Produkt', 'Kategorie', 'Preis in Euro', 'Einheit', 'Hinweis'];
const BY_LABEL = new Map(PRODUKTE.flatMap((p) => [[p.id, p.id], [p.label.toLowerCase(), p.id], [p.label.split(/[ ,]/)[0].toLowerCase(), p.id]]));

// So schreiben es Erzeuger auch. „Saft & Wein“ hieß die Kategorie früher, alte Tabellen sollen weiter passen.
for (const s of ['saft & wein', 'getränke', 'wein', 'bier', 'likör', 'spirituosen', 'schnaps']) BY_LABEL.set(s, 'getraenke');

for (const s of ['holz', 'brennholz', 'feuerholz', 'ofenholz', 'scheitholz']) BY_LABEL.set(s, 'kaminholz');

export const kategorieId = (text) => BY_LABEL.get(String(text ?? '').trim().toLowerCase()) || '';

const zelle = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// "2,50 €", "2.50", "1.234,5" → Zahl; leer → null; Unsinn → NaN.
export function preisAus(text) {
  let s = String(text ?? '').replace(/€|eur(o)?/gi, '').replace(/\s/g, '');
  if (!s) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');
  s = s.replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  return Number(s);
}

// Liest CSV (Trennzeichen ; , oder Tab, Anführungszeichen wie Excel). Liefert ein Array von Zeilen (Arrays von Zellen).
export function leseCsv(text) {
  const t = String(text ?? '').replace(/^\uFEFF/, '');
  const erste = t.split(/\r?\n/, 1)[0] || '';
  const trenner = [';', '\t', ','].sort((a, b) => erste.split(b).length - erste.split(a).length)[0];
  const zeilen = [];
  let zeile = [];
  let feld = '';
  let inQuote = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inQuote) {
      if (c === '"' && t[i + 1] === '"') { feld += '"'; i++; } else if (c === '"') inQuote = false; else feld += c;
    } else if (c === '"' && feld === '') inQuote = true;
    else if (c === trenner) { zeile.push(feld); feld = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      zeile.push(feld); zeilen.push(zeile); zeile = []; feld = '';
    } else feld += c;
  }
  if (feld !== '' || zeile.length) { zeile.push(feld); zeilen.push(zeile); }
  return zeilen.filter((z) => z.some((f) => f.trim() !== ''));
}

// Aus den CSV-Zeilen die Produkte machen. Die Kopfzeile wird an „Produkt“ erkannt und übersprungen.
// Liefert { sortiment, fehler: [Text je falscher Zeile] }.
export function sortimentAusCsv(text) {
  const zeilen = leseCsv(text);
  if (zeilen.length && /produkt/i.test(zeilen[0][0] || '')) zeilen.shift();
  const roh = zeilen.map(([produkt, kategorie, preis, einheit, hinweis]) => ({ produkt, kategorie, preis, einheit, hinweis }));
  return pruefeSortiment(roh, { zeileVersatz: 2 });
}

// Prüft Zeilen (aus der Tabelle oder vom Server empfangen). Leere Zeilen fallen weg.
export function pruefeSortiment(roh, { zeileVersatz = 1 } = {}) {
  const sortiment = [];
  const fehler = [];
  if (!Array.isArray(roh)) return { sortiment, fehler };
  roh.forEach((r, i) => {
    const produkt = zelle(r?.produkt, 60);
    if (!produkt) return;
    const nr = i + zeileVersatz;
    const preis = typeof r.preis === 'number' ? r.preis : preisAus(r?.preis);
    if (Number.isNaN(preis) || (preis !== null && (preis < 0 || preis > 9999))) {
      fehler.push(`Zeile ${nr} (${produkt}): Preis „${zelle(r.preis, 20)}“ ist keine Zahl. Beispiel: 2,50`);
      return;
    }
    const einheit = zelle(r?.einheit, 20);
    const hinweis = zelle(r?.hinweis, 80);
    if (LINK.test(produkt) || LINK.test(hinweis)) {
      fehler.push(`Zeile ${nr} (${produkt}): Bitte keine Links in der Tabelle.`);
      return;
    }
    sortiment.push({ produkt, kategorie: kategorieId(r?.kategorie), preis: preis === null ? null : Math.round(preis * 100) / 100, einheit, hinweis });
  });
  if (sortiment.length > MAX_ZEILEN) fehler.push(`Höchstens ${MAX_ZEILEN} Produkte. Die übrigen ${sortiment.length - MAX_ZEILEN} wurden weggelassen.`);
  return { sortiment: sortiment.slice(0, MAX_ZEILEN), fehler };
}

const csvFeld = (s) => {
  const t = String(s ?? '');
  return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const preisText = (p) => (p === null || p === undefined ? '' : p.toFixed(2).replace('.', ','));

// Vorlage (oder das aktuelle Sortiment) als CSV mit Semikolon und BOM, damit Excel Umlaute richtig zeigt.
export function vorlageCsv(sortiment = null) {
  const beispiele = [
    { produkt: 'Eier Freiland, 10 Stück', kategorie: 'eier', preis: 3.9, einheit: '10 Stück', hinweis: 'täglich frisch' },
    { produkt: 'Kartoffeln festkochend', kategorie: 'kartoffeln', preis: 4.5, einheit: '5 kg', hinweis: '' },
    { produkt: 'Erdbeeren', kategorie: 'obst', preis: 5, einheit: '500 g', hinweis: 'nur Mai bis Juli' },
    { produkt: 'Hofkäse mittelalt', kategorie: 'kaese', preis: 2.4, einheit: '100 g', hinweis: '' },
  ];
  const zeilen = (sortiment?.length ? sortiment : beispiele).map((r) => [
    r.produkt, PRODUKTE.find((p) => p.id === r.kategorie)?.label || '', preisText(r.preis), r.einheit, r.hinweis,
  ]);
  return `\uFEFF${[SPALTEN, ...zeilen].map((z) => z.map(csvFeld).join(';')).join('\r\n')}\r\n`;
}

export const KATEGORIE_HILFE = PRODUKTE.map((p) => p.label).join(', ');
