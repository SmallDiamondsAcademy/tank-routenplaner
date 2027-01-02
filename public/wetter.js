// Wetterwarnungen im Planer: Glätte, Schnee, Sturm, Nebel, Starkregen, Hitze auf der Strecke,
// passend zur Uhrzeit, zu der man dort ist. Die Abfahrt lässt sich ändern.
import { ARTEN, wetterPunkte, punktBei, woWann, tempText } from './wetter-core.js';
import { nurGefahren, artNamen } from './strassen-core.js';
import { hilfeKnopf } from './hilfe-inhalt.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Springen statt Adresse ändern: „#wetter“ in der Adresse würde die Ansicht wechseln.
$('#strassen-hinweis')?.addEventListener('click', (e) => {
  e.preventDefault();
  $('#klapp-wetter').open = true;
  $('#wetter').scrollIntoView({ block: 'start' });
});

let token = 0;
let layer;
// Gewählte Abfahrt (ms) oder null = jetzt. Gilt auch für die nächste Planung, solange sie in der Zukunft liegt.
let abfahrt = null;

// Warnungen holen (auch von der Live-Fahrt genutzt).
export async function fetchWetter(punkte, abfahrtMs = null) {
  const res = await fetch('/api/wetter', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ punkte, ...(abfahrtMs ? { abfahrt: new Date(abfahrtMs).toISOString() } : {}) }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'Fehler beim Wetter');
  return body;
}

export async function showWetter({ route, map }) {
  const el = $('#wetter');
  if (!el) return;
  const my = ++token;
  if (layer) { layer.remove(); layer = null; }
  if (abfahrt && abfahrt <= Date.now()) abfahrt = null;
  el.hidden = false;
  hinweis([]);
  const zeige = (html) => {
    el.innerHTML = `<h2><span class="h-icon" aria-hidden="true">🌦️</span> Wetter auf der Strecke ${hilfeKnopf('verkehr')}</h2>${html}${wahl()}`;
    el.querySelector('input').addEventListener('change', (e) => {
      const ms = Date.parse(e.target.value);
      abfahrt = ms > Date.now() ? ms : null;
      showWetter({ route, map });
    });
    el.querySelector('[data-wetter="jetzt"]')?.addEventListener('click', () => { abfahrt = null; showWetter({ route, map }); });
  };
  zeige('<p class="meta">Prüfe das Wetter entlang der Strecke …</p>');
  let data;
  try {
    data = await fetchWetter(wetterPunkte(route.coords, route.distanceKm, route.durationMin), abfahrt);
    if (data.unavailable) throw new Error('Das Wetter ist gerade nicht erreichbar. Bitte später noch einmal versuchen.');
  } catch (err) {
    if (my === token) zeige(`<p class="meta">${esc(navigator.onLine === false ? 'Ohne Internet gibt es gerade kein Wetter.' : err.message)}</p>`);
    return;
  }
  if (my !== token) return;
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
  hinweis(data.warnungen, route.distanceKm);
  zeichne(map, data.warnungen, route);
}

// Gefährliches steht zusätzlich ganz oben im Ergebnis, damit man es vor dem Losfahren sieht.
function hinweis(warnungen, totalKm) {
  const el = $('#strassen-hinweis');
  const gefahren = nurGefahren(warnungen);
  el.hidden = !gefahren.length;
  if (el.hidden) return;
  const [w] = gefahren;
  el.classList.toggle('gefahr', w.stufe === 'gefahr');
  el.innerHTML = `<span class="verkehr-icon" aria-hidden="true">${ARTEN[w.art].icon}</span>
    <span><strong>${w.stufe === 'gefahr' ? 'Achtung, gefährliche Straßen' : 'Vorsicht auf der Strecke'}: ${artNamen(gefahren)} möglich</strong>
      <small>${ARTEN[w.art].name} ${esc(woWann(w, totalKm))}. Tippen für Einzelheiten und spätere Abfahrt.</small></span>`;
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
