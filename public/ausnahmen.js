// Abweichungen von den normalen Öffnungszeiten: Betriebsferien, Winterpause, einzelne geschlossene Tage oder andere Zeiten
// (z. B. Silvester 9–12 Uhr). Der Erzeuger trägt sie mit Zeitraum ein; sie gehen dem Wochenplan vor und verschwinden
// nach dem letzten Tag von selbst. Gemeinsam für Server (Prüfung) und App (Anzeige, Planung), deshalb ohne DOM.
import { pruefeTexte } from './wortfilter.js';
import { heute } from './hof-specials.js';
import { TAGE, wocheAus, statusText } from './oeffnung-core.js';

export const AUSNAHMEN_MAX = 12;
export const GRUND_MAX = 40;
export const VORLAUF_TAGE = 30; // so lange vorher steht es schon bei den Öffnungszeiten
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const UHR = /^([01]\d|2[0-3]):[0-5]\d$/;
const TAG_MS = 86400000;

const gueltig = (d) => DATUM.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const tage = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / TAG_MS);
const zeile = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const minuten = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

/**
 * Prüft die Liste aus dem Formular: [{ grund, von, bis, offen, ab, zu }] → { ausnahmen } oder { error }.
 * Gespeichert wird { von, bis, grund } für „geschlossen“, dazu `zeiten: ["09:00","12:00"]` bei anderen Zeiten.
 * Vergangene fallen beim Speichern still weg.
 */
export function pruefeAusnahmen(liste, now = new Date()) {
  if (liste == null) return { ausnahmen: [] };
  if (!Array.isArray(liste)) return { error: 'Die Betriebsferien kamen in einem unbekannten Format an.' };
  const h = heute(now);
  const out = [];
  for (const [i, roh] of liste.entries()) {
    const nr = `Betriebsferien und Sonderzeiten, Eintrag ${i + 1}`;
    const grund = zeile(roh?.grund, GRUND_MAX);
    const von = zeile(roh?.von, 10);
    const bis = zeile(roh?.bis, 10) || von;
    if (!von && !bis && !grund) continue;
    if (!gueltig(von) || !gueltig(bis)) return { error: `${nr}: Bitte gib den ersten und den letzten Tag an.` };
    if (bis < von) return { error: `${nr}: Der letzte Tag liegt vor dem ersten.` };
    if (bis < h) continue;
    if (tage(von, bis) > 366) return { error: `${nr}: Bitte höchstens ein Jahr am Stück eintragen.` };
    if (tage(h, von) > 548) return { error: `${nr}: Bitte höchstens anderthalb Jahre im Voraus eintragen.` };
    const textFehler = pruefeTexte([grund]);
    if (textFehler) return { error: `${nr}: ${textFehler}` };
    const z = roh?.zeiten;
    if (z == null) { out.push({ von, bis, grund }); continue; }
    const [ab, zu] = Array.isArray(z) && z.length === 2 ? z.map((x) => zeile(x, 5)) : [];
    if (!UHR.test(ab || '') || !UHR.test(zu || '')) return { error: `${nr}: Bitte gib an, von wann bis wann dann offen ist.` };
    if (zu !== '00:00' && zu <= ab) return { error: `${nr}: Das Ende der Öffnungszeit liegt vor dem Anfang.` };
    out.push({ von, bis, grund, zeiten: [ab, zu] });
  }
  if (out.length > AUSNAHMEN_MAX) return { error: `Höchstens ${AUSNAHMEN_MAX} Betriebsferien und Sonderzeiten gleichzeitig.` };
  return { ausnahmen: out.sort((a, b) => a.von.localeCompare(b.von) || a.bis.localeCompare(b.bis)) };
}

const alleVon = (h) => (Array.isArray(h?.ausnahmen) ? h.ausnahmen : []);
/** Alles, was noch nicht vorbei ist. */
export const nichtVorbei = (liste, now = new Date()) => (Array.isArray(liste) ? liste.filter((a) => a && gueltig(a.von) && gueltig(a.bis) && a.bis >= heute(now)) : []);

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Welche Abweichung gilt an dem Tag? Bei Überschneidung die kürzere („Silvester 9–12 Uhr“ in der Winterpause). */
export function ausnahmeAm(h, tag = new Date()) {
  const liste = alleVon(h);
  if (!liste.length) return null;
  const d = ymd(tag);
  return liste.filter((a) => a.von <= d && a.bis >= d).sort((a, b) => tage(a.von, a.bis) - tage(b.von, b.bis))[0] || null;
}

/** Zeitfenster einer Abweichung in Minuten: [] = geschlossen. */
export const ausnahmeFenster = (a) => (a.zeiten ? [[minuten(a.zeiten[0]), minuten(a.zeiten[1]) || 1440]] : []);

// ---------- Anzeige ----------

const kurz = (d) => `${d.slice(8)}.${d.slice(5, 7)}.`;
const zeitraum = (a) => (a.von === a.bis ? kurz(a.von) : `${kurz(a.von)}–${kurz(a.bis)}`);

/** „Betriebsferien 24.12.–06.01. geschlossen“, „Silvester 31.12. nur 09:00–12:00“ */
export function ausnahmeZeile(a) {
  const was = a.zeiten ? `${a.zeiten[0]}–${a.zeiten[1] === '00:00' ? '24:00' : a.zeiten[1]} Uhr geöffnet` : 'geschlossen';
  return `${a.grund ? `${a.grund} ` : ''}${zeitraum(a)} ${was}`;
}

/** Laufende und bald beginnende Abweichungen als Text, '' ohne. */
export function ausnahmenText(h, now = new Date(), vorlauf = VORLAUF_TAGE) {
  const d = heute(now);
  return nichtVorbei(alleVon(h), now).filter((a) => tage(d, a.von) <= vorlauf).map(ausnahmeZeile).join(' · ');
}

const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const uhr = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/**
 * Wie statusText, aber mit Betriebsferien: „Betriebsferien bis 06.01. · öffnet Do 07.01. 09:00 Uhr“.
 * `plan` = Wochenplan oder '' (nur Freitext bekannt): Dann sagt die App nur etwas, solange eine Abweichung gilt.
 * Der Text kann den Grund des Hofs enthalten: beim Einsetzen in HTML maskieren.
 */
export function statusMitAusnahmen(plan, ausnahmen, now = new Date()) {
  const liste = nichtVorbei(ausnahmen, now);
  if (!liste.length) return plan ? statusText(plan, now) : '';
  const h = { ausnahmen: liste };
  const w = plan ? wocheAus(plan) : null;
  const jetztGilt = ausnahmeAm(h, now);
  if (!w && !jetztGilt) return '';
  // Fenster eines Tages als echte Zeitpunkte; null = für diesen Tag weiß die App nichts.
  const fenster = (tag) => {
    const um = (min) => new Date(tag.getFullYear(), tag.getMonth(), tag.getDate(), 0, min);
    const a = ausnahmeAm(h, tag);
    if (a) return ausnahmeFenster(a).map(([x, y]) => [um(x), um(y)]);
    if (!w) return null;
    if (w.rund) return [[um(0), um(1440)]];
    return w.woche[TAGE[(tag.getDay() + 6) % 7]].map(([x, y]) => [um(minuten(x)), um(minuten(y) + (minuten(y) <= minuten(x) ? 1440 : 0))]).sort((p, q) => p[0] - q[0]);
  };
  let ende = null;
  let naechste = null;
  suche: for (let i = -1; i <= 740; i++) {
    const f = fenster(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
    if (!f) { if (i > 0) break; continue; }
    for (const [von, bis] of f) {
      if (ende) {
        if (von > ende) break suche;
        if (bis > ende) ende = bis;
        if (ende - now > TAG_MS) break suche;
      } else if (von <= now && bis > now) ende = bis;
      else if (von > now) { naechste = von; break suche; }
    }
    if (ende && i > 0) { const m = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i + 1); if (ende < m) break; }
  }
  if (ende) return ende - now > TAG_MS ? 'Jetzt offen · rund um die Uhr' : `Jetzt offen · bis ${uhr(ende)} Uhr`;
  const grund = jetztGilt?.grund;
  const warum = jetztGilt && !jetztGilt.zeiten
    ? (jetztGilt.von === jetztGilt.bis ? `Heute geschlossen${grund ? ` (${grund})` : ''}` : `${grund || 'Geschlossen'} bis ${kurz(jetztGilt.bis)}`)
    : 'Geschlossen';
  if (!naechste) return warum;
  const abstand = Math.round((new Date(naechste).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / TAG_MS);
  const wann = abstand === 0 ? 'heute' : abstand === 1 ? 'morgen' : `${WOCHENTAG[naechste.getDay()]}${abstand > 6 ? ` ${kurz(ymd(naechste))}` : ''}`;
  return `${warum} · öffnet ${wann} ${uhr(naechste)} Uhr`;
}
