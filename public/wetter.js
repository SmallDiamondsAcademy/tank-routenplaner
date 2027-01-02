// Wetterwarnungen im Planer: Glätte, Schnee, Sturm, Nebel, Starkregen, Hitze auf der Strecke,
// passend zur Uhrzeit, zu der man dort ist. Die Abfahrt lässt sich ändern.
import { ARTEN, wetterPunkte, punktBei, woWann, tempText } from './wetter-core.js';
import { nurGefahren, artNamen, gefahrWert, gefahrKm, bessereAbfahrt } from './strassen-core.js';
import { hilfeKnopf } from './hilfe-inhalt.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let token = 0;
let layer;
// Gewählte Abfahrt (ms) oder null = jetzt. Gilt auch für die nächste Planung, solange sie in der Zukunft liegt.
let abfahrt = null;

// Gewählte Abfahrt in ms oder null = jetzt.
export const gewaehlteAbfahrt = () => (abfahrt > Date.now() ? abfahrt : null);
export const setzeAbfahrt = (ms) => { abfahrt = ms > Date.now() ? ms : null; };

// Warnungen holen (auch von der Live-Fahrt genutzt).
export async function fetchWetter(punkte, abfahrtMs = null, { spaeter = false } = {}) {
  const res = await fetch('/api/wetter', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ punkte, ...(abfahrtMs ? { abfahrt: new Date(abfahrtMs).toISOString() } : {}), ...(spaeter ? { spaeter } : {}) }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'Fehler beim Wetter');
  return body;
}

// Wetter für eine Route zur gewählten Abfahrt, mit Vergleich späterer Abfahrten. Schlägt nie fehl: { fehler } statt Ausnahme.
export async function ladeWetter(route) {
  if (abfahrt && abfahrt <= Date.now()) abfahrt = null;
  try {
    const data = await fetchWetter(wetterPunkte(route.coords, route.distanceKm, route.durationMin), abfahrt, { spaeter: true });
    if (data.unavailable) throw new Error('Das Wetter ist gerade nicht erreichbar. Bitte später noch einmal versuchen.');
    return data;
  } catch (err) {
    return { fehler: err.message };
  }
}

// Für die Routenwahl: je Route { wert, km }. null, wenn das Wetter nicht für alle vollständig da ist,
// denn eine Lücke darf nie wie „ungefährlich“ aussehen. Wartet höchstens `warteMs`.
export async function gefahrenDerRouten(varianten, laeuft, warteMs = 5000) {
  const alle = await Promise.race([Promise.all(laeuft), new Promise((r) => { setTimeout(r, warteMs, null); })]);
  if (!alle || alle.some((d) => d.fehler || d.partial)) return null;
  return alle.map((d, i) => ({ wert: gefahrWert(d.warnungen, varianten[i]), km: gefahrKm(d.warnungen) }));
}

// daten: schon laufender Abruf aus der Routenwahl. sicherer: { text, nehmen } = ungefährlichere Route zum Antippen.
// grund: warum wegen des Wetters diese Route empfohlen ist. onAbfahrt: plant die Auswahl für die neue Abfahrt neu.
export async function showWetter({ route, map, daten = null, sicherer = null, grund = '', festeAnkunft = false, onAbfahrt = null }) {
  const el = $('#wetter');
  if (!el) return;
  const my = ++token;
  if (layer) { layer.remove(); layer = null; }
  if (abfahrt && abfahrt <= Date.now()) abfahrt = null;
  el.hidden = false;
  $('#strassen-hinweis').hidden = true;
  const setze = (ms) => {
    abfahrt = ms > Date.now() ? ms : null;
    if (onAbfahrt) onAbfahrt();
    else showWetter({ route, map });
  };
  const zeige = (html) => {
    el.innerHTML = `<h2><span class="h-icon" aria-hidden="true">🌦️</span> Wetter auf der Strecke ${hilfeKnopf('verkehr')}</h2>${html}${wahl()}`;
    el.querySelector('input').addEventListener('change', (e) => {
      setze(Date.parse(e.target.value));
    });
    el.querySelector('[data-wetter="jetzt"]')?.addEventListener('click', () => setze(0));
  };
  zeige('<p class="meta">Prüfe das Wetter entlang der Strecke …</p>');
  const data = await (daten || ladeWetter(route));
  if (my !== token) return;
  if (data.fehler) {
    zeige(`<p class="meta">${esc(navigator.onLine === false ? 'Ohne Internet gibt es gerade kein Wetter.' : data.fehler)}</p>`);
    return;
  }
  const temp = tempText(data.temp);
  const teile = [];
  if (data.warnungen.length) {
    if (temp) teile.push(`<p class="meta">Unterwegs ${temp}</p>`);
    teile.push(`<ul class="verkehr-liste">${data.warnungen.map((w) => eintrag(w, route.distanceKm)).join('')}</ul>`);
  } else if (!data.partial) {
    teile.push(`<p class="verkehr-frei">✅ Keine Wetterwarnungen für deine Fahrt${temp ? `, ${temp}` : ''}.</p>`);
  }
  if (data.partial) teile.push('<p class="meta">Für einen Teil der Strecke fehlen gerade Wetterdaten. Bitte trotzdem aufmerksam sein.</p>');
  if (abfahrt && abfahrt - Date.now() > 24 * 3600000) teile.push('<p class="meta">Amtliche Warnungen kommen meist erst kurz vorher. Schau vor der Abfahrt noch einmal nach.</p>');
  teile.push(`<p class="meta">Unverbindliche Empfehlungen aus einer Vorhersage, sie können fehlen oder falsch sein. Wie du fährst, entscheidest du nach Schildern, Straße und Sicht. Amtliche Warnungen nur für Deutschland.
    Quelle: <a href="https://www.dwd.de" target="_blank" rel="noopener">Deutscher Wetterdienst</a> über <a href="https://brightsky.dev" target="_blank" rel="noopener">Bright Sky</a>, Daten bearbeitet.</p>`);
  zeige(teile.join(''));
  hinweis({ data, route, sicherer, grund, festeAnkunft, setze });
  zeichne(map, data.warnungen, route);
}

export const tagUhr = (ms) => {
  const d = new Date(ms);
  const tage = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5);
  const tag = tage === 0 ? 'heute' : tage === 1 ? 'morgen' : d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'numeric' });
  return `${tag} um ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
};

// Gefährliches steht zusätzlich ganz oben im Ergebnis, mit dem, was sich daran ändern lässt: andere Route, spätere Abfahrt.
function hinweis({ data, route, sicherer, grund, festeAnkunft, setze }) {
  const el = $('#strassen-hinweis');
  const gefahren = nurGefahren(data.warnungen);
  const gut = !gefahren.length && !data.partial && abfahrt && !festeAnkunft;
  el.hidden = !gefahren.length && !gut && !grund;
  if (el.hidden) return;
  const [w] = gefahren;
  // Wer zu einer festen Zeit ankommen will, dem hilft „später fahren“ nicht.
  const besser = w && !festeAnkunft ? bessereAbfahrt(data.warnungen, data.spaeter, route) : null;
  // Auf die volle Viertelstunde aufrunden, das liest sich leichter.
  const besserMs = besser && Math.ceil(Date.parse(besser.abfahrt) / 900000) * 900000;
  const besserArten = besser && nurGefahren(besser.warnungen);
  el.classList.toggle('gefahr', w?.stufe === 'gefahr');
  const titel = w ? `${w.stufe === 'gefahr' ? 'Achtung, gefährliche Straßen' : 'Vorsicht auf der Strecke'}: ${artNamen(gefahren)} möglich`
    : gut ? `Abfahrt ${tagUhr(abfahrt)}: nichts Gefährliches gemeldet` : 'Route passend zum Wetter gewählt';
  el.innerHTML = `<span class="verkehr-icon" aria-hidden="true">${w ? ARTEN[w.art].icon : '✅'}</span>
    <div><strong>${titel}</strong>
      ${w ? `<small>${ARTEN[w.art].name} ${esc(woWann(w, route.distanceKm))}.</small>` : ''}
      ${grund ? `<small>${esc(grund)}</small>` : ''}
      ${sicherer ? `<small>${esc(sicherer.text)}</small>` : ''}
      ${besser ? `<small>Bei Abfahrt ${tagUhr(besserMs)} ist ${besserArten.length ? 'deutlich weniger' : 'nichts Gefährliches'} vorhergesagt.</small>` : ''}
      <span class="strassen-knoepfe">
        ${sicherer ? '<button type="button" class="ghost compact" data-hinweis="route">Andere Route nehmen</button>' : ''}
        ${besser ? '<button type="button" class="ghost compact" data-hinweis="spaeter">Später fahren</button>' : ''}
        ${gut ? '<button type="button" class="ghost compact" data-hinweis="jetzt">Doch jetzt fahren</button>' : ''}
        <button type="button" class="ghost compact" data-hinweis="mehr">Einzelheiten</button>
      </span></div>`;
  const bei = (art, fn) => el.querySelector(`[data-hinweis="${art}"]`)?.addEventListener('click', fn);
  bei('route', () => sicherer.nehmen());
  bei('spaeter', () => setze(besserMs));
  bei('jetzt', () => setze(0));
  bei('mehr', () => { $('#klapp-wetter').open = true; $('#wetter').scrollIntoView({ block: 'start' }); });
}

function eintrag(w, totalKm) {
  const a = ARTEN[w.art];
  return `<li class="verkehr-item wetter-${w.stufe}">
    <span class="verkehr-icon" aria-hidden="true">${a.icon}</span>
    <div><strong>${w.stufe === 'gefahr' ? 'Gefahr: ' : ''}${a.name}${w.amtlich ? ' <small class="wetter-amtlich">amtliche Warnung</small>' : ''}</strong>
      <span class="meta">${esc(woWann(w, totalKm))}</span>
      ${w.text ? `<span class="verkehr-text">${esc(w.text)}</span>` : ''}
      <span class="verkehr-text">Empfehlung: ${a.tipp}</span></div>
  </li>`;
}

// Abfahrt als Eingabe für datetime-local (Ortszeit des Geräts).
const lokal = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
function wahl() {
  const jetzt = Date.now();
  return `<div class="wetter-abfahrt"><label>Abfahrt
      <input type="datetime-local" value="${lokal(abfahrt || jetzt)}" min="${lokal(jetzt)}" max="${lokal(jetzt + 9 * 86400000 - 3600000)}"></label>
    ${abfahrt ? '<button type="button" class="ghost compact" data-wetter="jetzt">Jetzt losfahren</button>' : ''}</div>`;
}

function zeichne(map, warnungen, route) {
  if (!map || !window.L) return;
  layer = wetterPins(warnungen, (km) => punktBei(route.coords, km / route.distanceKm)).addTo(map);
}

// Markierungen für Karte und Live-Fahrt. Bloße Hinweise bleiben in der Liste.
export function wetterPins(warnungen, ortBei) {
  const group = L.layerGroup();
  for (const w of warnungen) {
    if (w.stufe === 'info') continue;
    const [lon, lat] = ortBei((w.vonKm + w.bisKm) / 2);
    const a = ARTEN[w.art];
    L.marker([lat, lon], {
      icon: L.divIcon({ className: '', html: `<span class="verkehr-pin wetter-${w.stufe}">${a.icon}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] }),
      zIndexOffset: 1400,
      title: a.name,
    }).bindPopup(`<strong>${a.name}</strong><br>${esc(woWann(w))}<br>${esc(w.text)}`).addTo(group);
  }
  return group;
}
