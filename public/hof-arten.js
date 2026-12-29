// Welche Erzeuger die App kennt, mit Namen und Symbol. Gemeinsam für App und Server, ohne DOM.
export const ARTEN = {
  hofladen: { name: 'Hofladen', am: 'am Hofladen', icon: '🧺', mehrere: 'Hofläden' },
  automat: { name: 'Hofautomat', am: 'am Hofautomaten', icon: '🥚', mehrere: 'Hofautomaten' },
  imkerei: { name: 'Imkerei', am: 'an der Imkerei', icon: '🐝', mehrere: 'Imkereien' },
  manufaktur: { name: 'Manufaktur', am: 'an der Manufaktur', icon: '🏺', mehrere: 'Manufakturen' },
  getraenke: { name: 'Getränke-Erzeuger', am: 'beim Getränke-Erzeuger', icon: '🍷', mehrere: 'Getränke-Erzeuger' },
  holz: { name: 'Brennholz-Betrieb', am: 'beim Brennholz-Betrieb', icon: '🪵', mehrere: 'Brennholz-Betriebe' },
  markt: { name: 'Wochenmarkt', am: 'am Wochenmarkt', icon: '🥕', mehrere: 'Wochenmärkte' },
};
// Was ein Betrieb selbst eintragen kann (Wochenmärkte kommen aus der Karte).
export const EINTRAG_ARTEN = ['hofladen', 'automat', 'imkerei', 'manufaktur', 'getraenke', 'holz'];
const von = (h) => ARTEN[h?.art] || ARTEN.hofladen;
export const artName = (h) => von(h).name;
export const artAm = (h) => von(h).am;
// Automaten behalten in der Karte den Korb, ihr Schild sagt schon „Hofautomat“.
export const artIcon = (h) => (h?.art === 'automat' ? '🧺' : von(h).icon);
// „bei Bochum“, wenn im Karteneintrag selbst kein Ort steht (nächste Ortschaft, siehe scripts/orte-bauen.mjs).
export const ortText = (h) => h?.ort || (h?.nahe ? `bei ${h.nahe}` : '');

// ---------- Alkohol ----------
// Die App verkauft nichts, sie zeigt nur, was es bei den Erzeugern gibt. Trotzdem steht bei Wein, Bier, Likör und
// Bränden das Mindestalter dabei, und in der Live-Fahrt macht die App von sich aus nicht darauf aufmerksam.
const ALKOHOL = new RegExp([
  '(^|[^h]|[^c]h)wein(?!berg|traub|essig|stein|gelee|laub|blätter|käse)', 'riesling|silvaner|burgunder|gutedel|dornfelder|winzer|\\bviez\\b|federweiß',
  '\\bsekt|secco\\b|\\bcidre|\\bcider|\\bmet\\b|bier(?!schinken|wurst|brot|kruste|garten)|\\bpils|brauerei',
  'likör(?!kuchen|torte|praline)|liqueur|schnaps|brennerei|destille|spirituose|obstler|kirschwasser|bärwurz|grappa|whisk|wodka|\\bgin\\b|\\brum\\b|aquavit',
  '(obst|edel|korn|wein|trester|apfel|birnen|kirsch|kräuter)[- ]?br[aä]nd|\\bbrände\\b',
].join('|'), 'i');
export const istAlkohol = (text) => ALKOHOL.test(text || '') && !/alkoholfrei|ohne alkohol/i.test(text);
// Hat dieser Erzeuger Alkohol im Angebot? Beim Getränke-Erzeuger zählt auch der Name („Weingut Müller“).
// Winzer und Brennereien aus der Karte heißen oft nur „Hohenfelser Hof“: Dort gilt Alkohol als gegeben, außer bei Mostereien.
const ausKarte = (h) => h?.art === 'getraenke' && String(h.id || '').startsWith('osm-') && !/most|saft|kelter/i.test(h.name);
export const hatAlkohol = (h) => ausKarte(h) || [h?.art === 'getraenke' ? h.name : '', h?.beschreibung, ...String(h?.mehr || '').split(/[,;]/),
  ...(h?.sortiment || []).map((r) => r.produkt), ...(h?.specials || []).map((s) => s.titel)].some(istAlkohol);
export const ALKOHOL_TEXT = 'Wein und Bier ab 16, Likör und Spirituosen ab 18 Jahren. Wer fährt, probiert erst zu Hause.';

// ---------- Kaminholz ----------
// Brennholz-Betriebe schlägt die App nie von sich aus vor (kein Ausflugsziel, kein Tipp am Steuer), nur wenn Kaminholz auf der Einkaufsliste steht.
export const hatHolz = (h) => h?.art === 'holz' || (h?.produkte || []).some((p) => (p.id || p) === 'kaminholz');
// Zahlen: Bayerische Landesanstalt für Wald und Forstwirtschaft, Merkblatt 20 „Scheitholz“; Holzfeuchte nach 1. BImSchV.
export const HOLZ_TEXT = 'Kaminholz: Frag vorher nach Menge, Abholung und Lieferung. Beim Preisvergleich zählt das Maß: 1 Raummeter (gestapelt) sind rund 1,5 Schüttraummeter (lose geschüttet). In Deutschland darf nur trockenes Holz mit weniger als 25 % Holzfeuchte in den Ofen.';
