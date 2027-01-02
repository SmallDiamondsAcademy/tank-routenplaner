// Durchschnittliche Tankstellenpreise in Großbritannien, in Euro umgerechnet.
// Preise: „Weekly road fuel prices“, Department for Energy Security and Net Zero (gov.uk, Open Government Licence v3.0), jede Woche neu.
// Der Link zur Datei ändert sich jede Woche, darum zuerst die Inhaltsangabe der Seite lesen. Kurs: Referenzkurs der EZB.
const SEITE = 'https://www.gov.uk/api/content/government/statistics/weekly-road-fuel-prices';
const KURSE = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';

// Rückfallwerte, wenn eine Quelle nicht antwortet. Pence je Liter: gov.uk, Woche ab 21.12.2026. Kurs: EZB, 18.12.2026 (1 € = … £).
export const FALLBACK = { date: '2026-12-21', e10: 148.3, diesel: 181.7 };
export const FALLBACK_KURS = { kurs: 0.83648, date: '2026-12-18' };
// „Super Unleaded“ (E5, 97 bis 99 Oktan) steht nicht in der amtlichen Reihe. Abstand zu E10 am 17.12.2026 laut routeandfuel.co.uk: 167,2 zu 148,0 p.
export const E5_AUFSCHLAG = 19.2;

const hole = async (url, fetchImpl, accept) => {
  const res = await fetchImpl(url, { headers: { accept, 'user-agent': 'goldroute-spritpreise' }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`${new URL(url).hostname}: HTTP ${res.status}`);
  return res;
};

/** Link zur aktuellen CSV aus der Inhaltsangabe (die alte Datei 2003 bis 2017 nicht). */
export function csvLink(inhalt) {
  const a = (inhalt?.details?.attachments || []).filter((x) => /^https:\/\/assets\.publishing\.service\.gov\.uk\/.+\.csv$/i.test(x.url || ''));
  return (a.find((x) => /2018/.test(x.title || '')) || a.find((x) => !/2003|2017/.test(`${x.title} ${x.url}`)))?.url || null;
}

/** Letzte Zeile mit Datum: Datum (TT/MM/JJJJ), Benzin, Diesel in Pence je Liter. */
export function letzteWoche(csv) {
  let best = null;
  for (const zeile of String(csv).split('\n')) {
    const [d, petrol, diesel] = zeile.replace(/"/g, '').split(',').map((x) => x.trim());
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(d || '');
    const [p, q] = [Number(petrol), Number(diesel)];
    if (!m || !(p > 50 && p < 400) || !(q > 50 && q < 400)) continue;
    const date = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    if (!best || date > best.date) best = { date, e10: p, diesel: q };
  }
  return best;
}

export function ezbKurs(xml) {
  const kurs = Number(/currency=['"]GBP['"]\s+rate=['"]([\d.]+)['"]/.exec(xml)?.[1]);
  const date = /time=['"](\d{4}-\d\d-\d\d)['"]/.exec(xml)?.[1];
  return kurs > 0.4 && kurs < 1.5 && date ? { kurs, date } : null;
}

// → { date, source, kurs, kursDate, pence: { diesel, e10, e5 }, grund? }
export async function gbAverage(fetchImpl = fetch) {
  const [preise, kurs] = await Promise.allSettled([
    (async () => {
      const link = csvLink(await (await hole(SEITE, fetchImpl, 'application/json')).json());
      if (!link) throw new Error('gov.uk: kein Link zur Datei');
      const w = letzteWoche(await (await hole(link, fetchImpl, 'text/csv')).text());
      if (!w || w.date < FALLBACK.date) throw new Error('gov.uk: keine aktuellen Werte');
      return w;
    })(),
    (async () => {
      const k = ezbKurs(await (await hole(KURSE, fetchImpl, 'application/xml')).text());
      if (!k) throw new Error('EZB: kein Kurs');
      return k;
    })(),
  ]);
  const p = preise.value || FALLBACK;
  const k = kurs.value || FALLBACK_KURS;
  const grund = [preise, kurs].filter((x) => x.status === 'rejected').map((x) => x.reason.message).join('; ');
  return {
    date: p.date, source: 'gov.uk', kurs: k.kurs, kursDate: k.date,
    pence: { diesel: p.diesel, e10: p.e10, e5: Math.round((p.e10 + E5_AUFSCHLAG) * 10) / 10 }, ...(grund ? { grund } : {}),
  };
}

export const inEuro = (pence, kurs) => Math.round((pence / 100 / kurs) * 1000) / 1000;
