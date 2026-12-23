// Wunschbox: Nutzer schlagen Verbesserungen vor und stimmen über die Vorschläge anderer ab.
// Gespeichert im KV-Speicher ALARME unter "wunsch:<id>". Die Anzeigedaten stehen zusätzlich in den
// Metadaten des Schlüssels, damit die ganze Liste mit einem einzigen list()-Aufruf geladen werden kann.

export const TITEL_MAX = 80;
export const TEXT_MAX = 400;
export const ANTWORT_MAX = 300;
export const NAME_MAX = 24; // freiwilliger Spitzname, nur wenn der Nutzer ihn ausdrücklich mitschickt
export const STATUS = ['pruefung', 'neu', 'geplant', 'in-arbeit', 'umgesetzt', 'abgelehnt'];
export const KATEGORIEN = ['tanken', 'route', 'live', 'einkauf', 'alarm', 'design', 'erzeuger', 'fehler', 'sonstiges'];
export const LIMIT_WUENSCHE_PRO_TAG = 5; // pro Anschluss (IP), gegen Spam
export const LIMIT_STIMMEN_PRO_TAG = 60;
const META_MAX_BYTES = 1000; // Cloudflare erlaubt 1024 Byte Metadaten pro Schlüssel

const clean = (s, max) => String(s ?? '')
  .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
  .replace(/[ \t]+/g, ' ')
  .replace(/\n{3,}/g, '\n\n')
  .trim()
  .slice(0, max);

const LINK = /(https?:\/\/|www\.|\b[\w-]+\.(com|net|ru|xyz|top|info|biz)\b)/i;

// Prüft eine Einsendung. Liefert { value } oder { error }.
export function parseWunsch(body) {
  if (body?.website) return { error: 'Abgelehnt.' }; // verstecktes Feld: nur Spam-Bots füllen es aus
  const titel = clean(body?.titel, TITEL_MAX).replace(/\n/g, ' ');
  const text = clean(body?.text, TEXT_MAX);
  const kategorie = KATEGORIEN.includes(body?.kategorie) ? body.kategorie : 'sonstiges';
  if (titel.length < 5) return { error: 'Bitte beschreib deinen Wunsch in mindestens 5 Zeichen.' };
  if (LINK.test(titel) || LINK.test(text)) return { error: 'Links sind in der Wunschbox nicht erlaubt.' };
  if (!isVoter(body?.voter)) return { error: 'Gerätekennung fehlt. Bitte Seite neu laden.' };
  const name = clean(body?.name, NAME_MAX).replace(/\n/g, ' ');
  if (name && (LINK.test(name) || /@|\d{5,}/.test(name))) return { error: 'Als Name bitte nur einen Spitznamen, keine E-Mail, Nummer oder Link.' };
  return { value: name ? { titel, text, kategorie, name } : { titel, text, kategorie } };
}

// Anonyme Gerätekennung: zufällig im Browser erzeugt, 32 Hex-Zeichen.
export const isVoter = (v) => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v);
export const isWunschId = (v) => typeof v === 'string' && /^[0-9a-z]{6,20}$/.test(v);

export async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

export function newId(now = Date.now()) {
  const rnd = crypto.getRandomValues(new Uint8Array(4));
  return now.toString(36) + [...rnd].map((b) => (b % 36).toString(36)).join('');
}

// Metadaten für die Liste. Kürzt Text und Antwort, falls Umlaute/Emojis die Byte-Grenze sprengen.
export function toMeta(w) {
  const meta = { t: w.titel, x: w.text, k: w.kategorie, s: w.status, v: w.stimmen.length, c: w.createdAt, a: w.antwort || '', u: w.updatedAt || w.createdAt, i: w.issue || 0 };
  if (w.name) meta.n = w.name;
  const size = () => new TextEncoder().encode(JSON.stringify(meta)).length;
  while (size() > META_MAX_BYTES && meta.x.length > 40) meta.x = meta.x.slice(0, Math.floor(meta.x.length * 0.8)) + '…';
  while (size() > META_MAX_BYTES && meta.a.length > 40) meta.a = meta.a.slice(0, Math.floor(meta.a.length * 0.8)) + '…';
  return meta;
}

export function fromMeta(id, m) {
  return { id, titel: m.t, text: m.x || '', kategorie: m.k || 'sonstiges', status: m.s || 'neu', stimmen: m.v || 0, createdAt: m.c, updatedAt: m.u || m.c, antwort: m.a || '', issue: m.i || null, name: m.n || '' };
}

// Reihenfolge der öffentlichen Liste: offene Wünsche nach Stimmen, dann neueste zuerst.
export function sortWuensche(list) {
  return [...list].sort((a, b) => b.stimmen - a.stimmen || String(b.createdAt).localeCompare(String(a.createdAt)));
}

// Stimme an- oder abschalten. Liefert die neue Liste und ob jetzt gestimmt ist.
export function toggleStimme(stimmen, voterHash) {
  const has = stimmen.includes(voterHash);
  return { stimmen: has ? stimmen.filter((s) => s !== voterHash) : [...stimmen, voterHash], gestimmt: !has };
}

// ---------- Speicher ----------

export async function loadWunsch(store, id) {
  return store.get(`wunsch:${id}`, 'json');
}

export async function saveWunsch(store, w) {
  await store.put(`wunsch:${w.id}`, JSON.stringify(w), { metadata: toMeta(w) });
}

export async function deleteWunsch(store, id) {
  await store.delete(`wunsch:${id}`);
}

// Öffentlich sichtbar sind nur Wünsche, die der Betreiber freigeschaltet hat.
export const oeffentlich = (list) => list.filter((w) => w.status !== 'pruefung');

export async function listWuensche(store) {
  const out = [];
  let cursor;
  do {
    const page = await store.list({ prefix: 'wunsch:', cursor });
    for (const k of page.keys) if (k.metadata) out.push(fromMeta(k.name.slice('wunsch:'.length), k.metadata));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return sortWuensche(out);
}

// Netzteil der Adresse: IPv4 ganz, bei IPv6 die ersten 64 Bit (ein Anschluss hat dort unzählige Adressen).
export function netzTeil(ip) {
  if (!ip.includes(':')) return ip;
  const [vorn, hinten] = ip.toLowerCase().split('::');
  const a = vorn ? vorn.split(':') : [];
  const b = hinten ? hinten.split(':') : [];
  const alle = hinten === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return alle.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}

// Anonyme Tageskennung eines Anschlusses für die Limits. Der Hash wird auf 4 Zeichen (65.536 Möglichkeiten) gekürzt:
// Jede Kennung passt zu zehntausenden Anschlüssen, lässt sich also nicht auf einen zurückrechnen. Jeden Tag eine andere.
export async function anschluss(request) {
  const tag = new Date().toISOString().slice(0, 10);
  const ip = netzTeil(request.headers.get('cf-connecting-ip') || 'lokal');
  return { tag, kennung: (await sha(`${ip}|${tag}|tankplaner`)).slice(0, 4) };
}

// Einfaches Tageslimit pro Anschluss. Gespeichert wird nur die gekürzte Kennung mit einer Zahl, sie verfällt nach einem Tag.
export async function overLimit(store, request, kind, max) {
  const { tag, kennung } = await anschluss(request);
  const key = `wlimit:${kind}:${tag}:${kennung}`;
  const n = Number(await store.get(key)) || 0;
  if (n >= max) return true;
  await store.put(key, String(n + 1), { expirationTtl: 26 * 3600 });
  return false;
}

// Tageslimit für alle zusammen, gegen Fluten von vielen Anschlüssen. Zählt mit und liefert false, wenn es erreicht ist.
export async function unterGesamtlimit(store, kind, max) {
  const key = `wlimit:${kind}:${new Date().toISOString().slice(0, 10)}:alle`;
  const n = Number(await store.get(key)) || 0;
  if (n >= max) return false;
  await store.put(key, String(n + 1), { expirationTtl: 26 * 3600 });
  return true;
}

// Nur wer den geheimen Admin-Schlüssel kennt (Cloudflare-Secret WUENSCHE_ADMIN_KEY), darf verwalten.
export function isAdmin(request, env) {
  const key = env?.WUENSCHE_ADMIN_KEY;
  const given = request.headers.get('x-admin-key') || '';
  if (!key || given.length !== key.length) return false;
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

// Optional: jeden neuen Wunsch als GitHub-Issue anlegen (Secrets GITHUB_TOKEN und GITHUB_REPO).
export async function createIssue(env, w) {
  if (!env?.GITHUB_TOKEN || !env?.GITHUB_REPO) return null;
  if (w.kategorie === 'erzeuger') return null; // Namen von Betrieben gehen nicht an GitHub
  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/issues`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: 'application/vnd.github+json',
      'user-agent': 'tankplaner-wunschbox',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      title: `Wunsch: ${w.titel}`,
      body: `${w.text || '_(keine Beschreibung)_'}\n\n---\nBereich: ${w.kategorie} · eingegangen über die Wunschbox der App · Wunsch-ID \`${w.id}\``,
      labels: ['wunsch'],
    }),
  });
  if (!res.ok) return null;
  const issue = await res.json();
  return issue?.number || null;
}
