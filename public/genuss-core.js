// Genussroute: Ausflug für einen halben Tag, einen Tag oder ein Wochenende ab Standort oder Wunschort.
// Verbindet 2–4 besondere Hofläden (Specials, Hoffeste, eigene Preisliste, Bio …) mit Unternehmungen
// in der Nähe (Aussicht, Burg, Museum, See, Natur) zu einer Rundfahrt mit Uhrzeiten.
// Rechenteil ohne DOM, damit testbar. Keine Handelsketten, keine kommerziellen Freizeitketten.
import { besonderheit, fensterAm, ROAD_FACTOR } from './hof-core.js';
import { istFeiertag } from './hof-maerkte.js';
import { festeAnTagen } from './hof-feste.js';
import { heute } from './hof-specials.js';
import { REGIONEN, jetztDort } from './regionen.js';
import { ladenBonus } from './laden-core.js';
import { ausserSaison, kinderInfo } from './kinder-core.js';

export const ARTEN = {
  aussicht: { label: 'Aussicht', icon: '🏞️', minuten: 25 },
  burg: { label: 'Burg & Schloss', icon: '🏰', minuten: 60 },
  museum: { label: 'Museum', icon: '🏛️', minuten: 75 },
  wasser: { label: 'See & Wasser', icon: '🌊', minuten: 45 },
  natur: { label: 'Natur & Wandern', icon: '🥾', minuten: 75 },
  park: { label: 'Park & Garten', icon: '🌳', minuten: 60 },
  kurios: { label: 'Besonderes', icon: '✨', minuten: 40 },
  // `wunsch`: nur, wenn man es ausdrücklich auswählt.
  tiere: { label: 'Tierpark', icon: '🦌', minuten: 120, wunsch: true },
  action: { label: 'Action', icon: '🧗', minuten: 120, wunsch: true },
  kinder: { label: 'Für Kinder', icon: '🎠', minuten: 90, wunsch: true },
};

// Umkreis, Zahl der Höfe und Ausflugsziele, Zeitrahmen und höchste Fahrzeit je Tag (Minuten), mögliche Startzeiten (die erste ist die übliche).
export const DAUER = {
  halb: { label: 'Halber Tag', km: 15, hoefe: 2, ziele: 1, minuten: 270, fahren: 100, startUhr: ['13:00', '10:00', '09:00'], tage: 1 },
  tag: { label: 'Ganzer Tag', km: 25, hoefe: 3, ziele: 2, minuten: 510, fahren: 180, startUhr: ['10:00', '09:00'], tage: 1 },
  wochenende: { label: 'Wochenende', km: 35, hoefe: 4, ziele: 2, minuten: 510, fahren: 180, startUhr: ['10:00', '09:00'], tage: 2 },
};

export const HOF_MINUTEN = 25;
export const AUTOMAT_MINUTEN = 10;
export const FEST_MINUTEN = 90;
export const PAUSE_MINUTEN = 45;
export const KMH_LAND = 45; // Landstraße und Dörfer
const KMH_WEIT = 75; // der Teil einer Etappe über 20 km (Bundesstraße, Autobahn)
const WARTEN_MAX = 20; // so lange darf man vor der Tür stehen, bis geöffnet wird
const FEIERABEND = 21 * 60; // „heute“: spätestens dann wieder zu Hause
const MAX_KANDIDATEN_HOF = 10;
const MAX_KANDIDATEN_ZIEL = 14;
const KM_GEWICHT = 0.12; // ein Punkt Besonderheit ist etwa 8 km Fahrt wert
const ABSTAND_KM = 1; // zwei Stopps direkt nebeneinander sind kein Ausflug
// Höchstens so viele je Tag: ein Automat ist schnell erledigt, und wer fährt, probiert nicht bei drei Winzern.
const JE_TAG = { automat: 1, getraenke: 1, imkerei: 1, manufaktur: 2 };

export function luftKm([lon1, lat1], [lon2, lat2]) {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2
    + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}
const pos = (x) => [x.lng, x.lat];
// „Hof ZickZack“ und „Zickzack Hof“ sind derselbe Betrieb.
const wortlaut = (n) => String(n).toLowerCase().split(/[^\p{L}\d]+/u).filter(Boolean).sort().join(' ');
export const gleich = (a, b) => luftKm(pos(a), pos(b)) < ABSTAND_KM || (a.name !== 'Hofautomat' && wortlaut(a.name) === wortlaut(b.name));

// Datum + Uhrzeit als lokale Zeit (der Nutzer ist in Deutschland).
export function zeitpunkt(datum, uhr) {
  return new Date(`${datum}T${uhr}:00`);
}
export const minutenVon = (uhr) => { const [h, m] = uhr.split(':').map(Number); return h * 60 + m; };
export const uhrText = (min) => `${String(Math.floor(Math.round(min) / 60) % 24).padStart(2, '0')}:${String(Math.round(min) % 60).padStart(2, '0')}`;

// Sonnenuntergang in Minuten ab Mitternacht (Ortszeit des Geräts), auf wenige Minuten genau.
export function sonnenuntergang(datum, [lng, lat]) {
  const d = zeitpunkt(datum, '12:00');
  const tag = Math.round((d - new Date(d.getFullYear(), 0, 1, 12)) / 86400000);
  const g = (2 * Math.PI * tag) / 365;
  const r = Math.PI / 180;
  const gleichung = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dekl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g);
  const c = Math.cos(90.833 * r) / (Math.cos(lat * r) * Math.cos(dekl)) - Math.tan(lat * r) * Math.tan(dekl);
  const winkel = Math.acos(Math.max(-1, Math.min(1, c))) / r;
  return Math.round(720 - 4 * (lng - winkel) - gleichung - d.getTimezoneOffset());
}

// Ausflugstage: heute, nächster Samstag, nächster Sonntag oder ein Datum „2027-01-09“; Wochenende = nächster Sa + So.
export function ausflugTage(wann, now = new Date()) {
  const d = heute(now);
  const tag = new Date(`${d}T12:00:00Z`).getUTCDay();
  const plus = (n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const bisSa = (6 - tag + 7) % 7; // heute Samstag → 0
  if (wann === 'wochenende') return tag === 0 ? [d] : [plus(bisSa), plus(bisSa + 1)];
  if (/^\d{4}-\d\d-\d\d$/.test(wann)) return [wann];
  if (wann === 'samstag') return [plus(bisSa)];
  if (wann === 'sonntag') return [plus((7 - tag) % 7)];
  return [d];
}

// Hat der Betrieb an dem Tag zu? null = unbekannt.
export function amTagZu(oh, datum) {
  const f = fensterAm(oh, zeitpunkt(datum, '12:00'));
  return f && (f.sicher || !f.zeiten.length) ? !f.zeiten.length : null;
}

// Wie lohnend ist ein Hof für diesen Ausflug? → { punkte, gruende, fest } oder null (an dem Tag nicht sinnvoll).
// `von`/`bis`: Zeitrahmen des Tages in Minuten.
export function hofWert(h, datum, von = 600, bis = 1080) {
  const b = besonderheit(h, zeitpunkt(datum, '11:00'));
  let punkte = b.punkte - (b.offen === true ? 2 : 0) + (h.bonus || 0) + ladenBonus(h);
  // Ob offen ist, steht am Stopp mit der Ankunftszeit.
  const gruende = b.gruende.filter((g) => g !== 'jetzt offen');
  const fest = festeAnTagen(h, [datum])[0] || null;
  if (fest) return { punkte: punkte + 8, gruende: [`🎪 ${fest.titel}`, ...gruende], fest };
  const tag = zeitpunkt(datum, '12:00');
  const f = fensterAm(h, tag);
  const automat = h.art === 'automat';
  if (automat) punkte -= 1.5;
  if (f && !(istFeiertag(tag) && !f.sicher)) {
    if (!f.zeiten.some(([a, e]) => Math.min(e, bis) - Math.max(a, von) >= 30)) return null;
    punkte += 2;
  } else if (!automat) {
    // Zeiten unbekannt: an Feiertagen steht man meist vor verschlossener Tür, sonntags oft.
    if (istFeiertag(tag)) return null;
    punkte -= tag.getDay() === 0 ? 1.5 : 0.5;
  }
  return { punkte, gruende, fest: null };
}

const DRAUSSEN = new Set(['aussicht', 'wasser', 'natur', 'park', 'kurios', 'tiere']);
export const draussen = (z) => (z.art === 'kinder' ? !kinderInfo(z)?.drinnen : DRAUSSEN.has(z.art) || Boolean(z.saison));
// Hier steht man ohne Öffnungszeiten vielleicht vor verschlossener Tür.
export const brauchtZeiten = (z) => ['museum', 'tiere', 'action'].includes(z.art) || (z.art === 'kinder' && !kinderInfo(z)?.frei);

export function zielWert(z, interessen, datum = null) {
  if (interessen ? !interessen.has(z.art) : ARTEN[z.art]?.wunsch) return null;
  // Aussichtspunkte und Seen haben selten einen eigenen Artikel, lohnen sich aber.
  let wert = 2 + (z.bekannt || 0) + ({ burg: 0.5, aussicht: 1, wasser: 0.5 }[z.art] || 0) + (z.bonus || 0) + ladenBonus(z);
  if (datum && ausserSaison(z, zeitpunkt(datum, '12:00').getMonth())) return null;
  if (brauchtZeiten(z) && datum) {
    const tag = zeitpunkt(datum, '12:00');
    const zu = amTagZu(z, datum);
    if (zu === true) return null;
    // Eingetragene Zeiten vergessen bei Minigolf und Kletterwald oft die Winterpause: lieber zuerst etwas Drinnen.
    const winter = z.saison && [10, 11, 0, 1, 2].includes(tag.getMonth());
    if (winter) wert -= 4;
    if (zu === null) {
      if (winter) return null;
      if (istFeiertag(tag) || (tag.getMonth() === 11 && [24, 31].includes(tag.getDate()))) return null;
      wert -= 1.5;
    }
  }
  return wert;
}

function* teilmengen(arr, k, startAt = 0, prefix = []) {
  if (prefix.length === k) { yield prefix; return; }
  for (let i = startAt; i < arr.length; i++) yield* teilmengen(arr, k, i + 1, [...prefix, arr[i]]);
}
const FOLGEN = new Map();
function folgen(n) {
  if (!FOLGEN.has(n)) {
    const bau = (rest) => (rest.length ? rest.flatMap((x) => bau(rest.filter((y) => y !== x)).map((f) => [x, ...f])) : [[]]);
    FOLGEN.set(n, bau([...Array(n).keys()]));
  }
  return FOLGEN.get(n);
}

// Billigste Stelle, um einen Punkt in die Rundfahrt einzufügen → { extraKm, index }.
export function einfuegen(start, reihenfolge, punkt) {
  const kette = [start, ...reihenfolge.map(pos), start];
  let best = { extraKm: Infinity, index: 0 };
  for (let i = 0; i < kette.length - 1; i++) {
    const extra = (luftKm(kette[i], punkt) + luftKm(punkt, kette[i + 1]) - luftKm(kette[i], kette[i + 1])) * ROAD_FACTOR;
    if (extra < best.extraKm) best = { extraKm: extra, index: i };
  }
  return best;
}

export const aufenthalt = (st) => {
  if (st.typ === 'hof') return st.fest ? FEST_MINUTEN : st.item.art === 'automat' ? AUTOMAT_MINUTEN : HOF_MINUTEN;
  return (st.item.art === 'kinder' && kinderInfo(st.item)?.minuten) || ARTEN[st.item.art]?.minuten || 45;
};
export const fahrzeit = (km) => (Math.min(km, 20) / KMH_LAND + Math.max(0, km - 20) / KMH_WEIT) * 60;

// Alles, was sich beim Durchrechnen vieler Reihenfolgen nicht ändert: Entfernungen, Zeitfenster, Aufenthalte.
function vorbereiten(start, stopps, datum, faktor) {
  const punkte = [start, ...stopps.map((s) => pos(s.item))];
  const tag = zeitpunkt(datum, '12:00');
  return {
    km: punkte.map((a) => punkte.map((b) => luftKm(a, b) * ROAD_FACTOR)),
    faktor,
    dunkel: sonnenuntergang(datum, start) - 10,
    bleib: stopps.map(aufenthalt),
    fenster: stopps.map((s) => {
      if (s.fest) return null;
      const f = fensterAm(s.item, tag);
      return f && (f.sicher || !f.zeiten.length) ? f.zeiten : null;
    }),
    draussen: stopps.map((s) => s.typ === 'ziel' && draussen(s.item)),
  };
}

// Eine Reihenfolge durchrechnen. `pause`: mittags 45 Minuten, vor dem ersten Stopp ab etwa 12 Uhr.
function ablauf(v, folge, startMin, mitPause) {
  let t = startMin;
  let hier = 0;
  let km = 0;
  let fahrMin = 0;
  let zu = 0;
  let pause = !mitPause;
  const halte = [];
  for (const i of folge) {
    const leg = v.km[hier][i + 1];
    km += leg;
    const min = fahrzeit(leg) * v.faktor;
    fahrMin += min;
    let pauseUm = null;
    if (!pause && halte.length && t + min / 2 >= 11 * 60 + 45) { pauseUm = t; t += PAUSE_MINUTEN; pause = true; }
    t += min;
    const f = v.fenster[i];
    let offen = null;
    if (f) {
      const da = f.find(([a, b]) => t >= a - WARTEN_MAX && t + Math.min(v.bleib[i], 20) <= b);
      offen = Boolean(da);
      if (da && t < da[0]) t = da[0];
    }
    const dunkel = v.draussen[i] && t > v.dunkel;
    if (offen === false || dunkel) zu++;
    halte.push({ i, ankunft: t, offen, dunkel, pauseUm });
    t += v.bleib[i];
    hier = i + 1;
  }
  const leg = v.km[hier][0];
  const heim = fahrzeit(leg) * v.faktor;
  return { halte, km: km + leg, fahrMin: fahrMin + heim, ende: t + heim, zu };
}

// Beste Reihenfolge und Startzeit für feste Stopps: erst möglichst überall offen und hell, dann kurze Wege.
function besterAblauf(start, stopps, datum, starts, { faktor = 1, maxMinuten = Infinity, pause = false } = {}) {
  const v = vorbereiten(start, stopps, datum, faktor);
  let best = null;
  // Bis 6 Stopps alle Reihenfolgen; darüber (nur sehr volle Geschenke) die gegebene.
  const alle = stopps.length <= 6 ? folgen(stopps.length) : [[...stopps.keys()], [...stopps.keys()].reverse()];
  starts.forEach((startMin, n) => {
    for (const folge of alle) {
      const a = ablauf(v, folge, startMin, pause);
      const zuLang = Math.max(0, a.ende - startMin - maxMinuten);
      const kosten = a.zu * 1000 + zuLang + a.km + (a.ende - startMin) * 0.05 + n * 3;
      if (!best || kosten < best.kosten) best = { ...a, kosten, startMin, zuLang };
    }
  });
  return best;
}

function alsPlan(a, stopps, datum) {
  const liste = a.halte.map((h) => ({
    ...stopps[h.i], ankunft: uhrText(h.ankunft), bleibMin: aufenthalt(stopps[h.i]), offen: h.offen,
    ...(h.dunkel ? { dunkel: true } : {}), ...(h.pauseUm != null ? { pauseUm: uhrText(h.pauseUm) } : {}),
  }));
  return {
    stopps: liste, km: Math.round(a.km * 10) / 10, fahrMin: Math.round(a.fahrMin), startUhr: uhrText(a.startMin), ende: uhrText(a.ende),
    gesamtMin: Math.round(a.ende - a.startMin), datum,
  };
}

// Mögliche Startzeiten in Minuten. Für heute nie in der Vergangenheit: frühestens in einer Viertelstunde.
function startzeiten(d, datum, now) {
  const normal = d.startUhr.map(minutenVon);
  if (datum !== heute(now)) return normal;
  const frueh = Math.ceil((now.getHours() * 60 + now.getMinutes() + 15) / 15) * 15;
  const rest = normal.filter((m) => m >= frueh);
  return rest.length ? rest : [frueh];
}

// Plant einen Ausflugstag. `start` = [lng, lat]. `ausschluss` = Ids, die nicht in Frage kommen (schon verplant, nicht erreichbar).
// `mix` = andere Zahl der Höfe und Ziele oder anderer Umkreis { hoefe, ziele, km }, `umweg` = Umweg in km, den ein einzelnes
// Ziel kosten darf (sonst so viel wie `km`).
// `faktor` = echte Fahrzeit geteilt durch die geschätzte, wenn die Strecke schon einmal berechnet wurde.
export function planeTag({ start, hoefe = [], ziele = [], datum, dauer = 'tag', interessen = null, hofArten = null, ausschluss = new Set(), faktor = 1, mix = null, now = new Date() }) {
  const d = { ...(DAUER[dauer] || DAUER.tag), ...mix };
  let best = null;
  startzeiten(d, datum, now).forEach((startMin, n) => {
    const plan = planeAb({ start, hoefe, ziele, datum, d, interessen, hofArten, ausschluss, faktor, startMin, now });
    if (plan && (!best || plan.wert - n > best.wert)) best = { ...plan, wert: plan.wert - n };
  });
  return best ? alsPlan(best.ablauf, best.stopps, datum) : { stopps: [], km: 0, fahrMin: 0, datum, leer: true };
}

function planeAb({ start, hoefe, ziele, datum, d, interessen, hofArten, ausschluss, faktor, startMin, now }) {
  const maxMinuten = datum === heute(now) ? Math.min(d.minuten, FEIERABEND - startMin) : d.minuten;
  if (maxMinuten < 60) return null;
  const bis = startMin + maxMinuten;
  const jeArt = {};
  const hofKand = hoefe
    .filter((h) => !ausschluss.has(h.id) && passtArt(h, hofArten) && luftKm(start, pos(h)) <= d.km)
    .map((h) => ({ typ: 'hof', item: h, ...(hofWert(h, datum, startMin, bis) || { punkte: null }) }))
    .filter((x) => x.punkte !== null)
    .map((x) => ({ ...x, rang: x.punkte - luftKm(start, pos(x.item)) * KM_GEWICHT }))
    .sort((a, b) => b.rang - a.rang)
    .filter((x) => { const art = x.item.art; jeArt[art] = (jeArt[art] || 0) + 1; return !JE_TAG[art] || jeArt[art] <= JE_TAG[art] + 1; })
    .slice(0, MAX_KANDIDATEN_HOF);
  const dunkel = sonnenuntergang(datum, start) - 10;
  const zielKand = ziele
    .filter((z) => !ausschluss.has(z.id) && luftKm(start, pos(z)) <= d.km && !(draussen(z) && startMin >= dunkel))
    .map((z) => ({ typ: 'ziel', item: z, punkte: zielWert(z, interessen, datum) }))
    .filter((x) => x.punkte !== null)
    .sort((a, b) => b.punkte - a.punkte)
    .slice(0, MAX_KANDIDATEN_ZIEL);
  const pause = startMin <= 11 * 60 + 30 && bis >= 14 * 60;
  const gesperrt = new Set();
  let maxZiele = d.ziele;
  let maxHoefe = d.hoefe;
  // Auswählen, durchrechnen, Unpassendes (bei Ankunft zu, dunkel, zu lang) sperren und neu auswählen.
  for (let runde = 0; runde < 20; runde++) {
    const stopps = waehle(start, hofKand.filter((x) => !gesperrt.has(x.item.id)), zielKand.filter((x) => !gesperrt.has(x.item.id)), d, maxHoefe, maxZiele);
    if (!stopps.length) return null;
    const a = besterAblauf(start, stopps, datum, [startMin], { faktor, maxMinuten, pause });
    if (a.zu) {
      a.halte.filter((h) => h.offen === false || h.dunkel).forEach((h) => gesperrt.add(stopps[h.i].item.id));
      continue;
    }
    if (a.fahrMin > d.fahren && stopps.length > 2) {
      // Zu viel im Auto: den Stopp streichen, der den größten Umweg macht.
      const ohne = stopps.map((s, i) => besterAblauf(start, stopps.filter((_, j) => j !== i), datum, [startMin], { faktor }).fahrMin);
      gesperrt.add(stopps[ohne.indexOf(Math.min(...ohne))].item.id);
      continue;
    }
    if (a.zuLang > 0) {
      const z = stopps.filter((s) => s.typ === 'ziel').length;
      if (stopps.length === 1) gesperrt.add(stopps[0].item.id);
      else if (z > 1 || (z === 1 && stopps.length <= 2)) maxZiele = z - 1;
      else maxHoefe = stopps.length - z - 1;
      continue;
    }
    return { stopps, ablauf: a, wert: stopps.reduce((s, x) => s + x.punkte, 0) - a.km * KM_GEWICHT };
  }
  return null;
}

// Zwei Schwimmbäder oder zwei Tierparks an einem Tag sind kein Ausflug.
const gruppe = (x) => (x.typ === 'hof' ? null : kinderInfo(x.item)?.gruppe);

// Höfe mit dem besten Verhältnis aus Besonderheit und Weg, dann Ausflugsziele mit wenig Umweg und möglichst verschiedener Art.
function waehle(start, hofKand, zielKand, d, maxHoefe, maxZiele) {
  let auswahl = [];
  let best = null;
  for (let k = Math.min(maxHoefe, hofKand.length); k > 0 && !best; k--) {
    for (const set of teilmengen(hofKand, k)) {
      const n = {};
      if (set.some((x) => (n[x.item.art] = (n[x.item.art] || 0) + 1) > (JE_TAG[x.item.art] || k))) continue;
      if (set.some((a, i) => set.some((b, j) => j > i && gleich(a.item, b.item)))) continue;
      const v = set.map((x) => pos(x.item));
      const km = [start, ...v];
      let weg = Infinity;
      for (const f of folgen(k)) {
        let s = luftKm(start, km[f[k - 1] + 1]);
        f.forEach((i, j) => { s += luftKm(j ? km[f[j - 1] + 1] : start, km[i + 1]); });
        if (s < weg) { weg = s; set.folge = f; }
      }
      const wert = set.reduce((s, x) => s + x.punkte, 0) - weg * ROAD_FACTOR * KM_GEWICHT;
      if (!best || wert > best.wert) best = { wert, set };
    }
  }
  if (best) auswahl = best.set.folge.map((i) => best.set[i]);
  // Gibt es an dem Tag zu wenige Höfe, füllen Ausflugsziele auf (höchstens zwei mehr als sonst).
  const ziel = maxZiele && Math.min(maxZiele + Math.max(0, maxHoefe - auswahl.length), maxZiele + 2);
  const arten = new Set();
  for (let n = 0; n < ziel; n++) {
    let bestes = null;
    for (const x of zielKand) {
      if (gruppe(x) && auswahl.some((s) => gruppe(s) === gruppe(x))) continue;
      if (auswahl.some((s) => s.item.id === x.item.id || luftKm(pos(s.item), pos(x.item)) < 0.3)) continue;
      const ins = einfuegen(start, auswahl.map((s) => s.item), pos(x.item));
      if (ins.extraKm > (d.umweg ?? d.km)) continue;
      const w = x.punkte - ins.extraKm * KM_GEWICHT - (arten.has(x.item.art) ? 2 : 0);
      if (!bestes || w > bestes.w) bestes = { w, x, ins };
    }
    if (!bestes) break;
    arten.add(bestes.x.item.art);
    auswahl.splice(bestes.ins.index, 0, bestes.x);
  }
  return auswahl;
}

// Erzeuger-Arten, die man sich wünschen kann. Selbst Eingetragenes mit unbekannter Art zählt als Hofladen.
// Brennholz-Betriebe sind kein Ausflugsziel.
const passtArt = (h, arten) => h.art !== 'holz' && (!arten || arten.has(HOF_ARTEN.includes(h.art) ? h.art : 'hofladen'));
export const HOF_ARTEN = ['hofladen', 'automat', 'imkerei', 'manufaktur', 'getraenke'];

// Was an dem Tag sonst noch offen (oder draußen und frei zugänglich) ist: zum Dazunehmen oder Tauschen.
// → [{ typ, item, punkte, gruende, fest }], die lohnendsten nahe der Tour zuerst, höchstens `max` je Sorte.
export function weitereVorschlaege({ start, hoefe = [], ziele = [], plan, dauer = 'tag', interessen = null, hofArten = null, ausschluss = new Set(), max = 4, um = start }) {
  const d = DAUER[dauer] || DAUER.tag;
  const von = plan.startUhr ? minutenVon(plan.startUhr) : 600;
  const bis = von + d.minuten;
  const drin = plan.stopps.map((s) => s.item);
  const frei = (x) => !ausschluss.has(x.id) && luftKm(um, pos(x)) <= d.km && !drin.some((y) => y.id === x.id || gleich(x, y));
  const dunkel = sonnenuntergang(plan.datum, start) - 10;
  const sortiert = (liste) => {
    const out = [];
    const mitWeg = liste.filter((x) => x.punkte != null)
      .map((x) => ({ ...x, rang: x.punkte - einfuegen(start, drin, pos(x.item)).extraKm * KM_GEWICHT }))
      .sort((a, b) => b.rang - a.rang);
    for (const x of mitWeg) if (out.length < max && !out.some((y) => gleich(x.item, y.item))) out.push(x);
    return out;
  };
  return [
    ...sortiert(hoefe.filter((h) => frei(h) && passtArt(h, hofArten)).map((item) => ({ typ: 'hof', item, ...hofWert(item, plan.datum, von, bis) }))),
    ...sortiert(ziele.filter((z) => frei(z) && !(draussen(z) && von >= dunkel)).map((item) => ({ typ: 'ziel', item, punkte: zielWert(item, interessen, plan.datum) }))),
  ];
}

// Öffnungszeiten an genau diesem Tag: „10–12:30 und 14–18 Uhr“, „rund um die Uhr“, „geschlossen“ oder ''.
export function zeitenAm(oh, datum) {
  const f = fensterAm(oh, zeitpunkt(datum, '12:00'));
  if (!f || (!f.sicher && f.zeiten.length)) return '';
  if (!f.zeiten.length) return 'geschlossen';
  if (f.zeiten.some(([a, b]) => a === 0 && b >= 1439)) return 'rund um die Uhr';
  const uhr = (m) => `${Math.floor(m / 60)}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''}`;
  return `${f.zeiten.map(([a, b]) => `${uhr(a)}–${uhr(b)}`).join(' und ')} Uhr`;
}

// Der Stopp, der am weitesten vom Start weg liegt.
export const fernster = (start, stopps) => [...stopps].sort((a, b) => luftKm(start, pos(b.item)) - luftKm(start, pos(a.item)))[0];

// Feste Stopps (geschenkter Ausflug) an einem Tag: beste Reihenfolge und Startzeit, nichts fällt weg.
// Was dann zu hat, ist am Stopp gekennzeichnet (offen === false).
export function planeStopps({ start, stopps, datum, dauer = 'tag', faktor = 1, now = new Date() }) {
  const d = DAUER[dauer] || DAUER.tag;
  const mitFest = stopps.map((s) => ({ ...s, fest: s.typ === 'hof' ? festeAnTagen(s.item, [datum])[0] || null : null }));
  const starts = startzeiten(d, datum, now);
  return alsPlan(besterAblauf(start, mitFest, datum, starts, { faktor, pause: starts[0] <= 11 * 60 + 30 && mitFest.length > 1 }), mitFest, datum);
}

// Ganzer Ausflug: ein oder zwei Tage (Wochenende ohne doppelte Stopps).
export function planeGenussroute({ start, hoefe, ziele, wann = 'heute', dauer = 'tag', interessen = null, hofArten = null, ausschluss: nicht = [], faktoren = [], now = new Date() }) {
  const tage = dauer === 'wochenende' ? ausflugTage('wochenende', now) : ausflugTage(wann, now).slice(0, 1);
  const ausschluss = new Set(nicht);
  return tage.map((datum, i) => {
    const tag = planeTag({ start, hoefe, ziele, datum, dauer, interessen, hofArten, ausschluss, faktor: faktoren[i] || 1, now });
    for (const s of tag.stopps) ausschluss.add(s.item.id);
    return tag;
  });
}

// Regionale Spezialitäten rund um den Startort (siehe regionen.js): passt zum Einkauf beim Hof.
export function regionenBei(start, km, { now = new Date(), regionen = REGIONEN } = {}) {
  return regionen
    .map((r) => ({ region: r, dinge: jetztDort(r, now), abstand: luftKm(start, [r.lng, r.lat]) - r.km }))
    .filter((x) => x.abstand <= km)
    .sort((a, b) => a.abstand - b.abstand)
    .filter((x) => x.dinge.length)
    .slice(0, 3);
}

// Live-Fahrt: Stopps der Genussroute auf einer (neu berechneten) Strecke einordnen, der Reihe nach.
// `locate(point, track, hintIdx)` aus live-core.js. Liefert dieselben Stopps mit routeKm.
export function stoppsEinordnen(stopps, track, locate) {
  let idx = 0;
  return stopps.map((s) => {
    // Nur ab dem vorigen Stopp suchen, sonst könnte die Reihenfolge durcheinandergeraten.
    const r = locate([s.lng, s.lat], { ...track, coords: track.coords.slice(idx), cum: track.cum.slice(idx) });
    idx = Math.min(idx + r.idx, track.coords.length - 2);
    return { ...s, routeKm: r.routeKm };
  });
}
