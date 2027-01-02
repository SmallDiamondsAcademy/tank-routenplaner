// Wetterwarnungen entlang der Route, jeweils für die Uhrzeit, zu der man dort vorbeikommt.
// Quelle: Deutscher Wetterdienst (DWD) über Bright Sky (https://brightsky.dev), kostenlos und ohne Schlüssel.
//  - /weather: stündliche Vorhersage, weltweit (außerhalb Deutschlands weniger Stationen)
//  - /alerts: amtliche Warnungen, nur Deutschland
import { ARTEN, stufeRang } from '../public/wetter-core.js';

export const BRIGHTSKY = 'https://api.brightsky.dev';
const STUNDE = 3600 * 1000;
// Vorhersagestationen dürfen im Ausland etwas weiter weg sein (Meter).
const MAX_DIST = 80000;

const zahl = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
export const volleStunde = (ms) => Math.floor(ms / STUNDE) * STUNDE;

async function hole(pfad, fetchImpl) {
  const res = await fetchImpl(`${BRIGHTSKY}${pfad}`, {
    headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Wetterdienst (${res.status})`);
  return res.json();
}

// So weit reicht der Abruf nach der Ankunftszeit, damit sich spätere Abfahrten ohne neue Abfragen vergleichen lassen.
const VORAUS_H = 18;
// Spätere Abfahrten zum Vergleich, in Stunden.
export const SPAETER_H = [1, 2, 3, 4, 6, 8, 10, 12, 14, 16];

// Vorhersage (3 Stunden vor bis 18 Stunden nach `stundeMs`) und amtliche Warnungen für einen Punkt.
// Fällt eines von beiden aus, kommt der Rest mit `teil: true`. Fällt beides aus, gibt es einen Fehler.
export async function holeWetter(lon, lat, stundeMs, fetchImpl = fetch) {
  const ort = `lat=${lat}&lon=${lon}`;
  const von = new Date(stundeMs - 3 * STUNDE).toISOString();
  const bis = new Date(stundeMs + VORAUS_H * STUNDE).toISOString();
  const [w, a] = await Promise.allSettled([
    hole(`/weather?${ort}&date=${von}&last_date=${bis}&max_dist=${MAX_DIST}`, fetchImpl),
    hole(`/alerts?${ort}`, fetchImpl),
  ]);
  const stunden = w.status === 'fulfilled' ? (w.value.weather || []).map(kurzStunde) : [];
  // Punkte außerhalb Deutschlands kennt der Warndienst nicht (404): das ist kein Ausfall.
  const alertsOk = a.status === 'fulfilled' || /\(404\)/.test(a.reason?.message);
  if (!stunden.length && a.status !== 'fulfilled') throw new Error('Wetterdienst nicht erreichbar');
  return {
    stunden,
    amtlich: a.status === 'fulfilled' ? (a.value.alerts || []).map(kurzWarnung).filter(Boolean) : [],
    ort: a.status === 'fulfilled' ? a.value.location?.name_short || null : null,
    teil: !stunden.length || !alertsOk,
  };
}

function kurzStunde(r) {
  return {
    t: Date.parse(r.timestamp),
    temp: zahl(r.temperature),
    regen: zahl(r.precipitation),
    boeen: zahl(r.wind_gust_speed),
    sicht: zahl(r.visibility),
    feuchte: zahl(r.relative_humidity),
    lage: r.condition || null,
  };
}

// Amtliche Warnung → Art und Stufe. null = für die Fahrt unwichtig (UV, Tauwetter, leichter Frost).
export function kurzWarnung(a) {
  if (!a || a.status === 'test' || a.response_type === 'allclear') return null;
  const e = String(a.event_de || '').toUpperCase();
  const art = /GLATTEIS|GLÄTTE/.test(e) ? 'glaette'
    : /GEWITTER/.test(e) ? 'gewitter'
      : /SCHNEE/.test(e) ? 'schnee'
        : /HAGEL/.test(e) ? 'hagel'
          : /REGEN/.test(e) ? 'regen'
            : /BÖEN|STURM|ORKAN|WIND/.test(e) ? 'sturm'
              : /NEBEL/.test(e) ? 'nebel'
                : /FROST/.test(e) ? 'kaelte'
                  : /HITZE|WÄRMEBELASTUNG/.test(e) ? 'hitze' : null;
  if (!art) return null;
  let stufe = { extreme: 'gefahr', severe: 'gefahr', moderate: 'warnung' }[a.severity] || 'info';
  if (stufe === 'info' && art === 'kaelte') return null;
  if (stufe === 'info' && ['glaette', 'schnee', 'nebel', 'gewitter'].includes(art)) stufe = 'warnung';
  if (/GLATTEIS/.test(e)) stufe = 'gefahr';
  return {
    art,
    stufe,
    von: Date.parse(a.onset || a.effective) || 0,
    bis: a.expires ? Date.parse(a.expires) : null,
    text: String(a.description_de || '').replace(/\s+/g, ' ').trim().slice(0, 260),
  };
}

// Werte zur Ankunftszeit: Regen und Böen gelten für die Stunde bis zum Zeitstempel, also zählt der nächste.
export function lageUm(stunden, ms) {
  const vor = volleStunde(ms);
  const a = stunden.find((s) => s.t === vor);
  const b = stunden.find((s) => s.t === vor + STUNDE) || a;
  if (!b) return null;
  const temps = [a?.temp, b.temp].filter((v) => v != null);
  const sichten = [a?.sicht, b.sicht].filter((v) => v != null);
  const nass = stunden.filter((s) => s.t <= vor && s.t > vor - 3 * STUNDE).reduce((sum, s) => sum + (s.regen || 0), 0);
  return {
    tempMin: temps.length ? Math.min(...temps) : null,
    tempMax: temps.length ? Math.max(...temps) : null,
    regen: b.regen ?? 0,
    vorherNass: nass,
    boeen: b.boeen,
    sicht: sichten.length ? Math.min(...sichten) : null,
    feuchte: b.feuchte,
    lagen: [a?.lage, b.lage].filter(Boolean),
  };
}

const grad = (t) => `${String(Math.round(t)).replace('-', '−')} °C`;

// Warnungen aus der Vorhersage. Grenzwerte angelehnt an die Warnkriterien des DWD
// und die übliche Glätte-Warnung im Auto (ab etwa 3 °C).
export function ausVorhersage(l) {
  if (!l) return [];
  const out = [];
  const add = (art, stufe, text) => out.push({ art, stufe, text, amtlich: false });
  const hat = (x) => l.lagen.includes(x);
  const t = l.tempMin;
  const schnee = hat('snow') || (hat('sleet') && t != null && t > 0) || (l.regen >= 0.1 && t != null && t <= 0 && !hat('rain') && !hat('sleet'));

  if (t != null && t <= 0 && (hat('rain') || hat('sleet'))) add('glaette', 'gefahr', `Regen bei ${grad(t)}: Die Straße kann überfrieren.`);
  else if (schnee) add('schnee', l.regen >= 1 && (t == null || t <= 1) ? 'gefahr' : 'warnung', `Schnee oder Schneeregen${t != null ? ` bei ${grad(t)}` : ''}.`);
  else if (t != null && t <= 3 && (l.regen >= 0.1 || l.vorherNass >= 0.2)) add('glaette', 'warnung', `Nasse Straße bei ${grad(t)}: Glätte möglich.`);
  else if (t != null && t <= 0.5 && l.feuchte >= 92) add('glaette', 'warnung', `${grad(t)} und feuchte Luft: Reifglätte möglich.`);
  else if (t != null && t <= 3) add('frostnah', 'info', `Um ${grad(t)}: Brücken und Waldstücke können glatt sein.`);

  if (t != null && t <= -10) add('kaelte', 'info', `Sehr kalt, ${grad(t)}.`);
  if (l.tempMax >= 35) add('hitze', 'warnung', `Große Hitze, ${grad(l.tempMax)}.`);
  else if (l.tempMax >= 30) add('hitze', 'info', `Heiß, ${grad(l.tempMax)}.`);

  if (l.sicht != null && l.sicht < 200) add('nebel', 'gefahr', 'Dichter Nebel, Sicht unter 200 m.');
  else if (l.sicht != null && l.sicht < 1000) add('nebel', 'warnung', `Nebel, Sicht etwa ${Math.round(l.sicht / 100) * 100} m.`);
  else if (l.sicht == null && hat('fog')) add('nebel', 'warnung', 'Nebel.');

  if (l.boeen >= 90) add('sturm', 'gefahr', `Schwere Sturmböen bis ${Math.round(l.boeen)} km/h.`);
  else if (l.boeen >= 65) add('sturm', 'warnung', `Sturmböen bis ${Math.round(l.boeen)} km/h.`);

  if (!schnee && l.regen >= 15) add('regen', 'gefahr', `Starkregen, etwa ${Math.round(l.regen)} Liter pro m² in der Stunde.`);
  else if (!schnee && l.regen >= 5) add('regen', 'warnung', `Kräftiger Regen, etwa ${Math.round(l.regen)} Liter pro m² in der Stunde.`);
  // Nasse Straße ohne Starkregen und ohne Frost: ab mäßigem Regen (DWD: 2,5 l/m² je Stunde) auch als Ansage, sonst nur in der Liste.
  else if (!schnee && (t == null || t > 3)) {
    if (l.regen >= 2.5) add('naesse', 'warnung', 'Regen, die Straße ist wahrscheinlich nass.');
    else if (l.regen >= 0.3 || l.vorherNass >= 1) add('naesse', 'info', 'Die Straße kann nass sein.');
  }
  if (hat('hail')) add('hagel', 'gefahr', 'Hagel möglich.');
  if (hat('thunderstorm')) add('gewitter', 'warnung', 'Gewitter möglich.');
  return out;
}

// Alle Warnungen an einem Punkt zur Ankunftszeit: je Art die höchste Stufe, amtliche zuerst.
export function warnungenAn(wetter, ms) {
  const amtlich = wetter.amtlich
    .filter((w) => w.von <= ms + STUNDE / 2 && (w.bis == null || w.bis >= ms - STUNDE / 2))
    .map(({ art, stufe, text }) => ({ art, stufe, text, amtlich: true }));
  const je = new Map();
  for (const w of [...amtlich, ...ausVorhersage(lageUm(wetter.stunden, ms))]) {
    const alt = je.get(w.art);
    if (!alt) je.set(w.art, w);
    else if (stufeRang(w.stufe) > stufeRang(alt.stufe)) je.set(w.art, { ...w, amtlich: w.amtlich || alt.amtlich });
  }
  // Echte Glätte- oder Schneewarnung macht den allgemeinen Hinweis überflüssig.
  if (je.has('glaette') || je.has('schnee')) je.delete('frostnah');
  if (je.has('regen') || je.has('glaette') || je.has('schnee')) je.delete('naesse');
  return [...je.values()];
}

// Punkte mit Warnungen zu Streckenabschnitten zusammenfassen: gleiche Art an Nachbarpunkten = ein Eintrag.
// punkte: [{ km, ms, ort, warnungen }], nach km sortiert.
export function fasseZusammen(punkte) {
  const mitte = (i, j) => (punkte[j] ? (punkte[i].km + punkte[j].km) / 2 : punkte[i].km);
  const out = [];
  for (const art of Object.keys(ARTEN)) {
    let lauf = null;
    punkte.forEach((p, i) => {
      const w = p.warnungen.find((x) => x.art === art);
      if (!w) { lauf = null; return; }
      if (!lauf) {
        lauf = { art, stufe: w.stufe, text: w.text, amtlich: w.amtlich, vonKm: Math.round(mitte(i, i - 1)), von: p.ms, ort: p.ort };
        out.push(lauf);
      } else if (stufeRang(w.stufe) > stufeRang(lauf.stufe)) {
        Object.assign(lauf, { stufe: w.stufe, text: w.text });
      }
      lauf.amtlich ||= w.amtlich;
      lauf.bisKm = Math.round(mitte(i, i + 1));
      lauf.bis = p.ms;
      lauf.bisOrt = p.ort;
    });
  }
  return out
    .sort((a, b) => stufeRang(b.stufe) - stufeRang(a.stufe) || a.vonKm - b.vonKm)
    .map((w) => ({ ...w, von: new Date(w.von).toISOString(), bis: new Date(w.bis).toISOString() }));
}


// ---------- Überblick für ganz Deutschland (Startseite) ----------

// Nur was Straßen gefährlich macht, in Reihenfolge der Wichtigkeit.
export const STRASSEN_ARTEN = ['glaette', 'schnee', 'nebel', 'regen', 'sturm'];
// Amtlicher Länderschlüssel → Name und Zahl der Kreise (für „örtlich“).
const LAENDER = {
  '01': ['Schleswig-Holstein', 15], '02': ['Hamburg', 1], '03': ['Niedersachsen', 45], '04': ['Bremen', 2],
  '05': ['Nordrhein-Westfalen', 53], '06': ['Hessen', 26], '07': ['Rheinland-Pfalz', 36], '08': ['Baden-Württemberg', 44],
  '09': ['Bayern', 96], 10: ['Saarland', 6], 11: ['Berlin', 1], 12: ['Brandenburg', 18],
  13: ['Mecklenburg-Vorpommern', 8], 14: ['Sachsen', 13], 15: ['Sachsen-Anhalt', 14], 16: ['Thüringen', 22],
};
const OERTLICH = 1 / 3;

// Alle amtlichen Warnungen (Bright Sky ohne Ort) → je Art die betroffenen Länder.
// Gemeinde-Warnzellen sind neunstellig: 7 oder 8, dann der amtliche Gemeindeschlüssel (2 Stellen Land, 3 Stellen Kreis).
export function ueberblick(alerts, jetzt) {
  const je = new Map();
  for (const a of alerts) {
    const w = kurzWarnung(a);
    if (!w || w.stufe === 'info' || !STRASSEN_ARTEN.includes(w.art)) continue;
    if (w.von > jetzt + 3 * STUNDE || (w.bis != null && w.bis <= jetzt)) continue;
    const e = je.get(w.art) || { stufe: w.stufe, kreise: new Set() };
    let trifft = false;
    for (const id of a.warn_cell_ids || []) {
      const s = String(id);
      if (s.length !== 9 || (s[0] !== '8' && s[0] !== '7')) continue;
      e.kreise.add(s.slice(1, 6));
      trifft = true;
    }
    if (!trifft) continue;
    if (stufeRang(w.stufe) > stufeRang(e.stufe)) e.stufe = w.stufe;
    je.set(w.art, e);
  }
  return STRASSEN_ARTEN.filter((art) => je.has(art)).map((art) => {
    const { stufe, kreise } = je.get(art);
    const zahlen = {};
    for (const k of kreise) zahlen[k.slice(0, 2)] = (zahlen[k.slice(0, 2)] || 0) + 1;
    const laender = Object.entries(zahlen).filter(([k]) => LAENDER[k])
      .map(([k, n]) => ({ name: LAENDER[k][0], anteil: n / LAENDER[k][1] }))
      .sort((x, y) => y.anteil - x.anteil || x.name.localeCompare(y.name, 'de'))
      .map(({ name, anteil }) => ({ name, oertlich: anteil < OERTLICH }));
    return { art, stufe, laender };
  }).filter((x) => x.laender.length);
}

export async function holeUeberblick(jetzt = Date.now(), fetchImpl = fetch) {
  const { alerts } = await hole('/alerts', fetchImpl);
  if (!Array.isArray(alerts)) throw new Error('Wetterdienst: unerwartete Antwort');
  return ueberblick(alerts, jetzt);
}
