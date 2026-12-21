// Öffnungszeiten als Wochenplan: Höfe tragen pro Wochentag bis zu zwei Zeitfenster ein, die App speichert
// das im OpenStreetMap-Format („Mo-Fr 09:00-18:00; Sa 08:00-13:00“). So kann sie sagen, ob ein Hof jetzt
// oder bei der Ankunft offen hat (offenJetzt in hof-core.js). Läuft im Browser und auf dem Server.

export const TAGE = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
export const TAG_NAMEN = { Mo: 'Montag', Tu: 'Dienstag', We: 'Mittwoch', Th: 'Donnerstag', Fr: 'Freitag', Sa: 'Samstag', Su: 'Sonntag' };
export const PLAN_MAX = 200;
const ZEIT = /^([01]\d|2[0-3]):[0-5]\d$/;

function fenster(f) {
  if (!Array.isArray(f) || f.length !== 2) return null;
  let [von, bis] = f.map((x) => String(x || '').trim());
  if (bis === '24:00') bis = '00:00';
  if (!ZEIT.test(von) || !ZEIT.test(bis) || von === bis) return null;
  return `${von}-${bis}`;
}

// woche: { Mo: [['09:00','12:00'], ['14:00','18:00']], Tu: [], … } → "Mo,Tu 09:00-12:00,14:00-18:00; …"
// Tage ohne Zeitfenster sind geschlossen (offenJetzt behandelt ungenannte Tage als zu).
// `rund` = rund um die Uhr (Hofautomat) → "24/7". Leerer Plan → "".
export function planAus(woche, { rund = false } = {}) {
  if (rund) return '24/7';
  const proTag = TAGE.map((t) => (woche?.[t] || []).map(fenster).filter(Boolean).slice(0, 2).join(','));
  const regeln = [];
  let i = 0;
  while (i < 7) {
    if (!proTag[i]) { i++; continue; }
    let j = i;
    while (j + 1 < 7 && proTag[j + 1] === proTag[i]) j++;
    const tage = j === i ? TAGE[i] : j === i + 1 ? `${TAGE[i]},${TAGE[j]}` : `${TAGE[i]}-${TAGE[j]}`;
    regeln.push(`${tage} ${proTag[i]}`);
    i = j + 1;
  }
  return regeln.join('; ');
}

// Umkehrung für das Formular. Versteht das eigene Format und einfache OSM-Angaben; sonst null.
export function wocheAus(plan) {
  const leer = () => Object.fromEntries(TAGE.map((t) => [t, []]));
  if (!plan) return { woche: leer(), rund: false };
  if (plan.trim() === '24/7') return { woche: leer(), rund: true };
  const woche = leer();
  for (const raw of plan.split(';')) {
    const regel = raw.trim();
    if (!regel) continue;
    const m = /^((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?(?:,(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)*)\s+(off|closed|\d\d:\d\d-\d\d:\d\d(?:,\s*\d\d:\d\d-\d\d:\d\d)*)$/.exec(regel);
    if (!m) return null;
    const zeiten = /^(off|closed)$/.test(m[2]) ? [] : m[2].split(',').map((z) => z.trim().split('-'));
    for (const teil of m[1].split(',')) {
      const [a, b] = teil.split('-');
      const s = TAGE.indexOf(a);
      const e = b ? TAGE.indexOf(b) : s;
      for (let k = s; ; k = (k + 1) % 7) {
        woche[TAGE[k]] = zeiten.map((z) => [...z]);
        if (k === e) break;
      }
    }
  }
  return { woche, rund: false };
}

// Prüfung auf dem Server: nur, was planAus erzeugt (oder leer).
export function planGueltig(plan) {
  if (plan === '') return true;
  if (typeof plan !== 'string' || plan.length > PLAN_MAX) return false;
  if (plan === '24/7') return true;
  const w = wocheAus(plan);
  return Boolean(w) && planAus(w.woche) === plan;
}

// Nächste Änderung ab `now`: { offen, wechsel: Date|null } – „schließt um 18:00“ / „öffnet Di 09:00“.
// Nur für Pläne, die wocheAus versteht; sonst null.
export function oeffnungsStatus(plan, now = new Date()) {
  const w = plan ? wocheAus(plan) : null;
  if (!w) return null;
  if (w.rund) return { offen: true, wechsel: null };
  const tagIdx = (d) => (d.getDay() + 6) % 7; // Mo = 0
  const minute = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
  // Zeitfenster als absolute Minuten ab Montag 0 Uhr dieser Woche, über Mitternacht passend verlängert.
  const spannen = [];
  TAGE.forEach((t, i) => {
    for (const [von, bis] of w.woche[t]) {
      const a = i * 1440 + minute(von);
      let b = i * 1440 + minute(bis);
      if (b <= a) b += 1440;
      spannen.push([a, b], [a + 7 * 1440, b + 7 * 1440], [a - 7 * 1440, b - 7 * 1440]);
    }
  });
  if (!spannen.length) return { offen: false, wechsel: null };
  const jetzt = tagIdx(now) * 1440 + now.getHours() * 60 + now.getMinutes();
  const zuDatum = (abs) => new Date(now.getTime() + (abs - jetzt) * 60000 - now.getSeconds() * 1000 - now.getMilliseconds());
  const offenIn = spannen.filter(([a, b]) => jetzt >= a && jetzt < b);
  if (offenIn.length) {
    // Bis zum Ende der zusammenhängenden Öffnung (aneinander grenzende Fenster zusammenfassen).
    let ende = Math.max(...offenIn.map(([, b]) => b));
    for (let weiter = true; weiter;) {
      weiter = false;
      for (const [a, b] of spannen) if (a <= ende && b > ende) { ende = b; weiter = true; }
    }
    return { offen: true, wechsel: zuDatum(ende) };
  }
  const naechste = Math.min(...spannen.map(([a]) => a).filter((a) => a > jetzt));
  return { offen: false, wechsel: Number.isFinite(naechste) ? zuDatum(naechste) : null };
}

const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// „Jetzt offen · bis 18:00“, „Geschlossen · öffnet morgen 09:00“ … oder '' ohne Plan.
export function statusText(plan, now = new Date()) {
  const st = oeffnungsStatus(plan, now);
  if (!st) return '';
  if (st.offen) return st.wechsel ? `Jetzt offen · bis ${hhmm(st.wechsel)} Uhr` : 'Jetzt offen · rund um die Uhr';
  if (!st.wechsel) return 'Geschlossen';
  const tage = Math.round((new Date(st.wechsel).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400000);
  const wann = tage === 0 ? 'heute' : tage === 1 ? 'morgen' : WOCHENTAG[st.wechsel.getDay()];
  return `Geschlossen · öffnet ${wann} ${hhmm(st.wechsel)} Uhr`;
}
