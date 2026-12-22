// Nachrichten an den Betreiber: Push auf sein Handy bei neuem Hof, Meldung oder Druck-Anfrage und morgens eine
// kurze Zusammenfassung. Nutzt dieselbe Push-Technik wie der Preis-Alarm.
// Speicher: KV "meta:betreiber" = Push-Abos der Geräte, die der Betreiber im Reiter „Betrieb“ selbst angemeldet hat,
// "meta:bericht" = Tag der letzten Zusammenfassung. Von Nutzern wird nichts gespeichert.
import { error } from './http.js';
import { berlinClock } from './alarm.js';
import { kv, vapidKeys, vapidSubject } from './alarm-store.js';
import { sendPush, subscriptionId } from './webpush.js';
import { isAdmin, listWuensche } from './wuensche.js';
import { listHoefe } from './hoefe.js';
import { listMeldungen } from './hof-meldungen.js';

const KEY = 'meta:betreiber';
const BERICHT_KEY = 'meta:bericht';
export const GERAETE_MAX = 5;
export const RUHE = { von: 22, bis: 8 }; // nachts nichts schicken, die Zusammenfassung um 8 Uhr holt es nach
const TTL_S = 24 * 3600;
const TAG_MS = 24 * 3600 * 1000;

// Zugang für alle Betreiber-Schnittstellen. Liefert die Fehlerantwort oder null.
export function adminSperre(request, env) {
  if (!env?.WUENSCHE_ADMIN_KEY) return error('Der Admin-Zugang ist noch nicht eingerichtet: In Cloudflare fehlt das Secret WUENSCHE_ADMIN_KEY.', 503);
  if (!isAdmin(request, env)) return error('Falscher Admin-Schlüssel.', 401);
  return null;
}

export const ladeGeraete = async (store) => (await store.get(KEY, 'json')) || [];

export async function geraetAnmelden(store, { endpoint, keys }) {
  const id = await subscriptionId(endpoint);
  const alt = await ladeGeraete(store);
  const vorhanden = alt.find((g) => g.id === id);
  if (vorhanden?.subscription.keys.p256dh === keys.p256dh && vorhanden.subscription.keys.auth === keys.auth) return alt;
  const neu = [...alt.filter((g) => g.id !== id), { id, subscription: { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } } }].slice(-GERAETE_MAX);
  await store.put(KEY, JSON.stringify(neu));
  return neu;
}

export async function geraetAbmelden(store, endpoint) {
  const id = await subscriptionId(endpoint);
  const neu = (await ladeGeraete(store)).filter((g) => g.id !== id);
  await store.put(KEY, JSON.stringify(neu));
  return neu;
}

export const istRuhe = (stunde) => stunde >= RUHE.von || stunde < RUHE.bis;

// Schickt eine Nachricht an alle angemeldeten Geräte und liefert, wie viele sie angenommen haben.
export async function anBetreiber(env, request, { title, body, tag = 'betrieb' }, { nur = null } = {}) {
  const store = kv(env);
  const geraete = await ladeGeraete(store);
  const ziele = nur ? geraete.filter((g) => g.id === nur) : geraete;
  if (!ziele.length) return 0;
  const vapid = await vapidKeys(env);
  const subject = vapidSubject(env, request);
  const status = await Promise.all(ziele.map((g) => sendPush(g.subscription, { title, body, tag, url: '/#betrieb' }, { vapid, subject, ttl: TTL_S }).catch(() => 0)));
  const weg = new Set(ziele.filter((_, i) => status[i] === 404 || status[i] === 410).map((g) => g.id));
  if (weg.size) await store.put(KEY, JSON.stringify(geraete.filter((g) => !weg.has(g.id))));
  return status.filter((s) => s >= 200 && s < 300).length;
}

// Sofort-Nachricht zu einem Ereignis. Läuft im Hintergrund und darf die eigentliche Aktion nie stören.
export async function melde({ env, request, waitUntil }, nachricht, now = new Date()) {
  if (istRuhe(berlinClock(now).hour)) return;
  const senden = anBetreiber(env, request, nachricht).catch(() => 0);
  if (waitUntil) waitUntil(senden); else await senden;
}

const zahl = (n, einer, viele) => `${n} ${n === 1 ? einer : viele}`;

// Was seit gestern war und was offen ist. Liefert { neues, text }; ohne Neues gibt es keine Nachricht.
export function berichtAus({ hoefe, wuensche, meldungen }, now = new Date()) {
  const seit = new Date(now - TAG_MS).toISOString();
  const tag = seit.slice(0, 10);
  const neu = hoefe.filter((h) => h.createdAt >= seit);
  const geaendert = hoefe.filter((h) => h.createdAt < seit && h.updatedAt >= seit);
  const neueWuensche = wuensche.filter((w) => w.createdAt >= seit);
  const frischGemeldet = [...meldungen.values()].filter((m) => m.zuletzt >= tag);
  const frischDruck = hoefe.filter((h) => h.druck && h.druckAm >= seit);
  const pruefen = hoefe.filter((h) => h.status === 'pruefung' || h.entwurf).length;
  const druck = hoefe.filter((h) => h.druck).length;
  const web = hoefe.filter((h) => h.webFund && !h.bestaetigt).length;
  const anrufen = hoefe.filter((h) => h.status === 'aktiv' && !h.bestaetigt && !h.webFund).length;
  const wPruefen = wuensche.filter((w) => w.status === 'pruefung').length;
  const war = [
    neu.length && `${zahl(neu.length, 'neuer Hof', 'neue Höfe')} (${neu.slice(0, 3).map((h) => h.name).join(', ')}${neu.length > 3 ? ' …' : ''})`,
    geaendert.length && zahl(geaendert.length, 'Hof hat etwas geändert', 'Höfe haben etwas geändert'),
    neueWuensche.length && zahl(neueWuensche.length, 'neuer Wunsch', 'neue Wünsche'),
  ].filter(Boolean);
  const offen = [
    meldungen.size && zahl(meldungen.size, 'gemeldeter Hof', 'gemeldete Höfe'),
    pruefen && zahl(pruefen, 'Hof zum Anschauen', 'Höfe zum Anschauen'),
    web && zahl(web, 'Webseite zum Vergleichen', 'Webseiten zum Vergleichen'),
    anrufen && zahl(anrufen, 'Hof zum Anrufen und Bestätigen', 'Höfe zum Anrufen und Bestätigen'),
    druck && zahl(druck, 'Druck-Anfrage', 'Druck-Anfragen'),
    wPruefen && zahl(wPruefen, 'Wunsch zum Freischalten', 'Wünsche zum Freischalten'),
  ].filter(Boolean);
  return {
    neues: war.length > 0 || frischGemeldet.length > 0 || frischDruck.length > 0,
    war,
    offen,
    text: [war.length ? `Seit gestern: ${war.join(', ')}.` : '', offen.length ? `Offen: ${offen.join(', ')}.` : 'Für dich ist nichts zu tun.'].filter(Boolean).join('\n'),
  };
}

// Einmal am Tag ab 8 Uhr, angestoßen vom Zeitplan des Preis-Alarms. Schickt nur etwas, wenn es Neues gibt.
export async function tagesbericht(env, request, now = new Date()) {
  const clock = berlinClock(now);
  if (istRuhe(clock.hour)) return false;
  const store = kv(env);
  if (!(await ladeGeraete(store)).length || await store.get(BERICHT_KEY) === clock.date) return false;
  await store.put(BERICHT_KEY, clock.date);
  const [hoefe, wuensche, meldungen] = await Promise.all([listHoefe(store), listWuensche(store), listMeldungen(store)]);
  const b = berichtAus({ hoefe, wuensche, meldungen }, now);
  if (!b.neues) return false;
  return (await anBetreiber(env, request, { title: '☀️ Goldroute: dein Überblick', body: b.text, tag: 'betrieb-bericht' })) > 0;
}
