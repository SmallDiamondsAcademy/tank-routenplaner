// Preis-Alarm: Push-Mitteilungen zur günstigsten Tankstelle in der Nähe.
const $ = (sel) => document.querySelector(sel);
const form = $('#alarm-form');
const statusEl = $('#alarm-status');
const FUEL_NAMES = { diesel: 'Diesel', e10: 'Super E10', e5: 'Super E5' };
const price3 = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

let place = null; // { label, coord: [lon, lat] }
let current = null; // gespeicherter Alarm

const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

init();

function init() {
  try {
    const fuel = JSON.parse(localStorage.getItem('tankplaner-settings') || '{}').fuel;
    if (fuel) form.elements.fuel.value = fuel;
  } catch { /* egal */ }
  form.elements.ort.addEventListener('input', () => { place = null; });
  $('#alarm-locate').addEventListener('click', locate);
  form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
  $('#alarm-test').addEventListener('click', sendTest);
  $('#alarm-aus').addEventListener('click', turnOff);

  if (!supported) {
    hint(isIos && !standalone
      ? 'Auf dem iPhone geht der Preis-Alarm nur, wenn der Tankplaner auf dem Home-Bildschirm liegt: in Safari Teilen → „Zum Home-Bildschirm“ wählen und die App dann von dort öffnen.'
      : 'Dieser Browser kann leider keine Push-Mitteilungen empfangen. Am Handy klappt es mit Chrome (Android) oder als App auf dem Home-Bildschirm (iPhone).');
    form.querySelector('button[type=submit]').disabled = true;
    return;
  }
  if (Notification.permission === 'denied') {
    hint('Mitteilungen sind für diese Seite blockiert. Bitte in den Browser- bzw. Handy-Einstellungen erlauben.');
  }
  checkSetup();
  loadExisting();
}

// Ist der Alarm auf dem Server eingerichtet? Sonst gleich sagen, was fehlt, statt erst beim Einschalten.
async function checkSetup() {
  try {
    const res = await fetch('/api/alarm/key', { cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.publicKey) return;
    hint(body.error || `Der Preis-Alarm ist gerade nicht erreichbar (Fehler ${res.status}).`);
    form.querySelector('button[type=submit]').disabled = true;
  } catch {
    // Offline: beim Einschalten erneut versuchen.
  }
}

// navigator.serviceWorker.ready hängt ewig, wenn der Service Worker nicht startet. Deshalb mit Zeitlimit.
function swReady(ms = 10000) {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => setTimeout(() => reject(new Error(
      'Die App-Hintergrunddienste starten nicht. Bitte die Seite neu laden (am iPhone die App einmal schließen und neu öffnen).',
    )), ms)),
  ]);
}

async function loadExisting() {
  try {
    const reg = await swReady();
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    const res = await fetch(`/api/alarm?id=${await subId(sub.endpoint)}`);
    const body = await res.json();
    if (res.ok && body.alarm) show(body.alarm);
  } catch { /* still: dann eben neu einrichten */ }
}

async function save() {
  const btn = form.querySelector('button[type=submit]');
  // Die Erlaubnis sofort beim Tippen anfragen: Das iPhone zeigt die Abfrage nur direkt nach einem Tipp,
  // nicht erst nach der Ortssuche.
  const permission = Notification.permission === 'granted' ? Promise.resolve('granted') : Notification.requestPermission();
  btn.disabled = true;
  try {
    const data = Object.fromEntries(new FormData(form));
    if (!data.dailyHour && !data.maxPrice.trim()) throw new Error('Bitte eine Uhrzeit oder einen Wunschpreis wählen.');
    status('Suche den Ort …');
    const p = place && place.label === data.ort ? place : await findPlace(data.ort);
    status('Warte auf die Erlaubnis für Mitteilungen …');
    if ((await permission) !== 'granted') throw new Error('Ohne Erlaubnis für Mitteilungen kann der Alarm nichts schicken.');
    const sub = await subscribe();
    status('Speichere den Alarm …');
    const res = await fetch('/api/alarm', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        lat: p.coord[1],
        lng: p.coord[0],
        label: p.label,
        radiusKm: Number(data.radiusKm),
        fuel: data.fuel,
        maxPrice: data.maxPrice.trim() || null,
        dailyHour: data.dailyHour === '' ? null : Number(data.dailyHour),
      }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || 'Speichern fehlgeschlagen.');
    show(body.alarm);
    status('Alarm ist an. Tipp: Mit „Probe-Mitteilung senden“ siehst du gleich, wie es aussieht.');
  } catch (err) {
    status(err.message, true);
  } finally {
    btn.disabled = false;
  }
}

async function subscribe() {
  const reg = await swReady();
  const res = await fetch('/api/alarm/key');
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'Push-Schlüssel nicht verfügbar.');
  const key = fromB64url(body.publicKey);
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options?.applicationServerKey, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

async function sendTest() {
  const btn = $('#alarm-test');
  btn.disabled = true;
  try {
    status('Hole aktuelle Preise und schicke eine Probe …');
    const sub = await (await swReady()).pushManager.getSubscription();
    if (!sub) throw new Error('Auf diesem Gerät ist kein Alarm aktiv.');
    const res = await fetch('/api/alarm/probe', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || 'Probe fehlgeschlagen.');
    status(`Gesendet: ${body.message.title}`);
  } catch (err) {
    status(err.message, true);
  } finally {
    btn.disabled = false;
  }
}

async function turnOff() {
  try {
    const sub = await (await swReady()).pushManager.getSubscription();
    if (sub) {
      const res = await fetch('/api/alarm', {
        method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Löschen fehlgeschlagen.');
      await sub.unsubscribe();
    }
    current = null;
    $('#alarm-aktiv').hidden = true;
    form.querySelector('button[type=submit]').textContent = 'Alarm einschalten';
    status('Alarm ist aus. Deine Alarm-Daten sind gelöscht.');
  } catch (err) {
    status(err.message, true);
  }
}

function show(alarm) {
  current = alarm;
  place = { label: alarm.label, coord: [alarm.lng, alarm.lat] };
  const f = form.elements;
  f.ort.value = alarm.label;
  f.radiusKm.value = String(alarm.radiusKm);
  f.fuel.value = alarm.fuel;
  f.dailyHour.value = alarm.dailyHour == null ? '' : String(alarm.dailyHour);
  f.maxPrice.value = alarm.maxPrice == null ? '' : price3(alarm.maxPrice).replace(/0$/, '');
  const parts = [];
  if (alarm.dailyHour != null) parts.push(`täglich um ${alarm.dailyHour} Uhr die günstigste Tankstelle`);
  if (alarm.maxPrice != null) parts.push(`sofort, wenn ${FUEL_NAMES[alarm.fuel]} unter ${price3(alarm.maxPrice)} € fällt`);
  $('#alarm-info').innerHTML = '';
  const strong = document.createElement('strong');
  strong.textContent = '🔔 Alarm ist an';
  $('#alarm-info').append(strong, ` für ${FUEL_NAMES[alarm.fuel]} im Umkreis von ${alarm.radiusKm} km um ${alarm.label}: ${parts.join(' und ')}.`);
  if (alarm.lastMessage) {
    const last = document.createElement('span');
    last.className = 'meta';
    last.textContent = ` Letzte Mitteilung: ${alarm.lastMessage.title}`;
    $('#alarm-info').append(document.createElement('br'), last);
  }
  $('#alarm-aktiv').hidden = false;
  form.querySelector('button[type=submit]').textContent = 'Änderungen speichern';
}

async function findPlace(text) {
  const res = await fetch(`/api/geocode?q=${encodeURIComponent(text)}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'Ortssuche fehlgeschlagen');
  if (!body.results.length) throw new Error(`„${text}“ wurde nicht gefunden.`);
  return body.results[0];
}

function locate() {
  if (!navigator.geolocation) { status('Dein Browser kann den Standort nicht bestimmen.', true); return; }
  status('Bestimme deinen Standort …');
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const lat = pos.coords.latitude;
    const lon = pos.coords.longitude;
    try {
      const res = await fetch(`/api/geocode?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`);
      const body = await res.json();
      place = { label: (res.ok && body.results[0]?.label) || 'Mein Standort', coord: [lon, lat] };
    } catch {
      place = { label: 'Mein Standort', coord: [lon, lat] };
    }
    form.elements.ort.value = place.label;
    status('');
  }, (err) => {
    status(err.code === 1 ? 'Standortfreigabe wurde abgelehnt.' : 'Standort konnte nicht bestimmt werden.', true);
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
}

function hint(text) {
  const el = $('#alarm-hinweis');
  el.textContent = text;
  el.hidden = false;
}

function status(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', isError);
}

function fromB64url(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
}

function sameKey(buf, key) {
  if (!buf) return false;
  const a = new Uint8Array(buf);
  return a.length === key.length && a.every((x, i) => x === key[i]);
}

async function subId(endpoint) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)));
  return btoa(String.fromCharCode(...hash)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 32);
}
