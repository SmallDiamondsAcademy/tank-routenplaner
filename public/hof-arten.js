// Welche Erzeuger die App kennt, mit Namen und Symbol. Gemeinsam für App und Server, ohne DOM.
export const ARTEN = {
  hofladen: { name: 'Hofladen', am: 'am Hofladen', icon: '🧺', mehrere: 'Hofläden' },
  automat: { name: 'Hofautomat', am: 'am Hofautomaten', icon: '🥚', mehrere: 'Hofautomaten' },
  imkerei: { name: 'Imkerei', am: 'an der Imkerei', icon: '🐝', mehrere: 'Imkereien' },
  manufaktur: { name: 'Manufaktur', am: 'an der Manufaktur', icon: '🏺', mehrere: 'Manufakturen' },
  markt: { name: 'Wochenmarkt', am: 'am Wochenmarkt', icon: '🥕', mehrere: 'Wochenmärkte' },
};
// Was ein Betrieb selbst eintragen kann (Wochenmärkte kommen aus der Karte).
export const EINTRAG_ARTEN = ['hofladen', 'automat', 'imkerei', 'manufaktur'];
const von = (h) => ARTEN[h?.art] || ARTEN.hofladen;
export const artName = (h) => von(h).name;
export const artAm = (h) => von(h).am;
// Automaten behalten in der Karte den Korb, ihr Schild sagt schon „Hofautomat“.
export const artIcon = (h) => (h?.art === 'automat' ? '🧺' : von(h).icon);
// „bei Bochum“, wenn im Karteneintrag selbst kein Ort steht (nächste Ortschaft, siehe scripts/orte-bauen.mjs).
export const ortText = (h) => h?.ort || (h?.nahe ? `bei ${h.nahe}` : '');
