// Pausen gegen Müdigkeit in der Live-Fahrt.
// Die App bewertet laufend, wie anstrengend die Fahrt war (Fahrzeit, Tageszeit, Stau, Monotonie; siehe pause-core.js).
// Ist eine Pause fällig, erscheint dezent ein Vorschlag mit Rastplätzen und kleinen, unabhängigen Cafés,
// Bäckereien und Hofcafés nahe der nächsten Ausfahrt (keine Ketten). „Hinfahren“ baut den Ort als Zwischenstopp ein.
// Berufsfahrer (Häkchen in „Mein Auto“) bekommen zusätzlich Hinweise zu den EU-Lenkzeiten.
import {
  neueMuedigkeit, muedigkeitTick, pauseTitel, gruendeText, dauerGesprochen,
  BERUF_KEY, LENK_KEY, neueLenkzeit, lenkzeitLaden, lenkTick, lenkText,
  pauseVorschlaege, ortZeile, ortGesprochen, ART_ICON, ART_TEXT, VORAUS_KM,
} from './pause-core.js';
import { offenJetzt, oeffnungDeutsch } from './hof-core.js';
import { locate, remainingCoords } from './live-core.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HINT_MS = 60000;
const ORTE_ALT_KM = 25; // Pausenorte neu holen, wenn man so weit gefahren ist
const SIM_FAKTOR = 20; // Probefahrt läuft im 20-fachen Zeitraffer

let z = null; // Zustand während der Fahrt

export function istBerufsfahrer(storage = globalThis.localStorage) {
  try { return storage.getItem(BERUF_KEY) === '1'; } catch { return false; }
}

// Häkchen „Ich fahre beruflich“ in „Mein Auto“.
export function setupBerufsfahrer() {
  const box = $('#berufsfahrer');
  if (!box) return;
  const hint = $('#beruf-hint');
  box.checked = istBerufsfahrer();
  if (hint) hint.hidden = !box.checked;
  box.addEventListener('change', () => {
    try {
      if (box.checked) localStorage.setItem(BERUF_KEY, '1');
      else { localStorage.removeItem(BERUF_KEY); localStorage.removeItem(LENK_KEY); }
    } catch { /* privater Modus */ }
    if (hint) hint.hidden = !box.checked;
  });
}

/** Beim Start der Live-Fahrt. `stop(ort)` baut einen Ort als Zwischenstopp ein, `say(text, art)` spricht. */
export function pauseStart({ map, track, stop, say, simulate = false, restore = null }) {
  pauseEnde();
  const now = Date.now();
  const beruf = istBerufsfahrer();
  let lenk = null;
  if (beruf) {
    try { lenk = lenkzeitLaden(JSON.parse(localStorage.getItem(LENK_KEY) || 'null'), now); } catch { lenk = neueLenkzeit(now); }
  }
  z = {
    map, track, stop, say, simulate, beruf, lenk,
    m: restore?.m ? { ...neueMuedigkeit(now), ...restore.m, letzt: now } : neueMuedigkeit(now),
    odo: null, orte: [], orteAb: null, laden: null, gezeigt: [], stopId: null,
    layer: window.L && map ? L.layerGroup().addTo(map) : null, timer: null, gespeichert: 0,
  };
  // In der Probefahrt soll man den Vorschlag sehen: nach gut 2 Minuten Zeitraffer.
  if (simulate) z.m.naechste = 40;
}

export function pauseEnde() {
  if (!z) return;
  speichereLenk(true);
  clearTimeout(z.timer);
  z.layer?.remove();
  hide();
  z = null;
}

/** Stand für das Weiterfahren nach einem App-Update. */
export function pauseSnapshot() {
  return z ? { m: z.m } : null;
}

export function pauseSichtbar() {
  return Boolean(z) && !$('#live-pause')?.hidden;
}

// Neue Route: Pausenorte neu einordnen.
export function pauseRoute(track) {
  if (!z) return;
  z.track = track;
  place();
  draw();
}

// Am Pausenort angekommen oder vorbei.
export function pauseStopErledigt() {
  if (!z) return;
  z.stopId = null;
  draw();
}

/** Bei jeder Position. */
export function pauseUpdate({ progressKm, kmh = 0, odometerKm = 0, idx = 0, avgKmh = 80 }) {
  if (!z) return;
  const now = Date.now();
  const kmDelta = z.odo == null ? 0 : Math.max(0, odometerKm - z.odo);
  z.odo = odometerKm;
  z.pos = { progressKm, idx, avgKmh };
  const faktor = z.simulate ? SIM_FAKTOR : 1;
  const { p, ereignis } = muedigkeitTick(z.m, { now, kmDelta, kmh, faktor });
  z.m = p;
  let lenkEreignis = null;
  if (z.lenk) {
    lenkEreignis = lenkTick(z.lenk, { now, kmh, kmDelta, faktor }).ereignis;
    speichereLenk(false);
  }
  if (ereignis === 'erholt') hide();
  if (lenkEreignis) return melde({ lenk: lenkEreignis });
  if (ereignis === 'pause' && !z.stopId) melde({});
}

/** Sprachbefehl „Pause“ oder Knopf: sofort Vorschläge zeigen. */
export function pauseJetzt() {
  if (!z) return;
  melde({ manuell: true });
}

function speichereLenk(sofort) {
  if (!z?.lenk || z.simulate) return;
  const now = Date.now();
  if (!sofort && now - z.gespeichert < 60000) return;
  z.gespeichert = now;
  const { lenkMin, tagMin, teil15, letzt, gewarnt } = z.lenk;
  try { localStorage.setItem(LENK_KEY, JSON.stringify({ lenkMin: Math.round(lenkMin * 10) / 10, tagMin: Math.round(tagMin * 10) / 10, teil15, letzt, gewarnt })); } catch { /* voll */ }
}

async function melde({ manuell = false, lenk = null }) {
  const pos = z.pos || { progressKm: 0, idx: 0, avgKmh: 80 };
  const lt = lenk ? lenkText(lenk, z.lenk) : null;
  const brauchtOrte = !lenk || ['lenk-bald', 'lenk-max', 'tag-bald', 'tag-max', 'tag-lang'].includes(lenk);
  const orte = brauchtOrte ? await holeOrte(pos) : null;
  if (!z) return;
  const liste = orte ? pauseVorschlaege(orte, { progressKm: z.pos?.progressKm ?? pos.progressKm, avgKmh: pos.avgKmh, beruf: z.beruf, offen: offenJetzt }) : [];
  z.gezeigt = liste;
  draw();
  const titel = lt ? lt.titel : manuell && z.m.fahrMin < 30 ? 'Pause gefällig? Das liegt voraus:' : pauseTitel(z.m);
  const grund = lt ? '' : gruendeText(z.m);
  show(titel, grund, liste, orte === null && brauchtOrte, Boolean(lenk));
  if (manuell) return; // Sprachbefehl: sprache.js bestätigt selbst
  const erster = liste[0];
  if (lt) {
    z.say?.(`${lt.gesprochen}${brauchtOrte && erster ? ` ${ortGesprochen(erster, z.pos.progressKm)}` : ''}`, 'lenkzeit');
  } else {
    const dringend = z.m.hinweise > 1;
    z.say?.(`Du fährst seit ${dauerGesprochen(z.m.fahrMin, true)}. ${dringend ? 'Bitte mach jetzt eine Pause.' : 'Zeit für eine kurze Pause.'} ${erster ? ortGesprochen(erster, z.pos.progressKm) : ''}`.trim(), 'pause');
  }
}

// Pausenorte im Abschnitt voraus holen (einmal je ~25 km).
async function holeOrte(pos) {
  if (z.orteAb != null && pos.progressKm - z.orteAb < ORTE_ALT_KM && z.orte.length) return z.orte;
  if (z.laden) return z.laden;
  const coords = remainingCoords(z.track, pos.idx ?? 0, VORAUS_KM + 5);
  const lenKm = (z.track.cum[Math.min(z.track.cum.length - 1, (pos.idx ?? 0) + coords.length - 1)] ?? 0) - (z.track.cum[pos.idx ?? 0] ?? 0);
  z.laden = (async () => {
    try {
      const res = await fetch('/api/pause', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ coords, distanceKm: Math.round(lenKm * 10) / 10 }),
      });
      if (!res.ok) return null;
      const body = await res.json();
      if (!z) return null;
      z.orte = (body.orte || []).filter((o) => Array.isArray(o.bei));
      z.orteAb = pos.progressKm;
      place();
      return z.orte;
    } catch {
      return null; // ohne Netz: nur der Hinweis
    } finally {
      if (z) z.laden = null;
    }
  })();
  return z.laden;
}

function place() {
  if (!z?.track) return;
  for (const o of z.orte) o.routeKm = locate(o.bei, z.track).routeKm;
}

function draw() {
  if (!z?.layer) return;
  z.layer.clearLayers();
  for (const o of z.gezeigt) {
    const marker = L.marker([o.lat, o.lng], {
      icon: L.divIcon({
        className: '',
        html: `<span class="hof-pin pause-pin${o.id === z.stopId ? ' stopp' : ''}" title="${esc(o.name)}">${ART_ICON[o.art] || '☕'}</span>`,
        iconSize: [32, 32], iconAnchor: [16, 16],
      }),
      zIndexOffset: o.id === z.stopId ? 1200 : 700,
      keyboard: true,
    }).addTo(z.layer);
    marker.bindPopup(() => popupHtml(o), { className: 'hof-popup', maxWidth: 280 });
    marker.on('popupopen', (e) => {
      z?.map?.fire('dragstart');
      e.popup.getElement()?.querySelector('[data-pause-stopp]')?.addEventListener('click', () => {
        marker.closePopup();
        goTo(o);
      });
    });
  }
}

export function popupHtml(o, now = new Date()) {
  const offen = o.art === 'rastplatz' ? null : offenJetzt(o.oeffnungszeiten, now);
  return `<div class="hof-pop">
      <strong>${ART_ICON[o.art] || ''} ${esc(o.name)}</strong>
      <div class="meta">${ART_TEXT[o.art]}${o.bio ? ' · Bio' : ''}${offen === true ? ' · <b class="ok">jetzt offen</b>' : offen === false ? ' · <b class="zu">jetzt zu</b>' : ''}</div>
      ${o.ausfahrt ? `<p class="meta">${esc(o.ausfahrt)} · Umweg ca. ${o.umwegMin} Min.</p>` : o.umwegMin ? `<p class="meta">Umweg ca. ${o.umwegMin} Min.</p>` : '<p class="meta">Direkt an deiner Strecke</p>'}
      ${o.oeffnungszeiten ? `<p class="meta">Geöffnet: ${esc(oeffnungDeutsch(o.oeffnungszeiten))}</p>` : ''}
      ${o.id === z?.stopId ? '<p class="meta"><b>Ist als Pause eingeplant.</b></p>' : '<button type="button" class="primary compact" data-pause-stopp>Hinfahren</button>'}
    </div>`;
}

function goTo(o) {
  if (!z) return;
  z.stopId = o.id;
  hide();
  draw();
  z.stop?.(o);
}

function show(titel, grund, liste, fehler, lenk) {
  const el = $('#live-pause');
  if (!el) return;
  const progress = z.pos?.progressKm ?? 0;
  const tipp = lenk ? '' : 'Raus aus dem Auto, Beine vertreten, Kaffee: 15 bis 20 Minuten helfen.';
  el.innerHTML = `<p><span aria-hidden="true">☕</span> <strong>${esc(titel)}</strong>
      ${grund || tipp ? `<br><span class="meta">${esc([grund, tipp].filter(Boolean).join(' '))}</span>` : ''}</p>
    ${liste.length ? `<ul class="pause-liste">${liste.map((o, i) => `<li><button type="button" class="pause-ort" data-pause-hin="${i}">
        <span class="pause-icon" aria-hidden="true">${ART_ICON[o.art] || '☕'}</span>
        <span><b>${esc(o.name)}</b><br><span class="meta">${esc(ortZeile(o, progress))}</span></span>
        <span class="pause-go">Hinfahren</span></button></li>`).join('')}</ul>`
    : `<p class="meta">${fehler ? 'Pausenorte sind gerade nicht abrufbar.' : 'In den nächsten 40 km ist nichts Passendes eingetragen.'} Der nächste Parkplatz tut es auch.</p>`}
    <div class="live-stau-btns"><button type="button" class="ghost compact" data-pause="spaeter">Später</button></div>
    ${z.beruf ? '<p class="meta pause-recht">Hilfe zu den EU-Lenkzeiten, ersetzt nicht den Fahrtenschreiber.</p>' : ''}`;
  el.querySelectorAll('[data-pause-hin]').forEach((b) => b.addEventListener('click', () => goTo(liste[Number(b.dataset.pauseHin)])));
  el.querySelector('[data-pause="spaeter"]').addEventListener('click', hide);
  el.hidden = false;
  clearTimeout(z.timer);
  z.timer = setTimeout(hide, HINT_MS);
}

function hide() {
  if (z) clearTimeout(z.timer);
  const el = $('#live-pause');
  if (el) el.hidden = true;
}
