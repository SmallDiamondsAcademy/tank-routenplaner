// Überraschung schreiben (nur mit dem Absender-Code, siehe lib/england-zugang.js). Oberfläche auf Deutsch, der Brief auf Englisch.
import { distKm, PLACES, SHOPS } from './core.js';
import { findPlaces, near } from './data.js';
import { checkLines, dayNo, daysUntil, MAX_CHARS, MAX_LINES } from './extras-core.js';
import { esc, fill, letterHtml, stopsHtml } from './letter.js';
import { jsonOf, media, mediaUrl, newId, upload } from './media.js';
import { preview } from './newyear.js';
import { scene } from './scene.js';
import { cleanUrl } from './store.js';
import { check, makeLink, MAX_PICS, MAX_STOPS, OCCASIONS } from './surprise-core.js';

const $ = (s) => document.querySelector(s);
const KEY = 'goldroute-england-absender';
const lies = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const merke = (x) => { try { localStorage.setItem(KEY, JSON.stringify({ ...lies(), ...x })); } catch { /* egal */ } };
cleanUrl();
// Link: /england/send?k=<Absender>#<Gast-Code>~<für>~<von>. Der Gast-Code kommt in die fertigen Links, damit sie sich überall öffnen.
let vorschau = false;
try {
  const [gast, to = '', from = '', was = ''] = decodeURIComponent(location.hash.slice(1)).split('~');
  if (/^[A-Za-z0-9]{20}$/.test(gast)) { merke({ gast, to, from }); vorschau = was === 'preview'; history.replaceState(null, '', location.pathname); }
} catch { /* unlesbar */ }
// Damit die Vorschau hier dieselben verschlüsselten Bilder öffnen kann.
if (lies().gast) try { localStorage.setItem('goldroute-england-code', lies().gast); } catch { /* dann ohne Vorschau */ }

const LABEL = { justso: 'Einfach so', birthday: 'Geburtstag', valentine: 'Valentinstag', goodluck: 'Viel Glück', thanks: 'Danke', weekend: 'Schönes Wochenende', newyear: 'Neujahr' };
const IDEEN = [
  ['Schöner Tag', 'You work so hard. Today is just for you: get in the car, follow the route and let yourself be surprised.\n\nI hope it makes you smile.'],
  ['Kleine Pause', 'I found a lovely little spot for you. Go there, take a deep breath and have something delicious.\n\nThinking of you.'],
  ['Guten Morgen', 'Good morning! I just wanted to be the first to make you smile today.'],
  ['Irgendwann zusammen', 'This is a place I would love to see with you one day. Until then, go and have a look for both of us, and tell me all about it.'],
  ['Neues Jahr', 'A new year, and so many roads we haven’t seen yet. May yours be full of beautiful places and people who make you laugh.'],
];
const ARTEN = { aussicht: 'Aussicht', burg: 'Schloss & Burg', park: 'Park & Garten', wasser: 'Wasser & Strand', natur: 'Natur', museum: 'Museum', kurios: 'Besonderes', tiere: 'Tiere', kinder: 'Für Kinder', hof: 'Hofladen' };
const f = $('#f');
$('#scene').innerHTML = scene({ at: 'dusk' });
f.to.value = lies().to || ''; f.from.value = lies().from || '';
$('#occ').insertAdjacentHTML('beforeend', Object.entries(OCCASIONS).map(([k, o], i) => `<label class="pick"><input type="radio" name="occasion" value="${k}"${i ? '' : ' checked'}>${o.icon} ${LABEL[k]}</label>`).join(''));
$('#ideas').insertAdjacentHTML('beforeend', IDEEN.map(([l], i) => `<button type="button" class="pick" data-idea="${i}">${l}</button>`).join(''));
$('#kinds').insertAdjacentHTML('beforeend', Object.entries(ARTEN).map(([k, l]) => `<label class="pick"><input type="checkbox" name="kind" value="${k}"${['aussicht', 'burg', 'park'].includes(k) ? ' checked' : ''}>${PLACES[k].icon} ${l}</label>`).join(''));
$('#ideas').addEventListener('click', (e) => { const i = e.target.dataset.idea; if (i != null && (!f.msg.value.trim() || IDEEN.some(([, t]) => t === f.msg.value) || confirm('Deinen Text ersetzen?'))) f.msg.value = IDEEN[i][1]; });
const melde = (id, t, bad) => { $(id).textContent = t; $(id).classList.toggle('bad', Boolean(bad)); };

let gefunden = [];
let auswahl = [];
$('#search').addEventListener('click', async () => {
  const q = f.place.value.trim();
  if (!q) { melde('#search-msg', 'Bitte einen Ort eintragen.', true); return; }
  melde('#search-msg', 'Ich schaue mich um …');
  try {
    const [p] = await findPlaces(q);
    if (!p) { melde('#search-msg', `„${q}“ habe ich nicht gefunden.`, true); return; }
    const arten = new Set([...f.querySelectorAll('[name="kind"]:checked')].map((x) => x.value));
    const [z, h] = await Promise.all([near('ziele', [p.coord], 30), near('orte', [p.coord], 30)]);
    const alle = [...z.items, ...h.items.filter((s) => s.kind === 'farm').map((s) => ({ ...s, kind: 'hof', what: SHOPS.farm.label, fame: s.web ? 3 : 1 }))]
      .filter((x) => arten.has(x.kind)).map((x) => ({ ...x, km: distKm(p.coord, [x.lng, x.lat]) })).filter((x) => x.km <= 30);
    // Je Art die schönsten, damit nicht eine Art alles füllt.
    const je = {};
    gefunden = alle.sort((a, b) => (b.fame || 0) - b.km * 0.05 - ((a.fame || 0) - a.km * 0.05)).filter((x) => (je[x.kind] = (je[x.kind] || 0) + 1) <= Math.max(5, Math.floor(30 / arten.size)));
    melde('#search-msg', gefunden.length ? `${gefunden.length} Orte rund um ${p.label}:` : 'Dazu habe ich dort nichts gefunden. Wähle mehr Arten.');
    $('#found').innerHTML = gefunden.map((x, i) => `<button type="button" class="pick" data-add="${i}">${PLACES[x.kind].icon} ${esc(x.name)} <small>${Math.round(x.km)} km</small></button>`).join('');
  } catch { melde('#search-msg', 'Das hat gerade nicht geklappt. Bitte gleich noch einmal versuchen.', true); }
});
function zeigeAuswahl() {
  $('#chosen').innerHTML = auswahl.map((x, i) => `<li><span class="lead-i">${PLACES[x.kind].icon}</span><div><strong>${esc(x.name)}</strong><p>${x.web ? `<a href="${esc(x.web)}" target="_blank" rel="noopener">Webseite ansehen</a>` : esc(x.what || '')}</p></div><button type="button" class="nav" data-del="${i}" aria-label="Entfernen">✕</button></li>`).join('');
}
$('#found').addEventListener('click', (e) => {
  const x = gefunden[e.target.closest('[data-add]')?.dataset.add];
  if (!x || auswahl.some((y) => y.id === x.id)) return;
  if (auswahl.length >= MAX_STOPS) { melde('#search-msg', `Höchstens ${MAX_STOPS} Orte.`, true); return; }
  auswahl.push(x); zeigeAuswahl();
});
$('#chosen').addEventListener('click', (e) => { const i = e.target.dataset.del; if (i != null) { auswahl.splice(i, 1); zeigeAuswahl(); } });

// ---------- Bilder und Musik zur Nachricht ----------
let bilder = [];
function zeigeBilder() {
  $('#pic-list').innerHTML = bilder.map((b, i) => `<li><img src="${b.url}" alt="" width="64" height="64" style="object-fit:cover;border-radius:10px"><div><strong>Bild ${i + 1}</strong></div><button type="button" class="nav" data-weg="${i}" aria-label="Entfernen">✕</button></li>`).join('');
}
$('#pics').addEventListener('change', async (e) => {
  for (const file of [...e.target.files]) {
    if (bilder.length >= MAX_PICS) { melde('#msg', `Höchstens ${MAX_PICS} Bilder.`, true); break; }
    try { const blob = await ohneOrt(file); bilder.push({ blob, url: URL.createObjectURL(blob) }); } catch { melde('#msg', `„${file.name}“ kann dein Browser nicht lesen. Bitte als JPG oder PNG.`, true); }
  }
  e.target.value = '';
  zeigeBilder();
});
$('#pic-list').addEventListener('click', (e) => { const i = e.target.dataset.weg; if (i != null) { bilder.splice(i, 1); zeigeBilder(); } });
$('#music').addEventListener('change', () => { $('#tune').hidden = f.music.value !== 'own'; });
/** Legt eine Datei einmal ab, auch wenn der Knopf mehrmals gedrückt wird. */
const abgelegt = new WeakMap();
async function ablegen(blob) {
  if (!abgelegt.has(blob)) { const id = newId(); await upload(id, blob, lies().gast); abgelegt.set(blob, id); }
  return abgelegt.get(blob);
}

f.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!lies().gast) { melde('#msg', 'Öffne diese Seite einmal über deinen vollständigen Link, dann weiß ich, an wen es geht.', true); return; }
  const tune = f.music.value === 'own' ? f.tune.files[0] : null;
  if (f.music.value === 'own' && !tune) { melde('#msg', 'Bitte eine Musikdatei wählen.', true); return; }
  if (tune && tune.size > 23.9 * 1048576) { melde('#msg', 'Die Musikdatei ist zu groß (höchstens 24 MB).', true); return; }
  const knopf = $('#f .primary');
  knopf.disabled = true;
  melde('#msg', 'Wird eingepackt …');
  let pics = [];
  let music = f.music.value;
  try {
    pics = await Promise.all(bilder.map((b) => ablegen(b.blob)));
    if (tune) music = await ablegen(tune);
  } catch { melde('#msg', 'Bilder oder Musik ließen sich gerade nicht ablegen. Bitte noch einmal versuchen.', true); return; } finally { knopf.disabled = false; }
  const g = check({ pics, music, to: f.to.value, from: f.from.value, msg: f.msg.value, occasion: f.occasion.value, secret: f.secret.checked, opens: f.opens.value, stops: auswahl });
  if (!g) { melde('#msg', 'Schreib ein paar Worte oder wähle ein Bild, Musik oder einen Ort.', true); return; }
  merke({ to: g.to, from: g.from });
  const { link, short } = await makeLink(location.href, g);
  const url = link.replace('/england/surprise#', `/england/surprise?k=${lies().gast}#`);
  const text = `💌 A little surprise for you:\n${url}`;
  melde('#msg', '');
  $('#out').innerHTML = `<div class="win"><p class="eyebrow">Fertig</p><h3>Deine Überraschung ist eingepackt</h3><p>${short ? 'Der Link gilt 3 Monate. Einmal geöffnet, bleibt sie bei ihr gespeichert.' : 'Der Link ist etwas länger, weil die Ablage gerade nicht erreichbar war. Er funktioniert trotzdem.'}</p>
    <div class="btns"><a class="go" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Mit WhatsApp schicken</a><button type="button" class="ghost" id="copy" style="color:var(--gold)">Link kopieren</button></div></div>
    <h2 class="section-title">So sieht sie es</h2>${letterHtml(g)}${stopsHtml(g)}`;
  fill($('#out'), g, mediaUrl);
  $('#copy').addEventListener('click', async (ev) => { try { await navigator.clipboard.writeText(url); ev.target.textContent = 'Kopiert'; } catch { prompt('Link zum Kopieren:', url); } });
  $('#out').scrollIntoView({ behavior: 'smooth' });
});

// ---------- Ein Satz für jeden Tag ----------
let saetze = { ok: false, from: 0, lines: [] };
const wann = (i) => { const n = daysUntil(i, saetze); return n < 2 ? ['heute', 'morgen'][n] : new Date(Date.now() + n * 86400000).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }); };
function zeigeSaetze() {
  $('#daily-list').innerHTML = saetze.lines.map((l, i) => `<li><label>${i + 1}${saetze.ok && l.t ? ` · ${wann(i)}` : ''}<textarea rows="2" maxlength="${MAX_CHARS}" data-satz="${i}">${esc(l.t)}</textarea></label>${l.de ? `<p class="note">${esc(l.de)}</p>` : ''}</li>`).join('');
  $('#daily-add').hidden = saetze.lines.length >= MAX_LINES;
  $('#daily-ok').hidden = false;
  $('#daily-ok').textContent = saetze.ok ? 'Änderungen speichern' : 'Alle freigeben';
  $('#daily-save').hidden = saetze.ok; $('#daily-stop').hidden = !saetze.ok;
}
jsonOf('lines', lies().gast).then((x) => { saetze = checkLines(x) || saetze; zeigeSaetze(); melde('#daily-msg', saetze.ok ? 'Freigegeben. Sie kann die Sätze unter „Little extras“ einschalten.' : 'Noch nicht freigegeben, sie sieht davon nichts.'); })
  .catch(() => melde('#daily-msg', 'Die Sätze ließen sich nicht laden. Öffne diese Seite noch einmal über deinen vollständigen Link.', true));
// Zur geänderten Fassung passt die alte Übersetzung nicht mehr.
$('#daily-list').addEventListener('input', (e) => { const l = saetze.lines[e.target.dataset.satz]; if (!l) return; l.t = e.target.value; l.de = ''; e.target.closest('li').querySelector('.note')?.remove(); });
$('#daily-add').addEventListener('click', () => { saetze.lines.push({ t: '', de: '' }); zeigeSaetze(); $('#daily-list li:last-child textarea').focus(); });
async function sichern(ok, text) {
  const neu = checkLines({ ...saetze, ok, from: ok && !saetze.ok ? dayNo() : saetze.from });
  if (!neu || (ok && !neu.ok)) { melde('#daily-msg', 'Es steht noch kein Satz da.', true); return; }
  for (const b of $('#daily').querySelectorAll('button')) b.disabled = true;
  melde('#daily-msg', 'Wird verschlüsselt und gespeichert …');
  try { await upload('lines', new Blob([JSON.stringify(neu).padEnd(200)], { type: 'application/json' }), lies().gast); saetze = neu; zeigeSaetze(); melde('#daily-msg', text); } catch (e) { melde('#daily-msg', e.message, true); }
  for (const b of $('#daily').querySelectorAll('button')) b.disabled = false;
  $('#daily-msg').scrollIntoView({ block: 'center' });
}
$('#daily-ok').addEventListener('click', () => sichern(true, 'Gespeichert und freigegeben. Sie kann die Sätze unter „Little extras“ einschalten.'));
$('#daily-save').addEventListener('click', () => sichern(false, 'Gespeichert. Sie sieht davon noch nichts.'));
$('#daily-stop').addEventListener('click', () => sichern(false, 'Ausgeschaltet. Sie sieht die Sätze nicht mehr.'));

// ---------- Foto, Film, Song ----------
const WAS = { photo: 'Dein Foto', photo2: 'Ihr Foto', voice: 'Deine Sprachnachricht', song: 'Der Song', film: 'Der Film', midnight: 'Die Musik zum Feuerwerk' };
media().then((da) => { const l = Object.keys(WAS).filter((k) => da[k]).map((k) => WAS[k]); if (l.length) melde('#media-msg', `Schon da: ${l.join(', ')}.`); });
/** Foto neu zeichnen: kleiner, und Aufnahmeort und Gerät verschwinden dabei aus der Datei. */
async function ohneOrt(file) {
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const f = Math.min(1, 1400 / Math.max(b.width, b.height));
  const c = document.createElement('canvas');
  c.width = Math.round(b.width * f); c.height = Math.round(b.height * f);
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
  return new Promise((ok) => { c.toBlob(ok, 'image/jpeg', 0.88); });
}
$('#media').addEventListener('change', async (e) => {
  const m = e.target.dataset.m;
  const file = e.target.files?.[0];
  if (!m || !file) return;
  if (!lies().gast) { melde('#media-msg', 'Öffne diese Seite einmal über deinen vollständigen Link.', true); return; }
  if (file.size > 23.9 * 1048576 && !m.startsWith('photo')) { melde('#media-msg', 'Die Datei ist zu groß (höchstens 24 MB).', true); return; }
  melde('#media-msg', 'Wird verschlüsselt und hochgeladen …');
  try { await upload(m, m.startsWith('photo') ? await ohneOrt(file) : file, lies().gast); melde('#media-msg', `${WAS[m]} ist jetzt in ihrem Bereich. Es kann eine Minute dauern, bis es erscheint.`); } catch (err) { melde('#media-msg', err.message, true); }
});
$('#preview').addEventListener('click', () => preview(f.to.value.trim()));
// Link mit …~preview: gleich der Startknopf in groß. Ein Tipp muss sein, sonst erlaubt das Handy keinen Ton.
if (vorschau) {
  const g = document.createElement('div');
  g.className = 'gate';
  g.innerHTML = '<div class="gate-in"><p class="eyebrow" style="color:var(--gold)">Vorschau</p><h1>Mitternacht in England</h1><p>Zehn Sekunden Countdown, dann siehst du genau das, was sie sieht. Mach den Ton an.</p><button type="button" class="go">Starten</button></div>';
  document.body.append(g);
  g.querySelector('button').addEventListener('click', () => { g.remove(); preview(f.to.value.trim()); });
}
