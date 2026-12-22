// Push-Abo dieses Geräts, gemeinsam für den Preis-Alarm und die Nachrichten an den Betreiber.
// Ein Browser hat pro App nur ein Abo; beide teilen es sich.
export const BETRIEB_PUSH_KEY = 'tankplaner-betrieb-push'; // '1', wenn dieses Gerät Betreiber-Nachrichten bekommt

export const pushMoeglich = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// navigator.serviceWorker.ready hängt ewig, wenn der Service Worker nicht startet. Deshalb mit Zeitlimit.
export function swReady(ms = 10000) {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => setTimeout(() => reject(new Error(
      'Die App-Hintergrunddienste starten nicht. Bitte die Seite neu laden (am iPhone die App einmal schließen und neu öffnen).',
    )), ms)),
  ]);
}

export async function subscribe() {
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

function fromB64url(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
}

function sameKey(buf, key) {
  if (!buf) return false;
  const a = new Uint8Array(buf);
  return a.length === key.length && a.every((x, i) => x === key[i]);
}
