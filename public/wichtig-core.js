// „Gerade wichtig“: aktuelle Spartipps für die Startseite. Reine Rechenregeln, ohne Browser testbar.
// Jeder Tipp hat `von` (ab wann) und `bis` (ab diesem Moment weg), beides mit Zeitzone. Abgelaufenes verschwindet von selbst.
// Reihenfolge = Wichtigkeit, der erste gültige Tipp steht groß da. Bitte nur Angaben eintragen, die eine Quelle belegt.
// `text` darf eine Funktion sein: ({ liter, eigenerTank }) => Text.

export const RABATT_CENT = 17; // Energiesteuer 14 Cent plus Umsatzsteuer, laut Bundesregierung „rund 17 Cent“
const JAHRESWECHSEL = '2027-01-01T00:00:00+01:00';
const SILVESTER_MITTAG = '2026-12-31T12:00:00+01:00';
const DECKEL_START = '2027-01-06T00:00:00+01:00';
const DECKEL_ENDE = '2027-05-01T00:00:00+02:00'; // Verordnung zunächst bis Ende April 2027

const REGIERUNG_RABATT = { name: 'Bundesregierung', url: 'https://www.bundesregierung.de/breg-de/aktuelles/gesetzliche-neuregelungen-oktober-2026-2454624' };
const REGIERUNG_DECKEL = { name: 'Bundesregierung', url: 'https://www.bundesregierung.de/breg-de/schwerpunkte/wirksam-regieren/spritpreisdeckel-beschlossen-2463468' };
const ADAC = { name: 'ADAC', url: 'https://www.adac.de/verkehr/tanken-kraftstoff-antrieb/benzin-und-diesel/spritpreisdeckel/' };
const ANWB = { name: 'ANWB (niederländisch)', url: 'https://www.anwb.nl/auto/brandstof/accijns-en-btw' };

const euro = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rabattSatz = ({ liter, eigenerTank }) =>
  `Bei ${eigenerTank ? `deinem ${liter}-Liter-Tank` : `${liter} Litern`} geht es um bis zu ${euro((liter * RABATT_CENT) / 100)} €.`;

export const TIPPS = [
  {
    id: 'rabatt-ende', bis: SILVESTER_MITTAG, frist: '2026-12-31',
    titel: 'Volltanken, spätestens Silvester vor 12 Uhr',
    text: (t) => `Am 31. Dezember endet der Tankrabatt von rund ${RABATT_CENT} Cent je Liter. ${rabattSatz(t)}`,
    quelle: REGIERUNG_RABATT,
  },
  {
    id: 'rabatt-letzter-abend', von: SILVESTER_MITTAG, bis: JAHRESWECHSEL, frist: '2026-12-31',
    titel: 'Heute noch volltanken',
    text: (t) => `Um Mitternacht endet der Tankrabatt von rund ${RABATT_CENT} Cent je Liter. ${rabattSatz(t)} Bis dahin dürfen die Preise nur noch sinken.`,
    quelle: REGIERUNG_RABATT,
  },
  {
    id: 'vor-zwoelf', bis: SILVESTER_MITTAG,
    titel: 'Am besten kurz vor 12 Uhr tanken',
    text: 'Bis Silvester dürfen Tankstellen nur einmal am Tag erhöhen, und zwar um 12 Uhr. Im Ruhrgebiet sprang Diesel in unseren Messungen kurz vor Weihnachten mittags um gut 20 Cent nach oben.',
    quelle: ADAC,
  },
  {
    id: 'luecke', von: JAHRESWECHSEL, bis: DECKEL_START,
    titel: 'Jetzt vor jedem Tanken vergleichen',
    text: 'Der Tankrabatt ist vorbei, und die Preise dürfen wieder mehrmals am Tag steigen. Der Spritpreisdeckel gilt erst ab dem 6. Januar.',
    quelle: ADAC,
  },
  {
    id: 'deckel', von: DECKEL_START, bis: DECKEL_ENDE,
    titel: 'Zum Tanken von der Autobahn abfahren',
    text: 'Für Super E5, Super E10 und Diesel gilt jetzt ein Höchstpreis. An der Autobahn darf er 35 Cent je Liter höher liegen.',
    quelle: ADAC,
  },
  {
    id: 'deckel-sorten', von: DECKEL_START, bis: DECKEL_ENDE,
    titel: 'Der Höchstpreis ist kein Sparpreis',
    text: 'Er ist nur die Obergrenze, vergleichen lohnt sich weiter. Für Super Plus, Premiumdiesel und HVO100 gilt er nicht.',
    quelle: REGIERUNG_DECKEL,
  },
  {
    id: 'holland', von: JAHRESWECHSEL, bis: '2027-02-01T00:00:00+01:00',
    titel: 'Nahe der Grenze: Holland neu vergleichen',
    text: 'In Deutschland fällt der Tankrabatt weg, in den Niederlanden läuft der Steuernachlass auf Benzin und Diesel 2027 weiter. Die Goldroute rechnet den Umweg gleich mit.',
    quelle: ANWB,
  },
  {
    id: 'e10', nicht: ['diesel', 'e10'],
    titel: 'Super E10 statt E5 tanken',
    text: 'Das spart meist 5 bis 6 Cent je Liter. Fast alle Benziner ab Baujahr 2011 vertragen E10. Ob deiner dabei ist, steht oft im Tankdeckel oder im Handbuch.',
    quelle: ADAC,
  },
];

/** Alle Tipps, die jetzt gelten und zum Kraftstoff passen. `fuel` ist null, wenn noch kein Auto gespeichert ist. */
export function aktuelleTipps(jetzt = Date.now(), { fuel = null, liter = 50 } = {}, tipps = TIPPS) {
  // Alle Tipps drehen sich ums Tanken. Wer elektrisch fährt, braucht sie nicht.
  if (fuel === 'elektro') return [];
  const t = Number(jetzt);
  return tipps
    .filter((x) => (!x.von || t >= Date.parse(x.von)) && (!x.bis || t < Date.parse(x.bis)) && !x.nicht?.includes(fuel))
    .map((x) => ({
      ...x,
      text: typeof x.text === 'function' ? x.text({ liter, eigenerTank: fuel !== null }) : x.text,
      frist: x.frist ? fristText(x.frist, t) : '',
    }));
}

const tagFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' });

/** „Noch 5 Tage“, „Nur noch bis morgen“, „Nur noch heute“, nach deutscher Uhrzeit. */
export function fristText(letzterTag, jetzt = Date.now()) {
  const tage = Math.round((Date.parse(letzterTag) - Date.parse(tagFmt.format(jetzt))) / 864e5);
  if (tage < 0) return '';
  return tage === 0 ? 'Nur noch heute' : tage === 1 ? 'Nur noch bis morgen' : `Noch ${tage} Tage`;
}
