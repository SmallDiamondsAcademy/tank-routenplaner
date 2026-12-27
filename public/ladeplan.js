// Ladestopps für E-Autos: holt die Schnelllader entlang der Strecke von unserem eigenen Server und zeigt den Ladeplan.
// Gerechnet wird auf diesem Gerät. Preise und frei/belegt kommen danach dazu (ladepreise.js).
import { standorteUm, LADEN_HINWEIS } from './laden.js';
import { FUSS_M, fussMin, saeuleText } from './laden-core.js';
import { anDerStrecke, planeLadestopps, WEG_KM } from './ladeplan-core.js';
import { infoHtml, statusText, preisText, ladeInfos, PREIS_HINWEIS } from './ladepreise.js';
import { buildTrack, haversineKm } from './live-core.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const karte = (s) => `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;
const std = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`);

/** Ladeplan für eine Strecke (aus buildTrack), unterwegs ab `abKm`. Wirft einen Fehler, wenn die Säulen nicht geladen werden können. */
export async function holeLadeplan({ track, abKm = 0, reichweiteKm = null, auto, ohne }) {
  // Alle 10 km ein Punkt genügt, um die Kacheln zu finden.
  const punkte = [];
  let letzter = -Infinity;
  track.coords.forEach(([lng, lat], i) => {
    if (track.cum[i] < abKm - 5 || (track.cum[i] - letzter < 10 && i < track.coords.length - 1)) return;
    letzter = track.cum[i];
    punkte.push({ lat, lng });
  });
  const kandidaten = anDerStrecke(await standorteUm(punkte, WEG_KM), track);
  return planeLadestopps({ kandidaten, totalKm: track.totalKm, abKm, reichweiteKm, auto, ohne });
}

/** Ladeplan in der Form, die Planung und Live-Fahrt sonst von /api/stations bekommen, nur ohne Preise. */
export async function ladePrices({ route, rangeKm, auto }) {
  const leer = { elektro: true, stations: [], nlStations: [], liters: 0, routeKm: route.distanceKm };
  try {
    const plan = await holeLadeplan({ track: buildTrack(route.coords, route.distanceKm), reichweiteKm: rangeKm, auto });
    return {
      ...leer, ladeplan: plan, rangeKm: plan.reichweiteKm, angenommen: rangeKm == null, reachesDestination: plan.reicht,
      plan: plan.stopps.length ? { type: 'laden', stops: plan.stopps.map((station) => ({ station, liters: station.kwh })) } : null,
    };
  } catch {
    return { ...leer, ladeplan: null, rangeKm, reachesDestination: null, plan: null };
  }
}

/** Preise und frei/belegt für alle Stopps samt Ausweichsäulen holen, Stopps zuerst. */
export const holeStoppInfos = (plan) => ladeInfos([...plan.stopps, ...plan.stopps.flatMap((s) => s.ersatz || [])]);

const ersatzInfo = (e) => [statusText(e.info) && `gerade ${statusText(e.info)}`, preisText(e.info)].filter(Boolean).map((t) => `, ${t}`).join('');

export const stoppText = (s) => `von ${s.vonProzent} auf ${s.bisProzent} %, etwa ${s.minuten} Minuten`;

const saeule = (s) => esc(saeuleText({ kw: s.kw, punkte: s.punkte }));

function hofZeile(stopp, hoefe) {
  const nah = (hoefe || []).map((h) => ({ h, m: haversineKm([stopp.lng, stopp.lat], [h.lng, h.lat]) * 1000 }))
    .filter((x) => x.m <= FUSS_M).sort((a, b) => a.m - b.m).slice(0, 2);
  return nah.length ? `<div class="laden-zeile">🧺 Zu Fuß erreichbar: ${nah.map(({ h, m }) => `<strong>${esc(h.name)}</strong> (${fussMin(m)} Min.)`).join(', ')}</div>` : '';
}

/** Karte „Dein Ladeplan“ in der Planung. */
export function ladeplanHtml(p, hoefe = []) {
  const kopf = '<h2><span class="h-icon" aria-hidden="true">⚡</span> Dein Ladeplan</h2>';
  const l = p.ladeplan;
  if (!l) return `${kopf}<p>Die Ladesäulen konnten gerade nicht geladen werden. Bitte in ein paar Minuten noch einmal planen.</p>`;
  const km = l.reichweiteKm.toLocaleString('de-DE');
  const annahme = p.angenommen
    ? `<p class="meta">Ohne Restreichweite rechnen wir mit 80 % Ladung, das sind etwa ${km} km. Genauer wird es, wenn du oben deine Restreichweite einträgst.</p>` : '';
  const fuss = `<p class="meta small">Ladezeiten sind geschätzt. Bei Kälte, Wind und hohem Tempo braucht dein Auto mehr. ${LADEN_HINWEIS} ${PREIS_HINWEIS}</p>`;
  if (l.reicht) {
    return `${kopf}<p class="getankt-ok"><strong>✅ Du kommst ohne Ladestopp an.</strong></p>
      <p>${km} km Reichweite reichen für ${p.routeKm.toLocaleString('de-DE')} km. Am Ziel sind noch etwa ${l.ankunftProzent} % im Akku.</p>${annahme}`;
  }
  const n = l.stopps.length;
  const einleitung = l.luecke
    ? `<p class="bad"><strong>Mit den bekannten Schnellladern kommst du nicht sicher bis ans Ziel.</strong></p>
       <p>${n ? 'Lade spätestens hier und plane von dort neu, oder starte mit mehr Ladung:' : 'An der Strecke ist kein Schnelllader mit deiner Reichweite erreichbar. Lade am besten vor der Abfahrt.'}</p>`
    : `<p><strong>${n === 1 ? '1 Ladestopp' : `${n} Ladestopps`}, zusammen etwa ${std(l.minuten)} laden.</strong> Am Ziel sind noch etwa ${l.ankunftProzent} % im Akku.</p>`;
  return `${kopf}${einleitung}${n ? `<ol class="steps">${l.stopps.map((s) => `
      <li><strong>Bei km ${Math.round(s.routeKm).toLocaleString('de-DE')}: ${esc(s.brand)}</strong><br>
        ${saeule(s)}<br>
        Laden ${stoppText(s)}.
        <a href="${karte(s)}" target="_blank" rel="noopener">Zur Säule</a>
        ${infoHtml(s, esc)}
        ${hofZeile(s, hoefe)}
        ${s.ersatz?.length ? `<div class="meta small">Falls belegt: ${s.ersatz.map((e) => `<a href="${karte(e)}" target="_blank" rel="noopener">${esc(e.brand)}</a>, ${e.kw} kW, bei km ${Math.round(e.routeKm)}${ersatzInfo(e)}`).join(' oder ')}.</div>` : ''}
      </li>`).join('')}</ol>` : ''}${annahme}${fuss}`;
}
