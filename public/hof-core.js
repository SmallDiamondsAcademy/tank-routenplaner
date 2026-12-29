// Rechenteil für die Hofläden an der Route (ohne DOM, damit testbar).
import { aktuelleSpecials, specialZeile } from './hof-specials.js';
import { ausnahmeAm, ausnahmeFenster, ausnahmenText, statusMitAusnahmen } from './ausnahmen.js';
import { hatAlkohol, istAlkohol } from './hof-arten.js';
import { ART_WAHL } from './hof-produkte.js';
import { istFeiertag, marktOffenUm } from './hof-maerkte.js';

// Schild an selbst eingetragenen Höfen: Hat jemand geprüft, dass wirklich der Hof dahintersteht? (siehe lib/hof-bestaetigung.js)
export const bestaetigtSchild = (h) => (!h?.eingetragen ? '' : h.bestaetigt
  ? '<span class="badge gold" title="Wir haben geprüft, dass dieser Eintrag vom Erzeuger selbst kommt">✓ Bestätigter Erzeuger</span>'
  : '<span class="badge unbestaetigt" title="Dieser Erzeuger hat sich selbst eingetragen. Wir haben noch nicht geprüft, ob der Eintrag wirklich von ihm kommt">noch nicht bestätigt</span>');

// Was dieser Erzeuger von der Einkaufsliste erfüllen kann: seine Produkte und seine Art (z. B. „Imkereien“).
const erfuellt = (h) => {
  const wahl = ART_WAHL.find((a) => a.art === h.art);
  return wahl ? [...h.produkte, { id: wahl.id, sicher: true }] : h.produkte;
};

// Was von der Einkaufsliste gibt es bei diesem Hof? Vermutete Produkte (aus dem Namen) zählen mit.
export function treffer(hof, liste) {
  return erfuellt(hof).filter((p) => liste.has(p.id)).map((p) => p.id);
}

// Welche Kategorien gibt es an der Strecke, und an wie vielen Höfen? → Map(id → Anzahl)
export function angebotAnRoute(hoefe) {
  const n = new Map();
  for (const h of hoefe || []) for (const p of erfuellt(h)) n.set(p.id, (n.get(p.id) || 0) + 1);
  return n;
}

export const ROAD_FACTOR = 1.4;

function luftKm([lon1, lat1], [lon2, lat2]) {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2
    + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

const istHof = (h) => h.art !== 'discounter';
const hat = (h, id) => erfuellt(h).some((p) => p.id === id);
const sicherFuer = (h, id) => (erfuellt(h).find((p) => p.id === id)?.sicher ? 1 : 0);

// Kandidaten begrenzen, damit die Suche schnell bleibt: je Produkt der Liste die 5 Höfe und die 2 Discounter
// mit dem kleinsten Umweg (eingetragene Produkte vor vermuteten).
function kandidaten(hoefe, liste) {
  const ids = new Set();
  for (const id of liste) {
    for (const [art, n] of [[true, 5], [false, 2]]) {
      hoefe
        .filter((h) => istHof(h) === art && hat(h, id))
        .sort((a, b) => sicherFuer(b, id) - sicherFuer(a, id) || a.detourKm - b.detourKm)
        .slice(0, n)
        .forEach((h) => ids.add(h.id));
    }
  }
  return hoefe.filter((h) => ids.has(h.id));
}

function* teilmengen(arr, k, startAt = 0, prefix = []) {
  if (prefix.length) yield prefix;
  if (prefix.length === k) return;
  for (let i = startAt; i < arr.length; i++) yield* teilmengen(arr, k, i + 1, [...prefix, arr[i]]);
}

const abgedeckt = (laeden, liste) => new Set(laeden.flatMap((h) => treffer(h, liste)));

// Jeder Halt muss etwas beitragen. Höfe zählen gegeneinander, ein Discounter nur für das, was die Höfe
// der Auswahl nicht haben (wer Höfe bevorzugt, kauft dort und nimmt den Rest beim Discounter).
function jederHaltNoetig(auswahl, liste, hofZuerst) {
  return auswahl.every((h) => {
    const andere = auswahl.filter((o) => o !== h && (!hofZuerst || !istHof(h) || istHof(o)));
    const rest = abgedeckt(andere, liste);
    return treffer(h, liste).some((id) => !rest.has(id));
  });
}

// Die beste Auswahl von höchstens `maxStopps` Läden: erst möglichst viel von der Liste, dann (mit hofZuerst)
// möglichst viel davon direkt beim Erzeuger, dann möglichst wenig Fahrt laut `kosten(auswahl)` → { km, reihenfolge }.
export function besteAuswahl(hoefe, liste, kosten, { maxStopps = 3, hofZuerst = true } = {}) {
  const kand = kandidaten(hoefe, liste);
  let best = null;
  for (const auswahl of teilmengen(kand, maxStopps)) {
    if (!jederHaltNoetig(auswahl, liste, hofZuerst)) continue;
    const alle = abgedeckt(auswahl, liste);
    const vomHof = abgedeckt(auswahl.filter(istHof), liste);
    const sicher = new Set(auswahl.flatMap((h) => erfuellt(h).filter((p) => p.sicher && liste.has(p.id)).map((p) => p.id)));
    const score = alle.size * 10000 + (hofZuerst ? vomHof.size * 100 : 0) + sicher.size;
    if (best && score < best.score) continue;
    const k = kosten(auswahl);
    if (!best || score > best.score || k.km < best.km - 1e-9) best = { score, ...k, alle };
  }
  if (!best) return { stopps: [], fehlt: [...liste], km: 0 };
  // Jedes Produkt einem Halt zuordnen: lieber beim Hof (falls bevorzugt), sonst beim ersten passenden Halt.
  const zuordnung = new Map();
  for (const id of liste) {
    const passend = best.reihenfolge.filter((h) => hat(h, id));
    const wahl = (hofZuerst && passend.find((h) => istHof(h) && sicherFuer(h, id))) || (hofZuerst && passend.find(istHof)) || passend[0];
    if (wahl) zuordnung.set(id, wahl);
  }
  return {
    stopps: best.reihenfolge.map((hof) => ({ hof, produkte: [...liste].filter((id) => zuordnung.get(id) === hof) })),
    fehlt: [...liste].filter((id) => !best.alle.has(id)),
    km: best.km,
  };
}

// Unterwegs auf einer geplanten Route: Umwege addieren sich, Reihenfolge in Fahrtrichtung.
export function einkaufsPlan(hoefe, liste, maxStopps = 3) {
  const plan = besteAuswahl(hoefe, liste, (auswahl) => ({
    km: auswahl.reduce((s, h) => s + h.detourKm, 0),
    reihenfolge: [...auswahl].sort((a, b) => a.routeKm - b.routeKm),
  }), { maxStopps });
  return { stopps: plan.stopps, fehlt: plan.fehlt };
}

function* permutationen(arr) {
  if (arr.length <= 1) {
    yield arr;
    return;
  }
  for (let i = 0; i < arr.length; i++) {
    for (const rest of permutationen([...arr.slice(0, i), ...arr.slice(i + 1)])) yield [arr[i], ...rest];
  }
}

// Kürzeste Rundfahrt ab `start` über alle Höfe der Auswahl und zurück (geschätzte Straßenkilometer).
export function rundfahrt(start, auswahl) {
  let best = null;
  for (const folge of permutationen(auswahl)) {
    let km = 0;
    let pos = start;
    for (const h of folge) {
      km += luftKm(pos, [h.lng, h.lat]);
      pos = [h.lng, h.lat];
    }
    km += luftKm(pos, start);
    if (!best || km < best.km) best = { km, reihenfolge: folge };
  }
  return { km: best.km * ROAD_FACTOR, reihenfolge: best.reihenfolge };
}

// Einkaufstour ab zu Hause: die Höfe, die die Liste mit der kürzesten Rundfahrt abdecken.
export function einkaufsTour(start, hoefe, liste, { maxStopps = 4, hofZuerst = true } = {}) {
  return besteAuswahl(hoefe, liste, (auswahl) => rundfahrt(start, auswahl), { maxStopps, hofZuerst });
}

// Fahrtkosten in Euro.
export function fahrtkosten(km, verbrauchL100, preis) {
  return Math.round(km * (verbrauchL100 / 100) * preis * 100) / 100;
}

// Hofläden sortieren: mit Treffern aus der Liste zuerst (mehr Treffer, dann weniger Umweg), sonst Fahrtrichtung.
export function sortiere(hoefe, liste) {
  return [...hoefe].sort((a, b) => treffer(b, liste).length - treffer(a, liste).length || (liste.size ? a.detourKm - b.detourKm : a.routeKm - b.routeKm));
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TAGE_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const TAGE_DE = { Mo: 'Mo', Tu: 'Di', We: 'Mi', Th: 'Do', Fr: 'Fr', Sa: 'Sa', Su: 'So', PH: 'Feiertag' };

const MONATE_DE = { Mar: 'Mär', May: 'Mai', Oct: 'Okt', Dec: 'Dez' };

// OSM-Öffnungszeiten lesbar machen: „Mo-Fr 09:00-18:00; Su off“ → „Mo–Fr 09:00–18:00 · So zu“.
export function oeffnungDeutsch(oh) {
  if (!oh) return '';
  if (oh.trim() === '24/7') return '24/7, rund um die Uhr';
  return oh
    .split(';')
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => r
      .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => TAGE_DE[d])
      .replace(/\b(Mar|May|Oct|Dec)\b/g, (m) => MONATE_DE[m])
      .replace(/\b(off|closed)\b/gi, 'zu')
      .replace(/\bopen\b/gi, 'offen')
      .replace(/\bsunrise\b/gi, 'Sonnenaufgang').replace(/\bsunset\b/gi, 'Sonnenuntergang')
      .replace(/"/g, '') // Bemerkungen wie "nach Vereinbarung"
      .replace(/(\d)-(\d)/g, '$1–$2')
      .replace(/([A-Za-zä])-([A-Za-zä])/g, '$1–$2'))
    .join(' · ');
}

// Zeitfenster eines Tages aus einer OpenStreetMap-Angabe: { zeiten: [[von, bis], …] in Minuten, sicher } oder null
// (nicht sicher lesbar). Versteht Wochentage, Sommer- und Winterzeiten („Apr-Oct: …“), „Su[1]“ und Feiertage („PH“).
// Steht an einem Feiertag nichts zu Feiertagen da, bleibt `sicher` false: Die meisten Betriebe haben dann zu.
// Dasselbe gilt für die Nachmittage von Heiligabend und Silvester.
const TAG = '(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)';
const TAGE_RE = `${TAG}(?:-${TAG}|\\[-?\\d(?:,-?\\d)*\\])?`;
const MONAT = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)';
const ZEITRAUM = `${MONAT}(?: \\d{1,2})?(?:-(?:${MONAT}(?: \\d{1,2})?|\\d{1,2}))?`;
const REGEL = new RegExp(`^(?:(${ZEITRAUM}(?:,${ZEITRAUM})*):?(?:\\s+|$))?(?:(${TAGE_RE}(?:,${TAGE_RE})*):?\\s+)?(off|closed|\\d\\d:\\d\\d-\\d\\d:\\d\\d(?:,\\d\\d:\\d\\d-\\d\\d:\\d\\d)*)$`);
const MONATE_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// `oh` = Angabe als Text oder ein ganzer Hof/Ort: Dann gehen seine Betriebsferien und Sonderzeiten vor (`ausnahme: true`).
export function fensterAm(oh, tag = new Date()) {
  if (oh && typeof oh === 'object') {
    const a = ausnahmeAm(oh, tag);
    return a ? { zeiten: ausnahmeFenster(a), sicher: true, ausnahme: true } : fensterAm(oh.oeffnungszeiten, tag);
  }
  if (!oh) return null;
  const text = String(oh).trim();
  if (text === '24/7') return { zeiten: [[0, 1440]], sicher: true };
  const feiertag = istFeiertag(tag);
  let zeiten = null; // laut der letzten passenden Regel
  let zumFeiertag = false;
  let nenntZeiten = false;
  // „Mo-Fr 08:00-18:00, Sa 08:00-12:00“ meint zwei Regeln.
  for (const roh of text.replace(/(\d\d:\d\d),\s*(?=[A-Z][a-z]\b|PH\b|SH\b)/g, '$1;').split(';')) {
    const r = roh.trim().replace(/\s*,\s*/g, ',').replace(/\s*-\s*(?=\S)/g, '-').replace(/(^|[\s,-])(\d):(\d\d)/g, '$10$2:$3');
    if (!r || /^"[^"]*"$/.test(r) || /^SH (?:off|closed)$/.test(r) || /^easter\b/.test(r)) continue; // Ostern steckt schon in den Feiertagen
    const m = REGEL.exec(r);
    if (!m) return null;
    const [, raum, tage, wann] = m;
    const zu = /^(off|closed)$/.test(wann);
    if (!zu) nenntZeiten = true;
    if (raum && !raum.split(',').some((x) => imZeitraum(x, tag))) continue;
    const ph = feiertag && Boolean(tage) && tage.split(',').includes('PH');
    if (!ph && (zumFeiertag || (tage && !tageEnthalten(tage, tag)))) continue;
    if (ph) zumFeiertag = true;
    zeiten = zu ? [] : wann.split(',').flatMap((z) => {
      const [von, bis] = z.split('-').map(minuten);
      return bis > von ? [[von, bis]] : [[von, 1440], [0, bis]];
    });
  }
  if (!nenntZeiten && !zeiten) return null; // z. B. nur „Nov-Apr closed“, gefragt ist der Mai
  zeiten ||= []; // an dem Tag nicht genannt: geschlossen
  const rund = zeiten.some(([a, b]) => a === 0 && b >= 1439);
  return { zeiten, sicher: rund || !zeiten.length || zumFeiertag || !feiertag };
}

// Geöffnet um diese Zeit? true/false, oder null, wenn die Angabe für eine sichere Aussage nicht reicht.
export function offenJetzt(oh, now = new Date()) {
  const f = fensterAm(oh, now);
  if (!f) return null;
  const minute = now.getHours() * 60 + now.getMinutes();
  if (!f.zeiten.some(([von, bis]) => minute >= von && minute < bis)) return false;
  const halberTag = !f.ausnahme && now.getMonth() === 11 && [24, 31].includes(now.getDate()) && minute >= 13 * 60 && !f.zeiten.some(([a, b]) => a === 0 && b >= 1439);
  return f.sicher && !halberTag ? true : null;
}

function minuten(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

// „Apr-Oct“, „Dec 24“, „Mar 15-Oct 31“, „Dec 01-24“; auch über den Jahreswechsel.
function imZeitraum(raum, d) {
  const [a, b = a] = raum.split('-');
  const teil = (t, monat) => { const m = MONATE_EN.indexOf(t.slice(0, 3)); return m < 0 ? [monat, Number(t)] : [m, Number(t.slice(4)) || null]; };
  const [m1, t1] = teil(a);
  const [m2, t2] = teil(b, m1);
  const von = m1 * 100 + (t1 || 1);
  const bis = m2 * 100 + (t2 || 31);
  const x = d.getMonth() * 100 + d.getDate();
  return von <= bis ? x >= von && x <= bis : x >= von || x <= bis;
}

function tageEnthalten(tage, d) {
  const idx = (t) => (TAGE_EN.indexOf(t) + 6) % 7; // Mo = 0 … So = 6
  const heute = TAGE_EN[d.getDay()];
  return tage.split(/,(?![^[]*\])/).some((teil) => {
    if (teil === 'PH') return false;
    const nte = /^(\w\w)\[(.+)\]$/.exec(teil);
    if (nte) {
      const letzter = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      return nte[1] === heute && nte[2].split(',').some((n) => (Number(n) > 0 ? Math.ceil(d.getDate() / 7) === Number(n) : Math.floor((letzter - d.getDate()) / 7) + 1 === -Number(n)));
    }
    const [a, b] = teil.split('-');
    if (!b) return a === heute;
    const h = idx(heute);
    const [s, e] = [idx(a), idx(b)];
    return s <= e ? h >= s && h <= e : h >= s || h <= e;
  });
}

// Live-Fahrt: der nächste Hof voraus (0,3 bis `bisKm` Straßen-km), der etwas von der Einkaufsliste hat
// und nicht gerade geschlossen ist. Ohne Liste kein Hinweis (dann nur die Symbole auf der Karte).
export function hofVoraus(hoefe, progressKm, liste, { bisKm = 4, gezeigt = new Set(), now = new Date() } = {}) {
  if (!liste?.size) return null;
  return [...hoefe]
    .sort((a, b) => a.routeKm - b.routeKm)
    .find((h) => !gezeigt.has(h.id)
      && h.routeKm >= progressKm + 0.3 && h.routeKm <= progressKm + bisKm
      && treffer(h, liste).length > 0
      && offenJetzt(h, now) !== false) || null;
}

// ---------- Besondere Höfe (Tipps) ----------
// Erzeuger, die hervorstechen, schlägt die App als kleine aufklappende Karte vor: bei der Planung über der
// Hofladen-Liste und in der Live-Fahrt still, wenn einer näher kommt. Nur Höfe und Hofautomaten, keine Ketten.
// Punkte: selbst eingetragen 3 · eigene Preisliste ab 3 Produkten 2 (sonst viele Sorten 2, einige 1)
// · Beschreibung/Spezialitäten 1 · Bio 1 · jetzt offen 2 · Webseite 0,5. Ab BESONDERS_AB gilt ein Hof als Tipp.
// Gerade geschlossene Höfe und große Umwege (über TIPP_MAX_UMWEG_MIN) sind nie ein Tipp.
export const BESONDERS_AB = 4;
export const TIPP_MAX_UMWEG_MIN = 12;

export function besonderheit(h, now = new Date()) {
  const offen = offenJetzt(h, now);
  const sicher = (h.produkte || []).filter((p) => p.sicher).length;
  const sortiment = h.sortiment?.length || 0;
  const mitPreis = (h.sortiment || []).filter((r) => typeof r.preis === 'number').length;
  let punkte = 0;
  const gruende = [];
  if (h.eingetragen) { punkte += 3; gruende.push(h.bestaetigt ? 'vom Hof selbst gepflegt' : 'noch nicht bestätigt'); }
  if (sortiment >= 3) { punkte += 2; gruende.push(`${sortiment} Produkte${mitPreis ? ' mit Preisen' : ''}`); }
  else if (sicher >= 4) { punkte += 2; gruende.push(`${sicher} Sorten`); }
  else if (sicher >= 2) punkte += 1;
  if (h.beschreibung || h.mehr) punkte += 1;
  if (h.bio) { punkte += 1; gruende.push('Bio'); }
  if (offen === true) { punkte += 2; gruende.push('jetzt offen'); }
  if (h.website) punkte += 0.5;
  // Ein laufendes Saison-Special macht den Hof gerade besonders (bald beginnende zählen ein wenig).
  const sp = aktuelleSpecials(h, now);
  if (sp.some((x) => x.laeuft)) { punkte += 3; gruende.unshift(`🎁 ${sp[0].titel}`); }
  else if (sp.length) { punkte += 1; gruende.unshift(`🎁 bald: ${sp[0].titel}`); }
  return { punkte, offen, gruende };
}

function istTipp(h, now) {
  if (h.art === 'holz') return null; // Kaminholz nur, wenn es auf der Einkaufsliste steht
  if ((h.detourMin ?? 0) > TIPP_MAX_UMWEG_MIN) return null;
  const b = besonderheit(h, now);
  if (b.offen === false || b.punkte < BESONDERS_AB) return null;
  return b;
}

// Bei der Planung: die bis zu `max` besonderen Höfe der Route, die stärksten zuerst (bei Gleichstand weniger Umweg).
export function besondereHoefe(hoefe, { max = 3, now = new Date() } = {}) {
  return hoefe
    .map((hof) => ({ hof, ...istTipp(hof, now) }))
    .filter((t) => t.punkte != null)
    .sort((a, b) => b.punkte - a.punkte || a.hof.detourKm - b.hof.detourKm)
    .slice(0, max);
}

// Live-Fahrt: der nächste besondere Hof 0,5 bis `bisKm` Straßen-km voraus, der noch nicht gezeigt wurde.
// Winzer, Brennereien und Brauereien schlägt die App am Steuer nicht von sich aus vor (nur wenn Getränke auf der Einkaufsliste stehen).
export function besondererVoraus(hoefe, progressKm, { bisKm = 6, gezeigt = new Set(), now = new Date() } = {}) {
  const h = [...hoefe]
    .sort((a, b) => a.routeKm - b.routeKm)
    .find((x) => !gezeigt.has(x.id) && x.routeKm >= progressKm + 0.5 && x.routeKm <= progressKm + bisKm
      && !(x.art === 'getraenke' && hatAlkohol(x)) && istTipp(x, now));
  return h ? { hof: h, ...istTipp(h, now) } : null;
}

// Was es dort Besonderes gibt, als kurze Zeilen: eigene Preisliste (die ersten Produkte), dann die Spezialitäten
// aus „Außerdem“, sonst die eingetragenen Produktgruppen. `name(id)` liefert Symbol und Namen einer Produktgruppe.
export function tippAngebot(h, name, { max = 4, now = new Date() } = {}) {
  const zeilen = aktuelleSpecials(h, now).slice(0, 2).map((sp) => `🎁 ${specialZeile(sp, now)}`);
  for (const r of (h.sortiment || []).slice(0, Math.max(0, max - zeilen.length))) {
    const preis = typeof r.preis === 'number'
      ? ` · ${r.preis.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })}${r.einheit ? ` / ${r.einheit}` : ''}` : '';
    zeilen.push(`${r.produkt}${preis}`);
  }
  if (h.mehr && zeilen.length < max) zeilen.push(h.mehr);
  if (!zeilen.length) {
    const sicher = (h.produkte || []).filter((p) => p.sicher);
    if (sicher.length) zeilen.push(sicher.map((p) => name(p.id)).join(', '));
  }
  return zeilen;
}

// ---------- Saison-Specials ----------

// Höfe mit Specials an der Route (laufende vor bald beginnenden, dann weniger Umweg). Gerade geschlossene Höfe
// bleiben drin: Gänse bestellt man oft vor. Jeder Eintrag: { hof, specials }.
export function hoefeMitSpecials(hoefe, { max = 4, now = new Date() } = {}) {
  return hoefe
    .map((hof) => ({ hof, specials: aktuelleSpecials(hof, now) }))
    .filter((x) => x.specials.length)
    .sort((a, b) => Number(b.specials[0].laeuft) - Number(a.specials[0].laeuft) || (a.hof.detourKm ?? a.hof.entfernungKm ?? 0) - (b.hof.detourKm ?? b.hof.entfernungKm ?? 0))
    .slice(0, max);
}

export const SPECIAL_MAX_UMWEG_MIN = 15;

// Live-Fahrt: der nächste Hof mit laufendem Special 0,5 bis `bisKm` Straßen-km voraus, nicht gerade geschlossen,
// Umweg höchstens SPECIAL_MAX_UMWEG_MIN. Alkohol wird am Steuer nicht angepriesen. Liefert { hof, special } oder null.
export function specialVoraus(hoefe, progressKm, { bisKm = 8, gezeigt = new Set(), now = new Date() } = {}) {
  const passt = (sp) => sp.laeuft && !istAlkohol(sp.titel) && !istAlkohol(sp.text);
  const h = [...hoefe]
    .sort((a, b) => a.routeKm - b.routeKm)
    .find((x) => !gezeigt.has(x.id) && x.routeKm >= progressKm + 0.5 && x.routeKm <= progressKm + bisKm
      && (x.detourMin ?? 0) <= SPECIAL_MAX_UMWEG_MIN
      && offenJetzt(x, now) !== false
      && aktuelleSpecials(x, now).some(passt));
  return h ? { hof: h, special: aktuelleSpecials(h, now).find(passt) } : null;
}

// ---------- Öffnungszeiten-Text und Einkauf während der Navigation ----------

// Automat ohne Angabe: als Annahme gekennzeichnet, gilt nirgends als sicher „jetzt offen“.
export const RUND_ANGENOMMEN = '24/7 (bei Automaten üblich, nicht bestätigt)';

// Öffnungszeiten eines Hofs als Text: Wochenplan lesbar, dazu ein Hinweis des Hofs; Freitext unverändert.
export function zeitenText(h, now = new Date()) {
  const sonst = ausnahmenText(h, now);
  const text = normaleZeiten(h);
  return sonst ? `${text || 'Zeiten nicht eingetragen'} · ${sonst}` : text;
}
function normaleZeiten(h) {
  if (!h?.oeffnungszeiten) return h?.oeffnungHinweis || (h?.rundAngenommen ? RUND_ANGENOMMEN : '');
  if (h.oeffnungFrei) return h.oeffnungszeiten;
  return [oeffnungDeutsch(h.oeffnungszeiten), h.oeffnungHinweis].filter(Boolean).join(' · ');
}

// „Unterwegs einkaufen“ beim Start der Live-Fahrt: die Höfe an der Route, die die Einkaufsliste abdecken
// und bei der geschätzten Ankunft nicht geschlossen sind. Ankunft = jetzt + Straßen-km / Schnitt (+ Umweg).
// Höfe ohne Öffnungszeiten (Automaten, unbekannt) bleiben drin. Wochenmärkte zählen nur, wenn dann sicher Markt ist.
// Höchstens drei Halte, vier nur bei einer kurzen Liste mit allen vier Arten (sonst dauert die Suche zu lang).
// `zuviel` = gäbe es an der Strecke, passt aber nicht mehr in die Halte.
const alleArten = (liste) => ART_WAHL.every((a) => liste.has(a.id));
export const marktOffen = (m, wann) => [m.oeffnungszeiten, ...(m.haendler || []).map((h) => h.plan)].some((p) => p && marktOffenUm(p, wann));
export function einkaufUnterwegs(hoefe, liste, { now = new Date(), kmh = 70, maxStopps = liste?.size <= 6 && alleArten(liste) ? 4 : 3, aufenthaltMin = 10 } = {}) {
  if (!liste?.size || !hoefe?.length) return { stopps: [], fehlt: [...(liste || [])], zuviel: [], zu: [] };
  const ankunft = (h) => new Date(now.getTime() + ((h.routeKm || 0) / Math.max(20, kmh)) * 3600e3);
  const zu = [];
  const offen = hoefe.filter((h) => {
    if (!treffer(h, liste).length) return false;
    const a = ankunft(h);
    // Erst ankommen, dann einkaufen: bis 10 Minuten nach Ankunft muss noch offen sein.
    const ok = h.art === 'markt' ? marktOffen(h, a) : offenJetzt(h, a) !== false
      && offenJetzt(h, new Date(a.getTime() + aufenthaltMin * 60000)) !== false;
    if (!ok) zu.push(h);
    return ok;
  });
  const plan = einkaufsPlan(offen, liste, maxStopps);
  return {
    stopps: plan.stopps.map((x) => ({ ...x, ankunft: ankunft(x.hof) })),
    fehlt: plan.fehlt.filter((id) => !offen.some((h) => hat(h, id))),
    zuviel: plan.fehlt.filter((id) => offen.some((h) => hat(h, id))),
    zu,
  };
}

// Kleines Schild hinter den Öffnungszeiten: „Jetzt offen · bis 18:00 Uhr“ (grün) oder „Geschlossen · öffnet …“.
// Nur bei Wochenplänen, die sich sicher lesen lassen, und während Betriebsferien oder Sonderzeiten.
export function statusZeile(h, now = new Date()) {
  const t = statusMitAusnahmen(h?.oeffnungFrei ? '' : h?.oeffnungszeiten, h?.ausnahmen, now);
  if (!t) return '';
  return ` <span class="hof-status ${t.startsWith('Jetzt offen') ? 'offen' : 'zu'}">${esc(t)}</span>`;
}
