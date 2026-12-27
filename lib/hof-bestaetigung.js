// „Bestätigter Erzeuger“: stellt sicher, dass hinter einem Eintrag wirklich der Hof steht. Zwei Wege:
//  - webseite: Der Hof setzt den Link zu seiner Hof-Seite auf seine Webseite, wir rufen sie ab und suchen ihn. Von selbst
//    gilt das nur für die Seite, die schon öffentlich in OpenStreetMap beim Hof steht. Nennt der Hof eine andere Seite,
//    wird der Fund nur vorgemerkt, und der Betreiber vergleicht einmal: Eine eigene Webseite kann sich jeder anlegen.
//  - anruf: Der Betreiber hat den Hof unter einer selbst herausgesuchten Nummer angerufen.
// Gespeichert am Hof: bestaetigt = { art, am, stand }, webFund = { url, am }, pruefungen = Zähler je Tag.
import { overpass } from './overpass.js';
import { cached } from './cache.js';
import { haversineKm } from './geo.js';
import { ausPfad } from '../public/hof-seite-core.js';
import { HAUPTADRESSE, FRUEHERE } from './adresse.js';

export const PRUEFUNGEN_PRO_TAG = 10;
export const UMZUG_KM = 1; // weiter darf die Nadel nach der Bestätigung nicht wandern
export const OSM_NAH_KM = 3; // so nah muss der verknüpfte Karteneintrag liegen
const APP_HOSTS = [HAUPTADRESSE, ...FRUEHERE].map((a) => new URL(a).host);
const TIMEOUT_MS = 8000;
const MAX_BYTES = 1_000_000;
const MAX_UMLEITUNGEN = 4;

// ---------- Zustand ----------

const kurz = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
const standVon = (d) => ({ name: d.name, ort: d.ort, lat: d.lat, lng: d.lng, osm: d.osm || '' });

export function bestaetigen(hof, art, now = new Date().toISOString()) {
  return { ...hof, bestaetigt: { art, am: now, stand: standVon(hof.daten) }, webFund: null, ungeprueft: false };
}

// Die Bestätigung gilt für diesen einen Hof. Mit anderem Namen, Ort, Karteneintrag oder nach einem Umzug verfällt sie,
// sonst könnte jemand erst seinen eigenen Hof bestätigen und den Eintrag dann zu einem fremden machen.
export function bestaetigungPruefen(hof) {
  const s = hof.bestaetigt?.stand;
  if (!s) return hof;
  const d = hof.daten;
  const gilt = kurz(d.name) === kurz(s.name) && kurz(d.ort) === kurz(s.ort) && (!d.osm || d.osm === s.osm)
    && haversineKm([d.lng, d.lat], [s.lng, s.lat]) <= UMZUG_KM;
  return gilt ? hof : { ...hof, bestaetigt: null, ungeprueft: true };
}

// Zählt die Webseiten-Prüfungen im Eintrag mit. null = für heute reicht es.
export function naechstePruefung(hof, now = new Date()) {
  const tag = now.toISOString().slice(0, 10);
  const n = hof.pruefungen?.tag === tag ? hof.pruefungen.n : 0;
  return n >= PRUEFUNGEN_PRO_TAG ? null : { tag, n: n + 1 };
}

// ---------- Webseite abrufen ----------

const istAppHost = (host, eigenerHost) => host === eigenerHost || APP_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));

// Nur normale öffentliche Webadressen: keine IP-Adressen, internen Namen, Zugangsdaten oder fremden Ports. Auch nicht die
// Goldroute selbst, denn auf der eigenen Hof-Seite steht der gesuchte Link immer.
export function erlaubteSeite(adresse, eigenerHost = '') {
  let url;
  try { url = new URL(adresse); } catch { return null; }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!['http:', 'https:'].includes(url.protocol) || url.port || url.username || url.password) return null;
  if (!/^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(host) || /\.(local|localhost|internal|lan|home|arpa|test|invalid)$/.test(host)) return null;
  return istAppHost(host, eigenerHost) ? null : url;
}

async function textBis(res, max) {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let text = '';
  let bytes = 0;
  while (bytes < max) {
    const { done, value } = await reader.read();
    if (done) return text + dec.decode();
    bytes += value.byteLength;
    text += dec.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => {});
  return text;
}

// Liefert { html, url } oder null, wenn die Seite nicht erreichbar oder keine Webseite ist.
export async function seiteLaden(adresse, { eigenerHost = '', fetchImpl = fetch } = {}) {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    let url = erlaubteSeite(adresse, eigenerHost);
    for (let i = 0; url && i <= MAX_UMLEITUNGEN; i++) {
      const res = await fetchImpl(url.href, { redirect: 'manual', signal, headers: { accept: 'text/html', 'user-agent': 'Goldroute-Hofpruefung/1.0' } });
      const ziel = res.status >= 300 && res.status < 400 && res.headers.get('location');
      if (ziel) {
        await res.body?.cancel().catch(() => {});
        url = erlaubteSeite(new URL(ziel, url).href, eigenerHost);
        continue;
      }
      if (!res.ok || !/html/i.test(res.headers.get('content-type') || '')) return null;
      return { html: await textBis(res, MAX_BYTES), url: url.href };
    }
  } catch { /* nicht erreichbar, zu langsam oder kaputte Umleitung */ }
  return null;
}

// Steht auf der Seite ein Link (oder die eingebaute Preisliste) zur Hof-Seite mit genau dieser ID?
// Links, die eine Seite als Nutzerbeitrag kennzeichnet (Kommentare, Gästebuch), zählen nicht.
export function linkGefunden(html, hofId, { eigenerHost = '', basis = 'https://example.org/' } = {}) {
  const sichtbar = String(html).replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|textarea|template)\b[\s\S]*?<\/\1\s*>/gi, '');
  for (const [tag] of sichtbar.matchAll(/<(?:a|iframe)\s[^>]*>/gi)) {
    if (/\srel\s*=\s*(?:"[^"]*\bugc\b|'[^']*\bugc\b|ugc\b)/i.test(tag)) continue;
    const m = /\s(?:href|src|data-src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(tag);
    if (!m) continue;
    try {
      const url = new URL((m[1] ?? m[2] ?? m[3]).replace(/&amp;/g, '&').trim(), basis);
      const [, hof, teil] = url.pathname.split('/');
      if (istAppHost(url.hostname.toLowerCase(), eigenerHost) && hof === 'hof' && ausPfad(decodeURIComponent(teil || ''))?.id === hofId) return true;
    } catch { /* kein lesbarer Link */ }
  }
  return false;
}

// ---------- Öffentlich hinterlegte Webseite ----------

// Webseite des verknüpften Karteneintrags, frisch von OpenStreetMap (nie vom Browser des Hofs übernommen).
// '' = keine hinterlegt oder der Eintrag liegt zu weit weg. Wirft, wenn OpenStreetMap nicht antwortet.
export async function osmWebseite(daten, { fetchImpl = fetch } = {}) {
  const m = /^(node|way|relation)-(\d{1,15})$/.exec(daten.osm || '');
  if (!m) return '';
  const { value } = await cached(`osm-hof-web:v1:${daten.osm}`, 86400, async () => {
    const [el] = await overpass(`[out:json][timeout:15];${m[1]}(${m[2]});out center tags;`, { fetchImpl, timeoutMs: 15000 });
    if (!el) return null;
    return { lat: el.lat ?? el.center?.lat, lng: el.lon ?? el.center?.lon, web: el.tags?.website || el.tags?.['contact:website'] || '' };
  });
  if (!value?.web || typeof value.lat !== 'number' || haversineKm([daten.lng, daten.lat], [value.lng, value.lat]) > OSM_NAH_KM) return '';
  const web = String(value.web).split(';')[0].trim();
  return /^https?:\/\//i.test(web) ? web : `https://${web}`;
}

const gleicheSeite = (a, b) => {
  const k = (s) => String(s).toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  return k(a) === k(b);
};
const nameVon = (url) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');

// Prüft die Webseite(n) eines Hofs. → { ergebnis: 'bestaetigt'|'vormerken', url } oder { ergebnis: 'nein', text }
export async function webseitePruefen(hof, { eigenerHost = '', fetchImpl = fetch } = {}) {
  const eigene = hof.daten.website || '';
  let bekannt;
  try {
    bekannt = await osmWebseite(hof.daten, { fetchImpl });
  } catch {
    return { ergebnis: 'nein', text: 'Die Karte antwortet gerade nicht. Bitte versuch es in ein paar Minuten noch einmal.' };
  }
  const seiten = [bekannt && { url: bekannt, sicher: true }, eigene && !gleicheSeite(eigene, bekannt) && { url: eigene, sicher: false }].filter(Boolean);
  if (!seiten.length) return { ergebnis: 'nein', text: 'Trag zuerst unten deine Webseite ein und speichere. Hast du keine, rufen wir dich an.' };
  const ohneLink = [];
  const nichtDa = [];
  for (const { url, sicher } of seiten) {
    const seite = await seiteLaden(url, { eigenerHost, fetchImpl });
    if (!seite) { nichtDa.push(nameVon(url)); continue; }
    if (linkGefunden(seite.html, hof.id, { eigenerHost, basis: seite.url })) return { ergebnis: sicher ? 'bestaetigt' : 'vormerken', url };
    ohneLink.push(nameVon(url));
  }
  return {
    ergebnis: 'nein',
    text: [
      ohneLink.length && `Auf ${ohneLink.join(' und ')} haben wir den Link noch nicht gefunden. Er muss direkt auf dieser Seite stehen, und die Änderung muss veröffentlicht sein.`,
      nichtDa.length && `${nichtDa.join(' und ')} konnten wir nicht öffnen.`,
      'Klappt es nicht, macht das nichts: Wir rufen dich an.',
    ].filter(Boolean).join(' '),
  };
}
