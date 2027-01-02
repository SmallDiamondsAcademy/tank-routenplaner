// Essen und Feierabend für „Urlaub & Dienstreise“: Gasthäuser, Cafés und Biergärten, dazu Theater, Kinos, Thermen und
// Bowlingbahnen. Quelle: eigene Kartendaten aus OpenStreetMap (public/einkehr/, monatlich, siehe scripts/orte-bauen.mjs).
// Keine Ketten: Einträge mit Markenzeichen (brand) fallen weg. Gasthäuser nur mit Öffnungszeiten, sonst steht man vor verschlossener Tür.
import { haversineKm } from './geo.js';
import { kachelnInBoxen } from './orte-daten.js';
import { umkreisBox } from './ausflug.js';

export const EINKEHR_FELDER = ['name', 'amenity', 'leisure', 'sport', 'cuisine', 'opening_hours', 'website', 'contact:website', 'phone', 'contact:phone',
  'organic', 'diet:vegetarian', 'diet:vegan', 'outdoor_seating', 'addr:street', 'addr:housenumber', 'addr:city'];

const KEIN_ESSEN = /kantine|mensa\b|cafeteria|vereinsheim|klubheim|clubheim|shisha|hookah|casino|spielothek|tankstelle|autohof|raststätte|bordrestaurant/i;
// Rotlicht steht in der Karte oft als Sauna oder Kino.
const ROTLICHT = /fkk|sauna-?\s?club|erotik|erotic|swinger|(?<!es|sus|middle|wes)sex|adult|\bgay\b|blue movie|porno|nightclub|privatclub|erotheek/i;
// Nur bei Sauna und Kino: „Candy“ ist als Café harmlos, als Kino nicht.
const ROTLICHT_ABEND = /fantas(y|ies)|video-?center|herrensauna|\bmen'?s\b|gents|club-wellness|moonlight|\bcandy\b|kiwi treff/i;
// Saunen heißen in der Karte oft nur „Apollo“ oder „Diva“, dahinter stecken dann Männer- oder Bordellsaunen.
// Vorgeschlagen wird deshalb nur, was sich im Namen klar als Bad, Therme, Wellness oder Saunalandschaft zu erkennen gibt und eine Webseite hat.
const SAUNA_KLAR = /wellness|\bspa|spa\b|bad\b|bäder|badewelt|badeland|therm|sauna(welt|park|land|dorf|garten|paradies|insel|bereich|oase|anlage)|waldsauna|finn|sole|aqua|hamam|banja|kelo|sauna (im|am|an der|de|het) /i;
const KEIN_ABEND = /ehemalig|sonnenstudio|physio|spielothek|spielhalle|spielcasino|kolleg\b/i;
const REGIONAL = /regional|german|bavarian|swabian|franconian|westphalian|austrian|dutch|belgian|danish|swiss|luxembourg|alsatian|british|local|pancake|fish|seafood|game|cheese/;
const SCHNELL = /kebab|burger|fast_food|sandwich|chicken|friture|donut/;

/** Was ist das für ein Ort? → { art: 'essen' | 'abend', was } oder null. */
export function einkehrArt(t = {}) {
  const name = t.name || '';
  if (!name || t.brand || t['brand:wikidata'] || /^(private|no)$/.test(t.access || '') || t.disused === 'yes' || t.abandoned === 'yes' || ROTLICHT.test(name)) return null;
  const web = t.website || t['contact:website'];
  if (ROTLICHT.test(web || '') || /^(yes|only|primary|welcome)$/.test(t.gay || t.lgbtq || '') || t.adult_only === 'yes') return null;
  if (/^(restaurant|cafe|biergarten)$/.test(t.amenity || '')) {
    if (!t.opening_hours || KEIN_ESSEN.test(name)) return null;
    return { art: 'essen', was: t.amenity === 'cafe' ? 'Café' : t.amenity === 'biergarten' ? 'Biergarten' : 'Restaurant' };
  }
  if (KEIN_ABEND.test(name) || ((t.leisure === 'sauna' || t.amenity === 'cinema') && ROTLICHT_ABEND.test(name))) return null;
  if (t.amenity === 'theatre' && web) return { art: 'abend', was: 'Theater' };
  if (t.amenity === 'cinema' && web) return { art: 'abend', was: 'Kino' };
  const bad = /therme|thermal|solebad/i.test(name);
  if (t.leisure === 'sauna' && !(web && SAUNA_KLAR.test(name))) return null;
  if ((t.leisure === 'sauna' || (bad && /^(public_bath)$/.test(t.amenity || '')) || (bad && /^(water_park|sports_centre)$/.test(t.leisure || ''))) && (web || t.opening_hours)) return { art: 'abend', was: bad ? 'Therme' : 'Sauna' };
  if (t.leisure === 'bowling_alley' && (web || t.opening_hours)) return { art: 'abend', was: 'Bowling' };
  return null;
}

/** Wie gut passt es zur Goldroute? Regionale Küche und Biergärten vor Schnellem. */
export function einkehrPunkte(t) {
  let p = 0;
  if (REGIONAL.test(t.cuisine || '') || /gasthof|gasthaus|wirtshaus|landgasthof|brauhaus|hofcaf|landhaus|mühle/i.test(t.name || '')) p += 3;
  if (t.amenity === 'biergarten') p += 2;
  if (/^(yes|only)$/.test(t.organic || '')) p += 1.5;
  if (t.website || t['contact:website']) p += 1;
  if (t.outdoor_seating === 'yes') p += 0.3;
  if (SCHNELL.test(t.cuisine || '')) p -= 3;
  return p;
}

// Felder von 0,05° (etwa 5 × 3,5 km): In Innenstädten stehen Hunderte Gasthäuser, davon reichen die passendsten.
const feld = (lat, lon) => `${Math.floor(lon * 20)}_${Math.floor(lat * 20)}`;
export const JE_FELD = 25;

/** Kartenlauf: je Feld die besten Gasthäuser, alles für den Abend bleibt. `zeilen` = [[id, lat, lon, tags], …] */
export function auswahl(zeilen, max = JE_FELD) {
  const n = new Map();
  return [...zeilen].sort((a, b) => einkehrPunkte(b[3]) - einkehrPunkte(a[3]) || (a[0] < b[0] ? -1 : 1)).filter(([, lat, lon, t]) => {
    if (einkehrArt(t)?.art !== 'essen') return true;
    const k = feld(lat, lon);
    n.set(k, (n.get(k) || 0) + 1);
    return n.get(k) <= max;
  });
}

const KUECHE = {
  regional: 'Regionale Küche', german: 'Deutsche Küche', bavarian: 'Bayerische Küche', swabian: 'Schwäbische Küche', franconian: 'Fränkische Küche', austrian: 'Österreichische Küche', swiss: 'Schweizer Küche', dutch: 'Niederländische Küche', belgian: 'Belgische Küche', danish: 'Dänische Küche', british: 'Britische Küche',
  italian: 'Italienisch', pizza: 'Pizza', greek: 'Griechisch', turkish: 'Türkisch', spanish: 'Spanisch', tapas: 'Tapas', french: 'Französisch', indian: 'Indisch', chinese: 'Chinesisch', japanese: 'Japanisch', sushi: 'Sushi', thai: 'Thailändisch', vietnamese: 'Vietnamesisch', asian: 'Asiatisch', korean: 'Koreanisch', mexican: 'Mexikanisch', lebanese: 'Libanesisch', persian: 'Persisch', croatian: 'Kroatisch', balkan: 'Balkanküche', portuguese: 'Portugiesisch', mediterranean: 'Mediterran', international: 'International',
  fish: 'Fisch', seafood: 'Fisch und Meeresfrüchte', steak_house: 'Steaks', burger: 'Burger', pancake: 'Pfannkuchen', coffee_shop: 'Kaffee und Kuchen', cake: 'Kuchen', ice_cream: 'Eis', breakfast: 'Frühstück', vegetarian: 'Vegetarisch', vegan: 'Vegan', tarte_flambée: 'Flammkuchen', flammkuchen: 'Flammkuchen', schnitzel: 'Schnitzel',
};
export function kuechen(cuisine) {
  return [...new Set(String(cuisine || '').toLowerCase().split(/[;,]/).map((c) => KUECHE[c.trim().replace(/ /g, '_')]).filter(Boolean))].slice(0, 2);
}

const url = (u) => {
  if (!u) return null;
  try {
    const x = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`);
    return /^https?:$/.test(x.protocol) ? x.href : null;
  } catch { return null; }
};
const r5 = (n) => Math.round(n * 1e5) / 1e5;

/** „17:00+“ heißt: offen ab 17 Uhr, Ende offen. Zum Planen zählt dann 22 Uhr, die App schreibt aber nur „ab 17 Uhr“ (`offenesEnde`). */
export function zeitenOffenesEnde(oh) {
  if (!oh) return { oeffnungszeiten: null };
  const fest = String(oh).replace(/(-\d{1,2}:\d\d)\+/g, '$1');
  const zeiten = fest.replace(/(\d{1,2}):(\d\d)\+/g, (_, h, m) => `${h}:${m}-${Number(h) < 20 ? '22:00' : '23:59'}`);
  return { oeffnungszeiten: zeiten, ...(zeiten !== fest ? { offenesEnde: true } : {}) };
}

/** Zeilen → Orte im Umkreis: nahe am Startort viele, weiter draußen je Feld die besten. */
export function parseEinkehr(zeilen, punkt, km, { nah = 50, jeFeld = 4, max = 260 } = {}) {
  const alle = [];
  const schon = new Set();
  for (const [id, lat, lon, t] of zeilen || []) {
    const a = einkehrArt(t);
    const entfernungKm = haversineKm(punkt, [lon, lat]);
    const schluessel = `${String(t?.name).toLowerCase()}:${lat.toFixed(3)}:${lon.toFixed(3)}`;
    if (!a || entfernungKm > km || schon.has(schluessel)) continue;
    schon.add(schluessel);
    alle.push({ id, lat, lon, t, a, entfernungKm, punkte: einkehrPunkte(t) });
  }
  const n = new Map();
  let nahe = 0;
  const essen = alle.filter((x) => x.a.art === 'essen').sort((a, b) => b.punkte - b.entfernungKm * 0.15 - (a.punkte - a.entfernungKm * 0.15));
  const behalten = essen.filter((x) => {
    if (x.entfernungKm <= 5 && nahe < nah) { nahe++; return true; }
    const k = feld(x.lat, x.lon);
    n.set(k, (n.get(k) || 0) + 1);
    return n.get(k) <= jeFeld;
  }).slice(0, max);
  const abend = alle.filter((x) => x.a.art === 'abend').sort((a, b) => a.entfernungKm - b.entfernungKm).slice(0, 60);
  return [...behalten, ...abend].map(({ id, lat, lon, t, a, entfernungKm, punkte }) => ({
    id: `osm-${id}`, name: String(t.name).slice(0, 80), art: a.art, was: a.was, lat: r5(lat), lng: r5(lon),
    entfernungKm: Math.round(entfernungKm * 10) / 10, punkte,
    ...zeitenOffenesEnde(t.opening_hours), website: url(t.website || t['contact:website']), telefon: t.phone || t['contact:phone'] || null,
    ...(kuechen(t.cuisine).length ? { kueche: kuechen(t.cuisine) } : {}),
    ...(/^(yes|only)$/.test(t['diet:vegetarian'] || '') || /^(yes|only)$/.test(t['diet:vegan'] || '') ? { veggie: true } : {}),
    ...(/^(yes|only)$/.test(t.organic || '') ? { bio: true } : {}),
    adresse: [[t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' '), t['addr:city']].filter(Boolean).join(', '),
  }));
}

export async function einkehrImUmkreis(punkt, km, ctx) {
  return parseEinkehr(await kachelnInBoxen([umkreisBox(punkt, km)], { ...ctx, ordner: 'einkehr' }), punkt, km);
}
