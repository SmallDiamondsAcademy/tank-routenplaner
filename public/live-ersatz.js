// Karte in der Live-Fahrt nach der Ankunft beim Erzeuger: „Eingekauft“ oder „Nicht bekommen“ (Betriebsferien,
// ausverkauft, geschlossen). Bei „Nicht bekommen“ sucht die App andere Höfe in der Nähe, die das Fehlende haben.
import { ersatzHoefe } from './ankunft-core.js';
import { produkt } from './hof-produkte.js';
import { treffer } from './hof-core.js';
import { artName, artIcon, ortText } from './hof-arten.js';
import { zahlungText } from './zahlung.js';
import { telHref } from './hof-kontakt.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const km1 = (n) => (n < 10 ? n.toLocaleString('de-DE', { maximumFractionDigits: 1 }) : String(Math.round(n)));
const UMKREIS_KM = [15, 30];

let run = 0;
let offen = null; // { halt, phase: 'frage' | 'suche', opts }

export const ersatzOffen = () => Boolean(offen);
export const ersatzPhase = () => offen?.phase || null;

export function ersatzZu() {
  run++;
  offen = null;
  const el = $('#live-ersatz');
  if (el) { el.hidden = true; el.innerHTML = ''; }
}

/** Nach der Ankunft: Hat der Einkauf geklappt? `halt`: { id, name, art, lat, lng, wunsch: [ids], angebot: [ids] } */
export function ersatzFrage(halt, opts) {
  const el = $('#live-ersatz');
  if (!el) return;
  run++;
  offen = { halt, phase: 'frage', opts };
  el.innerHTML = `<p>${opts.text ? `${esc(opts.text)}<br>` : ''}<strong>Hat der Einkauf geklappt?</strong></p>
    <div class="live-stau-btns">
      <button type="button" class="primary compact" data-ersatz="ja">Eingekauft</button>
      <button type="button" class="ghost compact" data-ersatz="nein">Nicht bekommen</button>
    </div>`;
  el.querySelector('[data-ersatz="ja"]').addEventListener('click', () => { ersatzZu(); opts.fertig?.(true); });
  el.querySelector('[data-ersatz="nein"]').addEventListener('click', () => ersatzSuche(halt, opts));
  el.hidden = false;
}

/**
 * Andere Höfe suchen und zur Wahl stellen.
 * opts.lage() → { point, weiter, weg: Set, geplant: [{ name, produkte }] }, opts.hin(hof, produkte), opts.fertig(eingekauft)
 */
export async function ersatzSuche(halt, opts) {
  const el = $('#live-ersatz');
  if (!el) return;
  const my = ++run;
  offen = { halt, phase: 'suche', opts };
  const wunsch = new Set(halt.wunsch);
  const auswahl = [...new Set([...halt.wunsch, ...halt.angebot])].filter(produkt).slice(0, 8);
  el.innerHTML = `<p><strong>${auswahl.length ? 'Was fehlt dir noch?' : 'Andere Höfe in deiner Nähe'}</strong></p>
    ${auswahl.length ? `<div class="chips ersatz-wahl">${auswahl.map((id) => `<button type="button" class="chip" data-ersatz-wunsch="${esc(id)}">${produkt(id).icon} ${esc(produkt(id).label)}</button>`).join('')}</div>` : ''}
    <div data-ersatz-liste aria-live="polite"></div>
    <div class="live-stau-btns"><button type="button" class="ghost compact" data-ersatz="weiter">Ohne weiterfahren</button></div>`;
  el.hidden = false;
  el.querySelector('[data-ersatz="weiter"]').addEventListener('click', () => { ersatzZu(); opts.fertig?.(false); });
  const box = el.querySelector('[data-ersatz-liste]');
  const knoepfe = [...el.querySelectorAll('[data-ersatz-wunsch]')];
  const markiere = () => knoepfe.forEach((b) => {
    const an = wunsch.has(b.dataset.ersatzWunsch);
    b.classList.toggle('good', an);
    b.setAttribute('aria-pressed', String(an));
  });
  let geholt = null; // { km, hoefe }
  let suche = 0;
  let gemeldet = false;
  const zeige = async () => {
    markiere();
    const s = ++suche;
    const aktuell = () => my === run && s === suche;
    let liste = [];
    const { point, weiter, weg, geplant } = opts.lage();
    try {
      for (const km of UMKREIS_KM) {
        if (!geholt || geholt.km < km) {
          box.innerHTML = '<p class="meta">Suche andere Höfe in deiner Nähe …</p>';
          geholt = { km, hoefe: await holeUmkreis(point, km) };
          if (!aktuell()) return;
        }
        liste = ersatzHoefe(geholt.hoefe, { point, weiter, wunsch, weg, hier: halt });
        if (liste.some((x) => !x.unbekannt) || (!wunsch.size && liste.length)) break;
      }
    } catch {
      if (!aktuell()) return;
      box.innerHTML = '<p class="meta">Die Suche hat gerade nicht geklappt.</p><button type="button" class="primary compact" data-ersatz="nochmal">Noch einmal suchen</button>';
      box.querySelector('button').addEventListener('click', zeige);
      return;
    }
    // Steht ein späterer Stopp ohnehin auf dem Plan, der das Fehlende hat, das zuerst sagen.
    const spaeter = geplant.find((g) => treffer(g, wunsch).length);
    box.innerHTML = `${spaeter ? `<p class="meta">${esc(treffer(spaeter, wunsch).map(name).join(', '))} gibt es auch bei deinem geplanten Stopp ${esc(spaeter.name)}.</p>` : ''}
      ${liste.length ? `<ul class="ersatz-liste">${liste.map((x, i) => zeile(x, i)).join('')}</ul>`
        : `<p class="meta">Im Umkreis von ${UMKREIS_KM.at(-1)} km ist dafür gerade kein anderer offener Hof eingetragen.</p>`}`;
    box.querySelectorAll('[data-ersatz-hin]').forEach((b) => b.addEventListener('click', () => {
      const x = liste[Number(b.dataset.ersatzHin)];
      ersatzZu();
      opts.hin(x.hof, x.produkte);
    }));
    if (!gemeldet) opts.gefunden?.(liste);
    gemeldet = true;
  };
  knoepfe.forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.ersatzWunsch;
    if (wunsch.has(id)) wunsch.delete(id); else wunsch.add(id);
    zeige();
  }));
  await zeige();
}

const name = (id) => { const p = produkt(id); return p ? `${p.icon} ${p.label}` : id; };

function zeile({ hof: h, produkte, km, offen: auf, sicher, unbekannt }, i) {
  const was = produkte.filter((id) => !id.startsWith('art-')).map(name).join(', ');
  const zeit = auf ? 'offen, wenn du ankommst' : 'Öffnungszeiten unsicher, besser vorher anrufen';
  return `<li><div><strong>${artIcon(h)} ${esc(h.name)}</strong><br>
      <span class="meta">${artName(h)}${ortText(h) ? ` ${esc(ortText(h))}` : ''} · ca. ${km1(km)} km${unbekannt ? ' · Angebot nicht eingetragen' : was ? ` · ${esc(was)}${sicher ? '' : ' (vermutet)'}` : ''} · ${zeit}${zahlungText(h) ? ` · Bezahlen: ${esc(zahlungText(h))}` : ''}</span></div>
      <div class="live-stau-btns"><button type="button" class="primary compact" data-ersatz-hin="${i}">Hinfahren</button>
      ${h.telefon ? `<a class="ersatz-anruf" href="${esc(telHref(h.telefon))}">📞 Anrufen</a>` : ''}</div></li>`;
}

// Gleiche Abfrage wie bei der Hoftour. Der Standort geht nur auf etwa 1 km gerundet hinaus.
async function holeUmkreis([lon, lat], km) {
  const res = await fetch(`/api/hof-umkreis?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}&km=${km}&fuel=diesel`);
  if (!res.ok) throw new Error('Umkreis');
  const body = await res.json();
  return [...(body.hoflaeden || []), ...(body.maerkte || [])];
}
