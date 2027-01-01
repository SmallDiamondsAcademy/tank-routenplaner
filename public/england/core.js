// Goldroute England: Rechenteil ohne DOM, damit testbar. Oberfläche auf Englisch, Kommentare wie im übrigen Projekt auf Deutsch.
// Alles wird auf dem Gerät gerechnet: Spritpreise, Läden und Ausflugsziele kommen als Kacheln aus public/uk/, der Standort bleibt dort.
import { ueberraschung } from '../ueberraschung-core.js';
import { kinderInfo, kinderZiele, kostenlos } from '../kinder-core.js';
import { fensterAm } from '../hof-core.js';
import { ostersonntag } from '../hof-maerkte.js';

export const KM_JE_MEILE = 1.609344;
export const LITER_JE_GALLONE = 4.54609;
export const FUELS = { E10: 'Petrol (E10)', E5: 'Super unleaded (E5)', B7: 'Diesel (B7)', B7P: 'Premium diesel' };
export const SHOPS = {
  farm: { label: 'Farm shop', icon: '🧺' },
  market: { label: 'Market', icon: '🥕' },
  greengrocer: { label: 'Greengrocer', icon: '🥬' },
  wholefood: { label: 'Wholefoods', icon: '🌾' },
  fish: { label: 'Fishmonger', icon: '🐟' },
  honey: { label: 'Honey', icon: '🍯' },
};
// Kennungen wie in genuss-core.js, damit dieselbe Tagesplanung rechnet.
export const PLACES = {
  aussicht: { label: 'Viewpoint', icon: '🏞️' }, burg: { label: 'Castle or historic house', icon: '🏰' }, museum: { label: 'Museum', icon: '🏛️' },
  wasser: { label: 'Water & beach', icon: '🌊' }, natur: { label: 'Nature', icon: '🥾' }, park: { label: 'Park or garden', icon: '🌳' },
  kurios: { label: 'Something special', icon: '✨' }, tiere: { label: 'Animals', icon: '🦌' }, action: { label: 'Adventure', icon: '🧗' }, kinder: { label: 'For kids', icon: '🎠' },
  hof: { label: 'Farm shop', icon: '🧺' },
};
export const THEMES = {
  romantik: { label: 'Romantic', icon: '💛' }, natur: { label: 'Nature', icon: '🌿' }, burgen: { label: 'Castles', icon: '🏰' }, genuss: { label: 'Good food', icon: '🍯' },
  bildung: { label: 'Culture', icon: '🏛️' }, familie: { label: 'Fun with kids', icon: '🎈' }, action: { label: 'Adventure', icon: '🧗' }, kurios: { label: 'Quirky', icon: '✨' },
};

// Knopf für den Familientag. Altersgruppen wie in kinder-core.js; gezeigt wird nur, was für beide passt.
export const FAMILY = { label: 'A day for my family', line: 'Fun for everyone, free places first', icon: '🎈', ages: ['kita', 'grund'] };
/** Worauf alle Lust haben: Auswahl beim Familientag → passende Sorten aus kinder-core.js. */
export const FUN = {
  animals: { label: 'Animals', icon: '🦌', was: ['Zoo or wildlife park', 'Farm park', 'Petting farm', 'Aquarium'] },
  play: { label: 'Running and climbing', icon: '🧗', was: ['Adventure playground', 'Family trail', 'Indoor play', 'Trampoline park'] },
  water: { label: 'Splashing about', icon: '💦', was: ['Swimming pool', 'Water park', 'Lido', 'Water play'] },
  rides: { label: 'Rides and trains', icon: '🎢', was: ['Family park', 'Miniature railway'] },
  clever: { label: 'Finding things out', icon: '🔭', was: ['Family museum', 'Planetarium'] },
  games: { label: 'Games and skating', icon: '⛳', was: ['Mini golf', 'Ice rink'] },
};
const WUNSCH = 12; // wiegt mehr als „kostenlos“ und „bekannt“ zusammen: Was alle vorhaben, geht vor
/** Welche Wünsche kommen im Plan nicht vor? → Liste der Bezeichnungen */
export const missingFun = (fun, stopps) => fun.filter((f) => !stopps.some((s) => FUN[f].was.includes(s.item.was))).map((f) => FUN[f].label);

const R = Math.PI / 180;
/** Luftlinie in km, Punkte als [lng, lat]. */
export function distKm([a, b], [c, d]) {
  const h = Math.sin(((d - b) * R) / 2) ** 2 + Math.cos(b * R) * Math.cos(d * R) * Math.sin(((c - a) * R) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const miles = (km) => km / KM_JE_MEILE;
export const milesText = (km) => { const m = miles(km); return `${m < 10 ? Math.round(m * 10) / 10 : Math.round(m)} ${m >= 0.95 && m < 1.05 ? 'mile' : 'miles'}`; };
export const minutesText = (min) => (min < 60 ? `${Math.round(min)} min` : `${Math.floor(Math.round(min) / 60)} h ${Math.round(min) % 60} min`);
export const pounds = (n) => `£${n.toFixed(2)}`;

// ---------- Kacheln ----------
const ecke = (n) => Math.floor(n / 0.5 + 1e-9) * 0.5;
export const tile = (lat, lng) => `${ecke(lng)}_${ecke(lat)}`;
/** Kacheln, die man im Umkreis dieser Punkte braucht. */
export function tilesAround(coords, km) {
  const out = new Set();
  for (const [lng, lat] of coords) {
    const dLat = km / 111;
    const dLng = km / (111 * Math.cos(lat * R));
    for (let la = ecke(lat - dLat); la <= lat + dLat; la += 0.5) for (let lo = ecke(lng - dLng); lo <= lng + dLng; lo += 0.5) out.add(`${lo}_${la}`);
  }
  return [...out];
}

// ---------- Postleitzahlen ----------
/** „b15 2tt“, „SW1A“ → der vordere Teil („B15“) oder null. Die Gegend dazu steht in public/uk/orte/outcodes.json. */
export function outcode(text) {
  const m = /^([A-Z]{1,2}\d[A-Z\d]?)(?:\s*\d[A-Z]{2})?$/i.exec(String(text).trim());
  return m ? m[1].toUpperCase() : null;
}

// ---------- Orte entlang der Strecke ----------
/** Zu jedem Ort: Abstand zur Strecke und Kilometer ab Start. `coords` darf auch nur ein Punkt sein (Umkreis). */
export function alongRoute(items, coords, maxKm) {
  const summe = [0];
  for (let i = 1; i < coords.length; i++) summe.push(summe[i - 1] + distKm(coords[i - 1], coords[i]));
  const out = [];
  for (const x of items) {
    let best = Infinity;
    let at = 0;
    const kx = 111.32 * Math.cos(x.lat * R);
    const p = coords.map(([lng, lat]) => [(lng - x.lng) * kx, (lat - x.lat) * 110.57]);
    if (p.length === 1) best = Math.hypot(...p[0]);
    for (let i = 1; i < p.length; i++) {
      const [ax, ay] = p[i - 1];
      const dx = p[i][0] - ax;
      const dy = p[i][1] - ay;
      const l = dx * dx + dy * dy;
      const t = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0;
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < best) { best = d; at = summe[i - 1] + t * (summe[i] - summe[i - 1]); }
    }
    if (best <= maxKm) out.push({ ...x, offKm: best, alongKm: at });
  }
  return out;
}

// ---------- Sprit ----------
/** Bei Costco tankt nur, wer Mitglied ist: kein guter Tipp. */
const fuerAlle = (s) => !/costco/i.test(s.name);
/** Ohne Preise (die amtliche Quelle antwortet nur in Großbritannien): Tankstellen nah am Weg, Supermärkte und kleine Umwege zuerst. */
export const nearestFuel = (stations) => stations.filter(fuerAlle).map((s) => ({ ...s, supermarket: /tesco|asda|sainsbury|morrisons/i.test(s.name) })).sort((a, b) => a.offKm - (a.supermarket ? 1 : 0) - (b.offKm - (b.supermarket ? 1 : 0)));

/**
 * Tankstellen nach echten Kosten: Füllung plus Sprit für den Umweg (hin und zurück, Straße ≈ 1,3 × Luftlinie).
 * `rangeMiles` = Restreichweite; mit 20 Meilen Reserve nicht erreichbare fallen heraus.
 * → { list, average, saving } ; saving = Ersparnis der besten gegenüber dem Durchschnitt, in Pfund.
 */
export function rankFuel(stations, { fuel = 'E10', litres = 40, mpg = 45, rangeMiles = null } = {}) {
  const mit = stations.filter((s) => s.prices?.[fuel] > 0 && fuerAlle(s));
  if (!mit.length) return { list: [], average: null, saving: 0, outOfRange: 0 };
  const average = mit.reduce((n, s) => n + s.prices[fuel], 0) / mit.length;
  const jeKm = LITER_JE_GALLONE / mpg / KM_JE_MEILE;
  const alle = mit.map((s) => {
    const detourKm = s.offKm * 2 * 1.3;
    const price = s.prices[fuel];
    return { ...s, price, detourKm, cost: ((litres + detourKm * jeKm) * price) / 100, reachable: rangeMiles == null || miles(s.alongKm + s.offKm * 1.3) <= rangeMiles - 20 };
  });
  const list = alle.filter((s) => s.reachable).sort((a, b) => a.cost - b.cost);
  return { list, average, saving: list.length ? Math.max(0, (litres * average) / 100 - list[0].cost) : 0, outOfRange: alle.length - list.length };
}

/** Gebühren-Hinweise: Orte, an denen Autofahrer zahlen müssen oder können. Beträge ändern sich, deshalb nur der Link zur amtlichen Prüfung. */
export const CHARGES = [
  { id: 'london', at: [-0.1278, 51.5074], km: 22, title: 'London: ULEZ and Congestion Charge', text: 'Older cars pay to drive in London, and the centre has a Congestion Charge.', url: 'https://tfl.gov.uk/modes/driving/check-your-vehicle/' },
  { id: 'birmingham', at: [-1.9026, 52.4796], km: 1.8, title: 'Birmingham Clean Air Zone', text: 'Some cars pay inside the ring road (A4540).', url: 'https://www.gov.uk/clean-air-zones' },
  { id: 'bristol', at: [-2.597, 51.4536], km: 2, title: 'Bristol Clean Air Zone', text: 'Some cars pay in the city centre.', url: 'https://www.gov.uk/clean-air-zones' },
  { id: 'dartford', at: [0.2585, 51.4645], km: 1.2, title: 'Dartford Crossing', text: 'There are no toll booths. You pay online.', url: 'https://www.gov.uk/pay-dartford-crossing-charge' },
];
export const chargesOn = (coords) => CHARGES.filter((c) => alongRoute([{ lat: c.at[1], lng: c.at[0] }], coords, c.km).length);

// ---------- Gesund einkaufen ----------
export const SEASON = [
  ['Leeks', 'Kale', 'Parsnips', 'Brussels sprouts', 'Apples'], ['Leeks', 'Purple sprouting broccoli', 'Cauliflower', 'Swede', 'Kale'],
  ['Purple sprouting broccoli', 'Spring greens', 'Leeks', 'Forced rhubarb'], ['Spring greens', 'Radishes', 'Watercress', 'Rhubarb'],
  ['Asparagus', 'New potatoes', 'Spinach', 'Radishes', 'Rhubarb'], ['Strawberries', 'Asparagus', 'Peas', 'Broad beans', 'Lettuce'],
  ['Raspberries', 'Cherries', 'Courgettes', 'Tomatoes', 'Runner beans'], ['Blackberries', 'Plums', 'Sweetcorn', 'Tomatoes', 'Courgettes'],
  ['Apples', 'Pears', 'Blackberries', 'Sweetcorn', 'Beetroot'], ['Pumpkin', 'Apples', 'Pears', 'Celeriac', 'Kale'],
  ['Parsnips', 'Brussels sprouts', 'Leeks', 'Beetroot', 'Apples'], ['Brussels sprouts', 'Parsnips', 'Red cabbage', 'Leeks', 'Apples'],
];

const RANG = { farm: 2, market: 1.5, greengrocer: 1.5, wholefood: 1, fish: 1, honey: 0.5 };
/** Läden an der Strecke, die besten zuerst: Art, Angaben, offen bei Ankunft, wenig Umweg. Sicher geschlossene fallen heraus. */
export function rankShops(shops, { kinds = null, arrive = () => new Date() } = {}) {
  const da = new Set(); // derselbe Laden steht manchmal doppelt in der Karte, und Filialen brauchen nur einen Platz
  return shops.filter((s) => !kinds?.size || kinds.has(s.kind)).map((s) => {
    const when = arrive(s.alongKm);
    const open = openAt(s.hours, when);
    return { ...s, open, when, score: (RANG[s.kind] || 0) + (s.organic ? 1 : 0) + (s.web ? 0.5 : 0) + (open === true ? 2 : 0) - s.offKm * 0.5 };
  }).filter((s) => s.open !== false).sort((a, b) => b.score - a.score).filter((s) => { const n = s.name.toLowerCase(); if (da.has(n)) return false; da.add(n); return true; });
}

// ---------- Zeiten ----------
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const isoDay = iso;
/** Feiertage in England samt Ersatztagen, wenn sie auf ein Wochenende fallen. → Name oder null */
export function bankHoliday(d) {
  const j = d.getFullYear();
  const tag = iso(d);
  const plus = (x, n) => new Date(x.getFullYear(), x.getMonth(), x.getDate() + n);
  const montag = (m, letzter) => { const x = letzter ? new Date(j, m + 1, 0) : new Date(j, m, 1); return letzter ? plus(x, -((x.getDay() + 6) % 7)) : plus(x, (8 - x.getDay()) % 7); };
  const o = ostersonntag(j);
  const neu = new Date(j, 0, 1);
  const w = new Date(j, 11, 25).getDay();
  const liste = [
    [neu, "New Year's Day"], ...([0, 6].includes(neu.getDay()) ? [[plus(neu, neu.getDay() === 6 ? 2 : 1), "New Year's Day (substitute)"]] : []),
    [plus(o, -2), 'Good Friday'], [plus(o, 1), 'Easter Monday'], [montag(4), 'Early May bank holiday'], [montag(4, true), 'Spring bank holiday'], [montag(7, true), 'Summer bank holiday'],
    [new Date(j, 11, 25), 'Christmas Day'], [new Date(j, 11, 26), 'Boxing Day'],
    ...(w === 5 || w === 6 ? [[new Date(j, 11, 28), 'Boxing Day (substitute)']] : []),
    ...(w === 6 || w === 0 ? [[new Date(j, 11, 27), 'Christmas Day (substitute)']] : []),
  ];
  return liste.find(([x]) => iso(x) === tag)?.[1] || null;
}
/** Offen um diese Zeit? true, false oder null (unbekannt, auch an Feiertagen ohne eigene Angabe). */
export function openAt(hours, d) {
  const f = fensterAm(hours, d);
  if (!f) return null;
  const min = d.getHours() * 60 + d.getMinutes();
  const rund = f.zeiten.some(([a, b]) => a === 0 && b >= 1439);
  if (bankHoliday(d) && !rund && !/PH/.test(hours)) return null;
  return f.zeiten.some(([a, b]) => min >= a && min < b);
}
const uhr = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** „Open 09:00–17:00“ für diesen Tag, „Closed“ oder '' (unbekannt). */
export function hoursOn(hours, d) {
  const f = fensterAm(hours, d);
  if (!f || (bankHoliday(d) && !/PH|24\/7/.test(hours))) return '';
  if (!f.zeiten.length) return 'Closed';
  if (f.zeiten.some(([a, b]) => a === 0 && b >= 1439)) return 'Open 24 hours';
  return `Open ${f.zeiten.map(([a, b]) => `${uhr(a)}–${uhr(b)}`).join(', ')}`;
}
/** Tage zur Auswahl: heute (bis 16 Uhr), morgen, nächster Samstag und Sonntag. */
export function dayChoices(now = new Date()) {
  const tag = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12);
  const out = [];
  if (now.getHours() < 16) out.push({ day: iso(now), label: 'Today' });
  out.push({ day: iso(tag(1)), label: 'Tomorrow' });
  for (let n = 2; n <= 8; n++) if ([0, 6].includes(tag(n).getDay())) out.push({ day: iso(tag(n)), label: tag(n).getDay() ? 'Saturday' : 'Sunday' });
  return out.slice(0, 4);
}
/** Monat und Tag in Großbritannien, egal wie das Gerät eingestellt ist. */
const britisch = (d) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', month: 'numeric', day: 'numeric' }).formatToParts(d).map((x) => [x.type, Number(x.value)]));
/** Nur an Silvester, den ganzen Tag. */
export const wish = (d = new Date()) => { const { month, day } = britisch(d); return month === 12 && day === 31 ? 'Thanks for 2026.\nNot long, but important.' : ''; };

// ---------- Ausflüge ----------
const alsHof = (s) => ({ id: s.id, name: s.name, art: 'hofladen', lat: s.lat, lng: s.lng, oeffnungszeiten: s.hours || null, website: s.web || null, bio: Boolean(s.organic) });
const alsZiel = (p) => ({ id: p.id, name: p.name, art: p.kind, lat: p.lat, lng: p.lng, bekannt: p.fame || 0, was: p.what, saison: Boolean(p.summer), oeffnungszeiten: p.hours || null, website: p.web || null, info: p.info || '', kind: Boolean(p.kids), ...(p.fee ? { eintritt: p.fee === 'yes' } : {}) });
/** „Free“, „Usually free“ oder '' bei allem, was nicht zu den Kinder-Zielen zählt oder etwas kostet. */
export const freeText = (z) => (kinderInfo(z) && kostenlos(z) ? (z.eintritt === false ? 'Free' : 'Usually free') : '');
/** Öffnungszeiten nicht nötig: frei zugängliche Spielplätze und Wege. */
export const alwaysOpen = (z) => Boolean(kinderInfo(z)?.frei);
// Mit Kindern: nur Ziele, die zum Alter passen. Andere gewählte Stimmungen bleiben daneben möglich.
function mitKindern(ziele, { ages = [], free = false, fun = [] }, day) {
  const gewollt = new Set(fun.flatMap((f) => FUN[f].was));
  const kinder = kinderZiele(ziele, { alter: ages, gratis: free, datum: day, museum: 'Family museum' }).map((z) => (gewollt.has(z.was) ? { ...z, bonus: z.bonus + WUNSCH } : z));
  return [...kinder, ...ziele.filter((z) => !['kinder', 'tiere', 'action'].includes(z.art) && !kinder.some((k) => k.id === z.id))];
}
/** Tagesausflug mit derselben Rechnung wie „Lass dich leiten“. → Plan mit `stopps` (kann leer sein). */
export function planDay({ start, shops = [], places = [], day, length = 'tag', themes = [], seen = [], exclude = new Set(), kids = {}, rng = Math.random, now = new Date() }) {
  const ziele = places.map(alsZiel);
  return ueberraschung({
    start, datum: day, dauer: length === 'halb' ? 'halb' : 'tag', themen: themes, gesehen: seen, wuensche: themes.includes('familie') ? (kids.fun || []).map((f) => FUN[f].was) : [], ausschluss: exclude, rng, now,
    hoefe: shops.filter((s) => s.kind === 'farm').map(alsHof), ziele: themes.includes('familie') ? mitKindern(ziele, kids, day) : ziele,
  }).planen(1);
}
export const kindOf = (s) => (s.typ === 'hof' ? 'hof' : s.item.art);

const HINTS = {
  aussicht: ['The whole county at your feet', 'A spot for a long look and a deep breath'], burg: ['Old walls with plenty of stories', 'A fairy tale could start here'],
  museum: ['You will leave a little wiser', 'Something wonderful is waiting indoors'], wasser: ['It glitters, and everything goes quiet', 'You can hear the water here'],
  natur: ['Out of the car and into the green', 'Bring comfortable shoes'], park: ['A stroll that casts a spell', 'Old trees and pretty paths'],
  kurios: ['You do not see this every day', 'Most people drive straight past'], tiere: ['Someone curious will be looking at you', 'Four legs, two wings, a bit of everything'],
  kinder: ['Tie your laces, here we go', 'Nobody will want to leave'],
  action: ['Your heart will beat a little faster', 'Go on, dare yourself'], hof: ['This one is delicious', 'Bring an appetite'],
};
const summe = (s) => [...String(s)].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 9973, 7);
export const hint = (kind, key) => { const l = HINTS[kind] || HINTS.kurios; return l[summe(key) % l.length]; };

/** Google Maps mit allen Stopps. Ohne Start nimmt Maps den eigenen Standort. */
export function mapsLink(stops, { back = null } = {}) {
  const p = (s) => `${s.lat},${s.lng}`;
  const alle = back ? [...stops, back] : stops;
  const u = new URL('https://www.google.com/maps/dir/?api=1&travelmode=driving');
  u.searchParams.set('destination', p(alle.at(-1)));
  if (alle.length > 1) u.searchParams.set('waypoints', alle.slice(0, -1).map(p).join('|'));
  return u.href;
}
