// Sicherung: Alle Daten, die die App auf diesem Gerät speichert (localStorage, Schlüssel „tankplaner-…“),
// als Datei oder Text mitnehmen und auf einem anderen oder neu eingerichteten Gerät wieder einspielen.
// Kein Konto und kein Server: die Datei bleibt beim Nutzer.

import { STRECKEN_KEY, fuehreZusammen } from './strecken-core.js';

export const PREFIX = 'tankplaner-';
export const FORMAT = 1;
export const APP = 'tankplaner';
export const ZULETZT_KEY = 'tankplaner-sicherung-am';
// Betreiber-Schlüssel: nur auf ausdrücklichen Wunsch mitsichern.
export const ADMIN_KEY = 'tankplaner-admin-key';
// Persönliche Schlüssel, vor denen die Oberfläche warnt (Datei nicht weitergeben).
export const GEHEIM = { 'tankplaner-hof-schluessel': 'Bearbeitungslink deines Erzeuger-Eintrags', [ADMIN_KEY]: 'Betreiber-Schlüssel' };
const KEY_OK = /^tankplaner-[a-z0-9-]{1,40}$/;
const MAX_WERT = 300_000; // Zeichen pro Eintrag
const MAX_GESAMT = 1_000_000;
const LOG_KEY = 'tankplaner-tankvorgaenge';
const LISTEN = new Set(['tankplaner-einkaufsliste', 'tankplaner-hofliste']);

export function erlaubterKey(key) {
  return typeof key === 'string' && KEY_OK.test(key) && key !== ZULETZT_KEY;
}

function alleKeys(storage) {
  const keys = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k != null) keys.push(k);
  }
  return keys.filter(erlaubterKey).sort();
}

/** Welche persönlichen Schlüssel liegen auf dem Gerät? (für Hinweise in der Oberfläche) */
export function geheimeKeys(storage = globalThis.localStorage) {
  return alleKeys(storage).filter((k) => GEHEIM[k]);
}

/** Baut die Sicherung als Objekt. Der Betreiber-Schlüssel kommt nur mit `mitAdmin` hinein. */
export function erstelleSicherung(storage = globalThis.localStorage, { mitAdmin = false, version = null, jetzt = new Date() } = {}) {
  const daten = {};
  for (const k of alleKeys(storage)) {
    if (k === ADMIN_KEY && !mitAdmin) continue;
    const v = storage.getItem(k);
    if (typeof v === 'string') daten[k] = v;
  }
  return { app: APP, format: FORMAT, erstellt: jetzt.toISOString(), version, daten };
}

export function dateiName(jetzt = new Date()) {
  const d = jetzt.toISOString().slice(0, 10);
  return `tankplaner-sicherung-${d}.json`;
}

/** Text-Code zum Kopieren: dieselben Daten, kompakt als Base64 (UTF-8-sicher). */
export function zuCode(sicherung) {
  const bytes = new TextEncoder().encode(JSON.stringify(sicherung));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `TANKPLANER1:${btoa(bin)}`;
}

/** Liest Datei-Inhalt oder Text-Code. Liefert { sicherung } oder { fehler }. */
export function lies(text) {
  let s = String(text ?? '').trim();
  if (!s) return { fehler: 'Die Sicherung ist leer.' };
  try {
    const m = /^TANKPLANER1:([A-Za-z0-9+/=\s]+)$/.exec(s);
    if (m) {
      const bin = atob(m[1].replace(/\s+/g, ''));
      s = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    }
    return pruefe(JSON.parse(s));
  } catch {
    return { fehler: 'Das ist keine Goldroute-Sicherung (Datei oder Code beschädigt?).' };
  }
}

export function pruefe(obj) {
  if (!obj || typeof obj !== 'object' || obj.app !== APP || !obj.daten || typeof obj.daten !== 'object') {
    return { fehler: 'Das ist keine Goldroute-Sicherung.' };
  }
  if (!Number.isInteger(obj.format) || obj.format > FORMAT) {
    return { fehler: 'Diese Sicherung stammt aus einer neueren App-Version. Bitte erst die App aktualisieren.' };
  }
  const daten = {};
  let gesamt = 0;
  for (const [k, v] of Object.entries(obj.daten)) {
    if (!erlaubterKey(k) || typeof v !== 'string' || v.length > MAX_WERT) continue;
    gesamt += v.length;
    if (gesamt > MAX_GESAMT) return { fehler: 'Die Sicherung ist zu groß.' };
    daten[k] = v;
  }
  if (!Object.keys(daten).length) return { fehler: 'In dieser Sicherung sind keine Daten.' };
  return { sicherung: { ...obj, daten } };
}

const jsonArr = (s) => { try { const a = JSON.parse(s ?? '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };

/**
 * Spielt eine Sicherung ein. Was schon auf dem Gerät ist, geht nicht verloren:
 * Tankvorgänge, Strecken und Merklisten werden zusammengeführt, alles andere übernimmt den Stand aus der Sicherung.
 * Daten, die nicht in der Sicherung stehen, bleiben unberührt.
 */
export function spieleEin(sicherung, storage = globalThis.localStorage) {
  const zahl = { uebernommen: 0, tankvorgaenge: 0 };
  for (const [k, v] of Object.entries(sicherung.daten)) {
    let neu = v;
    const alt = storage.getItem(k);
    if (alt != null && k === LOG_KEY) {
      const liste = jsonArr(alt);
      const ids = new Set(liste.map((e) => e?.id ?? e?.at));
      for (const e of jsonArr(v)) {
        if (e && typeof e.at === 'string' && !ids.has(e.id ?? e.at)) { liste.push(e); ids.add(e.id ?? e.at); }
      }
      liste.sort((a, b) => String(a.at).localeCompare(String(b.at)));
      neu = JSON.stringify(liste);
    } else if (alt != null && k === STRECKEN_KEY) {
      neu = JSON.stringify(fuehreZusammen(jsonArr(alt), jsonArr(v)));
    } else if (alt != null && LISTEN.has(k)) {
      neu = JSON.stringify([...new Set([...jsonArr(alt), ...jsonArr(v)])]);
    }
    storage.setItem(k, neu);
    zahl.uebernommen++;
    if (k === LOG_KEY) zahl.tankvorgaenge = jsonArr(neu).length;
  }
  return zahl;
}

/** Kurze Beschreibung, was in einer Sicherung steckt. */
export function inhalt(sicherung) {
  const d = sicherung.daten;
  const teile = [];
  if (d['tankplaner-settings']) {
    try { const a = JSON.parse(d['tankplaner-settings']); teile.push(a.name ? `Auto „${a.name}“` : 'Mein Auto'); } catch { teile.push('Mein Auto'); }
  }
  const n = jsonArr(d[LOG_KEY]).length;
  if (n) teile.push(`${n} Tankvorgang${n === 1 ? '' : 'e'} mit Ersparnis`);
  const gemerkt = jsonArr(d[STRECKEN_KEY]);
  const ziele = gemerkt.filter((s) => s?.hier).length;
  if (ziele) teile.push(`${ziele} Lieblingsziel${ziele === 1 ? '' : 'e'}`);
  const strecken = gemerkt.length - ziele;
  if (strecken) teile.push(`${strecken} gemerkte Strecke${strecken === 1 ? '' : 'n'}`);
  if (d['tankplaner-name']) teile.push(`Spitzname „${d['tankplaner-name']}“`);
  if (jsonArr(d['tankplaner-einkaufsliste']).length || jsonArr(d['tankplaner-hofliste']).length) teile.push('Einkaufslisten');
  if (d['tankplaner-hof-schluessel']) teile.push('Bearbeitungslink deines Erzeuger-Eintrags');
  if (d[ADMIN_KEY]) teile.push('Betreiber-Schlüssel');
  teile.push(`insgesamt ${Object.keys(d).length} gespeicherte Einträge samt Einstellungen`);
  return teile;
}
