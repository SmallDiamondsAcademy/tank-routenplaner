// „Weißt du, wann hier offen ist?“: Regeln für Öffnungszeiten, die Besucher melden. Gemeinsam für App und Server, ohne DOM.
// Gemeldet wird je Wochentag, nur was man sicher weiß: Zeitfenster, „zu“ oder gar nichts (unbekannt).
import { TAGE } from './oeffnung-core.js';

export const ZU = 'zu';
export const RUND = '00:00-24:00';
export const FENSTER_MAX = 2; // z. B. vormittags und nachmittags
export const HOF_ID = /^osm-(node|way|relation)-\d{1,15}$/;
const ZEIT = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;

// Nur Betriebe aus der Karte ohne eigene Zeiten. Wer sich selbst eingetragen hat, pflegt seine Zeiten selbst.
// Imkereien fragen wir nicht ab, das sind oft Privatleute; Märkte haben ihre eigene Karte.
export const zeitenMeldbar = (h) => HOF_ID.test(h?.id || '') && h.art !== 'imkerei' && h.art !== 'markt'
  && (!h.oeffnungszeiten || Boolean(h.zeitenBesucher));

// [['14:00','18:00'], ['09:00','12:00']] → "09:00-12:00,14:00-18:00"; leer → "zu"; unbrauchbar → null.
export function tagWert(fenster) {
  if (!Array.isArray(fenster) || fenster.length > FENSTER_MAX) return null;
  const teile = [];
  for (const f of fenster) {
    if (!Array.isArray(f) || f.length !== 2) return null;
    const von = String(f[0]);
    const bis = f[1] === '00:00' ? '24:00' : String(f[1]);
    if (!ZEIT.test(von) || !ZEIT.test(bis) || von >= bis) return null;
    teile.push([von, bis]);
  }
  teile.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (teile.some(([von], i) => i && von < teile[i - 1][1])) return null; // überschneiden sich
  return teile.map((t) => t.join('-')).join(',') || ZU;
}

// Prüft eine Meldung { Mo: [['09:00','18:00']], Su: [] } → { Mo: '09:00-18:00', Su: 'zu' } oder null.
// Mindestens ein Tag muss offen sein: Ob ein Betrieb ganz geschlossen hat, melden Besucher über den Karteneintrag.
export function meldungPruefen(tage) {
  if (!tage || typeof tage !== 'object' || Array.isArray(tage)) return null;
  const out = {};
  for (const [t, fenster] of Object.entries(tage)) {
    const wert = TAGE.includes(t) ? tagWert(fenster) : null;
    if (!wert) return null;
    out[t] = wert;
  }
  return Object.values(out).some((w) => w !== ZU) ? out : null;
}

// Zeilen des Formulars [{ tage: ['Mo'], von, bis }] → { tage } für den Server oder { fehler }.
export function meldungAus(zeilen, { rund = false, restZu = false } = {}) {
  if (rund) return { tage: Object.fromEntries(TAGE.map((t) => [t, [['00:00', '24:00']]])) };
  const tage = {};
  for (const z of zeilen) {
    if (!z.tage.length && !z.von && !z.bis) continue;
    if (!z.tage.length) return { fehler: 'Tippe an, an welchen Tagen das gilt.' };
    if (!z.von || !z.bis) return { fehler: 'Trag ein, von wann bis wann offen ist.' };
    if (!tagWert([[z.von, z.bis]])) return { fehler: 'Das Ende muss nach dem Anfang liegen.' };
    for (const t of z.tage) (tage[t] ||= []).push([z.von, z.bis]);
  }
  if (!Object.keys(tage).length) return { fehler: 'Trag zuerst ein, wann offen ist.' };
  if (Object.values(tage).some((f) => !tagWert(f))) return { fehler: `Für einen Tag passen die Zeiten nicht zusammen. Möglich sind ${FENSTER_MAX} Zeiten am Tag, die sich nicht überschneiden.` };
  if (restZu) for (const t of TAGE) tage[t] ||= [];
  return { tage };
}

// Bestätigte Tage { Mo: '09:00-18:00', Su: 'zu' } → { plan, fehlt } im OpenStreetMap-Format, oder null, wenn kein Tag offen ist.
// Geschlossene Tage stehen ausdrücklich dabei („Su off“), damit sie sich von unbekannten unterscheiden.
export function planAusTagen(tage) {
  if (!TAGE.some((t) => tage[t] && tage[t] !== ZU)) return null;
  if (TAGE.every((t) => tage[t] === RUND)) return { plan: '24/7', fehlt: [] };
  const regeln = [];
  for (let i = 0; i < 7;) {
    const wert = tage[TAGE[i]];
    let j = i;
    while (j < 6 && tage[TAGE[j + 1]] === wert) j++;
    if (wert) regeln.push(`${TAGE[i]}${j > i ? `${j > i + 1 ? '-' : ','}${TAGE[j]}` : ''} ${wert === ZU ? 'off' : wert}`);
    i = j + 1;
  }
  return { plan: regeln.join('; '), fehlt: TAGE.filter((t) => !tage[t]) };
}
