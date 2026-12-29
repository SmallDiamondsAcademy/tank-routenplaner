import { ARTEN } from './hof-arten.js';

// Kaminholz auf Deutsch, Niederländisch, Dänisch und Französisch.
export const HOLZ_WORT = /(brenn|kamin|feuer|ofen|scheit|chemin[ée]e)-?holz|(brand|haard|kachel)hout|\bbrænde\b|bois de chauffage/i;

// Grundprodukte, die man direkt beim Erzeuger kaufen kann. Wird im Browser (Einkaufsliste zum Ankreuzen)
// und auf dem Server (Produkte aus OpenStreetMap erkennen) gleich genutzt.
//  - osm: Werte aus den OSM-Feldern produce, product und vending (englisch, gelegentlich deutsch)
//  - name: Stichworte im Namen oder in der Beschreibung („Spargelhof Müller“). Das ist nur eine Vermutung.
export const PRODUKTE = [
  { id: 'eier', label: 'Eier', icon: '🥚',
    osm: ['eggs', 'egg', 'eier'], name: /\beier|geflügel|hühner|huehner/i },
  { id: 'milch', label: 'Milch & Joghurt', icon: '🥛',
    osm: ['milk', 'raw_milk', 'dairy', 'dairy_products', 'yogurt', 'yoghurt', 'butter', 'cream', 'quark', 'milch'], name: /milch|molkerei/i },
  { id: 'kaese', label: 'Käse', icon: '🧀',
    osm: ['cheese', 'käse', 'kaese'], name: /käse|kaese/i },
  { id: 'fleisch', label: 'Fleisch & Wurst', icon: '🥩',
    osm: ['meat', 'beef', 'pork', 'poultry', 'chicken', 'lamb', 'game', 'venison', 'sausage', 'sausages', 'ham', 'fleisch', 'wurst'],
    name: /fleisch|metzger|hofschlacht|wurst/i },
  { id: 'kartoffeln', label: 'Kartoffeln', icon: '🥔',
    osm: ['potatoes', 'potato', 'kartoffeln'], name: /kartoffel/i },
  { id: 'gemuese', label: 'Gemüse', icon: '🥬',
    osm: ['vegetables', 'vegetable', 'salad', 'lettuce', 'cabbage', 'carrots', 'onions', 'tomatoes', 'cucumbers', 'pumpkin', 'pumpkins', 'gemüse'],
    name: /gemüse|gemuese|kürbis|kuerbis/i },
  { id: 'obst', label: 'Obst & Beeren', icon: '🍎',
    osm: ['fruit', 'fruits', 'apples', 'apple', 'pears', 'cherries', 'plums', 'berries', 'strawberries', 'raspberries', 'blueberries', 'obst'],
    name: /obst|apfel|äpfel|erdbeer|beeren|kirsch/i },
  { id: 'spargel', label: 'Spargel', icon: '🌱',
    osm: ['asparagus', 'spargel'], name: /spargel/i },
  { id: 'honig', label: 'Honig & Marmelade', icon: '🍯',
    osm: ['honey', 'jam', 'preserves', 'honig'], name: /honig|imker|bienenhof/i },
  { id: 'senf', label: 'Senf, Öl & Essig', icon: '🫒',
    osm: ['mustard', 'oil', 'olive_oil', 'vinegar', 'spices', 'chutney', 'pickles', 'senf', 'öl', 'essig'],
    name: /\bsenf|senf(mühle|manufaktur)|mosterd|ölmühle|oelmuehle|essigmanufaktur|ölmanufaktur|gewürzmanufaktur/i },
  { id: 'brot', label: 'Brot & Kuchen', icon: '🍞',
    osm: ['bread', 'baked_goods', 'cake', 'pastry', 'brot'], name: /bäckerei|baeckerei|backhaus|hofbrot/i },
  { id: 'mehl', label: 'Mehl & Nudeln', icon: '🌾',
    osm: ['flour', 'grain', 'cereals', 'noodles', 'pasta', 'mehl', 'nudeln'], name: /mühle|muehle|nudel/i },
  { id: 'getraenke', label: 'Saft, Wein & Likör', icon: '🍷',
    osm: ['wine', 'juice', 'apple_juice', 'cider', 'beer', 'spirits', 'liqueur', 'brandy', 'schnapps', 'whisky', 'gin', 'mead', 'saft', 'wein', 'likör', 'bier'],
    name: /weingut|winzer|weinbau|mosterei|kelterei|brennerei|brauerei|likör|\bsaft/i },
  { id: 'blumen', label: 'Blumen & Pflanzen', icon: '💐',
    osm: ['flowers', 'cut_flowers', 'plants', 'blumen'], name: /blumen|gärtnerei|gaertnerei/i },
  { id: 'baum', label: 'Tannenbaum', icon: '🎄',
    osm: ['christmas_trees', 'christmas_tree'], name: /tannenbaum|weihnachtsbaum|christbaum/i },
  { id: 'kaminholz', label: 'Kaminholz', icon: '🪵',
    osm: ['firewood', 'fire_wood', 'brennholz', 'kaminholz'], name: HOLZ_WORT },
];

// Auch die Art des Erzeugers lässt sich auf der Einkaufsliste auswählen („Imkereien“, „Wochenmärkte“). Diese Einträge
// stehen in derselben Liste wie die Produkte, mit eigener Kennung (art-…), damit „Getränke“ nicht doppelt vorkommt.
// Höfe tragen sie nicht als Produkt ein, deshalb gehören sie nicht in PRODUKTE.
export const MARKT_WAHL = 'art-markt';
export const ART_WAHL = ['markt', 'imkerei', 'manufaktur', 'getraenke'].map((art) => ({ id: `art-${art}`, art, label: ARTEN[art].mehrere, icon: ARTEN[art].icon }));
export const istArtWahl = (id) => String(id).startsWith('art-');

const BY_ID = new Map([...PRODUKTE, ...ART_WAHL].map((p) => [p.id, p]));
export const produkt = (id) => BY_ID.get(id);

// Erkennt Produkte aus den OSM-Feldern eines Hofladens.
// Ergebnis: [{ id, sicher }]. sicher = im Eintrag aufgeführt, sonst nur aus dem Namen vermutet.
export function produkteAus(tags = {}, art = '') {
  const werte = ['produce', 'product', 'vending']
    .flatMap((k) => String(tags[k] || '').split(/[;,]/))
    .map((v) => v.trim().toLowerCase().replace(/\s+/g, '_'))
    .filter(Boolean);
  const text = [tags.name, tags.description].filter(Boolean).join(' ');
  const out = [];
  for (const p of PRODUKTE) {
    if (p.id === 'honig' && (/\bbeekeeper\b/.test(tags.craft || '') || tags.shop === 'honey')) out.push({ id: p.id, sicher: true });
    else if (p.id === 'honig' && art === 'imkerei' && !werte.some((w) => p.osm.includes(w))) out.push({ id: p.id, sicher: false });
    else if (werte.some((w) => p.osm.includes(w))) out.push({ id: p.id, sicher: true });
    else if (p.id === 'getraenke' && art === 'getraenke') out.push({ id: p.id, sicher: true });
    else if (p.id === 'kaminholz' && (art === 'holz' || HOLZ_WORT.test(werte.join(' ')))) out.push({ id: p.id, sicher: true });
    else if (p.id === 'mehl' && /(senf|öl|oel)m(ü|ue)hle/i.test(text)) continue; // keine Getreidemühle
    else if (text && p.name.test(text)) out.push({ id: p.id, sicher: false });
  }
  return out;
}

