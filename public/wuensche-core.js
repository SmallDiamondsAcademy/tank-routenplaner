// Wunschbox: Bereiche und die Suche nach ähnlichen Wünschen. Ohne DOM, damit es sich testen lässt.

export const KATEGORIE_TEXT = {
  tanken: 'Tanken & Preise', route: 'Route & Karte', live: 'Live-Fahrt & Sprache', einkauf: 'Höfe, Märkte & Einkaufen',
  alarm: 'Preis-Alarm', design: 'Aussehen & Bedienung', erzeuger: 'Erzeuger-Vorschlag', fehler: 'Problem', sonstiges: 'Sonstiges',
};

// Wörter, die in fast jedem Wunsch vorkommen und deshalb nichts über Ähnlichkeit sagen.
const FUELLWOERTER = new Set(`aber alle allem allen aller alles anzeigen app auch auf aus bei beim bitte dann das dass dem den der des die dies diese doch
  durch ein eine einem einen einer eines einfach funktion fuer gerne gibt goldroute haben hier ich immer ist kann kein keine koennen
  koennte man mehr mein meine mir mit moechte moeglich nach nicht noch nur oder ohne schoen sein sich sind soll sollte sowie
  tankstelle tankstellen ueber und unter vom von waere wenn wird wuensche wunsch zeigen zeigt zum zur`.split(/\s+/));

// Bei Betrieben sagt die Art nichts aus: „Imkerei A“ und „Imkerei B“ sind verschiedene Betriebe.
const BETRIEBSARTEN = new Set(`bauer bauernhof biohof brauerei brennerei familie familienbetrieb fischerei gaertnerei hof hofladen imkerei imker kaeserei
  landwirt manufaktur metzgerei milchtankstelle mosterei muehle obsthof spargelhof weingut winzer`.split(/\s+/));
export const ohneBetriebsart = (name) => woerter(name).filter((w) => !BETRIEBSARTEN.has(w)).join(' ');

const grund = (s) => String(s ?? '').toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

export const woerter = (text) => [...new Set(grund(text).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !FUELLWOERTER.has(w)))];

// „Waschanlage“ passt zu „Waschanlagen“ und „Autowaschanlage“, „Stau“ nur zu „Stau“ und „Staus“.
const stamm = (w) => (w.length >= 6 ? w.replace(/(en|er|n|e|s)$/, '') : w);

export function wortPasst(x, y) {
  const [a, b] = [stamm(x), stamm(y)];
  if (a === b) return true;
  const [kurz, lang] = a.length <= b.length ? [a, b] : [b, a];
  if (kurz.length >= 4 && lang.startsWith(kurz) && lang.length - kurz.length <= 2) return true;
  return kurz.length >= 6 && lang.includes(kurz);
}

// Die passendsten Einträge zum getippten Text, beste zuerst. `textVon` liefert den Suchtext eines Eintrags.
export function aehnliche(eingabe, liste, textVon, max = 3) {
  const gesucht = woerter(eingabe);
  if (!gesucht.length) return [];
  return liste
    .map((eintrag) => {
      const da = woerter(textVon(eintrag));
      const treffer = gesucht.filter((g) => da.some((d) => wortPasst(g, d))).length;
      return { eintrag, treffer, anteil: treffer / gesucht.length };
    })
    .filter((x) => x.treffer >= 2 || x.anteil >= 0.5)
    .sort((a, b) => b.treffer - a.treffer || b.anteil - a.anteil)
    .slice(0, max)
    .map((x) => x.eintrag);
}

// Vorschlag für einen Erzeuger als Titel: „Hof Beispiel, Bochum“.
export const erzeugerTitel = (betrieb, ort) => [betrieb, ort].map((s) => String(s ?? '').trim()).filter(Boolean).join(', ');
