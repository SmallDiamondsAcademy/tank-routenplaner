// Tempolimit der aktuellen Straße und dezente Warnung bei zu schnellem Fahren.
// Bewusst KEINE Blitzer- oder Radarwarnung: Die ist in Deutschland während der Fahrt verboten (§ 23 Abs. 1c StVO).
// Daten: OpenStreetMap (maxspeed). Ohne Gewähr, die Schilder an der Straße gelten immer vor.

import { istFeiertag } from './hof-maerkte.js';

export const TILE_LAT = 0.015; // muss zu lib/tempo.js passen
export const TILE_LON = 0.02;
export const TEMPO_KEY = 'tankplaner-tempo'; // 'aus' = keine Warnung, Schild bleibt sichtbar

// Warnen ab 10 % über dem Limit, wenn das mindestens 3 Sekunden so bleibt.
export const OVER_FACTOR = 1.1;
export const OVER_MS = 3000;
// Gleiche Straße mindestens 4 s erkannt, bevor gewarnt wird (verhindert Fehlalarm an Kreuzungen und Brücken).
export const STABLE_MS = 4000;
// Nach einer Warnung frühestens nach 60 s wieder, und nur, wenn man zwischendurch langsamer war
// oder ein neues Limit gilt. Unter 15 km/h nie.
export const COOLDOWN_MS = 60000;
export const MIN_KMH = 15;

export function tileOf([lon, lat]) {
  return `${Math.floor(lat / TILE_LAT)}_${Math.floor(lon / TILE_LON)}`;
}

// Kachel unter dem Punkt plus Nachbarkacheln, wenn der Punkt näher als `randM` an deren Rand liegt.
// Straßen, die nur in der Nachbarkachel liegen, würden sonst an der Kachelgrenze fehlen.
export function tilesNear([lon, lat], randM = 60) {
  const dLat = randM / 110540;
  const dLon = randM / (111320 * Math.cos((lat * Math.PI) / 180));
  const ids = new Set();
  for (const y of [lat - dLat, lat, lat + dLat]) for (const x of [lon - dLon, lon, lon + dLon]) ids.add(tileOf([x, y]));
  const here = tileOf([lon, lat]);
  return [here, ...[...ids].filter((id) => id !== here)];
}

// Standardwerte für Angaben wie „DE:urban“. NL-Autobahn tagsüber 100 (vorsichtiger Wert).
const IMPLICIT = {
  'DE:urban': 50, 'DE:rural': 100, 'DE:motorway': 'none', 'DE:living_street': 7, 'DE:bicycle_road': 30,
  'NL:urban': 50, 'NL:rural': 80, 'NL:motorway': 100, 'NL:trunk': 100, 'NL:living_street': 15, 'NL:zone30': 30, 'NL:zone60': 60,
  'BE:urban': 50, 'BE-VLG:rural': 70, 'BE-WAL:rural': 90, 'BE:motorway': 120,
  'GB:nsl_single': 97, 'GB:nsl_dual': 113, 'GB:motorway': 113,
  'AT:urban': 50, 'AT:rural': 100, 'AT:motorway': 130,
};

// "50" → 50, "30 mph" → 48, "DE:zone30" → 30, "none" → 'none', "walk" → 7, sonst null (unbekannt).
export function parseLimit(raw) {
  if (raw == null) return null;
  const v = String(raw).trim();
  if (!v) return null;
  if (v === 'none') return 'none';
  if (v === 'walk') return 7;
  // Wechselverkehrszeichen (Schilderbrücken mit LED-Anzeige, z. B. A40 im Ruhrgebiet): Zahl steht nur auf der Anzeige.
  if (v === 'signals' || v === 'variable') return 'signals';
  const mph = /^(\d{1,3})\s*mph$/i.exec(v);
  if (mph) return Math.round(Number(mph[1]) * 1.609);
  const num = /^(\d{1,3})(?:\s*km\/h)?$/.exec(v);
  if (num) return Number(num[1]) || null;
  if (IMPLICIT[v] != null) return IMPLICIT[v];
  const zone = /^[A-Z]{2}(?:-[A-Z]+)?:zone:?(\d{1,3})$/i.exec(v);
  if (zone) return Number(zone[1]);
  return null; // Mehrfachangaben, Unbekanntes …
}

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const TAG_KURZ = { Mo: 'Mo', Tu: 'Di', We: 'Mi', Th: 'Do', Fr: 'Fr', Sa: 'Sa', Su: 'So' };
const TAG_LANG = { Mo: 'Montag', Tu: 'Dienstag', We: 'Mittwoch', Th: 'Donnerstag', Fr: 'Freitag', Sa: 'Samstag', Su: 'Sonntag' };
const TAG = '(?:Mo|Tu|We|Th|Fr|Sa|Su)';
const TAGE_RE = new RegExp(`^(${TAG}(?:-${TAG})?)(?:\\s+(?=\\d)|$)`);

// "7:00" → 420 Minuten, "7" → 420, sonst null.
function minuten(h, m) {
  const v = Number(h) * 60 + Number(m || 0);
  return Number(h) <= 24 && Number(m || 0) < 60 && v <= 1440 ? v : null;
}

// Zeitangabe eines Zusatzschilds: "Mo-Fr 07:00-17:00, Sa 08:00-12:00; PH off"
// → { teile: [{ tage: ['Mo-Fr'], zeiten: [[420, 1020]] }, …], ohneFeiertage: true }.
// null = keine reine Zeitangabe (Nässe, Lkw, Monate, Sonnenuntergang …), dann zählt die Regel nicht.
// „SH off“ (nicht in den Schulferien) lassen wir weg: Ferien kennt die App nicht, also gilt vorsichtig das niedrigere Limit.
function leseZeit(text) {
  const teile = [];
  let ohneFeiertage = false;
  for (const stueck of text.split(';').map((x) => x.trim()).filter(Boolean)) {
    const aus = /^((?:PH|SH)(?:\s*,\s*(?:PH|SH))*)\s+(?:off|closed)$/.exec(stueck);
    if (aus) { if (aus[1].includes('PH')) ohneFeiertage = true; continue; }
    let teil = { tage: [], zeiten: [] };
    teile.push(teil);
    for (const roh of stueck.split(',')) {
      let rest = roh.trim();
      const tag = TAGE_RE.exec(rest);
      if (tag) {
        if (teil.zeiten.length) teile.push(teil = { tage: [], zeiten: [] });
        teil.tage.push(tag[1]);
        rest = rest.slice(tag[0].length).trim();
        if (!rest) continue;
      }
      const z = /^(\d{1,2})(?::(\d{2}))?\s*-\s*(\d{1,2})(?::(\d{2}))?$/.exec(rest);
      const von = z && minuten(z[1], z[2]);
      const bis = z && minuten(z[3], z[4]);
      if (von == null || bis == null) return null;
      teil.zeiten.push([von, bis]);
    }
  }
  return teile.length ? { teile, ohneFeiertage } : null;
}

// "30 @ (Mo-Fr 07:00-17:00; PH off); 80 @ wet" → [{ limit: 30, teile, ohneFeiertage }]. Nässe, Lkw, Gewicht usw.
// bleiben unberücksichtigt (dann gilt das normale Limit).
export function zeitRegeln(raw) {
  const out = [];
  // Strichpunkte trennen Regeln, außer innerhalb der Klammern.
  for (const rule of String(raw || '').split(/;(?![^(]*\))/)) {
    const m = /^\s*([^@]+?)\s*@\s*\(?\s*(.+?)\s*\)?\s*$/.exec(rule);
    const limit = m && parseLimit(m[1]);
    const zeit = limit != null && m ? leseZeit(m[2]) : null;
    if (zeit) out.push({ limit, ...zeit });
  }
  return out;
}

function tagPasst(tage, tag) {
  return !tage.length || tage.some((t) => {
    const [from, to = from] = t.split('-').map((x) => DAYS.indexOf(x));
    return from <= to ? tag >= from && tag <= to : tag >= from || tag <= to;
  });
}

function regelGilt(regel, date) {
  const now = date.getHours() * 60 + date.getMinutes();
  const gestern = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  const am = (teil, d) => tagPasst(teil.tage, d.getDay()) && !(regel.ohneFeiertage && istFeiertag(d));
  return regel.teile.some((teil) => (teil.zeiten.length ? teil.zeiten : [[0, 1440]]).some(([von, bis]) => {
    if (von < bis) return am(teil, date) && now >= von && now < bis;
    // Über Mitternacht: Der Teil nach 0 Uhr gehört noch zum Vortag.
    return (am(teil, date) && now >= von) || (am(teil, gestern) && now < bis);
  }));
}

// Limit, das wegen der Uhrzeit gerade gilt, sonst null.
export function conditionalLimit(raw, date = new Date()) {
  return zeitRegeln(raw).find((r) => regelGilt(r, date))?.limit ?? null;
}

// ---------- Zusatzschild mit Uhrzeit ----------

const uhr = (min) => `${Math.floor(min / 60)}${min % 60 ? `:${String(min % 60).padStart(2, '0')}` : ''}`;

function zeitText({ teile }, lang) {
  const namen = lang ? TAG_LANG : TAG_KURZ;
  return teile.map(({ tage, zeiten }) => [
    tage.map((t) => t.split('-').map((x) => namen[x]).join(lang ? ' bis ' : '–')).join(', '),
    zeiten.length && (lang
      ? zeiten.map(([v, b]) => `${uhr(v)} bis ${uhr(b)} Uhr`).join(' und ')
      : `${zeiten.map(([v, b]) => `${uhr(v)}–${uhr(b)}`).join(', ')} h`),
  ].filter(Boolean));
}

const strenger = (a, b) => (a === 'none' ? Infinity : a) < (b === 'none' ? Infinity : b);

// Zeitlich begrenztes Limit dieser Straße, so wie es auf dem Zusatzschild steht:
// { limit: 30, gilt: true|false, zeilen: ['Mo–Fr', '7–17 h'], lang: 'Montag bis Freitag, 7 bis 17 Uhr' } oder null.
// Steht in der Karte umgekehrt „50 von 0 bis 6 Uhr, sonst 30“, wird daraus „30, 6–24 h“.
export function zeitSchild(way, forward = true, date = new Date()) {
  if (!way) return null;
  const dir = forward ? 'f' : 'b';
  const sonst = parseLimit(way[`m${dir}`]) ?? parseLimit(way.m) ?? parseLimit(way.z);
  if (sonst == null || sonst === 'signals') return null;
  const regeln = [...zeitRegeln(way[`mc${dir}`]), ...zeitRegeln(way.mc)].filter((r) => r.limit !== 'signals' && r.limit !== sonst);
  const aktiv = regeln.find((r) => regelGilt(r, date));
  let regel = aktiv || regeln[0];
  if (!regel) return null;
  let gilt = Boolean(aktiv);
  const [teil] = regel.teile;
  if (strenger(sonst, regel.limit) && regel.teile.length === 1 && !regel.ohneFeiertage && !teil.tage.length && teil.zeiten.length === 1) {
    const [von, bis] = teil.zeiten[0];
    regel = { limit: sonst, teile: [{ tage: [], zeiten: [[bis % 1440, von || 1440]] }] };
    gilt = !gilt;
  }
  if (regel.limit === 'none') return null;
  return {
    limit: regel.limit, gilt,
    zeilen: zeitText(regel).flat(),
    lang: zeitText(regel, true).map((t) => t.join(', ')).join(' und '),
  };
}

// Limit eines Wegs in Fahrtrichtung (forward = in Zeichenrichtung des Wegs).
export function limitOf(way, forward = true, date = new Date()) {
  const dir = forward ? 'f' : 'b';
  return conditionalLimit(way[`mc${dir}`], date)
    ?? conditionalLimit(way.mc, date)
    ?? parseLimit(way[`m${dir}`])
    ?? parseLimit(way.m)
    ?? parseLimit(way.z);
}

// ---------- Welche Straße fahre ich gerade? ----------

const RAD = Math.PI / 180;

function bearingDeg([lon1, lat1], [lon2, lat2]) {
  const y = Math.sin((lon2 - lon1) * RAD) * Math.cos(lat2 * RAD);
  const x = Math.cos(lat1 * RAD) * Math.sin(lat2 * RAD) - Math.sin(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.cos((lon2 - lon1) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

function angleDiff(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// Abstand Punkt–Strecke in Metern (lokal eben gerechnet, reicht für wenige hundert Meter).
function segDistM(p, a, b) {
  const kx = 111320 * Math.cos(p[1] * RAD);
  const ky = 110540;
  const ax = (a[0] - p[0]) * kx; const ay = (a[1] - p[1]) * ky;
  const bx = (b[0] - p[0]) * kx; const by = (b[1] - p[1]) * ky;
  const dx = bx - ax; const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

// Nächstes Straßenstück, das zur Fahrtrichtung passt. Liefert { way, forward, distM } oder null.
// Straßen quer zur Fahrtrichtung (Brücke, Kreuzung) und Einbahnstraßen in Gegenrichtung zählen kaum.
export function matchWay(ways, point, heading = null, accuracyM = 15) {
  const maxM = Math.max(20, Math.min(45, (accuracyM || 15) + 10));
  let best = null;
  for (const way of ways) {
    const g = way.g;
    for (let i = 0; i < g.length - 1; i++) {
      const d = segDistM(point, g[i], g[i + 1]);
      if (d > maxM) continue;
      let forward = true;
      let score = d;
      if (heading != null) {
        const segB = bearingDeg(g[i], g[i + 1]);
        const diffF = angleDiff(heading, segB);
        forward = diffF <= 90;
        const diff = Math.min(diffF, 180 - diffF);
        if (diff > 50) score += 40;
        else if (diff > 25) score += 8;
        if (way.o === 1 && !forward) score += 30;
        if (way.o === -1 && forward) score += 30;
      } else if (way.o === -1) {
        forward = false;
      }
      if (!best || score < best.score) best = { way, forward, distM: d, score };
    }
  }
  return best && best.score <= maxM + 10 ? best : null;
}

// ---------- Warnung ----------

// Zustand für die Warnung. Jede Position einspeisen; liefert { limit, over, warn }.
// warn = true genau dann, wenn jetzt gewarnt werden soll (Ton und Ansage).
export function createWatch() {
  return { limit: null, limitSince: 0, overSince: null, armed: true, lastWarn: -Infinity };
}

export function watchStep(w, { limit, speedKmh, now = Date.now() }) {
  if (limit !== w.limit) {
    w.limit = limit;
    w.limitSince = now;
    w.overSince = null;
    w.armed = true;
  }
  const numeric = typeof limit === 'number';
  const over = numeric && speedKmh >= MIN_KMH && speedKmh > limit * OVER_FACTOR;
  if (!over) {
    w.overSince = null;
    if (numeric && speedKmh <= limit + 2) w.armed = true;
    return { limit, over: false, warn: false };
  }
  if (w.overSince == null) w.overSince = now;
  const warn = w.armed
    && now - w.overSince >= OVER_MS
    && now - w.limitSince >= STABLE_MS
    && now - w.lastWarn >= COOLDOWN_MS;
  if (warn) { w.armed = false; w.lastWarn = now; }
  return { limit, over: true, warn };
}

export function warnText(limit) {
  return `Bitte Geschwindigkeit reduzieren. Hier gilt ${limit}.`;
}
