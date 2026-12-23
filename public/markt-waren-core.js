// Was gibt es auf einem Wochenmarkt? Warenliste zum Antippen und Erkennen eindeutiger Angaben im Karteneintrag.
// Gemeinsam für App und Server, ohne DOM. Die App rät nicht: Angezeigt wird nur, was im Karteneintrag steht,
// was ein Erzeuger für seinen Stand angibt oder was mehrere Besucher unabhängig gemeldet haben.
import { PRODUKTE } from './hof-produkte.js';

const EIGENE = [
  { id: 'fisch', label: 'Fisch', icon: '🐟' },
  { id: 'gewuerze', label: 'Kräuter & Gewürze', icon: '🌿' },
  { id: 'feinkost', label: 'Oliven & Feinkost', icon: '🫒' },
  { id: 'imbiss', label: 'Imbiss', icon: '🥨' },
];
const MELDBAR = ['gemuese', 'obst', 'kartoffeln', 'eier', 'milch', 'kaese', 'fleisch', 'fisch', 'brot', 'honig', 'blumen', 'gewuerze', 'feinkost', 'getraenke', 'imbiss'];
const ALLE = new Map([...PRODUKTE, ...EIGENE].map((p) => [p.id, p]));
export const ware = (id) => ALLE.get(id);
export const WAREN = MELDBAR.map(ware);
export const istWare = (id) => MELDBAR.includes(id);
export const MARKT_ID = /^osm-(node|way|relation)-\d{1,15}$/;

const WORTE = {
  gemuese: /gemüse|gemuese|vegetables|groente|légumes/i,
  obst: /\bobst|äpfel|\bfruits?\b|\bfruit\b/i,
  kartoffeln: /kartoffel|potato/i,
  eier: /\beier\b|\beggs?\b/i,
  milch: /milchprodukt|molkereiprodukt|joghurt|dairy|\bmilk\b/i,
  kaese: /käse(?!rei)|\bcheese|\bkaas\b/i,
  fleisch: /fleisch|wurst|geflügel|\bmeats?\b/i,
  fisch: /\bfisch(e|waren)?\b|\bfish\b/i,
  brot: /\bbrot|backware|\bbread/i,
  honig: /\bhonig|\bhoney/i,
  blumen: /\bblumen|\bpflanzen|flowers|\bplants\b/i,
  gewuerze: /kräuter|gewürze|\bherbs|\bspices/i,
  feinkost: /antipasti|\boliven\b|feinkost/i,
  getraenke: /\bwein\b|\bsaft\b|fruchtsaft|fruchtsäfte|\bmost\b/i,
};
const erkannt = (text) => MELDBAR.filter((id) => WORTE[id]?.test(text));

// Waren aus dem Karteneintrag. product und produce nennen Waren direkt. In der Beschreibung zählt nur eine Aufzählung
// (mindestens zwei Waren), denn dort stehen auch Geschichten („Der Eiermann mit den Kartoffeln …“).
export function warenAusKarte(t = {}) {
  const direkt = erkannt([t.product, t.produce].filter(Boolean).join('; '));
  const text = erkannt(t.description || '');
  return MELDBAR.filter((id) => direkt.includes(id) || (text.length >= 2 && text.includes(id)));
}

export const bioAusKarte = (t = {}) => ({ only: 'ganz', yes: 'auch', limited: 'auch' }[t.organic] || '');

// Alles, was über das Angebot bekannt ist: { waren: [ids], quellen: ['karte', 'erzeuger', 'besucher'], bio }
export function marktAngebot(tags, haendler = [], gemeldet = []) {
  const teile = {
    karte: warenAusKarte(tags),
    erzeuger: haendler.flatMap((h) => h.produkte || []).filter(ware),
    besucher: gemeldet.filter(istWare),
  };
  const da = new Set(Object.values(teile).flat());
  const bio = bioAusKarte(tags);
  const quellen = Object.keys(teile).filter((q) => teile[q].length);
  if (bio && !quellen.includes('karte')) quellen.unshift('karte');
  return { waren: [...ALLE.keys()].filter((id) => da.has(id)), quellen, bio };
}
