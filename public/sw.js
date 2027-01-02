// Service Worker: Die App-Oberfläche funktioniert auch bei schlechtem Netz.
// Seiten und Skripte: erst Netz, bei Ausfall aus dem Cache. API-Antworten werden nicht gespeichert,
// damit nie veraltete Spritpreise angezeigt werden (Ausnahme: Einkaufstipps).
// App-Version: Die Seite zeigt sie als „1.x“ an (49 = 1.0, siehe versionText in update-core.js). Bei jeder Änderung in public/ um 1 hochzählen.
const VERSION = 131;
const CACHE = `tankplaner-v${VERSION}`;
const SHELL = ['/', '/anleitung.html', '/hof-anleitung.html', '/style.css', '/groesse.js', '/hof-melden.css', '/start.css', '/start.js', '/strassen.js', '/strassen-core.js', '/zeitplan-core.js', '/wichtig.js', '/wichtig-core.js', '/strecken.js', '/beutezug.js', '/fahrzeug.js', '/fahrzeug.css', '/liebling.js', '/strecken-core.js', '/strecken.css', '/start/sommer.webp', '/start/winter.webp', '/start/silvester.webp', '/start/januar-tag.webp', '/start/januar-abend.webp', '/start/januar-tag-breit.webp', '/start/januar-abend-breit.webp', '/app.js', '/adresse.js', '/auto.js', '/gespann-core.js', '/laender.json', '/gb-core.js', '/gb-sprit.js', '/alarm.js', '/share.js', '/empfehlen.js', '/empfehlen-core.js', '/teilen-bereiche.js', '/icons/qr-goldroute.svg', '/ampel.js', '/live.js', '/live-core.js', '/glocken.js', '/spur-core.js', '/tempo-core.js', '/karte-popup.js', '/routenwahl-core.js',
  '/live-hof.js', '/live-ersatz.js', '/ankunft-core.js', '/live-pause.js', '/pause-core.js', '/live-region.js', '/regionen.js', '/ampel-regionen.js', '/getankt.js', '/ersparnis.js', '/standort.js', '/geo-hilfe.js', '/version.js', '/schnee.js', '/schnee-core.js', '/festkleid.js', '/silvester.js', '/silvester-core.js', '/silvester.css', '/januar.css', '/feuerwerk.js', '/verkehr.js', '/verkehr-core.js', '/wetter.js', '/wetter-core.js', '/hoflaeden.js', '/hof-core.js', '/hof-arten.js', '/laden.js', '/ladeplan.js', '/ladepreise.js', '/ladeplan-core.js', '/laden-core.js', '/hof-maerkte.js', '/hof-kontakt.js', '/hof-zeiten.js', '/hof-zeiten-core.js', '/oeffnung-core.js', '/ausnahmen.js', '/zahlung.js', '/hof-produkte.js', '/hof-specials.js', '/hof-feste.js', '/genuss.js', '/geschenk.js', '/geschenk-core.js', '/geschenk-bild.js', '/geschenk-karte.js', '/geschenk-merken.js', '/geschenk-kurz.js', '/installieren.js', '/geschenk.css', '/geschenk.html', '/verschenken.html', '/marktsuche.js', '/markt-waren.js', '/markt-waren-core.js', '/spezial.js', '/spezial-core.js', '/spezial.css', '/genuss-core.js', '/kinder.js', '/kinder-core.js', '/ueberraschung.js', '/ueberraschung-core.js', '/ueberraschung.css', '/reise.js', '/reise-core.js', '/reise.css', '/hof-seite-core.js', '/wortfilter.js', '/hof-melden.js', '/hof-melden-core.js', '/einkaufstour.js', '/einkauf-frage.js', '/wuensche.js', '/wuensche-core.js', '/neuheiten.js', '/betrieb.js', '/betrieb-push.js', '/push-core.js', '/hof-tabelle.js', '/einfuehrung.js', '/einfuehrung.css', '/hilfe-inhalt.js', '/hilfe-bilder.js', '/datenschutz-zustimmung.js', '/spitzname.js', '/loeschen.js', '/sprache.js', '/sprache-core.js', '/sicherung.js', '/sicherung-core.js', '/update.js', '/update-core.js', '/fonts/fraunces-latin.woff2', '/fonts/manrope-latin.woff2', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png',
  '/vendor/leaflet/leaflet.js', '/vendor/leaflet/leaflet.css'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Die Seite fragt, welche Version auf diesem Gerät installiert ist.
self.addEventListener('message', (e) => {
  if (e.data?.type === 'version') e.source?.postMessage({ type: 'version', version: VERSION });
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const cacheable = sameOrigin && (!url.pathname.startsWith('/api/') || url.pathname === '/api/einkauf');
  if (!cacheable || /^\/england(\/|$)/.test(url.pathname)) return; // abgeschalteter Bereich: nie die App zeigen
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('/') : Response.error()))),
  );
});

// Push-Mitteilung anzeigen: Preis-Alarm oder Nachricht an den Betreiber (dann mit eigenem `tag`).
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let msg = null;
    try {
      msg = e.data ? e.data.json() : null;
    } catch {
      msg = null;
    }
    if (!msg) msg = await lastMessage().catch(() => null);
    if (!msg) msg = { title: '⛽ Preis-Alarm', body: 'Neue Spritpreise in deiner Nähe.', url: '/#alarm' };
    await self.registration.showNotification(msg.title, {
      body: msg.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: msg.tag || 'preis-alarm',
      renotify: true,
      data: { url: msg.url || '/#alarm' },
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  if (e.notification.data?.live) {
    // Live-Fahrt: zurück in das offene Fenster, damit die laufende Fahrt nicht verloren geht.
    e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) =>
      (list[0] ? list[0].focus() : self.clients.openWindow('/'))));
    return;
  }
  e.waitUntil(self.clients.openWindow(e.notification.data?.url || '/#alarm'));
});

// Falls die Nachricht ohne Inhalt ankommt: letzte Mitteilung vom Server holen.
async function lastMessage() {
  const sub = await self.registration.pushManager.getSubscription();
  if (!sub) return null;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sub.endpoint)));
  const id = btoa(String.fromCharCode(...hash)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 32);
  const res = await fetch(`/api/alarm/nachricht?id=${id}`, { cache: 'no-store' });
  return (await res.json()).message;
}
