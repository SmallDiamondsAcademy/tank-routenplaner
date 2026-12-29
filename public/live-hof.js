// Hofläden in der Live-Fahrt: ohne extra Suche erscheinen Höfe an der Route als 🧺 auf der Navi-Karte.
// Antippen zeigt Produkte und Öffnungszeiten; „Hinfahren“ baut den Hof als Zwischenstopp in die Route ein.
// Kommt ein Hof mit etwas von der Einkaufsliste in Sicht (bis 4 km voraus), erscheint ein stiller Hinweis
// (keine Ansage, damit die Navigation ruhig bleibt).
// Besondere Erzeuger (siehe besonderheit in hof-core.js) erscheinen still als zugeklappte Tipp-Zeile,
// die man antippt, um zu sehen, was es dort gibt. Höchstens TIPP_MAX pro Fahrt und mit TIPP_ABSTAND_MS Pause.
import { produkt, istArtWahl } from './hof-produkte.js';
import { treffer, offenJetzt, oeffnungDeutsch, zeitenText, statusZeile, hofVoraus, besondererVoraus, tippAngebot, specialVoraus } from './hof-core.js';
import { hoefeDerRoute, maerkteDerRoute, marktHtml, aufMaerktenHtml, loadList, specialBoxHtml, festBoxHtml } from './hoflaeden.js';
import { preisText, zeitraumText, aktuelleSpecials } from './hof-specials.js';
import { zahlungText, zahlungHtml, nurBar } from './zahlung.js';
import { kontaktHtml, telHref } from './hof-kontakt.js';
import { artName, artIcon, ortText, hatAlkohol, ALKOHOL_TEXT, hatHolz, HOLZ_TEXT } from './hof-arten.js';
import { marktTermin, marktVoraus, terminText } from './hof-maerkte.js';
import { locate } from './live-core.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HINT_MS = 25000;
const TIPP_MS = 40000; // zugeklappt verschwindet der Tipp nach 40 s, aufgeklappt bleibt er bis „Weiter“
const TIPP_MAX = 3;
const TIPP_ABSTAND_MS = 10 * 60 * 1000;
const MARKT_MAX = 2; // laufende Wochenmärkte pro Fahrt
const SPECIAL_MAX = 3; // Saison-Specials: eigene Grenze, damit sie nicht hinter den Tipps verschwinden
const SPECIAL_ABSTAND_MS = 5 * 60 * 1000;

let maerkte = []; // Wochenmärkte, ebenfalls mit routeKm
let maerkteGezeigt = 0;
let hoefe = []; // mit routeKm auf der aktuellen Route
let layer = null;
let map = null;
let track = null;
let onStop = null;
let stopId = null;
let gezeigt = new Set();
let abgedeckt = new Set();
let run = 0;
let hintTimer;
let tipps = { anzahl: 0, zuletzt: 0 };
let specials = { anzahl: 0, zuletzt: 0 };

// Beim Start der Live-Fahrt. `route` = geplante Route, `stop(hof)` baut den Hof als Zwischenstopp ein.
export async function hofStart({ map: m, route, track: t, stop, stopId: vorab = null, eingeplant = [] }) {
  map = m;
  const my = ++run;
  hoefe = [];
  maerkte = [];
  maerkteGezeigt = 0;
  // Schon eingeplante Einkaufs-Stopps nicht noch einmal vorschlagen, und nichts, was es dort ohnehin gibt.
  gezeigt = new Set([...(vorab ? [vorab] : []), ...eingeplant.map((g) => g.id)]);
  abgedeckt = new Set(eingeplant.flatMap((g) => g.produkte || []));
  tipps = { anzahl: 0, zuletzt: 0 };
  specials = { anzahl: 0, zuletzt: 0 };
  stopId = vorab;
  onStop = stop;
  track = t;
  hideHint();
  layer = window.L && map ? L.layerGroup().addTo(map) : null;
  let list = hoefeDerRoute();
  let maerkteListe = maerkteDerRoute();
  if (!list) {
    try {
      const res = await fetch('/api/hoflaeden', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ coords: route.coords, distanceKm: route.distanceKm }),
      });
      const body = res.ok ? await res.json() : {};
      list = body.hoflaeden || [];
      maerkteListe = body.maerkte || [];
    } catch {
      list = []; // ohne Hofläden fährt die Navigation ganz normal
    }
  }
  if (my !== run) return;
  hoefe = (list || []).map((h) => ({ ...h }));
  maerkte = maerkteListe.map((m) => ({ ...m }));
  place();
}

// Neue Route (Neuberechnung, Zwischenstopp): Höfe neu einordnen und zeichnen.
export function hofRoute(t) {
  track = t;
  place();
}

export function hofEnde() {
  run++;
  hideHint();
  layer?.remove();
  layer = null;
  hoefe = [];
  maerkte = [];
}

// Bei jeder Position: stillen Hinweis zeigen, wenn ein passender Hof näher kommt; sonst ab und zu einen
// besonderen Hof als Tipp. Ein sichtbarer Hinweis wird nicht überschrieben.
export function hofUpdate(progressKm, now = new Date()) {
  if (!hoefe.length && !maerkte.length) return;
  const el = $('#live-hof');
  if (el && !el.hidden) return;
  const liste = new Set([...loadList()].filter((id) => !abgedeckt.has(id)));
  const kandidaten = hoefe.filter((x) => x.id !== stopId);
  const h = hofVoraus(kandidaten, progressKm, liste, { gezeigt, now });
  if (h) {
    gezeigt.add(h.id);
    showHint(h, liste, Math.max(0, h.routeKm - progressKm));
    return;
  }
  // Wochenmarkt voraus, der gerade läuft: nur, wenn man etwas einkaufen will.
  if (liste.size && maerkteGezeigt < MARKT_MAX) {
    const m = marktVoraus(maerkte.filter((x) => x.id !== stopId), progressKm, { gezeigt, now });
    if (m) {
      gezeigt.add(m.id);
      maerkteGezeigt++;
      showMarkt(m, Math.max(0, m.routeKm - progressKm), now);
      return;
    }
  }
  // Saison-Special eines Hofs voraus (Weihnachtsgänse, Erdbeeren …): kleine Karte, still, auch ohne Einkaufsliste.
  if (specials.anzahl < SPECIAL_MAX && Date.now() - specials.zuletzt >= SPECIAL_ABSTAND_MS) {
    const sp = specialVoraus(kandidaten, progressKm, { gezeigt, now });
    if (sp) {
      gezeigt.add(sp.hof.id);
      specials = { anzahl: specials.anzahl + 1, zuletzt: Date.now() };
      showSpecial(sp, Math.max(0, sp.hof.routeKm - progressKm));
      return;
    }
  }
  if (tipps.anzahl >= TIPP_MAX || Date.now() - tipps.zuletzt < TIPP_ABSTAND_MS) return;
  const t = besondererVoraus(kandidaten, progressKm, { gezeigt, now });
  if (!t) return;
  gezeigt.add(t.hof.id);
  tipps = { anzahl: tipps.anzahl + 1, zuletzt: Date.now() };
  showTipp(t, Math.max(0, t.hof.routeKm - progressKm));
}

// Die Hofläden der laufenden Fahrt (z. B. für die Regionen-Einblendung).
export function hofListe() {
  return hoefe;
}

// Hof von außen (Planung, Sprache) als Zwischenstopp wählen.
export function hofZiel(h) {
  goTo(h);
}

// Diesen Hof in dieser Fahrt nicht mehr von sich aus vorschlagen (war schon dort, oder es gab nichts).
export function hofNichtMehr(id) {
  gezeigt.add(id);
}

// Am Hof angekommen oder vorbei: Zwischenstopp ist erledigt.
export function hofStopErledigt() {
  stopId = null;
  draw();
}

function place() {
  if (!track) return;
  for (const h of [...hoefe, ...maerkte]) h.routeKm = locate([h.lng, h.lat], track).routeKm;
  draw();
}

function draw() {
  if (!layer) return;
  layer.clearLayers();
  const liste = loadList();
  const now = new Date();
  // Märkte nur, wenn heute noch Markt ist (oder er schon als Stopp gewählt ist): sonst wäre die Karte voll.
  const heute = maerkte.filter((m) => {
    const t = marktTermin(m.oeffnungszeiten, now);
    return m.id === stopId || (t && t.von.toDateString() === now.toDateString());
  });
  for (const h of [...hoefe, ...heute]) {
    const match = treffer(h, liste).length > 0;
    const sp = aktuelleSpecials(h).some((x) => x.laeuft);
    const marker = L.marker([h.lat, h.lng], {
      icon: L.divIcon({
        className: '',
        html: `<span class="hof-pin${match ? ' match' : ''}${h.id === stopId ? ' stopp' : ''}${sp ? ' special' : ''}${h.art === 'markt' ? ' markt' : ''}" title="${esc(h.name)}">${sp ? '🎁' : artIcon(h)}</span>`,
        iconSize: [32, 32], iconAnchor: [16, 16],
      }),
      zIndexOffset: h.id === stopId ? 1200 : match ? 600 : 300,
      keyboard: true,
    }).addTo(layer);
    marker.bindPopup(() => popupHtml(h), { className: 'hof-popup', maxWidth: 280 });
    marker.on('popupopen', (e) => {
      // Karte anhalten (wie beim Verschieben von Hand), damit die Infos stehen bleiben, und unter die Infokarte oben rücken.
      hideHint();
      map?.fire('dragstart');
      const box = e.popup.getElement();
      const top = $('.live-top')?.getBoundingClientRect().bottom ?? 0;
      const r = box?.getBoundingClientRect();
      if (r) {
        const dx = r.left < 8 ? r.left - 8 : r.right > innerWidth - 8 ? r.right - innerWidth + 8 : 0;
        const dy = r.top < top + 8 ? r.top - top - 8 : 0;
        if (dx || dy) map?.panBy([dx, dy], { animate: false });
      }
      box?.querySelector('[data-hof-stopp]')?.addEventListener('click', () => {
        marker.closePopup();
        goTo(h);
      });
    });
  }
}

export function popupHtml(h, liste = loadList(), now = new Date()) {
  if (h.art === 'markt') {
    return `<div class="hof-pop">${marktHtml({ ...h, termin: marktTermin(h.oeffnungszeiten, now) }, { now, melden: false,
      lage: `<p class="meta">Umweg ca. ${h.detourMin} Min · ${String(h.detourKm).replace('.', ',')} km</p>`,
      knoepfe: h.id === stopId ? '<p class="meta"><b>Ist als Zwischenstopp eingeplant.</b></p>' : '<button type="button" class="primary compact" data-hof-stopp>Hinfahren</button>' })}</div>`;
  }
  const hits = new Set(treffer(h, liste));
  const offen = offenJetzt(h, now);
  const produkte = h.produkte.length
    ? h.produkte.map((p) => { const info = produkt(p.id); return `<span class="chip${hits.has(p.id) ? ' good' : ''}">${info.icon} ${esc(info.label)}${p.sicher ? '' : ' ?'}</span>`; }).join('')
    : '<span class="chip">Angebot nicht eingetragen</span>';
  const zeiten = zeitenText(h, now);
  return `<div class="hof-pop">
      <strong>${esc(h.name)}</strong>
      <div class="meta">${artName(h)}${ortText(h) ? ` · ${esc(ortText(h))}` : ''}${h.bio ? ' · Bio' : ''}${h.eingetragen ? (h.bestaetigt ? ' · ✓ bestätigter Hof' : ' · noch nicht bestätigt') : ''}${offen === true ? ' · <b class="ok">jetzt offen</b>' : offen === false ? ' · <b class="zu">jetzt zu</b>' : ''}</div>
      ${specialBoxHtml(h, now)}${festBoxHtml(h, now)}
      <div class="chips">${produkte}</div>
      ${zeiten ? `<p class="meta">Geöffnet: ${esc(zeiten)}${h.ausnahmen?.length ? statusZeile(h, now) : ''}</p>` : '<p class="meta">Öffnungszeiten nicht eingetragen</p>'}
      ${kontaktHtml(h)}
      ${aufMaerktenHtml(h)}
      ${hatAlkohol(h) ? `<p class="meta">${ALKOHOL_TEXT}</p>` : ''}
      ${hatHolz(h) ? `<p class="meta">${HOLZ_TEXT}</p>` : ''}
      <p class="meta">Umweg ca. ${h.detourMin} Min · ${String(h.detourKm).replace('.', ',')} km</p>
      ${h.id === stopId
        ? '<p class="meta"><b>Ist als Zwischenstopp eingeplant.</b></p>'
        : '<button type="button" class="primary compact" data-hof-stopp>Hinfahren</button>'}
    </div>`;
}

function goTo(h) {
  stopId = h.id;
  hideHint();
  draw();
  onStop?.(h);
}

function showHint(h, liste, distKm) {
  const el = $('#live-hof');
  if (!el) return;
  const was = treffer(h, liste).filter((id) => !istArtWahl(id)).map((id) => produkt(id)).filter(Boolean).map((p) => `${p.icon} ${p.label}`).join(', ');
  // Viele Imker verkaufen zu Hause ohne feste Zeiten: dann das dazusagen und, wenn bekannt, das Anrufen anbieten.
  const offen = offenJetzt(h);
  const zeit = offen === true ? 'jetzt offen' : h.oeffnungszeiten || h.rundAngenommen ? '' : 'Öffnungszeiten nicht eingetragen';
  el.innerHTML = `<p><span aria-hidden="true">${artIcon(h)}</span> In ${entfernung(distKm)}: <strong>${esc(h.name)}</strong><br>
      <span class="meta">${artName(h)} ${was ? ` · hat ${esc(was)}` : ''} · Umweg ca. ${h.detourMin} Min${zeit ? ` · ${zeit}` : ''}${zahlungText(h) ? `<br>Bezahlen: ${esc(zahlungText(h))}` : ''}</span>
      ${offen !== true && h.telefon ? `<br><a href="${esc(telHref(h.telefon))}">📞 Vorher anrufen</a>` : ''}</p>
    <div class="live-stau-btns">
      <button type="button" class="primary compact" data-hof="ja">Hinfahren</button>
      <button type="button" class="ghost compact" data-hof="nein">Weiter</button>
    </div>`;
  el.querySelector('[data-hof="ja"]').addEventListener('click', () => goTo(h));
  el.querySelector('[data-hof="nein"]').addEventListener('click', hideHint);
  el.hidden = false;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(hideHint, HINT_MS);
}

function showMarkt(m, distKm, now) {
  const el = $('#live-hof');
  if (!el) return;
  el.innerHTML = `<p><span aria-hidden="true">🥕</span> In ${entfernung(distKm)}: <strong>${esc(m.name)}</strong>${ortText(m) ? ` ${esc(ortText(m))}` : ''}<br>
      <span class="meta">${esc(terminText(marktTermin(m.oeffnungszeiten, now), now))} · Umweg ca. ${m.detourMin} Min${m.haendler.length ? ` · mit ${esc(m.haendler.slice(0, 2).map((h) => h.name).join(', '))}` : ''}</span></p>
    <div class="live-stau-btns">
      <button type="button" class="primary compact" data-hof="ja">Hinfahren</button>
      <button type="button" class="ghost compact" data-hof="nein">Weiter</button>
    </div>`;
  el.querySelector('[data-hof="ja"]').addEventListener('click', () => goTo(m));
  el.querySelector('[data-hof="nein"]').addEventListener('click', hideHint);
  el.hidden = false;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(hideHint, HINT_MS);
}

const entfernung = (km) => (km < 1 ? `${Math.round(km * 10) * 100} m` : `${Math.round(km)} km`);

// Tipp: eine schmale Zeile, aufklappen zeigt das Besondere und „Hinfahren“.
export function tippHtml({ hof: h, gruende }, distKm) {
  const name = (id) => { const p = produkt(id); return p ? `${p.icon} ${p.label}` : id; };
  const angebot = tippAngebot(h, name, { max: 3 });
  return `<details class="live-tipp">
      <summary><span aria-hidden="true">⭐</span> Tipp in ${entfernung(distKm)}: <strong>${esc(h.name)}</strong></summary>
      <div class="live-tipp-body">
        ${gruende.length ? `<p class="meta">${esc(gruende.join(' · '))} · Umweg ca. ${h.detourMin} Min</p>` : `<p class="meta">Umweg ca. ${h.detourMin} Min</p>`}
        ${angebot.length ? `<ul>${angebot.map((z) => `<li>${esc(z)}</li>`).join('')}</ul>` : ''}
        ${zahlungHtml(h)}
        ${h.beschreibung ? `<p class="meta">${esc(h.beschreibung.length > 140 ? `${h.beschreibung.slice(0, 137)}…` : h.beschreibung)}</p>` : ''}
      </div>
    </details>
    <div class="live-stau-btns">
      <button type="button" class="primary compact" data-hof="ja">Hinfahren</button>
      <button type="button" class="ghost compact" data-hof="nein">Weiter</button>
    </div>`;
}

function showTipp(t, distKm) {
  const el = $('#live-hof');
  if (!el) return;
  el.innerHTML = tippHtml(t, distKm);
  el.querySelector('[data-hof="ja"]').addEventListener('click', () => goTo(t.hof));
  el.querySelector('[data-hof="nein"]').addEventListener('click', hideHint);
  // Aufgeklappt bleibt der Tipp stehen, bis man „Hinfahren“ oder „Weiter“ wählt.
  el.querySelector('details').addEventListener('toggle', (e) => {
    clearTimeout(hintTimer);
    if (!e.target.open) hintTimer = setTimeout(hideHint, TIPP_MS);
  });
  el.hidden = false;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(hideHint, TIPP_MS);
}

// Saison-Special: eine kleine Karte mit Titel, Preis und Zeitraum, darunter Hinfahren/Weiter.
export function specialHtml({ hof: h, special: sp }, distKm) {
  const preis = preisText(sp);
  return `<div class="live-special">
      <p><span aria-hidden="true">🎁</span> Special in ${entfernung(distKm)}: <strong>${esc(h.name)}</strong><br>
        <span class="live-special-zeile">${esc(sp.titel)}${preis ? ` · ${esc(preis)}` : ''}</span><br>
        <span class="meta">${esc(zeitraumText(sp))}${sp.text ? ` · ${esc(sp.text.length > 90 ? `${sp.text.slice(0, 87)}…` : sp.text)}` : ''} · Umweg ca. ${h.detourMin} Min${nurBar(h) ? ' · nur Bargeld' : ''}</span></p>
    </div>
    <div class="live-stau-btns">
      <button type="button" class="primary compact" data-hof="ja">Hinfahren</button>
      <button type="button" class="ghost compact" data-hof="nein">Weiter</button>
    </div>`;
}

function showSpecial(t, distKm) {
  const el = $('#live-hof');
  if (!el) return;
  el.innerHTML = specialHtml(t, distKm);
  el.querySelector('[data-hof="ja"]').addEventListener('click', () => goTo(t.hof));
  el.querySelector('[data-hof="nein"]').addEventListener('click', hideHint);
  el.hidden = false;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(hideHint, TIPP_MS);
}

function hideHint() {
  clearTimeout(hintTimer);
  const el = $('#live-hof');
  if (el) el.hidden = true;
}
