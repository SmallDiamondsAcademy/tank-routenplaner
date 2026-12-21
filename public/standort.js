// Eigener Standort auf der Routenkarte: ein blauer Punkt, der sich mitbewegt.
// Nur nach Erlaubnis des Browsers. Die Position bleibt auf dem Gerät und wird nirgends gespeichert.
// Gemerkt wird nur, ob der Punkt eingeschaltet ist. Damit der Akku geschont wird, läuft die
// Standortabfrage nur, solange die Karte zu sehen ist (nicht in anderen Reitern, nicht im Hintergrund,
// nicht während der Live-Fahrt, die ihren eigenen Punkt hat).
import { holeStandort, standortFehlerText } from './geo-hilfe.js';

const PREF_KEY = 'tankplaner-standort';

let map;
let button;
let marker;
let circle;
let watchId = null;
let wanted = false;
let inView = false;
let liveOn = false;
let centerOnNext = false;
let last = null; // [lat, lng]
let lastHeading = null;
let hinweis;
let hinweisTimer;

export function attachLocation(leafletMap) {
  if (map || !window.L || !navigator.geolocation) return;
  map = leafletMap;
  const Control = L.Control.extend({
    options: { position: 'topright' },
    onAdd() {
      button = L.DomUtil.create('button', 'map-locate');
      button.type = 'button';
      button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7"/></svg>';
      L.DomEvent.disableClickPropagation(button);
      L.DomEvent.on(button, 'click', onButton);
      updateButton();
      return button;
    },
  });
  map.addControl(new Control());

  const el = map.getContainer();
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); }).observe(el);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('tankplaner:live', (e) => { liveOn = e.detail; sync(); });

  // Wer den Punkt schon einmal eingeschaltet und den Standort erlaubt hat, sieht ihn sofort wieder,
  // ohne erneute Nachfrage. Ohne gespeicherte Erlaubnis wird nichts von selbst abgefragt.
  if (localStorage.getItem(PREF_KEY) === 'an') {
    navigator.permissions?.query({ name: 'geolocation' })
      .then((p) => { if (p.state === 'granted') { wanted = true; centerOnNext = false; sync(); } })
      .catch(() => {});
  }
}

function onButton() {
  if (wanted && last && !map.getBounds().contains(last)) {
    // Punkt ist außerhalb des Ausschnitts: erst einmal hinspringen statt ausschalten.
    map.setView(last, Math.max(map.getZoom(), 13));
    return;
  }
  wanted = !wanted;
  try { localStorage.setItem(PREF_KEY, wanted ? 'an' : 'aus'); } catch { /* privater Modus */ }
  centerOnNext = wanted;
  hideHinweis();
  if (!wanted) { removeDot(); sync(); return; }
  sync();
  // Schneller erster Punkt: Safari (vor allem am Mac) liefert über watchPosition mit GPS oft lange nichts.
  holeStandort().then((pos) => { if (wanted) onFix(pos); }, onError);
}

// Standortabfrage nur, wenn eingeschaltet und die Karte wirklich zu sehen ist.
function sync() {
  const active = wanted && inView && !liveOn && document.visibilityState === 'visible';
  if (active && watchId == null) {
    watchId = navigator.geolocation.watchPosition(onFix, onError, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  } else if (!active && watchId != null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
  updateButton();
}

function onFix(pos) {
  const { latitude, longitude, accuracy, heading, speed } = pos.coords;
  const ll = [latitude, longitude];
  if (typeof heading === 'number' && !Number.isNaN(heading) && speed > 1) lastHeading = heading;
  if (!marker) {
    circle = L.circle(ll, { radius: accuracy, color: '#2563eb', weight: 1, opacity: 0.4, fillColor: '#2563eb', fillOpacity: 0.08, interactive: false }).addTo(map);
    marker = L.marker(ll, {
      icon: L.divIcon({ className: '', html: '<div class="live-pos"><div class="live-arrow"></div></div>', iconSize: [44, 44], iconAnchor: [22, 22] }),
      zIndexOffset: 2000, keyboard: false, title: 'Mein Standort',
    }).addTo(map);
  } else {
    marker.setLatLng(ll);
    circle.setLatLng(ll).setRadius(accuracy);
  }
  const arrow = marker.getElement()?.querySelector('.live-arrow');
  if (arrow) {
    arrow.style.opacity = lastHeading == null ? '0' : '1';
    arrow.style.transform = `rotate(${lastHeading ?? 0}deg)`;
  }
  last = ll;
  if (centerOnNext) {
    centerOnNext = false;
    if (!map.getBounds().contains(ll)) map.setView(ll, Math.max(map.getZoom(), 13));
  }
  updateButton();
}

function onError(err) {
  if (!wanted) return;
  // Gibt es schon einen Punkt, ist ein einzelner Aussetzer (Tunnel, Funkloch) kein Grund zum Abschalten.
  if (err?.code !== 1 && last) return;
  // Gesperrt oder gar kein Standort: ausschalten und sichtbar sagen, woran es liegt.
  // Vorher blinkte der Knopf endlos oder ging still wieder aus.
  wanted = false;
  if (err?.code === 1) { try { localStorage.setItem(PREF_KEY, 'aus'); } catch { /* egal */ } }
  removeDot();
  sync();
  zeigeHinweis(standortFehlerText(err));
}

function zeigeHinweis(text) {
  if (!hinweis) {
    hinweis = L.DomUtil.create('div', 'map-hinweis', map.getContainer());
    hinweis.setAttribute('role', 'alert');
    L.DomEvent.disableClickPropagation(hinweis);
    L.DomEvent.on(hinweis, 'click', hideHinweis);
  }
  hinweis.textContent = text;
  hinweis.hidden = false;
  clearTimeout(hinweisTimer);
  hinweisTimer = setTimeout(hideHinweis, 15000);
}

function hideHinweis() {
  if (hinweis) hinweis.hidden = true;
  clearTimeout(hinweisTimer);
}

function removeDot() {
  marker?.remove();
  circle?.remove();
  marker = null;
  circle = null;
  last = null;
}

function updateButton() {
  if (!button) return;
  button.classList.toggle('on', wanted);
  button.classList.toggle('waiting', wanted && !last);
  button.setAttribute('aria-pressed', String(wanted));
  button.setAttribute('aria-label', wanted ? 'Mein Standort wird angezeigt. Tippen zum Ausblenden' : 'Meinen Standort auf der Karte zeigen');
  button.title = button.getAttribute('aria-label');
}
