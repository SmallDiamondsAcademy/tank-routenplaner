// Zeigt unten auf der Seite, welche App-Version auf diesem Gerät läuft.
// Die Nummer kommt aus dem installierten Service Worker (public/sw.js, VERSION).
// Liegt auf dem Server schon eine neuere Version, erscheint "Jetzt aktualisieren".

import { versionText } from './update-core.js';

const el = typeof document !== 'undefined' ? document.getElementById('app-version') : null;

export function parseSwVersion(text) {
  const m = /const VERSION = (\d+);/.exec(text || '');
  return m ? Number(m[1]) : null;
}

export function installedVersion(timeoutMs = 3000) {
  return new Promise((resolve) => {
    const sw = navigator.serviceWorker;
    const target = sw?.controller;
    if (!target) return resolve(null);
    const timer = setTimeout(() => { sw.removeEventListener('message', onMsg); resolve(null); }, timeoutMs);
    function onMsg(e) {
      if (e.data?.type !== 'version') return;
      clearTimeout(timer);
      sw.removeEventListener('message', onMsg);
      resolve(e.data.version);
    }
    sw.addEventListener('message', onMsg);
    target.postMessage({ type: 'version' });
  });
}

export async function serverVersion() {
  try {
    const res = await fetch('/sw.js', { cache: 'no-store' });
    return res.ok ? parseSwVersion(await res.text()) : null;
  } catch {
    return null; // offline
  }
}

async function update() {
  el.textContent = 'Wird aktualisiert …';
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    await reg?.update();
  } catch { /* egal, Neuladen holt die Dateien trotzdem frisch */ }
  location.reload();
}

async function show() {
  if (!el) return;
  const [installed, server] = await Promise.all([installedVersion(), serverVersion()]);
  const current = installed ?? server;
  if (current == null) return;
  el.dataset.version = current;
  el.textContent = `Version ${versionText(current)}`;
  if (installed != null && server != null && server > installed) {
    el.append(` · Version ${versionText(server)} ist da: `);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Jetzt aktualisieren';
    btn.addEventListener('click', update);
    el.append(btn);
  }
}

if (el) {
  // Beim ersten Besuch übernimmt der Service Worker erst kurz nach dem Laden.
  if (navigator.serviceWorker && !navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', show, { once: true });
  }
  show();
}
