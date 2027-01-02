// „Reiseplan“: Ideen und Pläne für Urlaub, Dienstreise und Feierabend. Man sagt, wo man ist und wie lange. Die App schlägt
// für jeden Tag etwas vor (Erleben, Essen, Einkaufen beim Erzeuger) oder zeigt, was an dem Tag geht, zum Selbstaussuchen.
// Rechenteil ohne DOM, damit testbar. Bewertung von Höfen und Zielen wie bei den Genussrouten (genuss-core.js).
import { ARTEN, aufenthalt, draussen, brauchtZeiten, fahrzeit, gleich, hofWert, luftKm, minutenVon, planeTag, sonnenuntergang, uhrText, zeitpunkt, zielWert } from './genuss-core.js';
import { ROAD_FACTOR, fensterAm } from './hof-core.js';
import { istFeiertag } from './hof-maerkte.js';

export const TAGE_MAX = 14;
export const STOPPS_MAX = 6;
/** Umkreis in km: ganze Tage dürfen weiter weg sein als ein Feierabend. */
export const UMKREIS = { tag: 30, abend: 15 };
const ZUHAUSE = 23 * 60; // spätestens dann ist auch der schönste Feierabend vorbei
const KM_GEWICHT = 0.12;

/** Worauf man Lust hat → Arten aus der Karte. `was`: Orte für den Abend (lib/einkehr.js). */
export const LUST = {
  natur: { label: 'Natur', icon: '🌿', arten: ['aussicht', 'wasser', 'natur', 'park'], was: [] },
  kultur: { label: 'Kultur', icon: '🏰', arten: ['burg', 'museum', 'kurios'], was: ['Theater', 'Kino'] },
  ruhe: { label: 'Entspannen', icon: '♨️', arten: [], was: ['Therme', 'Sauna'] },
  action: { label: 'Action', icon: '🧗', arten: ['action'], was: ['Bowling'] },
  kinder: { label: 'Mit Kindern', icon: '🎠', arten: ['kinder', 'tiere'], was: [] },
};
export const LUST_ANFANG = ['natur', 'kultur', 'ruhe'];
export const gueltigeLust = (liste) => [...new Set(Array.isArray(liste) ? liste : [])].filter((id) => Object.hasOwn(LUST, id));
const artenVon = (lust) => new Set(gueltigeLust(lust).flatMap((id) => LUST[id].arten));
const abendVon = (lust) => new Set(gueltigeLust(lust).flatMap((id) => LUST[id].was));

export const ICON = { Restaurant: '🍽️', Café: '☕', Biergarten: '🍺', Theater: '🎭', Kino: '🎬', Therme: '♨️', Sauna: '♨️', Bowling: '🎳' };
/** Welche der drei Rubriken? */
export const rubrik = (s) => (s.typ === 'hof' ? 'einkaufen' : s.typ === 'essen' ? 'essen' : s.typ === 'tanken' ? 'tanken' : 'erleben');

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const plusTage = (datum, n) => { const d = zeitpunkt(datum, '12:00'); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12)); };
export const istDatum = (x) => /^\d{4}-\d\d-\d\d$/.test(x || '') && iso(zeitpunkt(x, '12:00')) === x;

/** Die Tage des Aufenthalts → [{ datum, modus: 'tag' | 'abend' }]. Auf Dienstreise sind Samstag, Sonntag und Feiertage frei. */
export function reiseTage({ art, von, bis, now = new Date() }) {
  const heute = iso(now);
  let d = von < heute ? heute : von;
  const out = [];
  while (d <= bis && out.length < TAGE_MAX) {
    const t = zeitpunkt(d, '12:00');
    const frei = art === 'urlaub' || [0, 6].includes(t.getDay()) || istFeiertag(t);
    // Wer erst am Nachmittag plant, bekommt für heute noch einen Abend.
    out.push({ datum: d, modus: frei && !(d === heute && now.getHours() >= 15) ? 'tag' : 'abend' });
    d = plusTage(d, 1);
  }
  return out;
}

const bleibt = (s, abends) => {
  if (s.typ === 'tanken') return 10;
  if (s.typ === 'essen') return s.item.was === 'Café' ? 45 : abends ? 90 : 60;
  if (s.typ === 'abend') return { Theater: 150, Kino: 140, Therme: 150, Sauna: 120, Bowling: 90 }[s.item.was] || 90;
  if (s.item.art === 'markt') return 40;
  return aufenthalt(s);
};
const schnitt = (a, b) => a.flatMap(([x, y]) => b.map(([v, w]) => [Math.max(x, v), Math.min(y, w)])).filter(([x, y]) => y > x);

// Wann darf man ankommen? → { zeiten: [[von, bis], …] | null (jederzeit), sicher }
function ankunftsZeiten(s, datum) {
  const tag = zeitpunkt(datum, '12:00');
  const f = s.fest || s.typ === 'tanken' ? null : fensterAm(s.item, tag);
  const bekannt = Boolean(f && (f.sicher || !f.zeiten.length));
  // Feiertag ohne eigene Angabe: Gasthäuser haben dann meist wie sonst offen, sicher ist es nicht.
  const offen = bekannt || (s.typ === 'essen' && f) ? f.zeiten : [[0, 1440]];
  if (s.typ === 'essen') {
    const wann = s.item.was === 'Café' ? [[540, 1080]] : [[690, 825], [1035, 1260]];
    // Die Küche schließt früher als die Tür, und niemand soll vom Stuhl gefegt werden.
    return { zeiten: schnitt(offen.map(([a, b]) => [a, b - (s.item.was === 'Café' ? 30 : a >= 900 || b > 1020 ? 90 : 60)]), wann), sicher: bekannt };
  }
  if (s.typ === 'abend' && ['Theater', 'Kino'].includes(s.item.was)) return { zeiten: [[1110, 1215]], sicher: false };
  const min = Math.min(bleibt(s), s.typ === 'abend' ? 90 : 20);
  return { zeiten: bekannt ? offen.map(([a, b]) => [a, b >= 1439 ? 1440 : b - min]).filter(([a, b]) => b >= a) : null, sicher: bekannt };
}

function* folgen(n, kopf = []) {
  if (kopf.length === n) { yield kopf; return; }
  for (let i = 0; i < n; i++) if (!kopf.includes(i)) yield* folgen(n, [...kopf, i]);
}

/** Frühester Start: nie in der Vergangenheit. */
export function startZeiten({ datum, modus, ab = '17:30' }, now = new Date()) {
  const normal = modus === 'abend' ? [minutenVon(ab)] : [600, 540, 660];
  if (datum !== iso(now)) return normal;
  const frueh = Math.ceil((now.getHours() * 60 + now.getMinutes() + 15) / 15) * 15;
  const rest = normal.filter((m) => m >= frueh);
  return rest.length ? rest : [frueh];
}

/**
 * Feste Stopps eines Tages durchrechnen: beste Reihenfolge mit Uhrzeiten, Essen zur Essenszeit.
 * → { stopps: [{ …, ankunft, offen, dunkel?, freiMin? }], km, fahrMin, startUhr, ende, kosten }
 * `freiMin` = freie Zeit vor diesem Stopp. Nichts fällt weg; was dann zu hat, steht als offen === false dabei.
 */
export function rechneTag({ start, stopps, tag, faktor = 1, now = new Date() }) {
  const abends = tag.modus === 'abend';
  const punkte = [start, ...stopps.map((s) => [s.item.lng, s.item.lat])];
  const km = punkte.map((a) => punkte.map((b) => luftKm(a, b) * ROAD_FACTOR));
  const zeiten = stopps.map((s) => ankunftsZeiten(s, tag.datum));
  const dunkelAb = sonnenuntergang(tag.datum, start) - 10;
  const hell = stopps.map((s) => s.typ === 'ziel' && (draussen(s.item) || s.item.art === 'burg'));
  let best = null;
  startZeiten(tag, now).forEach((startMin, n) => {
    for (const folge of folgen(stopps.length)) {
      let t = startMin; let hier = 0; let strecke = 0; let fahr = 0; let schlecht = 0; let warten = 0; let satt = -1; let spaetDran = 0;
      const halte = [];
      for (const i of folge) {
        const min = fahrzeit(km[hier][i + 1]) * faktor;
        strecke += km[hier][i + 1]; fahr += min; t += min;
        const mahl = stopps[i].typ === 'essen' && stopps[i].item.was !== 'Café';
        const frueh = mahl ? Math.max(t, satt) : t;
        const z = zeiten[i].zeiten;
        const da = z && z.filter(([, b]) => b >= frueh).sort((a, b) => a[0] - b[0])[0];
        const an = da ? Math.max(frueh, da[0]) : t;
        const dunkel = hell[i] && an > dunkelAb;
        const zu = Boolean(z) && !da;
        if (zu || dunkel) schlecht++;
        warten += an - t;
        // Abendessen lieber bis Viertel vor acht, zum Hof nicht erst in der Nacht.
        if (mahl) spaetDran += Math.max(0, an - 1185); else if (stopps[i].typ === 'hof') spaetDran += Math.max(0, an - 1200) * 0.5;
        halte.push({ i, ankunft: an, frei: an - t, offen: zu ? false : zeiten[i].sicher ? true : null, dunkel });
        const bleib = bleibt(stopps[i], an >= 990);
        halte[halte.length - 1].bleib = bleib;
        t = an + bleib;
        if (mahl) satt = t + 150;
        hier = i + 1;
      }
      const heim = fahrzeit(km[hier][0]) * faktor;
      const ende = t + heim;
      const spaet = Math.max(0, ende - (abends ? ZUHAUSE : 22 * 60));
      const kosten = schlecht * 1000 + spaet * 3 + strecke + warten * 0.25 + spaetDran * 0.4 + (ende - startMin) * 0.03 + n * 4;
      if (!best || kosten < best.kosten) best = { kosten, halte, km: strecke + km[hier][0], fahrMin: fahr + heim, startMin, ende, spaet, schlecht, spaetDran };
    }
  });
  return {
    stopps: best.halte.map((h) => {
      const { ankunft: _a, offen: _o, dunkel: _d, freiMin: _f, ...s } = stopps[h.i];
      return { ...s, ankunft: uhrText(h.ankunft), bleibMin: h.bleib, offen: h.offen, ...(h.dunkel ? { dunkel: true } : {}), ...(h.frei >= 20 ? { freiMin: Math.round(h.frei / 5) * 5 } : {}) };
    }),
    km: Math.round(best.km * 10) / 10, fahrMin: Math.round(best.fahrMin), startUhr: uhrText(best.startMin), ende: uhrText(best.ende), spaet: best.spaet > 0, schlecht: best.schlecht, spaetDran: best.spaetDran, kosten: best.kosten,
  };
}

const passtAllein = (start, s, tag, now) => { const r = rechneTag({ start, stopps: [s], tag, now }); return !r.schlecht && !r.spaet; };

/**
 * Was geht an diesem Tag? → { erleben, essen, einkaufen }, das Lohnendste zuerst, nur was dann offen hat.
 * `ort`: { hoefe, maerkte, ziele, einkehr }. `weg`: Kennungen, die schon verplant sind. `oft`: { Art oder Küche: wie oft schon im Plan }.
 */
export function ideen({ start, ort, tag, lust = LUST_ANFANG, weg = new Set(), oft = {}, now = new Date() }) {
  const abends = tag.modus === 'abend';
  const km = UMKREIS[tag.modus];
  const t12 = zeitpunkt(tag.datum, '12:00');
  const von = startZeiten(tag, now)[0];
  const arten = artenVon(lust);
  const abendArten = abendVon(lust);
  const rubriken = { erleben: [], essen: [], einkaufen: [] };
  const dazu = (wohin, typ, item, punkte, mehr = {}) => {
    if (punkte == null || weg.has(item.id)) return;
    const weit = luftKm(start, [item.lng, item.lat]);
    if (weit > km) return;
    const s = { typ, item, ...mehr };
    if (!passtAllein(start, s, tag, now)) return;
    const schon = oft[item.art] && typ === 'ziel' ? oft[item.art] * 1.5 : (item.kueche || [item.was]).reduce((n, k) => n + (oft[k] || 0), 0) * 1.2;
    rubriken[wohin].push({ ...s, punkte: punkte - schon, rang: punkte - schon - weit * KM_GEWICHT * (abends ? 2 : 1) });
  };
  for (const z of ort.ziele || []) {
    if (abends && (brauchtZeiten(z) || z.art === 'burg') && !fensterAm(z, t12)?.sicher) continue; // abends ohne bekannte Zeiten: sicher zu
    if (abends && z.art === 'museum' && /^24\/7$/.test(z.oeffnungszeiten || '')) continue; // Freigelände: nach Feierabend meist dunkel
    dazu('erleben', 'ziel', z, zielWert(z, arten, tag.datum));
  }
  for (const e of ort.einkehr || []) {
    if (e.art === 'abend') {
      if (!abendArten.has(e.was)) continue;
      const kino = ['Theater', 'Kino'].includes(e.was);
      const bekannt = fensterAm(e, t12)?.sicher;
      if (!kino && istFeiertag(t12) && !bekannt) continue;
      dazu('erleben', 'abend', e, (abends ? 3.2 : 1.5) + (bekannt ? 1 : 0) - (kino ? 0.6 : 0));
    } else {
      const f = fensterAm(e, t12);
      if (f?.zeiten.length) dazu('essen', 'essen', e, 1 + (e.punkte || 0) * 0.5 - (abends && e.was === 'Café' ? 3 : 0) - (f.sicher ? 0 : 0.5));
    }
  }
  for (const h of ort.hoefe || []) {
    if (h.art === 'holz') continue;
    const w = hofWert(h, tag.datum, von, abends ? ZUHAUSE : 1080);
    if (!w) continue;
    if (abends && !w.fest && h.art !== 'automat' && !fensterAm(h, t12)?.sicher) continue;
    dazu('einkaufen', 'hof', h, w.punkte, { gruende: w.gruende, fest: w.fest });
  }
  for (const m of ort.maerkte || []) {
    const f = fensterAm(m, t12);
    if (f?.sicher && f.zeiten.length) dazu('einkaufen', 'hof', m, 3.5, { gruende: [], fest: null });
  }
  for (const k of Object.keys(rubriken)) {
    const liste = [];
    for (const x of rubriken[k].sort((a, b) => b.rang - a.rang)) if (!liste.some((y) => y.item.id === x.item.id || (k !== 'essen' && gleich(x.item, y.item)))) liste.push(x);
    rubriken[k] = liste;
  }
  return rubriken;
}

/** Ein fertiger Vorschlag für einen Tag → Stopps (ohne Uhrzeiten). `mit`: { essen, einkaufen } */
export function vorschlag({ start, ort, tag, lust = LUST_ANFANG, mit = { essen: true, einkaufen: true }, weg = new Set(), oft = {}, now = new Date() }) {
  const i = ideen({ start, ort, tag, lust, weg, oft, now });
  const rechne = (stopps) => rechneTag({ start, stopps, tag, now });
  const wert = (stopps) => {
    const r = rechne(stopps);
    if (r.schlecht || r.spaet) return -Infinity;
    // Ein Feierabend soll mehr sein als Abendessen: Dafür darf es auch ein Stück weiter sein.
    const schoen = tag.modus === 'abend' && stopps.some((s) => s.typ === 'ziel' || s.typ === 'abend') ? 5 : 0;
    return schoen + stopps.reduce((n, s) => n + s.punkte, 0) - r.km * KM_GEWICHT * (tag.modus === 'abend' ? 1.6 : 1) - r.stopps.reduce((n, s) => n + (s.freiMin || 0), 0) * 0.02 - r.spaetDran * 0.03;
  };
  let basis = [[]];
  if (tag.modus === 'tag') {
    // Der Tag selbst wie eine Genussroute: ein Erzeuger, zwei Ziele. Nur, was die Ideen auch für offen halten.
    const alle = new Map([...i.erleben, ...i.einkaufen].map((s) => [s.item.id, s]));
    const mitBonus = (x) => ({ ...x, bonus: (x.bonus || 0) - (oft[x.art] || 0) * 1.5 });
    const plan = planeTag({
      start, datum: tag.datum, dauer: startZeiten(tag, now)[0] > 720 ? 'halb' : 'tag', now, interessen: artenVon(lust),
      mix: { hoefe: mit.einkaufen ? 1 : 0, ziele: 2, km: UMKREIS.tag, umweg: 60 },
      hoefe: mit.einkaufen ? (ort.hoefe || []).filter((h) => alle.has(h.id)) : [], ziele: (ort.ziele || []).filter((z) => alle.has(z.id)).map(mitBonus),
    });
    const stopps = plan.stopps.map((s) => alle.get(s.item.id));
    // Ist an dem Tag Wochenmarkt und kein Hof passt, geht es dorthin.
    if (mit.einkaufen && !stopps.some((s) => s.typ === 'hof') && i.einkaufen[0]) stopps.push(i.einkaufen[0]);
    if (!stopps.some((s) => s.typ !== 'hof') && i.erleben[0]) stopps.push(i.erleben[0]);
    basis = [stopps];
    for (let n = stopps.length - 1; n > 0; n--) basis.push(stopps.slice(0, n)); // passt das Essen sonst nicht hinein
  } else {
    const los = mit.einkaufen ? [null, ...i.einkaufen.slice(0, 3)] : [null];
    basis = [null, ...i.erleben.slice(0, 10)].flatMap((e) => los.map((h) => [e, h].filter(Boolean)));
  }
  // Essen dort, wo man ohnehin vorbeikommt: die besten, dazu die nächsten an jedem Stopp.
  const essen = mit.essen ? [...new Set([...i.essen.slice(0, 10), ...basis[0].flatMap((s) => [...i.essen].sort((a, b) => nah(a, s) - nah(b, s)).slice(0, 4))])] : [];
  let best = { wert: -Infinity, stopps: [] };
  for (const b of basis) {
    for (const e of essen.length ? [...essen, null] : [null]) {
      const stopps = e ? [...b, e] : b;
      if (!stopps.length) continue;
      const w = wert(stopps);
      if (w > best.wert) best = { wert: w, stopps };
    }
    if (tag.modus === 'tag' && best.stopps.length) break;
  }
  return best.stopps;
}
const nah = (a, b) => luftKm([a.item.lng, a.item.lat], [b.item.lng, b.item.lat]);

/** Alle Tage auf einmal, ohne etwas doppelt zu nehmen. `tage`: [{ datum, modus, ab }] → [[Stopps], …] */
export function planeAlle({ tage, ...o }) {
  const weg = new Set(o.weg || []);
  const oft = {};
  return tage.map((tag) => {
    const stopps = vorschlag({ ...o, tag, weg, oft });
    zaehle(stopps, weg, oft);
    return stopps;
  });
}
function zaehle(stopps, weg, oft) {
  for (const s of stopps) {
    weg.add(s.item.id);
    for (const k of s.typ === 'ziel' ? [s.item.art] : s.item.kueche || [s.item.was]) if (k) oft[k] = (oft[k] || 0) + 1;
  }
}
/** Was ist an den anderen Tagen schon verplant? */
export function verplant(tage, ausser = -1) {
  const weg = new Set();
  const oft = {};
  tage.forEach((t, i) => { if (i !== ausser) zaehle(t.stopps, weg, oft); });
  return { weg, oft };
}

/** Grober Streckenzug für die Spritsuche, solange die echte Strecke fehlt. */
export const grobeStrecke = (start, stopps) => [start, ...stopps.map((s) => [s.item.lng, s.item.lat]), start];

/**
 * Die Tankstelle, die sich wirklich lohnt: Im Urlaub und am Feierabend zählt auch die Zeit, jeder Umweg-Kilometer deshalb
 * 30 Cent zusätzlich. Weiter als 8 km Umweg nur, wenn es näher gar keine gibt.
 */
export function besteTanke(stationen) {
  const alle = stationen.filter((s) => s.price > 0 && Number.isFinite(s.lat) && Number.isFinite(s.total));
  const nahe = alle.filter((s) => (s.detourKm || 0) <= 8);
  const wert = (s) => s.total + (s.detourKm || 0) * 0.3;
  return (nahe.length ? nahe : alle).sort((a, b) => wert(a) - wert(b))[0] || null;
}

/** Was die Fahrten kosten → { km, liter, euro }. */
export function bedarf(tage, auto, preis) {
  const km = tage.reduce((n, t) => n + (t.stopps.length ? t.route?.distanceKm ?? t.plan?.km ?? 0 : 0), 0);
  const liter = (km * (auto?.consumption || 6.5)) / 100;
  return { km: Math.round(km), liter: Math.round(liter), euro: preis ? Math.round(liter * preis) : null };
}

// ---------- Auf dem Gerät merken ----------

const FELD_ITEM = ['id', 'name', 'art', 'was', 'lat', 'lng', 'kueche', 'oeffnungszeiten', 'offenesEnde', 'website', 'telefon', 'adresse', 'ort', 'wiki', 'zahlung', 'eingetragen', 'preis'];
const schlank = ({ typ, item }) => ({ typ, item: Object.fromEntries(FELD_ITEM.filter((k) => item[k] != null).map((k) => [k, item[k]])) });
/** Ohne den GPS-Standort: Der wird beim Öffnen neu bestimmt. */
export function packe({ art, ab, lust, mit, start, tage }) {
  return {
    art, ab, lust, mit, ort: start.gps ? { gps: true } : { label: start.label, coord: start.coord },
    tage: tage.map((t) => ({ datum: t.datum, modus: t.modus, stopps: t.stopps.map(schlank) })),
  };
}
const TYPEN = ['hof', 'ziel', 'essen', 'abend', 'tanken'];
/** Gemerkten Plan prüfen, vergangene Tage weglassen. null, wenn nichts übrig ist. */
export function entpacke(roh, now = new Date()) {
  if (!roh || !['urlaub', 'dienst'].includes(roh.art) || !Array.isArray(roh.tage) || !roh.ort) return null;
  const zahl = (x) => typeof x === 'number' && Number.isFinite(x);
  if (!roh.ort.gps && !(Array.isArray(roh.ort.coord) && roh.ort.coord.length === 2 && roh.ort.coord.every(zahl))) return null;
  const tage = roh.tage.filter((t) => istDatum(t?.datum) && t.datum >= iso(now)).slice(0, TAGE_MAX).map((t) => ({
    datum: t.datum, modus: t.modus === 'tag' ? 'tag' : 'abend',
    stopps: (Array.isArray(t.stopps) ? t.stopps : []).filter((s) => TYPEN.includes(s?.typ) && s.item?.id && s.item.name && zahl(s.item.lat) && zahl(s.item.lng)).slice(0, STOPPS_MAX),
  }));
  if (!tage.length) return null;
  return { art: roh.art, ab: /^\d\d:\d\d$/.test(roh.ab || '') ? roh.ab : '17:30', lust: gueltigeLust(roh.lust), mit: { essen: roh.mit?.essen !== false, einkaufen: roh.mit?.einkaufen !== false, tanken: roh.mit?.tanken !== false }, ort: roh.ort, tage };
}
/** Frische Öffnungszeiten an gemerkte Stopps. */
export function frischeAuf(tage, ort) {
  const neu = new Map([...(ort.hoefe || []), ...(ort.maerkte || []), ...(ort.ziele || []), ...(ort.einkehr || [])].map((x) => [x.id, x]));
  return tage.map((t) => ({ ...t, stopps: t.stopps.map((s) => ({ ...s, item: neu.get(s.item.id) || s.item })) }));
}
export const artWort = (s) => s.item.was || ARTEN[s.item.art]?.label || '';
