// Schutz vor Unsinn in Hof-Einträgen: grobe Beleidigungen, Hetze, Sexuelles, Betrugswerbung und versteckte Links.
// Gemeinsam für Server (Prüfung beim Speichern) und Browser, deshalb ohne DOM
// und ohne Lookbehind in den Mustern (ältere iPhones). Der Filter hält nur Eindeutiges auf.
// Wichtig sind wenige Fehlalarme: „Ochsenschwanz“, „Barsch“, „Zuchtsau“ oder „Hanföl“ sind auf einem Hof normal.
// Deshalb zählen ganze Wörter; nur bei Einträgen mit * auch der Wortanfang und bei *wort* jede Stelle im Wort.

const TLDS = 'de|com|net|org|nl|eu|ru|xyz|top|info|biz|shop|store|online|site|club|click|link|app|io|ly|gl|cc|tv|ch|at|be|pl|dk|cz|uk|us';
export const LINK = new RegExp(`(h(tt|xx)ps?:\\/\\/|www\\.|\\b[\\w-]+\\.(${TLDS})\\b)`, 'i');

const WOERTER = `
  arsch arschloch* arschgeig* arschlecke* *wichser* *hurensohn* *hurensoehn* hure huren nutte nutten *fotze fotzen
  fick-dich* fick-euch* ficken ficker fickt gefickt *fickdich* verfickt* fuck* *motherfuck* missgeburt* schlampe schlampen *schwuchtel*
  scheisse* scheiss beschissen* bescheuert* vollidiot* idiot idioten spast spasti spasten mongo drecksau drecksaeue*
  penner verpiss* halt-die-fresse
  neger nigger* kanake* judensau* judenschwein* untermensch* nazi nazis heil-hitler *siegheil* sieg-heil hitler* waffen-ss
  auslaender-raus vergasen kinderfick*
  porno* sex sexy sextreff* sexkontakt* penis vagina titten blowjob* dildo* escort escortservice* bordell* nacktbilder*
  *vergewaltig* paedophil*
  kokain heroin crystal-meth ecstasy viagra* cialis
  online-casino* casinobonus* sportwetten* schnell-reich* kredit-ohne-schufa* penisverlaengerung*
  betrueger* abzocker* tierquaeler
`.trim().split(/\s+/);

const flucht = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MUSTER = new RegExp(`(?:^| )(?:${WOERTER.map((w) => {
  const kern = flucht(w.replace(/^\*|\*$/g, '')).replace(/-/g, '[ ]?');
  return `${w.startsWith('*') ? '[a-z0-9]*' : ''}${kern}${w.endsWith('*') ? '[a-z0-9]*' : ''}`;
}).join('|')})(?= |$)`);

const ZIFFERN = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const KYRILLISCH = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', к: 'k' };

// Einheitliche Schreibweise, damit Tricks wie „f i c k e n“, „F1cken“ oder „Aaarsch“ nicht durchrutschen.
export function normal(text) {
  let s = String(text ?? '').toLowerCase()
    .replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, '')
    .normalize('NFKC')
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[аеорсухік]/g, (c) => KYRILLISCH[c]);
  // Ziffern und Zeichen nur innerhalb von Wörtern als Buchstaben lesen („5 kg“ und „lecker!“ bleiben).
  s = s.replace(/[a-z0-9@$!]+/g, (w) => (/[a-z]/.test(w) && /[a-z0-9@$!][a-z]/.test(w) ? w.replace(/[013457@$!](?=[a-z0-9@$!])/g, (c) => ZIFFERN[c]).replace(/[$@](?=$)/g, (c) => ZIFFERN[c]) : w));
  s = s.replace(/[^a-z0-9]+/g, ' ');
  // Einzeln getippte Buchstaben zusammenziehen: „f i c k e n“ → „ficken“.
  s = s.replace(/(^| )((?:[a-z] ){3,}[a-z])(?= |$)/g, (_, vor, m) => vor + m.replace(/ /g, ''));
  return s.trim();
}

// Findet ein unerlaubtes Wort oder liefert null.
export function unerlaubtesWort(text) {
  const s = normal(text);
  // Gedehnte Buchstaben: „fiiicken“ (→ 1) und „scheissse“ (→ 2) beide erkennen.
  for (const v of new Set([s, s.replace(/([a-z])\1{2,}/g, '$1$1'), s.replace(/([a-z])\1{2,}/g, '$1')])) {
    const m = MUSTER.exec(v);
    if (m) return m[0].trim();
  }
  return null;
}

// Prüft mehrere Texte auf Links und unerlaubte Wörter. Liefert eine Fehlermeldung oder null.
export function pruefeTexte(texte) {
  for (const t of texte) {
    if (!t) continue;
    if (LINK.test(t)) return 'Links bitte nur in die Felder „Webseite“, „Facebook“ und „Instagram“.';
    const wort = unerlaubtesWort(t);
    if (wort) return `Das Wort „${wort}“ ist hier nicht erlaubt. Ist das ein Irrtum? Dann schreib uns über das Impressum.`;
  }
  return null;
}
