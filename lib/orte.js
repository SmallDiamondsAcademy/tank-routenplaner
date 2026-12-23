// Was für ein Ort ist das? Ordnet OpenStreetMap-Einträge ein: Hofladen, Hofautomat, Imkerei, Manufaktur, Wochenmarkt.
// Genutzt von der Suche (hoflaeden.js) und vom monatlichen Kartendaten-Lauf (scripts/orte-bauen.mjs).
// Grundsatz: nur Erzeuger, keine Handelsketten. Hobby-Imker ohne Namen im Eintrag bleiben draußen.

const VENDING = /milk|eggs|potatoes|meat|sausage|cheese|honey|fruit|vegetables|asparagus/;
const IMKER_NAME = /imkerei|\bimker\b|bienenhof|honighof|honigmanufaktur|\bhonig\b|imkerij|\bhoning/i;
// Bedarf für Imker, Vereine und Lehrbienenstände verkaufen in der Regel keinen Honig.
const KEIN_IMKER = /bedarf|zubehör|imkerverein|bienenzuchtverein|bienenzüchterverein|imkerverband|lehrbienenstand|museum/i;
const MANUFAKTUR_NAME = new RegExp([
  'senf(mühle|muehle|manufaktur|laden|müller|macher|fabrik|küche)', '\\bsenf\\b', 'mosterd', 'ölmühle', 'oelmuehle', 'oliemolen', 'mosterei',
  '(essig|öl|gewürz|kräuter|nudel|pasta|schokoladen?|pralinen|marmeladen?|konfitüren|fruchtaufstrich|käse|likör|wurst|saft|feinkost|genuss|genuß|tee|salz|chutney|lebkuchen|bonbon|lakritz|delikatessen)[- ]?(manufaktur|manufactur)',
  'hofkäserei', 'käserei', 'kaasmakerij',
].join('|'), 'i');
const MANUFAKTUR_PRODUKT = /mustard|vinegar|chutney|pickles/;
const MANUFAKTUR_CRAFT = new Set(['oil_mill', 'cheese', 'cheese_maker', 'cheesemaker', 'mustard', 'vinegar']);
const LADEN_OHNE = /^(vacant|supermarket|convenience|discount|department_store|chemist|kiosk|beekeeping|restaurant|hairdresser|car.*|clothes|florist)$/;
const KEIN_MARKT = /floh|trödel|weihnacht|christkind|antik|fischmarkt-?halle|großmarkt|grossmarkt|viehmarkt|vlooien|kerst|parkplatz/i;

export function artAus(t = {}) {
  if (t.brand || t['brand:wikidata']) return t.shop === 'farm' ? 'hofladen' : null; // Ketten raus
  if (t.amenity === 'marketplace') return KEIN_MARKT.test(t.name || '') ? null : 'markt';
  if (t.amenity === 'vending_machine') return VENDING.test(t.vending || '') ? 'automat' : null;
  const name = [t.name, t.operator].filter(Boolean).join(' ');
  const laden = t.shop && !LADEN_OHNE.test(t.shop);
  if (!KEIN_IMKER.test(name) && t.shop !== 'beekeeping') {
    if (t.craft === 'beekeeper' || t.shop === 'honey') { if (name) return 'imkerei'; }
    else if ((laden || t.craft) && IMKER_NAME.test(name)) return 'imkerei';
  }
  if (t.shop === 'farm') return 'hofladen';
  if ((laden || t.craft || t.man_made === 'works') && t.name
    && (MANUFAKTUR_NAME.test(t.name) || MANUFAKTUR_CRAFT.has(t.craft) || MANUFAKTUR_PRODUKT.test(`${t.product || ''};${t.produce || ''}`))) return 'manufaktur';
  return null;
}

// Nur diese Felder werden gespeichert (öffentliche Angaben aus dem Karteneintrag, keine Namen von Bearbeitern).
export const FELDER = ['name', 'brand', 'operator', 'shop', 'craft', 'man_made', 'amenity', 'vending', 'produce', 'product', 'description', 'organic',
  'opening_hours', 'website', 'contact:website', 'phone', 'contact:phone', 'mobile', 'contact:mobile',
  'email', 'contact:email', 'addr:street', 'addr:housenumber', 'addr:city', 'addr:place'];

// Kacheln von 0,5°: Schlüssel „<lon>_<lat>“ der südwestlichen Ecke, z. B. „7_51.5“.
export const KACHEL = 0.5;
const ecke = (n) => Math.floor(n / KACHEL + 1e-9) * KACHEL;
export const kachel = (lat, lon) => `${ecke(lon)}_${ecke(lat)}`;
export function kachelnFuer([s, w, n, e]) {
  const out = [];
  for (let la = ecke(s); la <= n; la += KACHEL) for (let lo = ecke(w); lo <= e; lo += KACHEL) out.push(`${lo}_${la}`);
  return out;
}
