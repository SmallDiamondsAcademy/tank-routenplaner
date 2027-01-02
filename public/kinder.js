// „Erlebnistag für Kinder“: Alter, Wetter und Tag wählen, die App plant ab dem Standort einen Tag, der Kindern Freude macht.
// Gerechnet wird wie bei „Lass dich leiten“, angezeigt wie eine Genussroute (tauschen, weglassen, Live-Fahrt) oder verpackt
// als Überraschung. Gespeichert wird nur auf diesem Gerät: Altersgruppen, Wetter, Dauer, „kostenlos“, Hof-Wunsch und eingetippter Startort.
import { zeigeTeil } from './beutezug.js';
import { istSchenken, isoTag, ort, ueberrasche, zeigeTour } from './genuss.js';
import { KM, auswahlTage, merkeGesehen, ueberraschung } from './ueberraschung-core.js';
import { ALTER, WETTER, gueltigesAlter, kinderZiele, kostenlos, packliste } from './kinder-core.js';
import { holeStandort, standortFehlerText } from './geo-hilfe.js';
import { hilfeKnopf } from './hilfe-inhalt.js';

export const KINDER_KEY = 'tankplaner-kinder';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lies = () => { try { return JSON.parse(localStorage.getItem(KINDER_KEY) || '{}') || {}; } catch { return {}; } };
const speichere = (neu) => { try { localStorage.setItem(KINDER_KEY, JSON.stringify({ ...lies(), ...neu })); } catch { /* privater Modus */ } };

let el;
let gesehen = []; // schon gezeigte Orte, damit „Andere Idee“ wirklich etwas anderes bringt; nur bis die Seite zugeht

export function setupKinder() {
  el = document.querySelector('#kinder');
  if (!el) return;
  const saved = lies();
  const alter = new Set(gueltigesAlter(saved.alter));
  const radios = (name, werte, an) => Object.entries(werte).map(([id, t]) => `<label class="hof-check"><input type="radio" name="${name}" value="${id}" ${an === id ? 'checked' : ''}> <span>${t}</span></label>`).join('');
  el.innerHTML = `
    <h2><span class="h-icon" aria-hidden="true">🎠</span> Erlebnistag für Kinder ${hilfeKnopf('kinder')}</h2>
    <p class="ub-motto">Spielen, staunen, toben. Ich suche Orte, die Kindern Freude machen, und plane euch den Tag dazu. Was nah ist und nichts kostet, kommt zuerst.</p>
    <form class="tour-form" id="kinder-form">
      <fieldset class="genuss-wahl"><legend>Wie alt sind die Kinder?</legend>
        ${Object.entries(ALTER).map(([id, a]) => `<label class="hof-check"><input type="checkbox" name="alter" value="${id}" ${alter.has(id) ? 'checked' : ''}> <span>${a.label}</span></label>`).join('')}
      </fieldset>
      <fieldset class="genuss-wahl"><legend>Drinnen oder draußen?</legend>${radios('wetter', WETTER, Object.hasOwn(WETTER, saved.wetter ?? '') ? saved.wetter : 'egal')}</fieldset>
      <fieldset class="genuss-wahl"><legend>Wie lange?</legend>${radios('dauer', { halb: 'Halber Tag', tag: 'Ganzer Tag' }, saved.dauer === 'tag' ? 'tag' : 'halb')}</fieldset>
      <fieldset class="genuss-wahl" data-tage><legend>Wann?</legend></fieldset>
      <label class="hof-check"><input type="checkbox" name="gratis" ${saved.gratis ? 'checked' : ''}> <span>Nur Ziele, die nichts kosten</span></label>
      <label class="hof-check"><input type="checkbox" name="hof" ${saved.hof === false ? '' : 'checked'}> <span>Unterwegs an einem Hofladen halten</span></label>
      <label>Start <input name="start" placeholder="Mein Standort oder Ort" autocomplete="street-address" value="${esc(saved.start || '')}"></label>
      <button type="submit" class="primary ub-los">Erlebnistag planen</button>
      <button type="submit" class="ghost ub-los" name="geheim" value="1">Als Überraschung für die Kinder</button>
    </form>
    <p id="kinder-status" class="meta" role="status" aria-live="polite"></p>
    <div id="kinder-ergebnis" hidden></div>`;
  tageHtml();
  el.querySelector('#kinder-form').addEventListener('submit', (e) => { e.preventDefault(); plane(Boolean(e.submitter?.name)); });
  el.querySelector('#kinder-ergebnis').addEventListener('click', (e) => { if (e.target.closest('[data-andere]')) plane(false); });
  window.addEventListener('tankplaner:kinder', () => {
    tageHtml();
    zeigeTeil('kinder');
    document.querySelector('.tab[data-tab="einkauf"]')?.click();
    setTimeout(() => el.scrollIntoView({ block: 'start' }), 50);
  });
  // Plant man danach eine Genussroute oder ein Geschenk, zieht das Ergebnis dorthin um: Hinweise hier ausblenden.
  window.addEventListener('tankplaner:genuss-ort', (e) => { if (e.detail !== 'kinder') el.querySelector('#kinder-ergebnis').hidden = true; });
}

// Die App bleibt oft tagelang offen: „Heute“ immer frisch bestimmen.
function tageHtml() {
  const box = el.querySelector('[data-tage]');
  const vorher = box.querySelector(':checked')?.value;
  const tage = auswahlTage();
  const gewaehlt = tage.some((t) => t.datum === vorher) ? vorher : tage[0].datum;
  box.innerHTML = `<legend>Wann?</legend>${tage.map((t) => `<label class="hof-check"><input type="radio" name="datum" value="${t.datum}" ${t.datum === gewaehlt ? 'checked' : ''}> <span>${t.label}</span></label>`).join('')}`;
}

function status(text, bad = false) {
  const s = el.querySelector('#kinder-status');
  s.textContent = text;
  s.classList.toggle('bad', bad);
}

async function startOrt(text) {
  if (text) return ort(text);
  if (istSchenken()) throw new Error('Gib bei „Start“ ein, wo der Tag für die Beschenkten beginnt.');
  status('Bestimme deinen Standort …');
  try {
    const { coords } = await holeStandort();
    return { label: 'Mein Standort', coord: [coords.longitude, coords.latitude] };
  } catch (err) {
    throw new Error(standortFehlerText(err));
  }
}

async function plane(geheim) {
  const form = el.querySelector('#kinder-form');
  const f = form.elements;
  if (f.datum.value < isoTag(new Date())) tageHtml();
  const wahl = { alter: gueltigesAlter([...form.querySelectorAll('[name=alter]:checked')].map((x) => x.value)), wetter: f.wetter.value, dauer: f.dauer.value, hof: f.hof.checked, gratis: f.gratis.checked };
  const datum = f.datum.value;
  speichere({ ...wahl, start: f.start.value.trim() });
  const knoepfe = [...el.querySelectorAll('button')];
  knoepfe.forEach((b) => { b.disabled = true; });
  el.querySelector('#kinder-ergebnis').hidden = true;
  try {
    const start = await startOrt(f.start.value.trim());
    const tour = await ueberrasche({
      start, datum, dauer: wahl.dauer, themen: ['familie'], km: KM[wahl.dauer], melde: status,
      ort: 'kinder', waehlbar: { interessen: new Set(['kinder', 'tiere', 'action']), hofArten: new Set(wahl.hof ? ['hofladen', 'imkerei', 'manufaktur'] : []) },
      filter: (ziele) => kinderZiele(ziele, { ...wahl, datum }),
      waehle: (data) => ueberraschung({ start: start.coord, datum, dauer: wahl.dauer, themen: ['familie'], gesehen, ...data, hoefe: wahl.hof ? data.hoefe.filter((h) => h.art !== 'getraenke' && h.art !== 'automat') : [] }).planen,
    });
    if (!tour) return status('');
    const stopps = tour.tage[0].stopps;
    if (!stopps.some((s) => s.typ === 'ziel')) {
      return status(datum === isoTag(new Date()) && new Date().getHours() >= 14 ? 'Für heute wird es knapp. Nimm lieber morgen oder das Wochenende.'
        : 'Für diesen Tag finde ich hier nichts, das sicher passt. Nimm einen anderen Tag, „Egal“ bei Drinnen oder draußen, weniger Altersgruppen oder auch Ziele mit Eintritt.', true);
    }
    gesehen = merkeGesehen(gesehen, stopps.map((s) => s.item.id));
    status('');
    if (geheim) return window.dispatchEvent(new CustomEvent('tankplaner:geheim', { detail: tour }));
    const box = el.querySelector('#kinder-ergebnis');
    const orte = stopps.filter((s) => s.typ === 'ziel');
    const frei = orte.filter((s) => kostenlos(s.item)).length;
    box.innerHTML = `${frei ? `<p>💛 ${frei === orte.length ? (frei > 1 ? 'Alle Ziele kosten meist keinen Eintritt.' : 'Das Ziel kostet meist keinen Eintritt.') : `${frei} von ${orte.length} Zielen ${frei > 1 ? 'kosten' : 'kostet'} meist keinen Eintritt.`}</p>` : ''}<p class="ub-rucksack">🎒 Nehmt mit: ${esc(packliste(stopps).join(', '))}.</p>
      <p class="meta">Die Altersangaben sind Richtwerte. Mindestalter, Größe und genauen Preis nennt der Anbieter, sieh vor der Fahrt kurz nach.</p>
      <button type="button" class="ghost" data-andere>Andere Idee</button>`;
    box.hidden = false;
    zeigeTour(tour);
  } catch (err) {
    status(err.message, true);
  } finally {
    knoepfe.forEach((b) => { b.disabled = false; });
  }
}
