// „Lass dich leiten“: ein Überraschungstag nach Themen. Man sagt nur, worauf man Lust hat, die App sucht die
// schönsten Orte rund um den Start aus und verrät sie erst unterwegs. Rechenteil ohne DOM, damit testbar.
// Geplant wird mit derselben Rechnung wie bei den Genussrouten (genuss-core.js); hier kommen Themen, Abwechslung
// (bei jedem Mal etwas anderes, schon Gezeigtes zuletzt) und die Andeutungen für verdeckte Stopps dazu.
import { ARTEN, amTagZu, brauchtZeiten, planeTag } from './genuss-core.js';

const HOF_ALLE = ['hofladen', 'manufaktur', 'imkerei', 'getraenke'];

// vorliebe: Zusatzpunkte je Art, nur diese Arten kommen vor. kern: mindestens eine davon gehört zum Thema.
// mix: Zahl der Höfe und Ziele bei [halber Tag, ganzer Tag].
export const THEMEN = {
  romantik: { label: 'Romantik', icon: '💛', text: 'Zeit zu zweit', vorliebe: { park: 3, aussicht: 3, wasser: 2, burg: 1.5 }, kern: ['park', 'aussicht', 'wasser', 'burg'], hoefe: [1, 1], ziele: [2, 3], hofArten: ['hofladen', 'manufaktur', 'getraenke'] },
  action: { label: 'Action', icon: '🧗', text: 'Klettern, Kart, Eisbahn', vorliebe: { action: 5, aussicht: 1, natur: 0, kurios: 0 }, kern: ['action'], hoefe: [1, 1], ziele: [1, 2] },
  bildung: { label: 'Bildung', icon: '🏛️', text: 'Museen und Geschichte', vorliebe: { museum: 4, kurios: 1.5, burg: 1 }, kern: ['museum'], hoefe: [1, 1], ziele: [1, 2] },
  natur: { label: 'Natur', icon: '🌿', text: 'Wald, Wasser, Weite', vorliebe: { natur: 2.5, wasser: 2.5, aussicht: 2, park: 0 }, kern: ['natur', 'wasser', 'aussicht'], hoefe: [1, 1], ziele: [2, 3] },
  burgen: { label: 'Burgen', icon: '🏰', text: 'Wie im Märchen', vorliebe: { burg: 4, aussicht: 0.5, park: 0 }, kern: ['burg'], hoefe: [1, 1], ziele: [2, 3] },
  genuss: { label: 'Genuss', icon: '🍯', text: 'Höfe und Handwerk', vorliebe: { aussicht: 0, park: 0, wasser: 0, burg: 0 }, kern: ['hof'], hoefe: [2, 3], ziele: [1, 1], hofArten: HOF_ALLE },
  familie: { label: 'Familie', icon: '🦌', text: 'Spielen, Tiere, Abenteuer', vorliebe: { kinder: 5, tiere: 5, action: 2, natur: 0, burg: 0.5, wasser: 0.5 }, kern: ['kinder', 'tiere', 'action'], hoefe: [1, 1], ziele: [1, 2] },
  kurios: { label: 'Kurioses', icon: '✨', text: 'Verborgen und besonders', vorliebe: { kurios: 4, aussicht: 0 }, kern: ['kurios'], hoefe: [1, 1], ziele: [2, 3] },
};
// Kein Thema gewählt: von allem das Schönste. Tierparks und Action nur auf Wunsch.
const ALLES = { vorliebe: { aussicht: 1.5, park: 1.5, kurios: 1.5, wasser: 1, burg: 0.5, natur: 0, museum: 0 }, hoefe: [1, 1], ziele: [2, 3] };

export const KM = { halb: 20, tag: 35 };
export const GESEHEN_MAX = 80;

export const gueltigeThemen = (liste) => [...new Set(Array.isArray(liste) ? liste : [])].filter((id) => Object.hasOwn(THEMEN, id));

/** Mehrere Themen zu einer Auswahl verbinden, zum Beispiel Romantik + Genuss. */
export function mische(ids, dauer = 'tag') {
  const themen = gueltigeThemen(ids).map((id) => THEMEN[id]);
  const quelle = themen.length ? themen : [ALLES];
  const i = dauer === 'halb' ? 0 : 1;
  const vorliebe = {};
  for (const t of quelle) for (const [art, p] of Object.entries(t.vorliebe)) vorliebe[art] = Math.max(vorliebe[art] ?? -Infinity, p);
  const km = KM[dauer] || KM.tag;
  return {
    vorliebe,
    interessen: new Set(Object.keys(vorliebe)),
    hofArten: new Set(quelle.flatMap((t) => t.hofArten || HOF_ALLE)),
    mix: { hoefe: Math.max(...quelle.map((t) => t.hoefe[i])), ziele: Math.max(...quelle.map((t) => t.ziele[i]), Math.min(3, themen.length)), km, umweg: km * 2.7 },
  };
}

const artVon = (s) => (s.typ === 'hof' ? 'hof' : s.item.art);
/** Themen, zu denen kein einziger Stopp gehört. */
export const ohneTreffer = (ids, stopps) => gueltigeThemen(ids).filter((id) => !stopps.some((s) => THEMEN[id].kern.includes(artVon(s))));

/** Weiß die App, dass man an dem Tag hineinkommt? Draußen und frei zugänglich zählt als ja. */
export function sicherOffen(typ, item, datum) {
  if (typ !== 'hof' && !brauchtZeiten(item)) return true;
  return amTagZu(item, datum) === false;
}

/**
 * Stellt einen Überraschungstag zusammen → { planen(faktor), themen }. `planen` liefert für jeden Faktor dieselbe
 * Mischung (einmal gewürfelt), damit die Tour beim Angleichen an die echte Fahrzeit nicht springt.
 * Erst nur mit Orten, die sicher offen sind; fehlt dann ein gewünschtes Thema, auch mit unbekannten Zeiten.
 * Passt das Thema neben den anderen Stopps nicht in die Zeit, hat es Vorrang: nur Orte, die dazugehören, ohne Hof.
 */
export function ueberraschung({ start, hoefe = [], ziele = [], datum, dauer = 'tag', themen = [], gesehen = [], wuensche = [], ausschluss = new Set(), rng = Math.random, now = new Date() }) {
  const ids = gueltigeThemen(themen);
  const { vorliebe, interessen, hofArten, mix } = mische(ids, dauer);
  const alt = new Set(gesehen);
  const mitBonus = (x, plus) => ({ ...x, bonus: (x.bonus || 0) + plus + rng() * 3 - (alt.has(x.id) ? 5 : 0) });
  const h = hoefe.map((x) => mitBonus(x, 0));
  const z = ziele.filter((x) => interessen.has(x.art)).map((x) => mitBonus(x, vorliebe[x.art]));
  const kern = new Set(ids.flatMap((id) => THEMEN[id].kern));
  const knapp = { ...mix, hoefe: kern.has('hof') ? 1 : 0, ziele: Math.max(1, mix.ziele - 1) };
  const plan = (faktor, streng, nurKern) => planeTag({
    start, datum, dauer, mix: nurKern ? knapp : mix, interessen, hofArten, faktor, now, ausschluss,
    hoefe: h.filter((x) => !streng || sicherOffen('hof', x, datum)),
    ziele: z.filter((x) => (!streng || sicherOffen('ziel', x, datum)) && (!nurKern || kern.has(x.art))),
  });
  return {
    themen: ids,
    planen(faktor = 1) {
      let best = null;
      for (const [streng, nurKern] of [[true, false], [true, true], [false, false], [false, true]]) {
        if (nurKern && !ids.length) continue;
        const p = plan(faktor, streng, nurKern);
        if (!p.stopps.length) continue;
        // wuensche: je Wunsch die passenden Sorten (`was`). Fehlt einer, sind auch Orte mit unbekannten Zeiten recht.
        const fehlt = ohneTreffer(ids, p.stopps).length + wuensche.filter((w) => !p.stopps.some((s) => w.includes(s.item.was))).length;
        if (!best || fehlt < best.fehlt) best = { p, fehlt };
        if (!fehlt) break;
      }
      return best ? best.p : plan(faktor, false, false);
    },
  };
}

/** Schon Gezeigtes merken: neueste vorn, ohne Doppelte, höchstens GESEHEN_MAX. */
export const merkeGesehen = (alt, neu) => [...new Set([...neu, ...(Array.isArray(alt) ? alt : [])])].filter((x) => typeof x === 'string').slice(0, GESEHEN_MAX);

const ANDEUTUNG = {
  aussicht: ['Hier liegt dir die Gegend zu Füßen', 'Ein Platz zum Weitblicken', 'Oben angekommen, tief durchatmen'],
  burg: ['Alte Mauern, die viel zu erzählen haben', 'Hier könnte ein Märchen anfangen', 'Ein Ort aus einer anderen Zeit'],
  museum: ['Hier gehst du klüger wieder raus', 'Drinnen wartet eine Entdeckung', 'Etwas zum Staunen, auch bei Regen'],
  wasser: ['Es glitzert, und es wird ruhig', 'Hier hörst du das Wasser', 'Ein Ufer zum Durchatmen'],
  natur: ['Raus aus dem Auto, rein ins Grüne', 'Hier hat die Natur das Sagen', 'Ein paar Schritte, die guttun'],
  park: ['Ein Spaziergang, der verzaubert', 'Schöne Wege, alte Bäume', 'Hier darf man trödeln'],
  kurios: ['Das sieht man nicht alle Tage', 'Dafür lohnt sich der Umweg', 'Daran fahren die meisten vorbei'],
  tiere: ['Hier wirst du neugierig angeschaut', 'Vier Beine, zwei Flügel, alles dabei', 'Leise sein lohnt sich hier'],
  kinder: ['Hier wird getobt und gelacht', 'Schuhe fest zubinden, gleich geht es los', 'Hier will keiner so schnell wieder weg'],
  action: ['Hier klopft das Herz schneller', 'Jetzt wird es sportlich', 'Trau dich'],
  hof: ['Hier wird es lecker', 'Frisch und direkt vom Erzeuger', 'Bring Appetit mit'],
};
const summe = (s) => [...String(s)].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 9973, 7);
/** Andeutung für einen verdeckten Stopp, für denselben Ort immer dieselbe. */
export function andeutung(s) {
  const liste = ANDEUTUNG[artVon(s)] || ANDEUTUNG.kurios;
  return liste[summe(s.item.id || s.item.name) % liste.length];
}
export const geheimName = (i) => `Überraschung ${i + 1}`;

/** Was man einpacken sollte, ohne zu verraten, wohin es geht. */
export function einpacken(stopps) {
  const arten = new Set(stopps.map(artVon));
  const hat = (...a) => a.some((x) => arten.has(x));
  return [
    hat('natur', 'aussicht', 'park', 'wasser', 'burg') && 'bequeme Schuhe',
    hat('hof') && 'eine Einkaufstasche und etwas Bargeld',
    hat('action') && 'sportliche Kleidung',
    hat('museum', 'tiere', 'action', 'kinder') && 'Geld für den Eintritt',
  ].filter(Boolean);
}

/** Muss man vor der Fahrt nachsehen, ob offen ist? Dann sagt es die App, auch wenn der Ort geheim bleibt. */
export const zeitenUnklar = (s, datum) => !s.fest && !sicherOffen(s.typ, s.item, datum) && s.offen !== true;

const TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Tage zur Auswahl: heute (bis 16 Uhr), morgen, dann die nächsten Samstag und Sonntag. → [{ datum, label }] */
export function auswahlTage(now = new Date()) {
  const tag = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12);
  const out = [];
  if (now.getHours() < 16) out.push({ datum: iso(now), label: 'Heute' });
  out.push({ datum: iso(tag(1)), label: 'Morgen' });
  for (let n = 2; n <= 8; n++) if ([0, 6].includes(tag(n).getDay())) out.push({ datum: iso(tag(n)), label: TAGE[tag(n).getDay()] });
  return out.slice(0, 4);
}

export const artText = (s) => (s.typ === 'hof' ? '' : s.item.was || ARTEN[s.item.art]?.label || '');
