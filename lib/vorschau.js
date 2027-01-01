// Vorschau, wenn ein Link zur App in WhatsApp, Facebook & Co. geteilt wird: Bild, Überschrift und Text je nach Link.
//   /                    Bild des Tages (wechselt nach Wochentag)
//   /?zeige=hof          Bild des Bereichs
//   /?von=…&nach=…       geteilte Fahrt mit den Orten in der Überschrift
// Winterbilder vom 1. Dezember bis 6. Januar, wie auf der Startseite. Jedes Bild hat eine eigene Adresse,
// weil Facebook Bilder dauerhaft je Adresse merkt: geänderte Bilder unter neuem Ordner (v2 …) ablegen, alte liegen lassen.
import { HAUPTADRESSE } from './adresse.js';
import { bereichAus } from '../public/teilen-bereiche.js';
import { parseShareParams } from '../public/share.js';
import { LINK, unerlaubtesWort } from '../public/wortfilter.js';

export const BILD_ORDNER = '/vorschau/v1';

export const THEMEN = {
  ueberblick: { titel: 'Goldroute: Günstig tanken. Direkt vom Hof.', text: 'Günstig tanken, Höfe, Wochenmärkte, Ausflüge und Navigation in einer App. Kostenlos, ohne Werbung, ohne Anmeldung.' },
  tanken: { titel: 'Günstig tanken auf deiner Route', text: 'Die Goldroute zeigt günstige Tankstellen auf deiner Strecke, auch im Vergleich zu Holland. Kostenlos und ohne Anmeldung.' },
  hof: { titel: 'Höfe und Erzeuger an deinem Weg', text: 'Hofläden, Hofautomaten, Imkereien und mehr, mit Öffnungszeiten und Weg dorthin. Kostenlos und ohne Anmeldung.' },
  markt: { titel: 'Wochenmärkte in deiner Nähe', text: 'Such nach Ort und Tag und sieh, was es dort gibt. Kostenlos und ohne Anmeldung.', immerGleich: true },
  ausflug: { titel: 'Dein Ausflug, fertig geplant', text: 'Genussrouten zu Höfen, Burgen, Seen und Aussichtspunkten. Kostenlos und ohne Anmeldung.' },
  kinder: { titel: 'Ein Erlebnistag für Kinder, fertig geplant', text: 'Spielplätze, Tiere, Schwimmbäder und Museen zum Mitmachen in deiner Nähe, passend zum Alter. Nahe Ziele ohne Eintritt zuerst. Kostenlos und ohne Anmeldung.' },
  unterwegs: { titel: 'Entspannt unterwegs mit der Goldroute', text: 'Navigation mit Tankstopps und Hinweisen zu Stau, Wetter und Pausen. Kostenlos und ohne Anmeldung.' },
  fahrt: { titel: 'Eine Fahrt für dich', text: 'Strecke, Spritpreise und Tankstopp ansehen, mit frischen Preisen.' },
};

// Sonntag bis Samstag. Freitags die Märkte, weil samstags die meisten sind.
export const WOCHE = ['ueberblick', 'tanken', 'hof', 'ueberblick', 'unterwegs', 'markt', 'ausflug'];

const berlin = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' });
/** Wochentag und Winterzeit nach deutscher Uhr, der Server läuft in UTC. */
function tagInBerlin(jetzt) {
  const [, monat, tag] = berlin.format(jetzt).split('-').map(Number);
  return { wochentag: new Date(`${berlin.format(jetzt)}T12:00:00Z`).getUTCDay(), winter: monat === 12 || (monat === 1 && tag <= 6) };
}

export function bildPfad(thema, winter) {
  return `${BILD_ORDNER}/${thema}${THEMEN[thema].immerGleich ? '' : winter ? '-winter' : '-sommer'}.jpg`;
}

// Der Ort kommt aus dem Link, den kann jeder schreiben: nur kurz und ohne Links oder grobe Wörter in die Überschrift.
const ort = (s) => (s && s.length <= 60 && !LINK.test(s) && !unerlaubtesWort(s) ? s : '');

/** Vorschau zu einer Adresse der App: { titel, text, url, bild }. */
export function vorschau(url, jetzt = new Date()) {
  const { wochentag, winter } = tagInBerlin(jetzt);
  const fahrt = parseShareParams(url.search);
  const bereich = bereichAus(url.search);
  const thema = fahrt ? 'fahrt' : bereich ?? WOCHE[wochentag];
  let { titel } = THEMEN[thema];
  let adresse = `${HAUPTADRESSE}/`;
  if (fahrt) {
    const [von, nach] = [ort(fahrt.start), ort(fahrt.end)];
    if (nach && (von || !fahrt.start)) titel = von ? `Fahrt: ${von} → ${nach}` : `Fahrt nach ${nach}`;
    // Facebook liest die Vorschau unter og:url. Stünde dort die Startseite, käme deren Bild.
    adresse += url.search;
  } else if (bereich) adresse += `?zeige=${bereich}`;
  return { titel, text: THEMEN[thema].text, url: adresse, bild: HAUPTADRESSE + bildPfad(thema, winter) };
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Setzt die Vorschau in die og:-Angaben der fertigen Seite ein. */
export function mitVorschau(html, v) {
  const setze = (seite, name, wert) =>
    seite.replace(new RegExp(`(<meta property="${name}" content=")[^"]*(">)`), (_, a, b) => a + esc(wert) + b);
  return [['og:title', v.titel], ['og:description', v.text], ['og:url', v.url], ['og:image', v.bild], ['og:image:alt', v.titel]]
    .reduce((seite, [name, wert]) => setze(seite, name, wert), html);
}
