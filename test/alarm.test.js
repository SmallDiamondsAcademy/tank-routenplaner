import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { encryptPayload, vapidHeader, generateVapidKeys, b64url, fromB64url, subscriptionId } from '../lib/webpush.js';
import { decide, buildMessage, parseAlarmInput, cheapestFor, areaKey, berlinClock } from '../lib/alarm.js';
import { onRequestPost as saveAlarm, onRequestGet as getAlarm, onRequestDelete as delAlarm } from '../functions/api/alarm/index.js';
import { onRequestPost as pruefen } from '../functions/api/alarm/pruefen.js';
import { onRequestPost as probe } from '../functions/api/alarm/probe.js';
import { onRequestGet as getKey } from '../functions/api/alarm/key.js';
import { clearMemoryCache } from '../lib/cache.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearMemoryCache(); });
const enc = new TextEncoder();

async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
const cat = (...p) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };

// Simuliert ein Handy: Schlüsselpaar wie beim Browser-Abo, und Entschlüsseln nach RFC 8291.
async function fakeBrowser() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const keys = { p256dh: b64url(pub), auth: b64url(auth) };
  async function decrypt(body) {
    const salt = body.slice(0, 16);
    const idlen = body[20];
    const asPub = body.slice(21, 21 + idlen);
    const cipher = body.slice(21 + idlen);
    const asKey = await crypto.subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, pair.privateKey, 256));
    const prkKey = await hmac(auth, ecdh);
    const ikm = await hmac(prkKey, cat(enc.encode('WebPush: info\0'), pub, asPub, [1]));
    const prk = await hmac(salt, ikm);
    const cek = (await hmac(prk, cat(enc.encode('Content-Encoding: aes128gcm\0'), [1]))).slice(0, 16);
    const nonce = (await hmac(prk, cat(enc.encode('Content-Encoding: nonce\0'), [1]))).slice(0, 12);
    const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, cipher));
    assert.equal(plain[plain.length - 1], 2, 'Endmarke des letzten Datensatzes');
    return new TextDecoder().decode(plain.slice(0, -1));
  }
  return { keys, decrypt };
}

function fakeKv() {
  const m = new Map();
  return {
    m,
    async get(k, type) { const v = m.get(k); return v == null ? null : type === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { m.set(k, v); },
    async delete(k) { m.delete(k); },
    async list({ prefix }) { return { keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; },
  };
}

test('webpush: Nachricht lässt sich vom Browser entschlüsseln', async () => {
  const browser = await fakeBrowser();
  const body = await encryptPayload('{"title":"Diesel 1,659 €"}', browser.keys);
  assert.equal(new DataView(body.buffer).getUint32(16), 4096);
  assert.equal(await browser.decrypt(body), '{"title":"Diesel 1,659 €"}');
});

test('webpush: VAPID-Token ist mit dem öffentlichen Schlüssel gültig signiert', async () => {
  const keys = await generateVapidKeys();
  assert.equal(fromB64url(keys.publicKey).length, 65);
  const header = await vapidHeader('https://fcm.googleapis.com/fcm/send/abc', keys, 'https://tank.example', Date.UTC(2026, 11, 20));
  const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(header);
  assert.equal(k, keys.publicKey);
  const [h, p, s] = token.split('.');
  const claims = JSON.parse(new TextDecoder().decode(fromB64url(p)));
  assert.equal(claims.aud, 'https://fcm.googleapis.com');
  assert.equal(claims.sub, 'https://tank.example');
  const pub = await crypto.subtle.importKey('raw', fromB64url(keys.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, fromB64url(s), enc.encode(`${h}.${p}`)));
});

const clock = (hour, date = '2026-12-21') => ({ hour, date, time: `${hour}:07`, iso: `${date}T${hour}:07:00Z` });
const best = (price) => ({ price, brand: 'Aral', address: 'Castroper Str. 1', place: '44791 Bochum', lat: 51.49, lng: 7.23, distKm: 2.34 });

test('alarm: Wunschpreis meldet einmal und erst bei weiterem Fall um 2 ct erneut', () => {
  let alarm = { maxPrice: 1.65, dailyHour: null, state: {} };
  let r = decide(alarm, best(1.70), clock(10));
  assert.equal(r.notify, false);
  r = decide({ ...alarm, state: r.state }, best(1.649), clock(10));
  assert.equal(r.kind, 'wunschpreis');
  alarm = { ...alarm, state: r.state };
  assert.equal(decide(alarm, best(1.639), clock(11)).notify, false, '1 ct weniger reicht nicht');
  assert.equal(decide(alarm, best(1.629), clock(11)).kind, 'wunschpreis');
  // Wieder über dem Wunschpreis → beim nächsten Unterschreiten erneut melden.
  r = decide(alarm, best(1.69), clock(12));
  assert.equal(r.state.below, false);
  assert.equal(decide({ ...alarm, state: r.state }, best(1.645), clock(13)).kind, 'wunschpreis');
});

test('alarm: täglicher Tipp einmal ab der gewählten Stunde, nachts nie', () => {
  const alarm = { maxPrice: null, dailyHour: 19, state: {} };
  assert.equal(decide(alarm, best(1.7), clock(18)).notify, false);
  const r = decide(alarm, best(1.7), clock(19));
  assert.equal(r.kind, 'taeglich');
  assert.equal(decide({ ...alarm, state: r.state }, best(1.6), clock(20)).notify, false, 'nur einmal am Tag');
  assert.equal(decide({ ...alarm, state: r.state }, best(1.6), clock(19, '2026-12-22')).kind, 'taeglich');
  assert.equal(decide({ maxPrice: 2, dailyHour: null, state: {} }, best(1.6), clock(23)).notify, false, 'Nachtruhe');
  assert.equal(decide({ maxPrice: 2, dailyHour: null, state: {} }, null, clock(10)).notify, false);
});

test('alarm: Wunschpreis-Treffer im Tagesfenster ersetzt den Tagestipp', () => {
  const r = decide({ maxPrice: 1.7, dailyHour: 19, state: {} }, best(1.6), clock(19));
  assert.equal(r.kind, 'wunschpreis');
  assert.equal(r.state.lastDaily, '2026-12-21');
});

test('alarm: günstigste Tankstelle im Umkreis und Mitteilungstext', () => {
  const alarm = { lat: 51.48, lng: 7.22, radiusKm: 5, fuel: 'diesel', label: 'Bochum', maxPrice: 1.7 };
  const found = cheapestFor(alarm, [
    { id: 'fern', price: 1.50, lat: 51.70, lng: 7.22 },
    { id: 'a', price: 1.659, brand: 'Aral', address: 'Hauptstr. 1', place: '44787 Bochum', lat: 51.49, lng: 7.22 },
    { id: 'b', price: 1.689, lat: 51.48, lng: 7.23 },
  ]);
  assert.equal(found.best.id, 'a');
  assert.equal(found.count, 2);
  const msg = buildMessage(alarm, found, 'wunschpreis', clock(19));
  assert.equal(msg.title, '⛽ Diesel 1,659 € bei Aral');
  assert.match(msg.body, /Aral, Hauptstr\. 1, 44787 Bochum/);
  assert.match(msg.body, /von Bochum · günstigste von 2 im Umkreis 5 km/);
  assert.match(msg.body, /Unter deinem Wunschpreis von 1,700 €/);
  assert.match(msg.url, /destination=51\.49,7\.22$/);
});

test('alarm: Eingaben prüfen', () => {
  assert.match(parseAlarmInput({ lat: 52.37, lng: 4.9, dailyHour: 19 }).error, /Deutschland/);
  assert.match(parseAlarmInput({ lat: 51.48, lng: 7.22 }).error, /Wunschpreis oder eine Uhrzeit/);
  assert.match(parseAlarmInput({ lat: 51.48, lng: 7.22, maxPrice: '165' }).error, /Euro pro Liter/);
  const ok = parseAlarmInput({ lat: 51.48123, lng: 7.2165, maxPrice: '1,659', dailyHour: '', radiusKm: 7, fuel: 'x', label: ' Bochum ' }).value;
  assert.deepEqual(ok, { lat: 51.4812, lng: 7.2165, label: 'Bochum', radiusKm: 5, fuel: 'diesel', maxPrice: 1.659, dailyHour: null });
  assert.equal(areaKey({ fuel: 'diesel', lat: 51.481, lng: 7.2165 }), areaKey({ fuel: 'diesel', lat: 51.49, lng: 7.22 }));
});

test('alarm: Uhrzeit wird in deutscher Zeit gerechnet', () => {
  assert.deepEqual(berlinClock(new Date('2026-12-20T23:30:00Z')), { date: '2026-12-21', hour: 0, time: '00:30' });
  assert.equal(berlinClock(new Date('2026-07-01T17:00:00Z')).hour, 19);
});

test('alarm-API: anlegen, prüfen, senden, Lauf-Sperre, abgelaufenes Abo löschen', async () => {
  const kv = fakeKv();
  const env = { ALARME: kv, TANKERKOENIG_API_KEY: 'tk' };
  const browser = await fakeBrowser();
  const subscription = { endpoint: 'https://push.example/abc', keys: browser.keys };
  const req = (path, method, body) => new Request(`https://tank.example${path}`, { method, body: body && JSON.stringify(body) });

  const keyRes = await getKey({ env });
  assert.equal(fromB64url((await keyRes.json()).publicKey).length, 65);

  const bad = await saveAlarm({ request: req('/api/alarm', 'POST', { subscription, lat: 51.48, lng: 7.22 }), env });
  assert.equal(bad.status, 400);
  const res = await saveAlarm({ request: req('/api/alarm', 'POST', { subscription, lat: 51.48, lng: 7.22, label: 'Bochum', maxPrice: '1,70', radiusKm: 5 }), env });
  assert.equal(res.status, 200);
  const { alarm } = await res.json();
  assert.equal(alarm.id, await subscriptionId(subscription.endpoint));
  assert.equal(alarm.subscription, undefined, 'Abo-Schlüssel gehen nicht zurück an den Browser');
  const got = await (await getAlarm({ request: req(`/api/alarm?id=${alarm.id}`, 'GET'), env })).json();
  assert.equal(got.alarm.maxPrice, 1.7);

  const pushes = [];
  let tkCalls = 0;
  let pushStatus = 201;
  globalThis.fetch = async (url, init) => {
    const u = new URL(url);
    if (u.hostname === 'creativecommons.tankerkoenig.de') {
      tkCalls++;
      assert.equal(u.searchParams.get('rad'), '15');
      return Response.json({ ok: true, stations: [
        { id: '1', name: 'A', brand: 'Aral', street: 'Hauptstr.', houseNumber: '1', postCode: '44787', place: 'Bochum', lat: 51.49, lng: 7.22, price: 1.659, isOpen: true },
        { id: '2', name: 'B', brand: 'Shell', lat: 51.48, lng: 7.23, price: 1.699, isOpen: true },
      ] });
    }
    if (u.hostname === 'push.example') {
      assert.match(init.headers.authorization, /^vapid t=.+, k=.+$/);
      assert.equal(init.headers['content-encoding'], 'aes128gcm');
      pushes.push(JSON.parse(await browser.decrypt(new Uint8Array(init.body))));
      return new Response(null, { status: pushStatus });
    }
    throw new Error('unerwartet ' + url);
  };

  // Lauf am Vormittag (deutsche Zeit), damit die Nachtruhe nicht greift.
  const RealDate = Date;
  const at = (iso) => { globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [iso])); } static now() { return new RealDate(iso).getTime(); } }; };
  try {
    at('2026-12-21T09:00:00Z');
    let out = await (await pruefen({ request: req('/api/alarm/pruefen', 'POST'), env })).json();
    assert.deepEqual(out, { alarms: 1, areas: 1, checked: 1, sent: 1, removed: 0, errors: 0 });
    assert.equal(pushes[0].title, '⛽ Diesel 1,659 € bei Aral');
    assert.equal(tkCalls, 1);

    out = await (await pruefen({ request: req('/api/alarm/pruefen', 'POST'), env })).json();
    assert.equal(out.skipped, true, 'höchstens ein Lauf alle 10 Minuten');

    at('2026-12-21T09:30:00Z');
    out = await (await pruefen({ request: req('/api/alarm/pruefen', 'POST'), env })).json();
    assert.equal(out.sent, 0, 'gleicher Preis wird nicht noch einmal gemeldet');

    const t = await probe({ request: req('/api/alarm/probe', 'POST', { endpoint: subscription.endpoint }), env });
    assert.equal(t.status, 200);
    assert.match(pushes[1].title, /Probe|So sieht/);
    const again = await probe({ request: req('/api/alarm/probe', 'POST', { endpoint: subscription.endpoint }), env });
    assert.equal(again.status, 429);

    // Handy hat das Abo beendet → Push-Dienst meldet 410 → Alarm wird gelöscht.
    pushStatus = 410;
    await kv.put('meta:lauf', JSON.stringify({ count: 5 }));
    const stored = JSON.parse(kv.m.get(`alarm:${alarm.id}`));
    await kv.put(`alarm:${alarm.id}`, JSON.stringify({ ...stored, state: {} }));
    at('2026-12-21T10:00:00Z');
    out = await (await pruefen({ request: req('/api/alarm/pruefen', 'POST'), env })).json();
    assert.equal(out.removed, 1);
    assert.equal(kv.m.has(`alarm:${alarm.id}`), false);
  } finally {
    globalThis.Date = RealDate;
  }

  await saveAlarm({ request: req('/api/alarm', 'POST', { subscription, lat: 51.48, lng: 7.22, dailyHour: 19 }), env });
  const d = await delAlarm({ request: req('/api/alarm', 'DELETE', { endpoint: subscription.endpoint }), env });
  assert.equal(d.status, 200);
  assert.equal([...kv.m.keys()].some((k) => k.startsWith('alarm:')), false);
});

test('alarm-API: ohne KV-Speicher klare Fehlermeldung', async () => {
  const res = await getKey({ env: {} });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /ALARME/);
});
