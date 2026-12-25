// Ergänzt Öffnungszeiten von den eigenen Webseiten der Betriebe, wenn in OpenStreetMap keine stehen.
// Läuft einmal im Monat bei GitHub (.github/workflows/oeffnungszeiten.yml). Aufruf: node scripts/zeiten-holen.mjs
// Regeln: nur Betriebe in Deutschland, keine Imkereien (oft Privatpersonen), keine Portale oder sozialen Netze. robots.txt und
// Nutzungsvorbehalte gelten, keine Sperre wird umgangen, je Betrieb höchstens fünf Seiten mit Pause dazwischen.
// Gespeichert werden nur Zeiten, Adresse der Seite und Datum; die Seiten selbst nie.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { artAus, ergaenzeZeiten } from '../lib/orte.js';
import { zeitenAus, hinderung, robotsErlaubt, vorbehalten } from '../lib/zeiten-webseite.js';

const NAME = 'oeffnungszeiten-leser';
const AGENT = `${NAME}/1.0`;
const ZIEL = 'scripts/orte-zeiten.json';
const ORDNER = 'public/orte';
const ARTEN = new Set(['hofladen', 'manufaktur', 'getraenke']);
const FREMD = /(^|\.)(facebook|instagram|google|goo|youtube|tripadvisor|ebay|etsy|linktr|business\.site|wikipedia|mein-bauernhof|hofladen-bauernladen|myfarm|vomhof|marktschwaermer|regiomat|bauernhof|landkreis|tourismus)\b/i;
const SAISONWARE = /spargel|erdbeer|beeren|kürbis|kuerbis|weihnachtsb|tannenb|pflück|pflueck|maislabyrinth/i;
const PAUSE_MS = 2000;
const GLEICHZEITIG = 25;
const SEITEN = 4;

const warte = (ms) => new Promise((r) => { setTimeout(r, ms); });
const heute = new Date().toISOString().slice(0, 10);
const alt = existsSync(ZIEL) ? JSON.parse(readFileSync(ZIEL, 'utf8')) : {};
const web = (t) => t.website || t['contact:website'];
const url = (s) => { try { const u = new URL(/^https?:\/\//i.test(s) ? s : `http://${s}`); return u.hostname.includes('.') ? u : null; } catch { return null; } };
const domain = (h) => h.toLowerCase().replace(/^www\./, '');

const kacheln = new Map(readdirSync(ORDNER).filter((f) => f !== 'index.json').map((f) => [f, JSON.parse(readFileSync(`${ORDNER}/${f}`, 'utf8'))]));
const proDomain = new Map();
const kandidaten = [];
for (const liste of kacheln.values()) for (const [id, , , t] of liste) {
  const u = web(t) && url(web(t));
  if (!u) continue;
  const d = domain(u.hostname);
  proDomain.set(d, (proDomain.get(d) || 0) + 1);
  if ((t.opening_hours && !t.zeiten_stand) || !ARTEN.has(artAus(t)) || SAISONWARE.test(`${t.name} ${d}`) || FREMD.test(d)) continue;
  const tel = [t.phone, t['contact:phone'], t.mobile, t['contact:mobile']].filter(Boolean).join(' ');
  if (tel ? !/^\s*(\+|00)49/.test(tel) && !d.endsWith('.de') : !d.endsWith('.de')) continue;
  if (tel && /^\s*(\+|00)(?!49)/.test(tel)) continue;
  kandidaten.push({ id, u, d });
}
// Eine Webseite für mehrere Läden: unklar, für welchen die Zeiten gelten.
// Mit --nur-bekannte: nur die prüfen, von denen wir schon Zeiten haben (nach Änderungen am Leseprogramm).
const nurBekannte = process.argv.includes('--nur-bekannte');
const liste = kandidaten.filter((k) => proDomain.get(k.d) === 1 && (!nurBekannte || alt[k.id]));

async function laden(u, d) {
  const ctrl = AbortSignal.timeout(20000);
  const r = await fetch(u, { signal: ctrl, headers: { 'user-agent': AGENT, accept: 'text/html,text/plain;q=0.8', 'accept-language': 'de' } });
  const ziel = new URL(r.url);
  if (domain(ziel.hostname) !== d) { await r.body?.cancel(); return { status: 'fremd', ziel }; }
  const teile = [];
  let n = 0;
  for await (const c of r.body || []) { teile.push(c); n += c.length; if (n > 2e6) break; }
  const puffer = Buffer.concat(teile);
  const typ = r.headers.get('content-type') || '';
  const zeichensatz = /charset=["']?([\w-]+)/i.exec(typ)?.[1] || /<meta[^>]+charset=["']?([\w-]+)/i.exec(puffer.subarray(0, 3000).toString('latin1'))?.[1] || 'utf-8';
  let html;
  try { html = new TextDecoder(zeichensatz).decode(puffer); } catch { html = puffer.toString('utf8'); }
  return { status: r.status, ziel, html, typ, kopf: Object.fromEntries(r.headers) };
}

async function betrieb({ u, d }) {
  let robots = '';
  const r = await laden(new URL('/robots.txt', u), d);
  if (r.status === 'fremd') return { grund: 'andere Domain' };
  if (r.status >= 500 || r.status === 429 || r.status === 401 || r.status === 403) return { grund: 'gesperrt' };
  if (r.status === 200 && !/html/i.test(r.typ)) robots = r.html;
  if (vorbehalten({ robots })) return { grund: 'Vorbehalt' };
  await warte(PAUSE_MS);
  const tdm = await laden(new URL('/.well-known/tdmrep.json', u), d);
  if (tdm.status === 200 && /"tdm-reservation"\s*:\s*1/.test(tdm.html)) return { grund: 'Vorbehalt' };
  const offen = [u];
  const gesehen = new Set();
  const seiten = [];
  let seite = null;
  while (offen.length && gesehen.size < SEITEN) {
    const x = offen.shift();
    const schluessel = x.pathname.replace(/\/$/, '') + x.search;
    if (gesehen.has(schluessel)) continue;
    gesehen.add(schluessel);
    if (!robotsErlaubt(robots, x.pathname + x.search, NAME)) { if (!seiten.length) return { grund: 'robots.txt' }; continue; }
    await warte(PAUSE_MS);
    let s;
    try { s = await laden(x, d); } catch { if (!seiten.length) return { grund: 'nicht erreichbar' }; continue; }
    if (s.status !== 200 || !/html/i.test(s.typ)) { if (!seiten.length) return { grund: s.status === 'fremd' ? 'andere Domain' : `Antwort ${s.status}` }; continue; }
    if (vorbehalten({ html: s.html, kopf: s.kopf })) return { grund: 'Vorbehalt' };
    seiten.push(s.html);
    if (!seite && zeitenAus([s.html]).plan) seite = s.ziel.href;
    if (seiten.length === 1) {
      const links = [...s.html.matchAll(/<a\b[^>]*href=["']([^"'#]+)[^>]*>([\s\S]*?)<\/a>/gi)]
        .map(([, h, text]) => { try { return { l: new URL(h.replace(/&amp;/g, '&'), s.ziel), t: text.replace(/<[^>]+>/g, ' ') }; } catch { return null; } })
        .filter((l) => l && /^https?:$/.test(l.l.protocol) && domain(l.l.hostname) === d && !/\.(pdf|jpe?g|png|docx?)$/i.test(l.l.pathname));
      for (const re of [/(ö|oe|%c3%b6)ffnungszeit/i, /hofladen|\bladen\b|hof-laden|vinothek/i, /kontakt/i]) {
        const l = links.find((y) => re.test(`${y.l.pathname} ${y.t}`) && !offen.some((o) => o.pathname === y.l.pathname));
        if (l) offen.push(l.l);
      }
    }
  }
  const { plan, grund } = zeitenAus(seiten, (z) => { const h = hinderung(z); hindernisse[h] = (hindernisse[h] || 0) + 1; });
  return plan ? { grund, plan, seite: seite || u.href } : { grund };
}

const neu = {};
const gruende = {};
const hindernisse = {};
let naechster = 0;
await Promise.all(Array.from({ length: GLEICHZEITIG }, async () => {
  while (naechster < liste.length) {
    const k = liste[naechster++];
    let e;
    try { e = await betrieb(k); } catch { e = { grund: 'nicht erreichbar' }; }
    gruende[e.grund] = (gruende[e.grund] || 0) + 1;
    if (e.plan) neu[k.id] = { zeiten: e.plan, seite: e.seite, stand: heute };
    // Seite gerade nicht erreichbar: die letzte Angabe höchstens 100 Tage behalten.
    else if (/erreichbar|Antwort 5|gesperrt/.test(e.grund) && alt[k.id] && Date.now() - Date.parse(alt[k.id].stand) < 100 * 86400000) neu[k.id] = alt[k.id];
  }
}));
console.log(`${kandidaten.length} Betriebe ohne Zeiten mit eigener Webseite, ${liste.length} geprüft`, gruende);
console.log('Häufigste Hindernisse:', Object.entries(hindernisse).filter(([, n]) => n > 2).sort((a, b) => b[1] - a[1]).slice(0, 80).map(([w, n]) => `${w} ${n}`).join(' · '));

const sortiert = Object.fromEntries(Object.entries(neu).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(ZIEL, `{\n${Object.entries(sortiert).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);

// In die Kartendaten schreiben, die alten Ergänzungen dabei ersetzen. Zähler in index.json nachziehen.
const index = JSON.parse(readFileSync(`${ORDNER}/index.json`, 'utf8'));
for (const m of Object.values(index.mit)) m.zeiten = 0;
for (const [f, orte] of kacheln) {
  for (const [id, , , t] of orte) {
    ergaenzeZeiten(id, t, sortiert);
    if (t.opening_hours) { const m = index.mit[artAus(t)]; if (m) m.zeiten++; }
  }
  writeFileSync(`${ORDNER}/${f}`, `[\n${orte.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`);
}
writeFileSync(`${ORDNER}/index.json`, `${JSON.stringify(index, null, 1)}\n`);
