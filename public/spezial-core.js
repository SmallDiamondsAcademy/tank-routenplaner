// Rechenteil für den Reiter „Regional“ (ohne DOM, damit testbar): regionale und saisonale Spezialitäten aus
// regionen.js und das, was Höfe selbst eingetragen haben (Saison-Specials, Preisliste, weitere Produkte).
// Jede Angabe wird über Stichworte einer Gruppe zugeordnet. Dieselben Stichworte finden die passenden Höfe.
// Kein Lookbehind in den Mustern: damit startet die App auf alten iPhones nicht.
import { jetztDort } from './regionen.js';
import { aktuelleSpecials } from './hof-specials.js';

export const GRUPPEN = [
  { id: 'schinken', label: 'Schinken & Wurst', icon: '🥓' },
  { id: 'kaese', label: 'Käse & Milch', icon: '🧀' },
  { id: 'fleisch', label: 'Fleisch & Wild', icon: '🥩' },
  { id: 'fisch', label: 'Fisch', icon: '🐟' },
  { id: 'gemuese', label: 'Gemüse & Kartoffeln', icon: '🥬' },
  { id: 'obst', label: 'Obst & Beeren', icon: '🍎' },
  { id: 'honig', label: 'Honig & Aufstrich', icon: '🍯' },
  { id: 'trinken', label: 'Wein, Saft & Brände', icon: '🍷' },
  { id: 'brot', label: 'Brot, Öl & Gebäck', icon: '🍞' },
  { id: 'sonst', label: 'Sonstiges', icon: '🧺' },
];

// Die erste passende Zeile bestimmt die Gruppe. `produkte` = Kategorien aus hof-produkte.js, in denen es das gibt.
// `besonders`: gilt in der Preisliste eines Hofs immer als Spezialität. Alles andere (Eier, Kartoffeln, Obst …)
// nur dann, wenn es zur Gegend des Hofs gehört.
const THEMEN = [
  { re: /schinken|speck(?!stein)/i, gruppe: 'schinken', produkte: ['fleisch'], besonders: true },
  { re: /wurst|würst|salami|saumagen|mettende|grützwurst|stippgrütze/i, gruppe: 'schinken', produkte: ['fleisch'], besonders: true },
  { re: /käse|kaese|raclette/i, gruppe: 'kaese', produkte: ['kaese'], besonders: true },
  { re: /fisch|forelle|karpfen|räucheraal|\baal\b|felchen|maräne|renken|saibling|krabbe|hering|matjes|sprotten|austern/i, gruppe: 'fisch', produkte: [], besonders: true },
  { re: /\bwild\b|wildfleisch|wildbret|rehfleisch|hirschfleisch|wildschwein/i, gruppe: 'fleisch', produkte: [], besonders: true },
  { re: /(^|[^f])lamm|schaf(?![ft])|schnucke/i, gruppe: 'fleisch', produkte: [], besonders: true },
  { re: /gänse|\bgans\b|puten|geflügel/i, gruppe: 'fleisch', produkte: ['fleisch'], besonders: true },
  { re: /fleisch|rind(er)?\b|schwein|höhenvieh/i, gruppe: 'fleisch', produkte: ['fleisch'] },
  { re: /honig|sanddorn|apfelkraut|marmelade|aufstrich/i, gruppe: 'honig', produkte: ['honig'], besonders: true },
  { re: /(^|[^h]|[^c]h)wein(?!berg)|riesling|silvaner|gutedel|burgunder|\bviez\b|\bsekt\b|winzer/i, gruppe: 'trinken', produkte: ['getraenke'], besonders: true },
  { re: /obstbr[aä]nd|edelbr[aä]nd|kirschwasser|bärwurz|likör|brennerei/i, gruppe: 'trinken', produkte: [], besonders: true },
  { re: /saft(?!ig)/i, gruppe: 'trinken', produkte: ['getraenke'] },
  { re: /pumpernickel|stollen/i, gruppe: 'brot', produkte: ['brot'], besonders: true },
  { re: /leinöl|rapsöl|kürbiskernöl|ölmühle/i, gruppe: 'brot', produkte: [], besonders: true },
  { re: /brot|kuchen/i, gruppe: 'brot', produkte: ['brot'] },
  { re: /spargel/i, gruppe: 'gemuese', produkte: ['spargel'] },
  { re: /kartoffel/i, gruppe: 'gemuese', produkte: ['kartoffeln'] },
  { re: /champignon|pilze/i, gruppe: 'gemuese', produkte: [] },
  { re: /hörnla/i, gruppe: 'gemuese', produkte: ['kartoffeln'] },
  { re: /zwiebel|kresse|kräuter|filderkraut|sauerkraut/i, gruppe: 'gemuese', produkte: ['gemuese'] },
  { re: /grünkern/i, gruppe: 'brot', produkte: ['mehl'], besonders: true },
  { re: /linsen/i, gruppe: 'gemuese', produkte: [], besonders: true },
  { re: /kohl\b/i, gruppe: 'gemuese', produkte: ['gemuese'] },
  { re: /rübchen/i, gruppe: 'gemuese', produkte: ['gemuese'] },
  { re: /gurke/i, gruppe: 'gemuese', produkte: ['gemuese'] },
  { re: /meerrettich/i, gruppe: 'gemuese', produkte: ['gemuese'] },
  { re: /gemüse|kürbis/i, gruppe: 'gemuese', produkte: ['gemuese'] },
  { re: /erdbeer/i, gruppe: 'obst', produkte: ['obst'] },
  { re: /heidelbeer|blaubeer/i, gruppe: 'obst', produkte: ['obst'] },
  { re: /kirsch(?!wasser)/i, gruppe: 'obst', produkte: ['obst'] },
  { re: /(^|[^z])apfel(?!saft|kraut|wein)|äpfel|birne/i, gruppe: 'obst', produkte: ['obst'] },
  { re: /zwetsch|pflaume|pfirsich/i, gruppe: 'obst', produkte: ['obst'] },
  { re: /kastanie|walnuss|walnüsse|haselnüsse/i, gruppe: 'obst', produkte: [] },
  { re: /\bobst\b|beeren/i, gruppe: 'obst', produkte: ['obst'] },
  { re: /milch|joghurt|quark/i, gruppe: 'kaese', produkte: ['milch'] },
];

const themen = (text) => THEMEN.filter((t) => t.re.test(text || ''));
const KATEGORIE_GRUPPE = { fleisch: 'fleisch', kaese: 'kaese', milch: 'kaese', gemuese: 'gemuese', kartoffeln: 'gemuese',
  spargel: 'gemuese', obst: 'obst', honig: 'honig', getraenke: 'trinken', senf: 'sonst', brot: 'brot', mehl: 'brot' };

export const gruppeVon = (text, kategorie) => themen(text)[0]?.gruppe || KATEGORIE_GRUPPE[kategorie] || 'sonst';

export function kmZwischen(a, b) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2
    + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// So weit reicht „in der Nähe“ (bis zum Rand der Gegend oder bis zum Hof, Luftlinie).
export const NAH_KM = 60;

// Typisches der Gegenden, das es jetzt gibt. `ort`: null (überall), { region } oder { lat, lng }.
// Sortiert nach Entfernung, dann Saisonware zuerst, dann das, was es nur in wenigen Gegenden gibt.
export function regionalListe(regionen, { ort = null, now = new Date() } = {}) {
  // `still`: Gegenden mit nur allgemeinen Erzeugnissen (Honig, Kartoffeln) erscheinen nur, wenn man sie auswählt.
  const alle = regionen.filter((r) => !r.still || r.id === ort?.region).flatMap((region) => jetztDort(region, now).map((d) => ({
    id: `${region.id}|${d.text}`, region, icon: d.icon, text: d.text, saison: d.saison, gruppe: gruppeVon(d.text),
    // 0 = man ist schon in der Gegend
    km: ort?.lat != null ? Math.max(0, Math.round(kmZwischen(ort, region) - region.km)) : null,
  })));
  const oft = new Map();
  for (const x of alle) oft.set(x.text, (oft.get(x.text) || 0) + 1);
  return alle
    .filter((x) => (ort?.region ? x.region.id === ort.region : x.km == null || x.km <= NAH_KM))
    .sort((a, b) => (a.km ?? 0) - (b.km ?? 0) || Number(b.saison) - Number(a.saison) || oft.get(a.text) - oft.get(b.text)
      || a.text.localeCompare(b.text, 'de'));
}

// Was Höfe selbst als Besonderheit anbieten: Saison-Specials, Spezialitäten aus der Preisliste und aus
// „Weitere Produkte“. → [{ hof, km, angebote: [{ art, gruppe, titel, … }] }], Höfe mit Special zuerst, dann nah zuerst.
export function hofAngebote(hoefe, regionen, { ort = null, now = new Date() } = {}) {
  const region = ort?.region ? regionen.find((r) => r.id === ort.region) : null;
  return (hoefe || []).map((hof) => {
    const km = ort?.lat != null ? Math.round(kmZwischen(ort, hof)) : null;
    if (km != null && km > NAH_KM) return null;
    if (region && kmZwischen(region, hof) > region.km) return null;
    // Typisches der Gegend dieses Hofs: Kartoffeln sind in der Heide etwas Besonderes, anderswo Alltag.
    const typisch = new Set(regionen.filter((r) => !r.still && kmZwischen(r, hof) <= r.km)
      .flatMap((r) => jetztDort(r, now)).flatMap((d) => themen(d.text)));
    const spezial = (text) => themen(text).some((t) => t.besonders || typisch.has(t));
    const angebote = [
      ...aktuelleSpecials(hof, now).map((s) => ({ art: 'special', gruppe: gruppeVon(`${s.titel} ${s.text}`), titel: s.titel, special: s })),
      ...(hof.sortiment || []).filter((r) => spezial(r.produkt))
        .map((r) => ({ art: 'preisliste', gruppe: gruppeVon(r.produkt, r.kategorie), titel: r.produkt, preis: r.preis, einheit: r.einheit, hinweis: r.hinweis })),
      ...String(hof.mehr || '').split(/[,;]/).map((s) => s.trim()).filter((s) => s && spezial(s))
        .map((s) => ({ art: 'mehr', gruppe: gruppeVon(s), titel: s })),
    ];
    return angebote.length ? { hof, km, angebote } : null;
  }).filter(Boolean).sort((a, b) => Number(b.angebote[0].art === 'special') - Number(a.angebote[0].art === 'special')
    || (a.km ?? 0) - (b.km ?? 0) || a.hof.name.localeCompare(b.hof.name, 'de'));
}

// Filter für die Hof-Angebote. „Jetzt Saison“ heißt hier: läuft als Saison-Special.
export function filterAngebote(liste, { gruppe = '', saison = false } = {}) {
  return liste.map((x) => ({ ...x, angebote: x.angebote.filter((a) => (!gruppe || a.gruppe === gruppe) && (!saison || a.art === 'special')) }))
    .filter((x) => x.angebote.length);
}

export const filterRegional = (liste, { gruppe = '', saison = false } = {}) => liste.filter((x) => (!gruppe || x.gruppe === gruppe) && (!saison || x.saison));

// Höfe, bei denen es die Spezialität geben kann. `genannt`: steht wörtlich im Eintrag des Hofs.
// Sonst führt der Hof laut Eintrag nur die passende Warengruppe (z. B. Fleisch & Wurst), dann besser nachfragen.
// Produkte, die nur aus dem Namen vermutet sind, zählen nicht als Warengruppe.
export function hoefeZu(text, hoefe) {
  const th = themen(text);
  const produkte = new Set(th.flatMap((t) => t.produkte));
  return (hoefe || []).map((hof) => {
    const eintrag = [hof.name, hof.beschreibung, hof.mehr, ...(hof.sortiment || []).map((r) => r.produkt),
      ...(hof.specials || []).map((s) => s.titel)].filter(Boolean).join(' · ');
    const genannt = th.some((t) => t.re.test(eintrag));
    const fuehrt = (hof.produkte || []).filter((p) => p.sicher && produkte.has(p.id)).map((p) => p.id);
    return { hof, genannt, fuehrt };
  }).filter((x) => x.genannt || x.fuehrt.length)
    .sort((a, b) => Number(b.genannt) - Number(a.genannt) || (a.hof.entfernungKm ?? 0) - (b.hof.entfernungKm ?? 0));
}
