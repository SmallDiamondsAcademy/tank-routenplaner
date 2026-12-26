// Wochenmärkte: Markttage aus der Karte lesen („Mi 08:00-13:00“ → „Mittwoch, 8–13 Uhr“) und die Märkte, auf denen
// ein Hof selbst steht. Wer auf einem Markt verkauft, sagt nur der Anbieter selbst; die App rät nichts.
// Gemeinsam für Server und App, ohne DOM.
import { TAGE, wocheAus, planAus, planGueltig, oeffnungsStatus } from './oeffnung-core.js';
import { pruefeTexte } from './wortfilter.js';

export const MAERKTE_MAX = 6;
export const MARKT_NAME_MAX = 60;
const OSM = /^(node|way|relation)-\d{1,15}$/;
const MONATE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const KURZ = { Mo: 'Mo', Tu: 'Di', We: 'Mi', Th: 'Do', Fr: 'Fr', Sa: 'Sa', Su: 'So' };
const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

const zeile = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// Karten-Angabe auf einen einfachen Wochenplan bringen: Feiertagsregel weg (die App rechnet Feiertage selbst),
// bei Sommer- und Winterzeiten die Regel für diesen Monat. '' = nicht sicher lesbar.
export function marktPlan(oh, now = new Date()) {
  if (!oh) return '';
  const monat = now.getMonth();
  const regeln = [];
  // „Tu 08:00-13:00, Fr 08:30-17:30“ meint zwei Regeln, „12:00+“ ein offenes Ende.
  const text = String(oh).replace(/(\d\d)\+/g, '$1').replace(/,PH\b/g, '').replace(/(:\d\d),\s*(?=(Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)\b)/g, '$1;');
  for (const roh of text.split(';')) {
    let r = roh.trim().replace(/,\s+/g, ',').replace(/\s*-\s*/g, '-').replace(/(^|[^\d:])(\d):(\d\d)/g, '$10$2:$3');
    if (!r || /^(PH|SH)(,(PH|SH))* (off|closed)$/i.test(r)) continue;
    const m = /^((?:[A-Z][a-z]{2})(?:-[A-Z][a-z]{2})?):?\s+(.+)$/.exec(r);
    if (m) {
      const [a, b = a] = m[1].split('-').map((x) => MONATE.indexOf(x));
      if (a < 0 || b < 0) return '';
      if (!(a <= b ? monat >= a && monat <= b : monat >= a || monat <= b)) continue;
      r = m[2];
    }
    regeln.push(r);
  }
  const w = wocheAus(regeln.join('; '));
  return w && !w.rund ? planAus(w.woche) : '';
}

// Bundesweite Feiertage: dann fällt der Markt meist aus oder wird verlegt.
export function istFeiertag(d) {
  const j = d.getFullYear();
  const tag = `${d.getMonth() + 1}-${d.getDate()}`;
  if (['1-1', '5-1', '10-3', '12-25', '12-26'].includes(tag)) return true;
  const abstand = Math.round((new Date(j, d.getMonth(), d.getDate()) - ostersonntag(j)) / 86400000);
  return [-2, 1, 39, 50].includes(abstand);
}

export function ostersonntag(j) {
  const a = j % 19;
  const b = Math.floor(j / 100);
  const c = j % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(j, Math.floor(n / 31) - 1, (n % 31) + 1);
}

// Der laufende oder nächste Markt: { jetzt, von, bis } oder null (keine lesbaren Markttage). Feiertage übersprungen.
export function marktTermin(oh, now = new Date()) {
  const plan = marktPlan(oh, now);
  if (!plan) return null;
  let t = now;
  for (let i = 0; i < 8; i++) {
    const st = oeffnungsStatus(plan, t);
    if (!st?.wechsel) return null;
    const von = st.offen ? t : st.wechsel;
    const bis = st.offen ? st.wechsel : oeffnungsStatus(plan, new Date(st.wechsel.getTime() + 60000)).wechsel;
    if (!bis) return null;
    if (!istFeiertag(von)) return { jetzt: st.offen && t === now, von, bis };
    t = new Date(bis.getTime() + 60000);
  }
  return null;
}

// Markt an einem bestimmten Tag: { jetzt, von, bis, vorbei, feiertag } oder null (an dem Tag regulär kein Markt).
// Feiertage bleiben drin und sind gekennzeichnet: Manche Märkte fallen aus, andere werden verlegt.
export function marktAm(oh, tag, now = new Date()) {
  const start = new Date(tag.getFullYear(), tag.getMonth(), tag.getDate());
  const w = wocheAus(marktPlan(oh, start));
  const fenster = (w?.woche[TAGE[(start.getDay() + 6) % 7]] || []).map(([a, b]) => {
    const um = (zeit, plus = 0) => { const [h, m] = zeit.split(':').map(Number); return new Date(start.getFullYear(), start.getMonth(), start.getDate() + plus, h, m); };
    return { von: um(a), bis: um(b, b <= a ? 1 : 0) }; // „18:00-00:00“ endet am nächsten Tag
  }).sort((a, b) => a.von - b.von);
  if (!fenster.length) return null;
  const f = fenster.find((x) => x.bis > now) || fenster[fenster.length - 1];
  const feiertag = istFeiertag(start);
  return { ...f, jetzt: !feiertag && f.von <= now && now < f.bis, vorbei: f.bis <= now, feiertag };
}

// Marktsuche: alle Märkte eines Tages, die nächsten zuerst. Fehlen die Markttage in der Karte, zählen die Tage,
// die ein Erzeuger für seinen Stand eingetragen hat. → { offen, vorbei, unklar } ; unklar = Markttage nicht sicher lesbar.
export function maerkteAm(maerkte, tag, now = new Date()) {
  const out = { offen: [], vorbei: [], unklar: [] };
  for (const m of maerkte || []) {
    const plaene = [m.oeffnungszeiten, ...(m.haendler || []).map((h) => h.plan)].filter((p) => marktPlan(p, tag));
    const quelle = marktPlan(m.oeffnungszeiten, tag) ? [m.oeffnungszeiten] : plaene;
    if (!quelle.length) { out.unklar.push(m); continue; }
    const termin = quelle.map((p) => marktAm(p, tag, now)).filter(Boolean).sort((a, b) => a.vorbei - b.vorbei || a.von - b.von)[0];
    if (termin) (termin.vorbei ? out.vorbei : out.offen).push({ ...m, termin });
  }
  for (const l of Object.values(out)) l.sort((a, b) => (a.entfernungKm ?? 0) - (b.entfernungKm ?? 0));
  return out;
}

// Auswahl „heute“, „morgen“, „samstag“ oder ein Datum „2026-12-30“ → Tag (0 Uhr) oder null.
export function suchTag(wann, datum = '', now = new Date()) {
  const in_ = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
  if (wann === 'heute') return in_(0);
  if (wann === 'morgen') return in_(1);
  if (wann === 'samstag') return in_((6 - now.getDay() + 7) % 7);
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(datum);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 && d >= in_(0) ? d : null;
}

const uhr = (d) => `${d.getHours()}${d.getMinutes() ? `:${String(d.getMinutes()).padStart(2, '0')}` : ''}`;

// „Jetzt Markt · bis 13 Uhr“, „Heute 14–18 Uhr“, „Morgen 8–13 Uhr“, „Sa, 2.1., 8–13 Uhr“
export function terminText(t, now = new Date()) {
  if (!t) return '';
  if (t.jetzt) return `Jetzt Markt · bis ${uhr(t.bis)} Uhr`;
  const tage = Math.round((new Date(t.von).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400000);
  const wann = tage === 0 ? 'Heute' : tage === 1 ? 'Morgen' : `${WOCHENTAG[t.von.getDay()]}, ${t.von.getDate()}.${t.von.getMonth() + 1}.,`;
  return `${wann} ${uhr(t.von)}–${uhr(t.bis)} Uhr`;
}

// Ist Markt, wenn man dort ankommt (und danach noch mindestens `minuten` lang)?
export function marktOffenUm(oh, wann, minuten = 20) {
  const t = marktTermin(oh, wann);
  return Boolean(t?.jetzt && t.bis - wann >= minuten * 60000);
}

// Wochenplan kurz: „Mi 8–13 Uhr, Sa 8–14 Uhr“
export function tageText(plan) {
  const w = plan ? wocheAus(plan) : null;
  if (!w) return '';
  const gruppen = [];
  for (const t of TAGE) {
    const zeiten = w.woche[t].map(([a, b]) => `${a.replace(/^0/, '').replace(/:00$/, '')}–${b.replace(/^0/, '').replace(/:00$/, '')}`).join(' und ');
    if (!zeiten) continue;
    const g = gruppen.find((x) => x.zeiten === zeiten);
    if (g) g.tage.push(KURZ[t]); else gruppen.push({ zeiten, tage: [KURZ[t]] });
  }
  return gruppen.map((g) => `${g.tage.join(' + ')} ${g.zeiten} Uhr`).join(', ');
}

// Märkte für die Anzeige ordnen: laufende und nächste Termine zuerst; ohne lesbare Markttage ans Ende.
export function maerkteOrdnen(maerkte, now = new Date()) {
  return (maerkte || [])
    .map((m) => ({ ...m, termin: marktTermin(m.oeffnungszeiten, now) }))
    .sort((a, b) => Boolean(b.termin) - Boolean(a.termin)
      || (a.termin && b.termin ? (a.termin.jetzt ? 0 : a.termin.von) - (b.termin.jetzt ? 0 : b.termin.von) : 0)
      || (a.detourKm ?? 0) - (b.detourKm ?? 0));
}

// Live-Fahrt: der nächste Markt 0,5 bis `bisKm` Straßen-km voraus, der gerade läuft (noch mindestens 30 Minuten).
export function marktVoraus(maerkte, progressKm, { bisKm = 5, maxUmwegMin = 12, gezeigt = new Set(), now = new Date() } = {}) {
  return [...maerkte].sort((a, b) => a.routeKm - b.routeKm).find((m) => !gezeigt.has(m.id)
    && m.routeKm >= progressKm + 0.5 && m.routeKm <= progressKm + bisKm && (m.detourMin ?? 0) <= maxUmwegMin
    && marktOffenUm(m.oeffnungszeiten, now, 30)) || null;
}

// Prüft „Auf diesen Märkten findet man uns“ aus dem Formular. Liefert { maerkte } oder { error }.
export function pruefeMaerkte(liste) {
  if (liste == null) return { maerkte: [] };
  if (!Array.isArray(liste)) return { error: 'Die Märkte kamen in einem unbekannten Format an.' };
  const out = [];
  for (const [i, roh] of liste.entries()) {
    const nr = `Markt ${i + 1}`;
    const name = zeile(roh?.name, MARKT_NAME_MAX);
    const ort = zeile(roh?.ort, 60);
    const plan = typeof roh?.plan === 'string' ? roh.plan.trim() : '';
    if (!name && !ort && !plan) continue;
    if (name.length < 3) return { error: `${nr}: Bitte gib den Namen an, z. B. „Wochenmarkt Rathausplatz“.` };
    if (!plan || plan === '24/7' || !planGueltig(plan)) return { error: `${nr}: Bitte hak mindestens einen Markttag an und gib die Uhrzeit an.` };
    const textFehler = pruefeTexte([name, ort]);
    if (textFehler) return { error: `${nr}: ${textFehler}` };
    const osm = OSM.test(String(roh?.osm ?? '')) ? roh.osm : '';
    if (osm && out.some((m) => m.osm === osm)) continue;
    out.push({ name, ort, plan, ...(osm ? { osm } : {}) });
  }
  if (out.length > MAERKTE_MAX) return { error: `Höchstens ${MAERKTE_MAX} Märkte.` };
  return { maerkte: out };
}

export const marktZeile = (m) => `${m.name}${m.ort && !m.name.includes(m.ort) ? `, ${m.ort}` : ''}: ${tageText(m.plan)}`;
