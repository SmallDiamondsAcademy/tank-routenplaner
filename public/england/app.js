// Englischer Bereich: Oberfläche. Rechnen in core.js, Daten in data.js. Kein Name im Code: Er kommt mit dem persönlichen Link (hinter dem #).
import { alongRoute, alwaysOpen, bankHoliday, chargesOn, dayChoices, FAMILY, FUELS, FUN, freeText, hint, hoursOn, isoDay, kindOf, milesText, minutesText, missingFun, nearestFuel, PLACES, planDay, pounds, rankFuel, rankShops, SEASON, SHOPS, THEMES, wish } from './core.js';
import { findPlaces, fuelPrices, here, inBritain, near, Oops, placeFor, routeFor } from './data.js';
import { askFirst, firstSteps, installCard, linkManifest, standalone } from './install.js';
import { homeHtml, showExtras, today } from './extras.js';
import { dateText, ENVELOPE, esc } from './letter.js';
import { mediaUrl } from './media.js';
import { googleLink, navAttrs } from './nav-link.js';
import { clockHtml, left, invite, midnight, phase, prepareMusic, show, soundOn, stayAwake, wakeSound } from './newyear.js';
import { eve, focus } from './eve.js';
import { light, scene } from './scene.js';
import { cleanUrl, keep, nameCookie, read, write } from './store.js';
import { codeFrom, load, locked } from './surprise-core.js';

const $ = (s, el = document) => el.querySelector(s);
const heute = () => isoDay(new Date());
cleanUrl();

// ---------- Name und Willkommen ----------
// Link: /england/?k=…#Name~Absender (Absender darf fehlen)
function ausLink() {
  let t = '';
  try { t = decodeURIComponent(location.hash.slice(1)); } catch { return; }
  if (!t || /^(?:(?:home|drive|days|gifts|family|extras|install)$|s=)/.test(t)) return;
  const [name, from = ''] = t.split('~').map((x) => x.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40));
  // Das Symbol auf dem Startbildschirm bringt den Namen bei jedem Öffnen mit. Ein dort geänderter Name bleibt.
  if (name) { if (!standalone() || !read().name) write({ name, from }); history.replaceState(null, '', location.pathname); }
}
ausLink();
if (read().name === 'family') { write({ name: '', from: '' }); document.cookie = 'gr_name=; Path=/england; Max-Age=0; Secure'; } // kam durch einen Fehler aus der Adresse, nicht aus dem Link
nameCookie();
linkManifest();

function willkommen() {
  const s = read();
  if (s.welcome) return;
  // Vom Startbildschirm: Der Brief ist schon gelesen, der Name reist im Symbol mit. Also gleich hinein.
  if (standalone() && s.name) { write({ welcome: true }); zeigeStart(); return; }
  const g = $('#gate');
  g.hidden = false;
  g.innerHTML = `<div class="gate-in"><button type="button" class="envelope" aria-label="Open the envelope">${ENVELOPE}<p class="eyebrow" style="color:var(--gold)">Tap to open</p></button></div>`;
  $('button', g).addEventListener('click', (e) => {
    e.currentTarget.classList.add('open');
    setTimeout(() => {
      g.innerHTML = `<div class="gate-in"><p class="eyebrow" style="color:var(--gold)">Just for you</p><h1>${s.name ? `Hi ${esc(s.name)},` : 'Hi there,'}</h1>
        <p>this little place on the internet is yours. It finds you cheaper fuel, good food along the way and lovely days out.</p><p>And every now and then, a surprise will be waiting for you.</p>
        ${s.from ? `<p style="font:500 1.3rem var(--serif);color:var(--gold)">Made for you by ${esc(s.from)}</p>` : ''}
        ${s.name ? '' : '<label>What should I call you?<input maxlength="40" autocomplete="given-name"></label>'}
        <button type="button" class="go">Come on in</button><p class="small-print">No sign-up, no ads, no tracking. Nobody can see here where you are or where you go, not even the person who made it. <a href="/england/privacy" target="_blank" rel="noopener">Privacy policy</a></p></div>`;
      $('.go', g).addEventListener('click', () => {
        const n = $('input', g)?.value.trim();
        write({ welcome: true, ...(n ? { name: n } : {}) });
        nameCookie();
        const hinein = () => { g.hidden = true; gehe('home'); };
        if (askFirst()) firstSteps(g, hinein); else hinein();
      });
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1250);
  });
}

// ---------- Kopf und Reiter ----------
let familie = false; // Familientag: derselbe Planer wie „Days out“, aber ohne Frage nach der Stimmung
const KOPF = {
  home: () => [phase() === 'before' && wish() ? 'New Year’s Eve' : new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), `Hi${read().name ? ` <em>${esc(read().name)}</em>` : ' there'}`, wish() || today(kopftext) || (bankHoliday(new Date()) ? `Today is ${bankHoliday(new Date())}.` : 'Where shall we go today?')],
  drive: () => ['Drive', 'Save on fuel, eat well', ''], days: () => (familie ? ['Family day', FAMILY.label, FAMILY.line] : ['Days out', 'A day to remember', '']), gifts: () => ['Surprises', 'Made for you', ''], extras: () => ['Little extras', 'Only if you like', ''],
};
function kopftext() { const [k, t, s] = KOPF[document.body.dataset.tab](); $('#kicker').textContent = k; $('#title').innerHTML = t; $('#sub').textContent = s; }
function gehe(wohin, merken = true) {
  const tab = wohin === 'family' ? 'days' : wohin;
  if (tab === 'days') familientag(wohin === 'family');
  if (wohin === 'family') write({ familySeen: true }); // danach ohne „New“
  document.body.dataset.tab = tab;
  for (const p of document.querySelectorAll('.panel')) p.hidden = p.id !== tab;
  for (const b of document.querySelectorAll('.tab')) b.setAttribute('aria-selected', String(b.dataset.go === tab));
  kopftext();
  kopfbild();
  if (merken) history.replaceState(null, '', `${location.pathname}#${wohin}`); // zuerst: die iPhone-Schritte setzen danach die volle Adresse
  if (tab === 'home') zeigeStart();
  if (tab === 'gifts') zeigeGeschenke();
  if (tab === 'extras') showExtras($('#extras'));
  scrollTo({ top: 0 });
  document.body.scrollTop = 0; // am Handy scrollt der Body, siehe style.css
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) gehe(b.dataset.go); });

const ABOUT = () => `<div class="card about"><p class="eyebrow">What is Goldroute?</p><h2>Your personal co-pilot</h2>
  <p>Think of it as a co-pilot who works just for you. You say how much time you have, and it comes up with the ideas: a castle, a garden, a view worth the climb, a farm shop with something good to take home. Then it shows you the way and finds you cheaper fuel, too.</p>
  <p><strong>New on board: the family day.</strong> Tell it what everyone fancies, big and small. Animals, splashing about, climbing, trains? It picks the places that fit and turns them into one day you’ll all remember. It goes for free places wherever it can.</p>
  <p>It knows more than 10,000 places, all over England and beyond. I built this part because of you. It isn’t public yet, so for now it’s just yours.</p>
  <p>No plan, no rush. Your co-pilot is ready whenever you are.</p>${read().from ? `<p class="sign">${esc(read().from)}</p>` : ''}</div>`;
let anleitung = location.hash === '#install'; // vom Brief aus: gleich die Schritte zeigen
function zeigeStart() {
  $('#title').innerHTML = KOPF.home()[1];
  const neu = (read().gifts || []).find((x) => !x.opened && !locked(x.gift, heute()));
  const extra = homeHtml();
  $('#home').innerHTML = `${extra.top}${neu ? `<div class="win"><p class="eyebrow">Something arrived</p><h3>A surprise is waiting for you</h3><a class="go" href="/england/surprise#${esc(neu.code)}">Open it</a></div>` : ''}
    ${read().installLater ? '' : '<div id="install"></div>'}<div id="ny"></div>
    <button class="tile family" data-go="family"><span>${FAMILY.icon}</span><b>${read().familySeen ? '' : '<em>New</em>'}<strong>${FAMILY.label}</strong><small>${FAMILY.line}</small></b><i></i></button>
    ${ABOUT()}
    <div class="tiles">
      <button class="tile" data-go="drive"><span>⛽</span><b><strong>I’m going for a drive</strong><small>The cheapest fuel on your way</small></b><i></i></button>
      <button class="tile" data-go="drive"><span>🥕</span><b><strong>Something fresh and healthy</strong><small>Farm shops, markets and greengrocers</small></b><i></i></button>
      <button class="tile" data-go="days"><span>🏰</span><b><strong>Take me somewhere lovely</strong><small>A whole day planned for you</small></b><i></i></button>
      <button class="tile" data-go="gifts"><span>💌</span><b><strong>My surprises</strong><small>${(read().gifts || []).length ? 'All in one place' : 'They will show up here'}</small></b><i></i></button>
      ${extra.tiles}
    </div>
    <div class="card"><h2>In season now</h2><p class="lead">Fresh in ${new Date().toLocaleDateString('en-GB', { month: 'long' })}, and at its best from a farm shop.</p><ul class="season">${SEASON[new Date().getMonth()].map((x) => `<li>${x}</li>`).join('')}</ul></div>
    <div class="card"><h2>Drive for less</h2><ul class="tips"><li>Skip motorway services for fuel. They are usually far dearer than a station just off the junction.</li><li>Ease off a little on the motorway. The faster you go, the more every mile costs.</li><li>Check your tyre pressure once a month, cold.</li><li>Take the roof box off when you don’t need it.</li><li>Most petrol cars since 2011 run on E10, which costs less than E5. <a href="https://www.gov.uk/check-vehicle-e10-petrol" target="_blank" rel="noopener">Check yours</a>.</li></ul></div>
    <button type="button" class="link" id="name">Change my name</button>${read().installLater ? '<div id="install"></div>' : ''}`;
  installCard($('#install'), { small: Boolean(read().installLater), open: anleitung && Boolean(read().welcome) });
  if (read().welcome) anleitung = false;
  silvester();
}

// ---------- Silvester ----------
/** Am Silvesterabend steht auf der Startseite der Countdown im Kopfbild, sonst die Landschaft, passend zur Tageszeit. */
function kopfbild() {
  const start = document.body.dataset.tab === 'home';
  const at = light();
  document.body.dataset.light = at;
  const art = phase() === 'before' && start ? 'eve' : `${at}${start ? '-home' : ''}`;
  if ($('#scene').dataset.art === art) return;
  $('#scene').dataset.art = art;
  $('#scene').innerHTML = art === 'eve' ? eve(midnight().getUTCFullYear()) : scene({ tall: start, at });
  document.body.toggleAttribute('data-eve', art === 'eve');
}
let uhr = 0;
function silvester() {
  clearInterval(uhr);
  kopfbild();
  const el = $('#ny');
  const p = phase();
  if (!p) return;
  if (p === 'after' || p === 'late') {
    el.innerHTML = p === 'late' ? '<p style="text-align:center"><button type="button" class="link">See the New Year fireworks again</button></p>' : `<div class="win"><p class="eyebrow">${midnight().getUTCFullYear()}</p><h3>Happy New Year!</h3><p>Turn the sound up.</p><button type="button" class="go">Light the fireworks</button></div>`;
    $('button', el).addEventListener('click', () => { wakeSound(); show(); });
    if (!read().fireworks && read().welcome) { write({ fireworks: true }); invite(); }
    return;
  }
  const tick = () => {
    if (phase() !== 'before' && document.body.dataset.driving) { clearInterval(uhr); return; } // beim Fahren kein Feuerwerk, es wartet bis zum Ankommen
    if (phase() !== 'before') { write({ fireworks: true }); kopftext(); silvester(); invite(); return; } // schon einmal getippt: gleich los, sonst ein Tipp, damit die Musik zu hören ist
    const rest = midnight() - Date.now();
    if ($('#scene .clock')) { $('#scene .clock').innerHTML = clockHtml(left()); focus($('#scene'), rest); }
    if (rest < 20 * 60000 && !document.hidden) stayAwake();
    if (rest < 3 * 60000) { for (const n of ['photo', 'photo2', 'midnight', 'voice']) mediaUrl(n); prepareMusic(); }
  };
  tick();
  uhr = setInterval(tick, 1000);
}
// Morgens geöffnet, abends wieder da: Der Gruß soll zur Uhrzeit passen.
document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.dataset.tab === 'home') { kopftext(); kopfbild(); if (!document.querySelector('.gate:not([hidden])')) zeigeStart(); } });
addEventListener('extras-zu', () => { if (document.body.dataset.tab === 'home') zeigeStart(); });
addEventListener('nav-ende', () => { if (phase() === 'after' && !read().fireworks) silvester(); });
// Nur rund um Silvester, sonst bliebe an anderen Tagen womöglich ihre eigene Musik stehen.
if (phase()) document.addEventListener('click', wakeSound);
$('#home').addEventListener('click', (e) => {
  if (e.target.id !== 'name') return;
  const n = prompt('What should I call you?', read().name || '');
  if (n?.trim()) { write({ name: n.trim().slice(0, 40) }); nameCookie(); zeigeStart(); }
});

// ---------- Ortsfelder ----------
const gewaehlt = new WeakMap();
function ortsfeld(input) {
  const liste = $(`.suggest[data-for="${input.name}"]`, input.form);
  let uhr;
  input.addEventListener('input', () => {
    gewaehlt.delete(input);
    clearTimeout(uhr);
    liste.innerHTML = '';
    const q = input.value.trim();
    if (q.length < 3) return;
    uhr = setTimeout(async () => {
      const treffer = await findPlaces(q).catch(() => []);
      if (input.value.trim() !== q || gewaehlt.has(input)) return;
      liste.innerHTML = treffer.map((t, i) => `<li><button type="button" data-i="${i}">${esc(t.label)}</button></li>`).join('');
      for (const b of liste.querySelectorAll('button')) b.addEventListener('click', () => { const t = treffer[b.dataset.i]; input.value = t.label; gewaehlt.set(input, t); liste.innerHTML = ''; });
    }, 450);
  });
}
for (const i of document.querySelectorAll('input[name="from"], input[name="to"]')) ortsfeld(i);
// Start ist immer der eigene Standort. Gefragt wird das Handy erst bei der ersten Suche. Wer ablehnt, tippt einen Ort ein.
const anderswo = (form, an = true) => { $('.else', form).hidden = !an; $('.here', form).hidden = an; if (!an) form.from.value = ''; };
for (const f of document.querySelectorAll('#drive-form, #days-form')) {
  $('[data-else]', f).addEventListener('click', () => { anderswo(f); f.from.focus(); });
  $('[data-here]', f).addEventListener('click', () => { gewaehlt.delete(f.from); $('.suggest[data-for="from"]', f).innerHTML = ''; anderswo(f, false); });
}
const ort = async (input) => {
  $(`.suggest[data-for="${input.name}"]`, input.form).innerHTML = '';
  if (input.value.trim()) return gewaehlt.get(input) || placeFor(input.value.trim());
  try { return await here(); } catch (e) { if (input.name === 'from') { anderswo(input.form); input.focus(); } throw e; }
};
const melde = (id, text, bad = false) => { const m = $(id); m.textContent = text; m.classList.toggle('bad', bad); };
const fehler = (id, e) => { if (!(e instanceof Oops)) console.error(e); melde(id, e instanceof Oops ? e.message : 'Something went wrong. Please try again.', true); };

function karte(el, coords, punkte) {
  if (!window.L) { el.remove(); return; }
  const m = L.map(el, { scrollWheelZoom: false });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(m);
  const ll = coords.map(([a, b]) => [b, a]);
  if (ll.length > 1) { L.polyline(ll, { color: '#fff', weight: 9, opacity: 0.9 }).addTo(m); L.polyline(ll, { color: '#1d5a49', weight: 5 }).addTo(m); } else L.circleMarker(ll[0], { radius: 8, color: '#fff', weight: 3, fillColor: '#112620', fillOpacity: 1 }).addTo(m);
  for (const p of punkte) L.marker([p.lat, p.lng], { icon: L.divIcon({ className: '', html: `<span class="dot">${p.icon}</span>` }), title: p.title }).addTo(m);
  m.fitBounds(L.latLngBounds([...ll, ...punkte.map((p) => [p.lat, p.lng])]), { padding: [34, 34], maxZoom: 13 });
}

// ---------- Drive ----------
const auto = { fuel: 'E10', litres: 40, mpg: 45, ...read().car };
const df = $('#drive-form');
$('#fuels').insertAdjacentHTML('beforeend', Object.entries(FUELS).map(([k, l]) => `<label class="pick"><input type="radio" name="fuel" value="${k}"${k === auto.fuel ? ' checked' : ''}>${l}</label>`).join(''));
$('#kinds').insertAdjacentHTML('beforeend', Object.entries(SHOPS).map(([k, s]) => `<label class="pick"><input type="checkbox" name="kind" value="${k}"${(read().kinds || ['farm', 'market', 'greengrocer', 'wholefood']).includes(k) ? ' checked' : ''}>${s.icon} ${s.label}</label>`).join(''));
df.litres.value = auto.litres; df.mpg.value = auto.mpg;
const autoText = () => { $('#car-text').textContent = `${df.litres.value || 40} l · ${df.mpg.value || 45} mpg`; };
autoText(); df.addEventListener('change', autoText);

const stationHtml = (s) => `<li><span class="price">${s.price.toFixed(1)}<small>PENCE</small></span><div><strong>${esc(s.name)}</strong><p>${esc(s.postcode)} · ${milesText(s.offKm)} off your way${s.motorway ? ' · motorway services' : ''}</p></div><a class="nav" ${navAttrs([s])} aria-label="Directions to ${esc(s.name)}">➤</a></li>`;
function ladenHtml(s, strecke) {
  const zeiten = hoursOn(s.hours, s.when);
  return `<li><span class="lead-i">${SHOPS[s.kind].icon}</span><div><strong>${esc(s.name)}</strong><p>${SHOPS[s.kind].label}${s.town ? ` · ${esc(s.town)}` : ''} · ${strecke ? `${milesText(s.offKm)} off your way` : `${milesText(s.offKm)} away`}${s.organic ? ' · organic' : ''}</p>
    <p class="${s.open ? 'ok' : ''}">${s.open ? `${esc(zeiten)} today` : s.hours && !bankHoliday(s.when) ? `Hours: ${esc(s.hours)}` : 'Opening times unknown, best check first'}</p>${s.web ? `<p class="links"><a href="${esc(s.web)}" target="_blank" rel="noopener">Website</a></p>` : ''}</div>
    <a class="nav" ${navAttrs([s])} aria-label="Directions to ${esc(s.name)}">➤</a></li>`;
}
df.addEventListener('submit', async (e) => {
  e.preventDefault();
  const knopf = $('.primary', df);
  knopf.disabled = true;
  $('#drive-out').innerHTML = '';
  melde('#drive-msg', 'Looking along your way …');
  try {
    const car = { fuel: df.fuel.value, litres: Math.min(150, Math.max(5, Number(df.litres.value) || 40)), mpg: Math.min(120, Math.max(10, Number(df.mpg.value) || 45)) };
    const kinds = new Set([...df.querySelectorAll('[name="kind"]:checked')].map((x) => x.value));
    write({ car, kinds: [...kinds] });
    const a = await ort(df.from);
    const b = df.to.value.trim() ? await ort(df.to) : null;
    if (![a, b].filter(Boolean).every((p) => inBritain(p.coord))) throw new Oops('I only know my way around Great Britain. Please choose a place there.');
    const route = b ? await routeFor(a, b) : null;
    const coords = route?.coords || [a.coord];
    const kmSprit = b ? 3.2 : 8;
    const kmLaden = b ? 4 : 12;
    const [preise, laeden] = await Promise.all([fuelPrices(), kinds.size ? near('orte', coords, kmLaden) : { items: [] }]);
    const range = df.range.value === '' ? null : Number(df.range.value);
    const f = rankFuel(alongRoute(preise || [], coords, kmSprit), { ...car, rangeMiles: range });
    const ohne = preise ? [] : nearestFuel(alongRoute((await near('tanken', coords, kmSprit)).items, coords, kmSprit)).slice(0, 6);
    const jetzt = Date.now();
    const tempo = route ? route.durationMin / Math.max(1, route.distanceKm) : 0;
    const l = rankShops(alongRoute(laeden.items, coords, kmLaden), { kinds, arrive: (km) => new Date(jetzt + km * tempo * 60000) }).slice(0, 6);
    const [erste, ...rest] = f.list;
    melde('#drive-msg', '');
    $('#drive-out').innerHTML = `${route ? `<div class="chips"><span class="chip">${milesText(route.distanceKm)}</span><span class="chip">${minutesText(route.durationMin)} without traffic</span></div>` : ''}
      ${erste ? `<div class="win"><p class="eyebrow">Best place to fill up</p><h3>${esc(erste.name)}</h3><p class="big">${erste.price.toFixed(1)}p <small>per litre</small></p>
        <p>${b ? `After ${milesText(erste.alongKm)}, ${milesText(erste.offKm)} off your way.` : `${milesText(erste.offKm)} from ${a.here ? 'you' : esc(a.label)}.`} ${f.saving >= 0.5 ? `You save about <strong>${pounds(f.saving)}</strong> on ${car.litres} litres compared with the average nearby.` : 'Prices are close together here, so any station is fine.'}</p><a class="go" ${navAttrs([erste])}>Take me there</a></div>`
        : ohne.length ? `<h2 class="section-title">Fuel close to your way</h2><p class="note">I couldn’t get today’s official prices just now, so here are the stations close by. Supermarket pumps are often among the cheaper ones.</p><ul class="list">${ohne.map((s) => `<li><span class="lead-i">⛽</span><div><strong>${esc(s.name)}</strong><p>${b ? `After ${milesText(s.alongKm)} · ` : ''}${milesText(s.offKm)} ${b ? 'off your way' : 'away'}${s.supermarket ? ' · supermarket' : ''}</p></div><a class="nav" ${navAttrs([s])} aria-label="Directions to ${esc(s.name)}">➤</a></li>`).join('')}</ul>`
        : `<p class="msg">${f.outOfRange ? 'None of the stations is safely within your range. Please fill up at the nearest one first.' : `No station with ${esc(FUELS[car.fuel])} close to your way.`}</p>`}
      <div class="map"></div>
      ${rest.length ? `<h2 class="section-title">Other good prices</h2><ul class="list">${rest.slice(0, 4).map(stationHtml).join('')}</ul>` : ''}
      ${f.list.length ? `<p class="note">Official prices as reported by the stations, updated twice a day. The price at the pump counts. Contains public sector information licensed under the Open Government Licence v3.0.</p>` : ''}
      ${kinds.size ? `<h2 class="section-title">Good food on the way</h2>${l.length ? `<ul class="list">${l.map((s) => ladenHtml(s, b)).join('')}</ul>` : '<p class="msg">Nothing open that I know of close to your way. Try more kinds of shops.</p>'}` : ''}
      ${chargesOn(coords).map((c) => `<div class="card"><h2>${esc(c.title)}</h2><p>${esc(c.text)} <a href="${c.url}" target="_blank" rel="noopener">Check your car</a>.</p></div>`).join('')}`;
    karte($('#drive-out .map'), coords, [...(erste ? [erste] : ohne).map((s) => ({ ...s, icon: '⛽', title: s.name })), ...l.map((s) => ({ ...s, icon: SHOPS[s.kind].icon, title: s.name }))]);
  } catch (err) { fehler('#drive-msg', err); } finally { knopf.disabled = false; }
});

// ---------- Days out ----------
const tf = $('#days-form');
$('#when').insertAdjacentHTML('beforeend', dayChoices().map((d, i) => `<label class="pick"><input type="radio" name="day" value="${d.day}"${i ? '' : ' checked'}>${d.label}</label>`).join(''));
$('#themes').insertAdjacentHTML('beforeend', Object.entries(THEMES).map(([k, t]) => `<label class="pick"><input type="checkbox" name="theme" value="${k}">${t.icon} ${t.label}</label>`).join(''));
$('#fun').insertAdjacentHTML('beforeend', Object.entries(FUN).map(([k, t]) => `<label class="pick"><input type="checkbox" name="fun" value="${k}">${t.icon} ${t.label}</label>`).join(''));
const mitKids = () => tf.querySelector('[value="familie"]').checked;
const zeigeKids = () => { $('#kids').hidden = !mitKids(); };
tf.addEventListener('change', zeigeKids);
zeigeKids();
function familientag(an) {
  if (an === familie) return;
  familie = an;
  for (const x of tf.querySelectorAll('[name="theme"]')) x.checked = an && x.value === 'familie';
  $('#themes').hidden = an;
  $('#fun').hidden = !an;
  $('.lead', tf).textContent = an ? 'Pick a day, and I’ll find the fun.' : 'Tell me what you feel like. I’ll find the rest.';
  $('.primary', tf).textContent = an ? 'Plan our day' : 'Plan my day';
  melde('#days-msg', '');
  $('#days-out').innerHTML = '';
  tour = null;
  zeigeKids();
}
let tour = null;
async function plane(neu) {
  const knopf = $('.primary', tf);
  knopf.disabled = true;
  melde('#days-msg', 'Putting your day together …');
  $('#days-out').innerHTML = '';
  try {
    if (!neu || !tour) {
      const start = await ort(tf.from);
      if (!inBritain(start.coord)) throw new Oops('I only know my way around Great Britain. Please choose a place there.');
      const [shops, places] = await Promise.all([near('orte', [start.coord], 36), near('ziele', [start.coord], 36)]);
      tour = { start, shops: shops.items, places: places.items };
    }
    const fun = familie ? [...tf.querySelectorAll('[name="fun"]:checked')].map((x) => x.value) : [];
    const plan = planDay({ start: tour.start.coord, shops: tour.shops, places: tour.places, kids: { ages: FAMILY.ages, free: tf.free.checked, fun }, day: tf.day.value, length: tf.length.value, themes: [...tf.querySelectorAll('[name="theme"]:checked')].map((x) => x.value), seen: read().shown || [] });
    if (!plan.stopps.length) throw new Oops('I couldn’t find a good day for this. Try another mood, another day or an earlier start.');
    write({ shown: [...new Set([...plan.stopps.map((s) => s.item.id), ...(read().shown || [])])].slice(0, 80) });
    tour.plan = plan; tour.fehlt = missingFun(fun, plan.stopps); tour.secret = tf.secret.checked; tour.offen = new Set();
    melde('#days-msg', '');
    zeigeTag();
    $('#days-out').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) { fehler('#days-msg', err); } finally { knopf.disabled = false; }
}
function zeigeTag() {
  const { plan, start, secret, offen } = tour;
  const datum = new Date(`${plan.datum}T12:00:00`);
  const frei = bankHoliday(datum);
  const stopps = plan.stopps.map((s, i) => ({ lat: s.item.lat, lng: s.item.lng, name: secret && !offen.has(i) ? `surprise ${i + 1}` : s.item.name }));
  if (start.here) stopps.push({ lat: start.coord[1], lng: start.coord[0], name: 'where you started' });
  $('#days-out').innerHTML = `<div class="card"><h2>${datum.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h2><p class="lead">Leave at ${plan.startUhr}, back around ${plan.ende}. About ${milesText(plan.km)}.</p>
    ${tour.fehlt.length ? `<p class="msg">I couldn’t fit in ${tour.fehlt.map((x) => `“${x}”`).join(' and ')} this time.${tf.free.checked ? ' It may work if you allow places that charge.' : ' Another day might do it.'}</p>` : ''}
    ${frei ? `<p class="msg">It’s ${frei}. Many places keep different hours, so please check before you go.</p>` : ''}
    <ol class="day">${plan.stopps.map((s, i) => {
    const zu = secret && !offen.has(i);
    const art = kindOf(s);
    const zeiten = hoursOn(s.item.oeffnungszeiten, datum);
    return `<li><time>${s.ankunft}</time><div>${s.pauseUm ? '<p>Lunch break before this one</p>' : ''}<strong>${zu ? `Surprise ${i + 1}` : `${PLACES[art].icon} ${esc(s.item.name)}`}</strong>
      <p${zu ? ' class="mask"' : ''}>${zu ? hint(art, s.item.id) : `${esc(s.item.was || PLACES[art].label)}${freeText(s.item) ? ` · ${freeText(s.item)}` : ''}${s.item.info ? `. ${esc(s.item.info)}` : ''}`}</p>
      <p>${zeiten ? `${esc(zeiten)}` : ['museum', 'burg', 'tiere', 'action', 'hof', 'kinder'].includes(art) && !alwaysOpen(s.item) ? 'Opening times unknown, best check first' : ''}</p>
      <p class="links"><a ${navAttrs([{ lat: s.item.lat, lng: s.item.lng, name: zu ? `surprise ${i + 1}` : s.item.name }])}>Take me there</a>${zu ? `<button type="button" data-show="${i}">I’m here, show me</button>` : s.item.website ? `<a href="${esc(s.item.website)}" target="_blank" rel="noopener">Website</a>` : ''}</p></div></li>`;
  }).join('')}</ol><div class="btns"><a class="go" ${navAttrs(stopps)}>Start the route</a><button type="button" class="ghost" id="again">Show me another idea</button><p style="text-align:center">${googleLink(stopps)}</p></div></div>${secret ? '' : '<div class="map"></div>'}`;
  if (!secret) karte($('#days-out .map'), [start.coord], plan.stopps.map((s, i) => ({ lat: s.item.lat, lng: s.item.lng, icon: i + 1, title: s.item.name })));
}
tf.addEventListener('submit', (e) => { e.preventDefault(); plane(false); });
$('#days-out').addEventListener('click', (e) => {
  if (e.target.id === 'again') plane(true);
  if (e.target.dataset.show) { tour.offen.add(Number(e.target.dataset.show)); zeigeTag(); }
});

// ---------- Surprises ----------
function zeigeGeschenke() {
  const gifts = read().gifts || [];
  $('#gifts').innerHTML = `${gifts.length ? `<ul class="list">${gifts.map((x) => {
    const zu = locked(x.gift, heute());
    return `<li><span class="lead-i">${zu ? '🔒' : x.opened ? '💌' : '✉️'}</span><div><strong>${zu ? 'Not yet' : x.opened ? 'A surprise for you' : 'New: tap to open'}</strong><p>${zu ? `Opens on ${dateText(x.gift.opens)}` : `${x.gift.from ? `From ${esc(x.gift.from)} · ` : ''}${dateText(x.at)}`}</p></div><a class="nav" href="/england/surprise#${esc(x.code)}" aria-label="Open">➤</a></li>`;
  }).join('')}</ul>` : `<div class="card" style="text-align:center">${ENVELOPE}<h2 style="display:block">Nothing here yet</h2><p class="lead">Surprises arrive by message, when you least expect them. Every one you open is kept here.</p></div>`}
    <form class="card" id="paste"><label>Got a surprise link?<input name="link" placeholder="Paste it here" autocomplete="off"></label><button class="ghost">Open</button><div class="msg" id="paste-msg" role="status"></div></form>`;
  $('#paste').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = codeFrom(e.target.link.value);
    try {
      const g = code && await load(code);
      if (!g) { melde('#paste-msg', 'That link doesn’t work. Please copy the whole link.', true); return; }
      keep(code, g);
      location.href = `/england/surprise#${code}`;
    } catch { melde('#paste-msg', 'You seem to be offline. Please try again in a moment.', true); }
  });
}

$('#scene').style.height = '100%';
const ziel = location.hash.slice(1);
gehe(ziel === 'family' || Object.hasOwn(KOPF, ziel) ? ziel : 'home', false);
willkommen();
