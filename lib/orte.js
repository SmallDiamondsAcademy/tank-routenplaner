// Was für ein Ort ist das? Ordnet OpenStreetMap-Einträge ein: Hofladen, Hofautomat, Imkerei, Manufaktur, Getränke-Erzeuger, Wochenmarkt.
// Genutzt von der Suche (hoflaeden.js) und vom monatlichen Kartendaten-Lauf (scripts/orte-bauen.mjs).
// Grundsatz: nur Erzeuger, keine Handelsketten. Hobby-Imker ohne Namen im Eintrag bleiben draußen.

import { ZAHLUNG_FELDER } from '../public/zahlung.js';

const VENDING = /milk|eggs|potatoes|meat|sausage|cheese|honey|fruit|vegetables|asparagus/;
const IMKER_NAME = /imkerei|\bimker\b|bienenhof|honighof|honigmanufaktur|\bhonig\b|imkerij/i;
// Bedarf für Imker, Vereine und Lehrbienenstände verkaufen in der Regel keinen Honig.
const KEIN_IMKER = /bedarf|fachhandel|zubehör|imkerverein|bienenzuchtverein|bienenzüchterverein|imkerverband|lehrbienenstand|museum/i;
const MANUFAKTUR_NAME = new RegExp([
  'senf(mühle|muehle|manufaktur|laden|müller|macher|fabrik|küche)', 'mosterd', 'ölmühle', 'oelmuehle', 'oliemolen',
  '(essig|öl|gewürz|kräuter|nudel|pasta|schokoladen?|pralinen|marmeladen?|konfitüren|fruchtaufstrich|käse|wurst|feinkost|genuss|genuß|tee|salz|chutney|lebkuchen|bonbon|lakritz|delikatessen)[- ]?(manufaktur|manufactur)',
  'hofkäserei', 'käserei', 'kaasmakerij',
].join('|'), 'i');
const MANUFAKTUR_PRODUKT = /mustard|vinegar|chutney|pickles/;
// „manufaktur“ gibt es in OpenStreetMap nicht: So sind Betriebe in scripts/orte-zusatz.json markiert, die von Hand geprüft sind (Kekse, Kaffee, Nudeln …).
const MANUFAKTUR_CRAFT = new Set(['manufaktur', 'oil_mill', 'cheese', 'cheese_maker', 'cheesemaker', 'mustard', 'mustard_mill', 'vinegar', 'cheese_dairy', 'cheese_factory']);
// Im Namen gefunden zählt nur, wenn der Laden zu Lebensmitteln passt („Honig Fahrräder“ und „Buchhandlung Senf“ sind Familiennamen).
const LEBENSMITTEL = /^(yes|farm|food|deli|spices|cheese|dairy|confectionery|chocolate|beverages|alcohol|wine|tea|pasta|butcher|greengrocer|gift|health_food|organic|general|garden_centre|herbalist|edible_oil|cooking_oil|frozen_food|local|regional|honey|bakery|pastry|mustard)$/;
const NUR_SENF = /^(yes|farm|food|deli|spices|gift|mustard)$/; // „… Senf“ als eigenes Wort
const KEIN_ESSEN = /^(joiner|carpenter|tinsmith|caterer|metal_construction|photographer|tailor|jeweller|brewery|winery|electrician|plumber|painter|shoemaker|printer|signmaker|goldsmith|pottery)$/;
// Winzer, Brennereien, Likör-Manufakturen und Mostereien. Weinhandlungen (shop=wine ohne passenden Namen) sind keine Erzeuger.
const GETRAENKE_CRAFT = new Set(['winery', 'distillery', 'cider', 'cider_mill', 'cidery', 'juice', 'juicer', 'juicery', 'juice_bottler']);
const GETRAENKE_NAME = /weingut|winzer(?!stube|keller)|weinbau|wijngaard|\b(edel|obst|korn|haus|hof)?brennerei|destillerie|distillery|stokerij|mosterei|süßmosterei|kelterei|(likör|saft|spirituosen)[- ]?(manufaktur|manufactur|fabrik)/i;
const GETRAENKE_SHOP = /^(yes|farm|food|deli|wine|alcohol|beverages|gift|local|regional|winery)$/;
const KEIN_GETRAENK = /museum|weinhandel|weinhandlung|weinbar|weinkontor|weinhaus|weinladen|weindepot|wein-depot|wein (und|&) spirituos|winzerschenke|\bbude\b|trinkhalle|privatzimmer|getränkemarkt|hotel|restaurant|gaststätte|ferienwohnung/i;
const KEIN_MARKT = /floh|töpfer|handwerk|kunstmarkt|kirmes|trödel|weihnacht|christkind|antik|fischmarkt-?halle|großmarkt|grossmarkt|viehmarkt|vlooien|kerst|parkplatz/i;

export function artAus(t = {}) {
  if (t.brand || t['brand:wikidata']) return t.shop === 'farm' ? 'hofladen' : null; // Ketten raus
  if (t.amenity === 'marketplace') return KEIN_MARKT.test(t.name || '') ? null : 'markt';
  if (t.amenity === 'vending_machine') return VENDING.test(t.vending || '') ? 'automat' : null;
  const name = [t.name, t.operator].filter(Boolean).join(' ');
  const craft = String(t.craft || '').split(';').map((x) => x.trim());
  const essen = t.shop ? LEBENSMITTEL.test(t.shop) : t.craft ? !craft.some((x) => KEIN_ESSEN.test(x)) : t.man_made === 'works';
  if (!KEIN_IMKER.test(name) && t.shop !== 'beekeeping') {
    if (craft.includes('beekeeper') || t.shop === 'honey') { if (name) return 'imkerei'; }
    else if (essen && IMKER_NAME.test(name)) return 'imkerei';
  }
  if (t.shop === 'farm') return 'hofladen';
  if (t.name && !KEIN_GETRAENK.test(name)) {
    if (craft.some((x) => GETRAENKE_CRAFT.has(x))) return 'getraenke';
    if (craft.includes('brewery') && t.shop) return 'getraenke'; // Brauereien nur mit Verkauf, sonst sind es Gasthäuser und Großbetriebe
    if ((GETRAENKE_SHOP.test(t.shop || '') || (!t.shop && essen)) && GETRAENKE_NAME.test(t.name)) return 'getraenke';
  }
  if (essen && t.name
    && (MANUFAKTUR_NAME.test(t.name) || (NUR_SENF.test(t.shop || '') && /\bsenf\b/i.test(t.name)) || craft.some((x) => MANUFAKTUR_CRAFT.has(x)) || MANUFAKTUR_PRODUKT.test(`${t.product || ''};${t.produce || ''}`))) return 'manufaktur';
  return null;
}

// Nur diese Felder werden gespeichert (öffentliche Angaben aus dem Karteneintrag, keine Namen von Bearbeitern).
export const FELDER = ['name', 'brand', 'operator', 'shop', 'craft', 'man_made', 'amenity', 'vending', 'produce', 'product', 'description', 'organic',
  'opening_hours', 'website', 'contact:website', 'phone', 'contact:phone', 'mobile', 'contact:mobile',
  'email', 'contact:email', 'addr:street', 'addr:housenumber', 'addr:city', 'addr:place', ...ZAHLUNG_FELDER];

// Kacheln von 0,5°: Schlüssel „<lon>_<lat>“ der südwestlichen Ecke, z. B. „7_51.5“.
export const KACHEL = 0.5;
const ecke = (n) => Math.floor(n / KACHEL + 1e-9) * KACHEL;
export const kachel = (lat, lon) => `${ecke(lon)}_${ecke(lat)}`;
export function kachelnFuer([s, w, n, e]) {
  const out = [];
  for (let la = ecke(s); la <= n; la += KACHEL) for (let lo = ecke(w); lo <= e; lo += KACHEL) out.push(`${lo}_${la}`);
  return out;
}

// Zeiten von der Webseite des Betriebs (scripts/orte-zeiten.json), nur wo in OpenStreetMap keine stehen.
// `zeiten_stand` merkt, wann sie dort standen; die App zeigt „laut Webseite“ dazu.
export function ergaenzeZeiten(id, tags, zeiten) {
  if (tags.zeiten_stand) { delete tags.opening_hours; delete tags.zeiten_stand; }
  const z = zeiten[id];
  if (z && !tags.opening_hours) { tags.opening_hours = z.zeiten; tags.zeiten_stand = z.stand; }
  return tags;
}
