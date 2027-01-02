// Startseite: Gruß, „Wie kann ich dich heute unterstützen?“ und die Wünsche, die direkt an die richtige Stelle führen.
// Was man zuletzt gemacht hat, steht beim nächsten Mal groß an erster Stelle. Gemerkt wird das nur auf diesem Gerät.
import { zeigeTeil } from './beutezug.js';
import { leseName, tagesgruss } from './spitzname.js';
import { istSchneezeit } from './schnee-core.js';
import { silvesterGruss } from './silvester-core.js';
import { ANLAESSE, baldAnlass } from './geschenk-core.js';
import { BEREICHE, bereichAus } from './teilen-bereiche.js';

export const ZULETZT_KEY = 'tankplaner-vorhaben';

/** Wohin jeder Wunsch führt: Reiter und Stelle darin. */
export const VORHABEN = {
  tanken: { tab: 'route' },
  ueberraschung: { tab: 'einkauf', ereignis: 'tankplaner:ueberraschung' },
  reise: { tab: 'einkauf', ereignis: 'tankplaner:reise', fest: true }, // steht immer ganz oben, nicht in der Liste
  kinder: { tab: 'einkauf', ereignis: 'tankplaner:kinder' },
  hof: { tab: 'einkauf', ziel: '#tour' },
  markt: { tab: 'einkauf', ziel: '#markt' },
  ausflug: { tab: 'einkauf', ereignis: 'tankplaner:ausflug' },
  verschenken: { hash: '#verschenken-los' },
};

/** Zuletzt Genutztes nach vorn, der Rest behält seine Reihenfolge. */
export function reihenfolge(zuletzt, ids = Object.keys(VORHABEN).filter((id) => !VORHABEN[id].fest)) {
  return ids.includes(zuletzt) ? [zuletzt, ...ids.filter((id) => id !== zuletzt)] : [...ids];
}

/** „Guten Abend, Kim. Schön, dass du da bist.“ Nachts kein „Gute Nacht“, das klänge nach Abschied. */
export function startGruss(name, stunde = new Date().getHours(), januarJahr = 0) {
  const gruss = stunde < 5 ? 'Hallo' : tagesgruss(stunde);
  return `${gruss}${name ? `, ${name}` : ''}. ${januarJahr ? `Auf ein goldenes ${januarJahr}!` : 'Schön, dass du da bist.'}`;
}

function lies() {
  try { return localStorage.getItem(ZULETZT_KEY); } catch { return null; }
}

function merke(id) {
  if (VORHABEN[id]?.fest) return;
  try { localStorage.setItem(ZULETZT_KEY, id); } catch { /* privater Modus */ }
}

function los(id) {
  if (!VORHABEN[id]) return;
  merke(id);
  oeffne(id);
}

function oeffne(id) {
  const v = VORHABEN[id];
  if (v.ziel) zeigeTeil(v.ziel.slice(1));
  if (v.hash) location.hash = v.hash;
  else if (v.ereignis) window.dispatchEvent(new CustomEvent(v.ereignis));
  else {
    document.querySelector(`.tab[data-tab="${v.tab}"]`)?.click();
    if (v.ziel) document.querySelector(v.ziel)?.scrollIntoView({ block: 'start' });
  }
}

function init() {
  const el = document.querySelector('#tab-start');
  if (!el) return;
  const liste = el.querySelector('.vorhaben-liste');
  document.body.classList.toggle('winter', istSchneezeit());

  const zeige = (e) => {
    const d = e?.type === 'tankplaner:neujahr' ? e.detail : new Date();
    const h = d.getHours();
    document.querySelector('#start-gruss').textContent = globalThis.goldrouteFest?.istSilvesterzeit(d)
      ? silvesterGruss(d, leseName(), h < 5 ? 'Hallo' : tagesgruss(h)) : startGruss(leseName(), h, globalThis.goldrouteFest?.istJanuarzeit(d) ? d.getFullYear() : 0);
    const bald = baldAnlass();
    if (bald) document.querySelector('#start-schenken').textContent = bald.tage ? `Am ${bald.datum.getDate()}.${bald.datum.getMonth() + 1}. ist ${ANLAESSE[bald.id].label}` : `Heute ist ${ANLAESSE[bald.id].label}`;
    const zuletzt = lies();
    el.classList.toggle('kennt-dich', reihenfolge(null).includes(zuletzt));
    reihenfolge(zuletzt).forEach((id, i) => {
      const karte = liste.querySelector(`[data-vorhaben="${id}"]`);
      if (liste.children[i] !== karte) liste.insertBefore(karte, liste.children[i]);
    });
  };

  el.addEventListener('click', (e) => {
    const knopf = e.target.closest('[data-los]');
    if (knopf) los(knopf.dataset.los);
  });

  // Wer zuletzt getankt hat, tippt das Ziel gleich hier ein und spart sich einen Schritt.
  el.querySelector('#start-ziel').addEventListener('submit', (e) => {
    e.preventDefault();
    const feld = e.target.elements.ziel;
    const ziel = feld.value.trim();
    los('tanken');
    const plan = document.querySelector('#plan').elements;
    if (ziel) {
      plan.end.value = ziel;
      plan.end.dispatchEvent(new Event('input', { bubbles: true }));
      feld.value = '';
    }
    // Ohne Start geht es am Standort los, es fehlt also höchstens das Ziel.
    if (plan.end.value) document.querySelector('#plan [data-losfahren]').focus();
    else plan.end.focus();
  });

  // Auch wer über die Reiter geht, soll sein Vorhaben beim nächsten Mal vorn finden.
  document.addEventListener('submit', (e) => {
    const id = { plan: 'tanken', 'tour-form': 'hof', 'markt-form': 'markt', 'ub-form': 'ueberraschung', 'kinder-form': 'kinder' }[e.target.id];
    const geteilt = id === 'tanken' && !document.querySelector('#shared-hint').hidden;
    if (id && !geteilt) merke(id);
    if (e.target.id === 'genuss-form') merke(document.querySelector('#genuss-schenk-modus').hidden ? 'ausflug' : 'verschenken');
  }, true);

  window.addEventListener('spitzname', zeige);
  window.addEventListener('tankplaner:neujahr', zeige);
  window.addEventListener('tankplaner:tab', (e) => { if (e.detail === 'start') zeige(); });
  zeige();

  // Geteilter Link zu einem Bereich (/?zeige=hof): gleich dorthin, wenn alle Skripte bereit sind. Als eigenes Vorhaben zählt das nicht.
  const bereich = bereichAus(location.search);
  if (bereich) {
    history.replaceState(null, '', location.pathname + location.hash);
    window.addEventListener('load', () => oeffne(BEREICHE[bereich].wunsch), { once: true });
  }
}

if (typeof document !== 'undefined') init();
