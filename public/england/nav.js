// Navigation im englischen Bereich. Fährt immer nur bis zum nächsten Halt und plant von dort neu. Der Standort bleibt auf dem Gerät,
// an den Server gehen nur Start und Ziel der Strecke. Wird erst geladen, wenn jemand losfahren möchte.
import { bearing, buildTrack, drehKante, dueTurnCall, haversineKm, kartenKurs, liveZoom, locate, naechsterWinkel, stepsAufStrecke, turnAngle } from '../live-core.js';
import { minutesText } from './core.js';
import { distText, kindOfTurn, nextTurn, offRoute, restMin, sayDist, sayName, sayTurn, turnText } from './nav-core.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = {
  arrow: '<path d="M24 42V10M11 22L24 8l13 14"/>', flag: '<path d="M13 43V7h23l-6 9 6 9H13"/>', back: '<path d="M34 42V20a10 10 0 0 0-20 0v14M6 27l8 8 8-8"/>',
  round: '<path d="M24 44V34"/><circle cx="24" cy="23" r="11"/><path d="M13 23l-6-1M35 23l6-1M24 12V5"/>',
};
let offen = false;

async function karteLaden() {
  if (window.L) return;
  document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="/vendor/leaflet/leaflet.css">');
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/vendor/leaflet/leaflet.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
}

/** `stops` = [{ lat, lng, name }], `google` = Adresse für den zweiten Weg */
export function drive(stops, google) {
  if (offen || !stops.length) return;
  offen = true;
  document.body.dataset.driving = '1';
  const el = document.createElement('div');
  el.className = 'nv';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Navigation');
  el.innerHTML = `<div class="nv-map"><div class="nv-turn"></div></div><svg class="nv-me" viewBox="0 0 40 40" aria-hidden="true" hidden><circle cx="20" cy="20" r="18" fill="#fff"/><path d="M20 6l10 25-10-6-10 6z" fill="#1d5a49"/></svg>
    <div class="nv-top"><svg viewBox="0 0 48 48" aria-hidden="true"></svg><div><strong></strong><p aria-live="polite"></p></div></div>
    <small class="nv-osm">© OpenStreetMap</small><div class="nv-info" hidden></div>
    <div class="nv-bar"><div><strong class="nv-eta">–</strong><small class="nv-rest">Finding you …</small></div><button type="button" data-ton aria-pressed="true">🔊<small>Voice on</small></button><button type="button" data-ende>✕<small>End</small></button></div>`;
  document.body.append(el);
  const $ = (s) => el.querySelector(s);
  let [i, route, track, idx, km, gesagt, daneben, planeSeit, laeuft, karte, linie, punkt, letzter, kurs, winkel, laut, watch, wach, zuletzt, versuche, da] = [0, null, null, null, 0, new Set(), 0, 0, false, null, null, null, null, null, 0, true, null, null, -1, 0, false];

  const stimme = () => speechSynthesis.getVoices().find((v) => /^en[-_]GB/i.test(v.lang)) || null;
  const sag = (text) => {
    if (!laut || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-GB'; const v = stimme(); if (v) u.voice = v;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  };
  const info = (html) => { const x = $('.nv-info'); x.hidden = !html; x.innerHTML = html || ''; };
  const zweiter = `<a href="${esc(google)}" target="_blank" rel="noopener">Use Google Maps instead</a>`;
  const kopf = (icon, dreh, gross, text) => { $('.nv-top svg').innerHTML = `<g transform="rotate(${dreh} 24 24)">${ICON[icon]}</g>`; $('.nv-top strong').textContent = gross; const p = $('.nv-top p'); if (p.textContent !== text) p.textContent = text; };
  const ziel = () => stops[i];
  kopf('flag', 0, stops.length > 1 ? `Stop 1 of ${stops.length}` : 'Off we go', ziel().name || 'Your destination');
  info(`<p><strong>Finding out where you are.</strong> If your phone asks, please allow your location. Nobody else can see it, and it isn’t saved.</p>`);

  async function plane(neu = false) {
    if (laeuft || !letzter) return;
    laeuft = true; planeSeit = Date.now(); versuche++;
    if (neu) kopf('arrow', 0, 'One moment', 'Finding a new way');
    try {
      const res = await fetch('/api/route', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ start: letzter.p, end: [ziel().lng, ziel().lat], ausflug: true }) });
      const r = await res.json().catch(() => null);
      if (!offen) return;
      if (!res.ok || !r?.coords?.length) throw new Error('route');
      route = r; track = buildTrack(r.coords, r.distanceKm);
      route.steps = stepsAufStrecke(r.steps, track);
      idx = null; km = 0; daneben = 0; gesagt = new Set(); zuletzt = -1; da = false;
      zeichne();
      info(neu ? '' : `<p>Road signs always come first. Times don’t include traffic. Please keep this page open while you drive.</p>`);
      if (!neu) { setTimeout(() => { if (offen && !da) info(''); }, 12000); sag(`Let’s go${ziel().name ? ` to ${sayName(ziel().name)}` : ''}. ${sayDist(r.distanceKm)}, about ${Math.max(1, Math.round(r.durationMin))} minutes.`); }
      zeige();
    } catch {
      if (!offen) return;
      if (route) { daneben = 0; zeige(); } // alte Strecke bleibt stehen, nächster Versuch von allein
      else info(`<p><strong>I couldn’t find the way just now.</strong> Please check your connection.</p><button type="button" class="go" data-neu>Try again</button>${zweiter}`);
    } finally { laeuft = false; }
  }

  function zeichne() {
    if (!karte) return;
    linie?.remove();
    const ll = route.coords.map(([a, b]) => [b, a]);
    linie = L.layerGroup([L.polyline(ll, { color: '#fff', weight: 13, opacity: 0.95 }), L.polyline(ll, { color: '#2f7d66', weight: 8 }), L.polyline([ll.at(-1), [ziel().lat, ziel().lng]], { color: '#2f7d66', weight: 4, dashArray: '2 9' }), L.circleMarker([ziel().lat, ziel().lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#c99a4a', fillOpacity: 1 })]).addTo(karte);
  }
  const mitte = () => { const h = el.clientHeight; return Math.round(h * 0.62); };
  function groesse() {
    const m = $('.nv-map'); const y = mitte(); const k = drehKante(el.clientWidth, el.clientHeight, y);
    m.style.cssText = `width:${k}px;height:${k}px;left:${el.clientWidth / 2 - k / 2}px;top:${y - k / 2}px;transform:rotate(${-winkel}deg)`;
    $('.nv-me').style.top = `${y - 23}px`;
    karte?.invalidateSize({ animate: false });
  }
  function karteStellen(distKm) {
    if (!karte || !punkt) return;
    winkel = naechsterWinkel(winkel, kurs);
    $('.nv-map').style.transform = `rotate(${-winkel}deg)`;
    karte.setView([punkt[1], punkt[0]], liveZoom(letzter.kmh, distKm), { animate: false });
  }

  function zeige() {
    if (!route || da) return;
    const s = nextTurn(route.steps, km);
    const rest = Math.max(0, route.distanceKm - km);
    const min = restMin(route, km);
    $('.nv-eta').textContent = new Date(Date.now() + min * 60000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    $('.nv-rest').textContent = `${distText(rest)} · ${minutesText(Math.max(1, min))}`;
    if (!s) return;
    const d = Math.max(0, s.km - km);
    kopf(kindOfTurn(s), kindOfTurn(s) === 'arrow' ? turnAngle(s.type) : 0, d < 0.015 ? 'Now' : distText(d), turnText(s, ziel().name));
    karteStellen(d);
    // Neu nach einem Abbiegen und lange geradeaus: kurz sagen, wie weit
    if (zuletzt !== s.index) { const erst = zuletzt < 0; zuletzt = s.index; gesagt = new Set(); if (!erst && d > 2) { sag(`Carry on for ${sayDist(d)}.`); return; } }
    const ruf = dueTurnCall(d, letzter.kmh, gesagt, { type: s.type, gapKm: s.gapKm });
    if (ruf) { gesagt.add(ruf.id); if (ruf.id === 'jetzt') gesagt.add('demnaechst'); sag(sayTurn(s, { stage: ruf.id, distKm: d, ziel: ziel().name, single: ruf.single })); }
  }

  function angekommen() {
    da = true;
    const name = ziel().name || 'your destination';
    const weiter = stops[i + 1];
    kopf('flag', 0, 'You’re here', name);
    sag(`You have arrived at ${sayName(name)}. ${weiter ? 'Enjoy it, and take your time.' : 'Have a lovely time.'}`);
    $('.nv-rest').textContent = 'Arrived';
    info(weiter ? `<p>Take all the time you like. When you’re ready:</p><button type="button" class="go" data-weiter>On to ${esc(weiter.name || 'the next stop')}</button>` : '<button type="button" class="go" data-ende>Finish</button>');
  }

  function standort(pos) {
    const p = [pos.coords.longitude, pos.coords.latitude];
    const acc = pos.coords.accuracy || 0;
    if (letzter && acc > 250) return; // grobe Ortung über Funkmasten
    const weg = letzter ? haversineKm(letzter.p, p) : 0;
    const dt = letzter ? (pos.timestamp - letzter.zeit) / 3600000 : 0;
    const kmh = pos.coords.speed != null && pos.coords.speed >= 0 ? pos.coords.speed * 3.6 : dt > 0 ? Math.min(180, weg / dt) : 0;
    const gps = pos.coords.heading != null && !Number.isNaN(pos.coords.heading) && kmh > 6 ? pos.coords.heading : weg > 0.012 ? bearing(letzter.p, p) : null;
    if (letzter && !gps && weg < 0.004) letzter = { ...letzter, kmh, zeit: pos.timestamp }; else letzter = { p, kmh, zeit: pos.timestamp };
    $('.nv-me').removeAttribute('hidden');
    if (!karte && window.L) baueKarte();
    if (!route) { punkt = p; if (karte) karte.setView([p[1], p[0]], 15, { animate: false }); if (!versuche) plane(); return; }
    if (da) { punkt = p; karteStellen(null); return; }
    const o = locate(p, track, idx, km);
    const neben = offRoute(o.offRouteKm, acc);
    if (!neben) {
      daneben = 0; idx = o.idx; km = o.routeKm;
      // Auf der Strecke liegt der Pfeil auf der Straße, sonst dort, wo man wirklich ist.
      const [a, b] = [track.coords[o.idx], track.coords[Math.min(o.idx + 1, track.coords.length - 1)]];
      const strasse = a[0] === b[0] && a[1] === b[1] ? null : bearing(a, b);
      kurs = kartenKurs(gps, strasse) ?? kurs;
    } else { daneben++; if (gps != null) kurs = gps; }
    punkt = p;
    if (haversineKm(p, [ziel().lng, ziel().lat]) < 0.05 || (route.distanceKm - km < 0.04 && !neben)) { karteStellen(null); angekommen(); return; }
    if (daneben >= 3 && Date.now() - planeSeit > 20000 && versuche < 60) { plane(true); return; }
    if (neben) karteStellen(null); else zeige();
  }
  function baueKarte() {
    karte = L.map($('.nv-turn'), { zoomControl: false, attributionControl: false, dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, fadeAnimation: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, keepBuffer: 3 }).addTo(karte);
    groesse();
    if (route) zeichne();
  }
  const wachBleiben = async () => { if (document.hidden || !navigator.wakeLock) return; try { wach = await navigator.wakeLock.request('screen'); } catch { /* dann über die Einstellungen des Handys */ } };
  function gps() {
    if (watch != null) navigator.geolocation.clearWatch(watch);
    watch = navigator.geolocation?.watchPosition(standort, (e) => {
      if (letzter && e.code !== 1) return; // Tunnel: weiter, sobald wieder etwas kommt
      info(`<p><strong>I can’t see where you are.</strong> ${e.code === 1 ? 'Please allow your location for this page in your phone’s settings, then try again.' : 'Try again outside or by a window.'}</p><button type="button" class="go" data-gps>Try again</button>${zweiter}`);
    }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
    if (watch == null) info(`<p>Your browser can’t share your location.</p>${zweiter}`);
  }
  const sichtbar = () => { if (!document.hidden) { wachBleiben(); gps(); } };
  const zurueck = () => ende(true);
  function ende(vonZurueck = false) {
    if (!offen) return;
    offen = false;
    if (watch != null) navigator.geolocation.clearWatch(watch);
    speechSynthesis?.cancel?.(); wach?.release?.();
    removeEventListener('resize', groesse); removeEventListener('popstate', zurueck); document.removeEventListener('visibilitychange', sichtbar);
    karte?.remove(); el.remove(); delete document.body.dataset.driving; document.documentElement.classList.remove('nv-an');
    if (!vonZurueck && history.state?.nv) history.back();
    dispatchEvent(new Event('nav-ende'));
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('ende' in b.dataset) ende();
    if ('ton' in b.dataset) { laut = !laut; if (!laut) speechSynthesis?.cancel?.(); b.setAttribute('aria-pressed', String(laut)); b.innerHTML = laut ? '🔊<small>Voice on</small>' : '🔇<small>Voice off</small>'; }
    if ('neu' in b.dataset) { info('<p>Looking for the way …</p>'); plane(); }
    if ('gps' in b.dataset) { info('<p>Finding out where you are …</p>'); gps(); }
    if ('weiter' in b.dataset) { i++; route = null; versuche = 0; info('<p>Looking for the way …</p>'); plane(); }
  });
  document.documentElement.classList.add('nv-an');
  history.pushState({ nv: 1 }, '');
  addEventListener('resize', groesse); addEventListener('popstate', zurueck); document.addEventListener('visibilitychange', sichtbar);
  groesse(); wachBleiben(); gps();
  karteLaden().then(() => { if (offen && !karte && letzter) baueKarte(); }).catch(() => { /* ohne Karte bleiben Pfeil und Stimme */ });
}
