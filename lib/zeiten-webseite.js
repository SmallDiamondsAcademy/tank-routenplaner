// Liest Öffnungszeiten aus der Webseite eines Betriebs, für Höfe ohne Zeiten in OpenStreetMap (scripts/zeiten-holen.mjs).
// Übernommen wird nur die Tatsache „wann ist offen“ im eigenen Format, nie Text der Seite.
// Grundsatz: lieber keine Zeiten als falsche. Saison, Ausnahmen, mehrere Standorte oder Unklares → null.
import { TAGE, planAus, wocheAus } from '../public/oeffnung-core.js';

const TAG_WORT = {
  mo: 0, montag: 0, montags: 0, di: 1, dienstag: 1, dienstags: 1, mi: 2, mittwoch: 2, mittwochs: 2, do: 3, donnerstag: 3, donnerstags: 3,
  fr: 4, freitag: 4, freitags: 4, sa: 5, samstag: 5, samstags: 5, sonnabend: 5, sonnabends: 5, so: 6, sonntag: 6, sonntags: 6, sonn: 6,
};
// Wörter, die am Sinn einer Zeile nichts ändern. Alles andere macht eine Zeile mit Zeiten unklar.
const HARMLOS = new Set(['uhr', 'h', 'von', 'ab', 'jeweils', 'geöffnet', 'offen', 'öffnungszeiten', 'öffnungszeit', 'ladenöffnungszeiten', 'hofladen', 'hofladens', 'hofladenöffnungszeiten',
  'unser', 'unsere', 'unseres', 'unserem', 'der', 'die', 'des', 'im', 'ist', 'sind', 'haben', 'hat', 'wir', 'für', 'sie', 'euch', 'dich', 'durchgehend', 'aktuelle', 'aktuellen', 'immer', 'zeiten', 'laden', 'verkaufszeiten', 'vormittags', 'nachmittags', 'morgens', 'mittags', 'abends', 'an', 'auch', 'gerne', 'gern', 'und', 'gesetzlichen']);
const ZU = new Set(['geschlossen', 'ruhetag', 'zu']);
const UNKLAR = /saison|sommer|winter|frühling|frühjahr|herbst|januar|februar|märz|april|\bmai\b|juni|juli|august|september|oktober|november|dezember|\b(jan|feb|apr|jun|jul|aug|sept?|okt|nov|dez)\b|vereinbarung|absprache|anmeldung|anfrage|telefonisch|entnehmen|kalender|ferien(?!wohn|haus|häus|zimmer|hof|wein|gast|gäst|apart)|urlaub(?!er|en bei)|betriebsruhe|gerade|ungerade|woche[n]?\b|monat|jeden (ersten|zweiten|dritten|letzten)|\b[1-5]\. (sams|sonn|frei|donners|mitt|diens|mon)|selbstbedienung|\bsb\b|automat|rund um die uhr|24 ?(h|stunden)|solange|spargelzeit|erdbeerzeit|corona|vorübergehend|\d{1,2}\.\s?\d{1,2}\.|20[2-9]\d/i;
const ANDERES = /restaurant|café|cafe\b|gasts?t|gastronomie|küche|büro|telefon|sprechzeit|bestell|abhol|liefer|markt|verkaufswagen|filiale|standort|weinstube|straußwirtschaft|besenwirtschaft|vinothek und|weinprobe|führung|museum|spielplatz|\breit(?!ag)|\bstall|tankstelle|post\b|paket|besuch|tierpark|biergarten|hofcaf|check-?in|rezeption|imbiss|bistro|ausschank|sch[äe]nke|vesper|weinstand|festzelt|\w*fest\b|veranstaltung|event|bäckerei|metzgerei|fleischerei|schlacht/i;
const KOPF = /öffnungszeit|geöffnet|verkaufszeit|ladenzeit/i;
const SAISON = /saison|sommer|winter|frühling|frühjahr|herbst|januar|februar|märz|april|\bmai\b|juni|juli|august|september|oktober|november|dezember|solange|zeit(raum|weise)|vorübergehend|entnehmen|kalender|ferien(?!wohn|haus|häus|zimmer|hof|wein|gast|gäst|apart)|urlaub(?!er)|betriebsruhe|monat|jeden |gerade |(?<!\d)\d{1,2}\.\s?\d{1,2}\.(?!\d)/i;
// „… und nach Vereinbarung“ hinter den Zeiten ist nur ein Zusatz, „So nach Vereinbarung“ heißt: ohne Termin zu.
const TERMIN = /[,(/]?\s*(?:und|sowie|oder)?\s*(?:gerne?|auch)?\s*(?:nach|auf)\s+(?:telefonischer?|vorheriger?|persönlicher|individueller)?\s*(?:vereinbarung|absprache|anfrage|anmeldung)\)?[.!]?/g;
const HAT_ZEIT = /(?<!\d)\d{1,2}([:.]\d{2})?\s*(uhr|h\b)?\s*([-–—]|bis)\s*\d{1,2}(?!\d)|\d\s*uhr/i;

const ENTITAETEN = { nbsp: ' ', amp: '&', ndash: '–', mdash: '–', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', shy: '', thinsp: ' ', ensp: ' ', emsp: ' ', bull: '•', quot: '"' };
const entitaeten = (s) => s
  .replace(/&#(x?)([0-9a-f]{1,6});/gi, (_, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ' '; })
  .replace(/&([a-z]+);/gi, (m, n) => ENTITAETEN[n] ?? ' ');

export function zeilenAus(html) {
  return entitaeten(String(html)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template|head|select)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<\/t[dh]\s*>|<\/?(span|b|strong|i|em|a|font|time|wbr|small|u)\b[^>]*>/gi, (m) => (/^<\/t/i.test(m) ? ' ' : ''))
    .replace(/<\/?[a-z][^>]*>/gi, '\n'))
    .normalize('NFC').replace(/[\u00ad\u200b-\u200d\ufeff]/g, '').replace(/[^\S\n]+/g, ' ')
    .split('\n').map((z) => z.trim()).filter(Boolean);
}

const uhrzeit = (h, m) => { const [a, b] = [Number(h), Number(m || 0)]; return a <= 24 && b < 60 && a * 60 + b <= 1440 ? a * 60 + b : null; };
const hhmm = (n) => `${String(Math.floor(n / 60) % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

// Zerlegt eine Zeile in Tage, Zeitfenster, „geschlossen“; null, wenn etwas darin nicht zu verstehen ist.
export function zeileLesen(zeile) {
  let s = zeile.toLowerCase().replace(/[–—−‐‑]/g, '-').replace(/[•·*|>]/g, ' ');
  if (!s.replace(TERMIN, '').trim()) return [];
  s = s.replace(TERMIN, (m, i) => (HAT_ZEIT.test(s.slice(0, i)) ? (HAT_ZEIT.test(s.slice(i + m.length)) ? m : ' ') : ' geschlossen '))
    .replace(/,?\s*außer (an|vor) (gesetzlichen )?feiertagen( geöffnet)?/g, ' ');
  if (UNKLAR.test(s) || ANDERES.test(s)) return null;
  const feiertag = /\bfeiertag(e|en|s)?\b/.test(s);
  s = s.replace(/(,|\/|&|\bund|\bsowie|\ban|\+)?\s*\b(gesetzlichen )?feiertag(e|en|s)?\b/g, ' ').replace(/sonn-/g, 'sonn ');
  s = s.replace(/\bmo(ntag)?s?\.? ?- ?so(nntag)?s?\b\.?/g, ' täglich ');
  const fenster = [];
  // 9-18 ohne „Uhr“, Doppelpunkt oder Punkt könnte alles Mögliche sein.
  const re = /(\d{1,2})(?:[:.](\d{2}))?\s*(?:uhr|h\b)?\s*(?:-|bis)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(uhr|h\b)?/g;
  let fehler = false;
  s = s.replace(re, (m, h1, m1, h2, m2, u) => {
    const [a, b] = [uhrzeit(h1, m1), uhrzeit(h2, m2)];
    if (a == null || b == null || b - a < 60 || b - a > 16 * 60 || !(m1 || m2 || u || /uhr/.test(m) || /uhr/.test(s))) fehler = true;
    fenster.push([a, b]);
    return ` §${fenster.length - 1} `;
  });
  if (fehler || /\d/.test(s.replace(/§\d+/g, ''))) return null;
  const teile = [];
  const wort = /§(\d+)|([a-zäöüß]+)\.?|([-,;:/&+()]+)|(\S)/g;
  for (const [, f, w, , rest] of s.matchAll(wort)) {
    if (f) teile.push({ f: fenster[f] });
    else if (rest) return null;
    else if (w === 'täglich') teile.push({ t: [0, 1, 2, 3, 4, 5, 6] });
    else if (w && w in TAG_WORT) teile.push({ t: [TAG_WORT[w]] });
    else if (w === 'bis') teile.push({ bis: true });
    else if (ZU.has(w)) teile.push({ zu: true });
    else if (w === 'und' || w === 'sowie') teile.push({ und: true });
    else if (w && !HARMLOS.has(w)) return null;
    else if (!w && !f) teile.push({ sep: true });
  }
  // Bindestriche zwischen Tagen brauchen die Originalreihenfolge: noch einmal gezielt über die Tage gehen.
  const bereich = new Map();
  let nr = 0;
  const tagRe = /[a-zäöüß]+/g;
  const tage = [...s.matchAll(tagRe)].filter(([w]) => w === 'täglich' || w in TAG_WORT);
  for (let i = 0; i + 1 < tage.length; i++) {
    const zw = s.slice(tage[i].index + tage[i][0].length, tage[i + 1].index).trim();
    if (/^\.?\s*(-|bis)$/.test(zw)) bereich.set(i, true);
  }
  const out = [];
  let offen = null;
  let letzterVon = null;
  for (const t of teile) {
    if (t.t) {
      if (!offen || offen.fertig) { offen = { tage: [], fenster: [], zu: false }; out.push(offen); letzterVon = null; }
      if (letzterVon != null && bereich.get(nr - 1)) {
        if (t.t.length > 1) return null;
        for (let k = letzterVon; k !== t.t[0];) { k = (k + 1) % 7; offen.tage.push(k); }
      } else offen.tage.push(...t.t);
      letzterVon = t.t.length === 1 ? t.t[0] : null;
      nr++;
    } else if (t.f || t.zu) {
      if (!offen) { offen = { tage: [], fenster: [], zu: false }; out.push(offen); }
      if (t.f) offen.fenster.push(t.f); else offen.zu = true;
      offen.fertig = true;
    } else if (t.bis && !bereich.size) return null; // „bis 18 Uhr“ ohne Anfang
  }
  if (out.some((r) => r.zu && r.fenster.length)) return null;
  return feiertag ? out.filter((r) => r.tage.length) : out; // nur Feiertage gemeint: Dafür sagt die App ohnehin nichts Sicheres.
}

function planVon(regeln) {
  const proTag = Array.from({ length: 7 }, () => null);
  for (const { tage, fenster, zu } of regeln) {
    if (!tage.length || (!zu && !fenster.length)) return null;
    for (const t of new Set(tage)) {
      if (zu || proTag[t]?.zu) { if (proTag[t]) return null; proTag[t] = { zu: true, f: [] }; continue; }
      proTag[t] ||= { f: [] };
      proTag[t].f.push(...fenster);
    }
  }
  const woche = {};
  for (let i = 0; i < 7; i++) {
    const f = (proTag[i]?.f || []).sort((a, b) => a[0] - b[0]);
    if (f.length > 2 || (f.length === 2 && f[1][0] < f[0][1]) || f.some((x) => x[1] > 22 * 60 || (x[1] === 22 * 60 && x[0] >= 12 * 60))) return null; // bis in die Nacht: eine Schänke, kein Laden
    woche[TAGE[i]] = f.map((x) => x.map(hhmm));
  }
  return planAus(woche) || null;
}

// Alle Zeitblöcke unter einer Überschrift „Öffnungszeiten“. Ein unklarer Block macht die ganze Seite unklar (unklar: true).
export function bloeckeAus(html, merke = () => {}) {
  const zeilen = zeilenAus(html);
  const plaene = new Set();
  let unklar = false;
  for (let i = 0; i < zeilen.length; i++) {
    if (!KOPF.test(zeilen[i]) || zeilen[i].length > 160) continue;
    if (ANDERES.test(zeilen[i])) continue;
    const regeln = [];
    let schlecht = SAISON.test(zeilen[i]);
    if (schlecht) merke(zeilen[i]);
    let offeneTage = null;
    let leer = 0;
    let j = i;
    for (; j < zeilen.length && j < i + 40; j++) {
      const z = zeilen[j];
      const r = z.length > 200 ? null : zeileLesen(z);
      const hatZeit = HAT_ZEIT.test(z);
      if (r === null) {
        const anderes = ANDERES.test(z) && !/^(mo|di|mi|do|fr|sa|so)/i.test(z);
        if (!anderes && (hatZeit || (SAISON.test(z) && !/©|copyright/i.test(z)) || (regeln.length && /\bnur\b/i.test(z)))) { if (regeln.length || leer < 3) { schlecht = true; merke(z); } break; }
        // Ein unbekanntes Wort zwischen zwei Zeiten desselben Tages: Der Rest würde fehlen.
        if (regeln.length && HAT_ZEIT.test(zeilen[j + 1] || '') && zeileLesen(zeilen[j + 1])?.every((x) => !x.tage.length)) schlecht = true;
        // Gehören die Zeiten zu etwas anderem (Café, Büro), ist der Block zu Ende.
        if (regeln.length || ANDERES.test(z) || ++leer > 3) break;
        continue;
      }
      for (const x of r) {
        const zeit = x.fenster.length || x.zu;
        if (x.tage.length && zeit) { if (offeneTage) schlecht = true; regeln.push(x); offeneTage = null; }
        else if (x.tage.length) { if (offeneTage) offeneTage.tage.push(...x.tage); else offeneTage = { ...x }; }
        else if (offeneTage) { regeln.push({ ...x, tage: offeneTage.tage }); offeneTage = null; }
        else if (regeln.length && x.fenster.length && !regeln.at(-1).zu) regeln.push({ ...x, tage: regeln.at(-1).tage });
        else schlecht = true;
      }
    }
    // Was direkt danach steht, kann alles ändern („nur in der Spargelsaison“, „im Winter bis 17 Uhr“).
    for (const z of regeln.length ? zeilen.slice(j, j + 3) : []) if (SAISON.test(z) && !/©|copyright/i.test(z) && z.length < 300) { schlecht = true; merke(z); }
    if (regeln.length && zeilen.slice(Math.max(0, i - 2), i).some((z) => SAISON.test(z) || (/selbstbedienung|\bsb\b/i.test(z) && HAT_ZEIT.test(z)) || (ANDERES.test(z) && z.length < 60))) schlecht = true;
    if (offeneTage && regeln.length) schlecht = true;
    if (!regeln.length && !schlecht) continue;
    const plan = schlecht ? null : planVon(regeln);
    if (plan) plaene.add(plan); else unklar = true;
    i = Math.max(i, j - 1);
  }
  return { plaene, unklar };
}

// Maschinenlesbare Angaben (schema.org), die viele Baukästen und WordPress-Erweiterungen schreiben.
const SCHEMA_TAG = { monday: 0, tuesday: 1, wednesday: 2, thursday: 3, friday: 4, saturday: 5, sunday: 6 };
export function schemaAus(html) {
  const plaene = new Set();
  let unklar = false;
  const besuche = (o) => {
    if (Array.isArray(o)) return o.forEach(besuche);
    if (!o || typeof o !== 'object') return;
    const spec = o.openingHoursSpecification;
    if (spec) {
      const regeln = [];
      let gut = true;
      for (const s of [spec].flat()) {
        const tage = [s?.dayOfWeek].flat().map((d) => SCHEMA_TAG[String(d?.name || d?.['@id'] || d || '').toLowerCase().split('/').pop()]);
        const [a, b] = [s?.opens, s?.closes].map((x) => /^(\d{1,2}):(\d{2})/.exec(String(x || '')));
        if (s?.validFrom || s?.validThrough || tage.some((t) => t == null)) { gut = false; break; }
        if (!a && !b) continue;
        const [von, bis] = [a, b].map((x) => (x ? uhrzeit(x[1], x[2]) : null));
        if (von === 0 && bis === 0) continue; // geschlossen
        if (von == null || bis == null || bis - von < 60 || bis - von > 960) { gut = false; break; }
        regeln.push({ tage, fenster: [[von, bis]] });
      }
      const plan = gut ? planVon(regeln) : null;
      if (plan) plaene.add(plan); else if (regeln.length || !gut) unklar = true;
    }
    Object.values(o).forEach(besuche);
  };
  for (const [, roh] of String(html).matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { besuche(JSON.parse(roh)); } catch { /* kaputte Angabe */ }
  }
  // Vorgabe mancher Erweiterungen, wenn niemand etwas eingetragen hat.
  for (const p of plaene) if (/^Mo-(Su|Fr) 09:00-17:00$/.test(p)) { plaene.delete(p); }
  return { plaene, unklar };
}

// Alle gelesenen Seiten eines Betriebs zusammen: nur wenn überall dasselbe steht.
export function zeitenAus(seiten, merke) {
  const alle = new Set();
  for (const html of seiten) {
    for (const lesen of [bloeckeAus, schemaAus]) {
      const { plaene, unklar } = lesen(html, merke);
      if (unklar) return { plan: null, grund: 'unklar' };
      plaene.forEach((p) => alle.add(p));
    }
  }
  if (alle.size !== 1) return { plan: null, grund: alle.size ? 'widersprüchlich' : 'nichts gefunden' };
  const [plan] = alle;
  return wocheAus(plan) ? { plan, grund: 'gefunden' } : { plan: null, grund: 'unklar' };
}

// ---------- Was die Betreiber erlauben ----------

// robots.txt: gilt für uns die Gruppe mit unserem Namen, sonst „*“. Längste passende Regel gewinnt (RFC 9309).
export function robotsErlaubt(txt, pfad, name) {
  const gruppen = [];
  let g = null;
  for (const roh of String(txt || '').split(/\r?\n/)) {
    const m = /^\s*([a-z-]+)\s*:\s*(.*?)\s*(#.*)?$/i.exec(roh);
    if (!m) continue;
    const k = m[1].toLowerCase();
    if (k === 'user-agent') { if (!g || g.regeln.length) gruppen.push(g = { namen: [], regeln: [] }); g.namen.push(m[2].toLowerCase()); }
    else if ((k === 'allow' || k === 'disallow') && g) g.regeln.push([k === 'allow', m[2]]);
  }
  const eigene = gruppen.filter((x) => x.namen.some((n) => n !== '*' && name.toLowerCase().startsWith(n) && n));
  const regeln = (eigene.length ? eigene : gruppen.filter((x) => x.namen.includes('*'))).flatMap((x) => x.regeln);
  let best = [-1, true];
  for (const [ja, muster] of regeln) {
    if (!muster) continue;
    const re = new RegExp(`^${muster.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\?\$$/, '$')}`);
    if (re.test(pfad) && (muster.length > best[0] || (muster.length === best[0] && ja))) best = [muster.length, ja];
  }
  return best[1];
}

// Nutzungsvorbehalt gegen Text- und Data-Mining (§ 44b Abs. 3 UrhG): Kopfzeile, Meta-Angabe, robots.txt-Signal oder im Text.
export function vorbehalten({ html = '', kopf = {}, robots = '' } = {}) {
  if (String(kopf['tdm-reservation'] || '').trim() === '1') return true;
  if (/noai|notdm/i.test(kopf['x-robots-tag'] || '')) return true;
  if (/content-signal:[^\n]*(ai-input|search)\s*=\s*no/i.test(robots)) return true;
  if (/<meta[^>]+tdm-reservation[^>]+content=["']?1/i.test(html) || /<meta[^>]+name=["']?robots[^>]+(noai|notdm)/i.test(html)) return true;
  return /44\s?b\s+(Abs\.?\s*\d\s+)?(UrhG|Urheberrecht)|Text[- ]?(und|&|and)[- ]?Data[- ]?Mining/i.test(html);
}

// Woran es scheiterte: nur einzelne Wörter fürs Nachschärfen, gezählt über alle Seiten (nie Sätze oder Namen).
export function hinderung(zeile) {
  const z = zeile.toLowerCase();
  const m = UNKLAR.exec(z) || ANDERES.exec(z);
  if (m) return m[0].replace(/\d/g, '0');
  const w = [...z.matchAll(/[a-zäöüß]{2,}/g)].map(([x]) => x).find((x) => !HARMLOS.has(x) && !(x in TAG_WORT) && !ZU.has(x) && !['bis', 'und', 'sowie', 'täglich'].includes(x));
  return w ? `Wort ${w}` : `Muster ${z.replace(/[a-zäöüß]+/g, 'x').replace(/\d/g, '0').slice(0, 40)}`;
}
