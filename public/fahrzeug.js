// „Was tankst du?“: Beim ersten Öffnen zuerst Kraftstoff und Fahrzeuggröße antippen, dann rechnet die ganze App damit.
// Die Werte je Größe sind Richtwerte und stehen danach in „Mein Auto“, wo man sie genau einträgt. Nur auf diesem Gerät.
import { loadAuto } from './auto.js';
import { datenschutzBereit } from './datenschutz-zustimmung.js';

const KRAFTSTOFFE = [
  ['diesel', '⛽', 'Diesel'], ['e10', '⛽', 'Super E10'], ['e5', '⛽', 'Super E5'], ['elektro', '⚡', 'Strom'],
];
// Liter auf 100 km: Benzin liegt bei gleicher Größe etwas höher als Diesel.
export const GROESSEN = {
  klein: { icon: '🚗', label: 'Kleinwagen', text: 'z. B. Polo, Corsa, Fiesta', tankL: 42, diesel: 4.8, benzin: 5.8, akkuKwh: 45, kwh100: 15.5, ladeKw: 100 },
  mittel: { icon: '🚙', label: 'Mittelgroß', text: 'z. B. Golf, Astra, Octavia', tankL: 50, diesel: 5.5, benzin: 6.8, akkuKwh: 60, kwh100: 17.5, ladeKw: 130 },
  gross: { icon: '🚘', label: 'Groß oder SUV', text: 'z. B. Passat, Tiguan, X3', tankL: 62, diesel: 6.8, benzin: 8.3, akkuKwh: 80, kwh100: 20, ladeKw: 170 },
  bus: { icon: '🚐', label: 'Bus oder Wohnmobil', text: 'z. B. Transporter, Ducato', tankL: 80, diesel: 9.5, benzin: 11.5, akkuKwh: 80, kwh100: 27, ladeKw: 150 },
};

/** Kraftstoff und Größe → Felder von „Mein Auto“. */
export function werteFuer(fuel, groesse) {
  const g = GROESSEN[groesse] || GROESSEN.mittel;
  return fuel === 'elektro' ? { fuel, akkuKwh: g.akkuKwh, kwh100: g.kwh100, ladeKw: g.ladeKw }
    : { fuel, tankL: g.tankL, consumption: fuel === 'diesel' ? g.diesel : g.benzin };
}

/** Fragen, solange kein Auto gespeichert ist, aber nicht dazwischen, wenn jemand einen geteilten Link oder ein Geschenk öffnet. */
export function sollFragen({ gespeichert, ansicht, suche = '', hash = '', uebersprungen = false }) {
  if (gespeichert || /[?&](von|nach)=/.test(suche) || /geschenk|verschenken/.test(hash)) return false;
  return ansicht === 'route' || (ansicht === 'start' && !uebersprungen);
}

let uebersprungen = false;
let offen = null;

function frage({ pflicht = false, aendern = false } = {}) {
  if (offen) return;
  const d = document.createElement('dialog');
  offen = d;
  d.className = 'fahrzeug';
  d.setAttribute('aria-modal', 'true'); // solange offen, lädt update.js nicht neu
  d.setAttribute('aria-labelledby', 'fz-titel');
  let fuel = null;
  const kachel = (wert, icon, label, text = '') => `<button type="button" data-wert="${wert}"><b aria-hidden="true">${icon}</b><strong>${label}</strong>${text ? `<small>${text}</small>` : ''}</button>`;
  const zeige = () => {
    d.innerHTML = fuel
      ? `<p class="fz-schritt">Schritt 2 von 2</p><h2 id="fz-titel" tabindex="-1">${fuel === 'elektro' ? 'Wie groß ist dein E-Auto?' : 'Wie groß ist dein Auto?'}</h2>
        <div class="fz-wahl">${Object.entries(GROESSEN).map(([id, g]) => kachel(id, g.icon, g.label, g.text)).join('')}</div>
        <p class="meta">Damit schätzt die App ${fuel === 'elektro' ? 'Akku' : 'Tank'} und Verbrauch. Genaue Werte trägst du jederzeit unter „Mein Auto“ ein.</p>
        <button type="button" class="fz-neben" data-zurueck>Zurück</button>`
      : `<p class="fz-schritt">Schritt 1 von 2</p><h2 id="fz-titel" tabindex="-1">Was tankst du?</h2>
        <div class="fz-wahl">${KRAFTSTOFFE.map((k) => kachel(...k)).join('')}</div>
        <p class="meta">Bleibt nur auf diesem Gerät gespeichert.</p>
        ${aendern ? '<button type="button" class="fz-neben" data-zu>Abbrechen</button>' : pflicht ? '' : '<button type="button" class="fz-neben" data-zu>Ich möchte erst nur schauen</button>'}`;
    d.querySelector('h2').focus({ preventScroll: true });
  };
  d.addEventListener('click', (e) => {
    if (e.target.closest('[data-zu]')) { uebersprungen = true; d.close(); return; }
    if (e.target.closest('[data-zurueck]')) { fuel = null; zeige(); return; }
    const wert = e.target.closest('[data-wert]')?.dataset.wert;
    if (!wert) return;
    if (!fuel) { fuel = wert; zeige(); return; }
    d.close();
    window.dispatchEvent(new CustomEvent('tankplaner:fahrzeug', { detail: werteFuer(fuel, wert) }));
  });
  // Zurück-Taste und Esc: erst einen Schritt zurück, dann schließen, wenn das erlaubt ist.
  d.addEventListener('cancel', (e) => {
    if (fuel) { e.preventDefault(); fuel = null; zeige(); } else if (pflicht) e.preventDefault();
    else uebersprungen = true;
  });
  d.addEventListener('close', () => { d.remove(); offen = null; });
  document.body.append(d);
  d.showModal();
  zeige();
}

function init() {
  // app.js räumt die Adresse beim Laden auf, darum die ursprüngliche Adresse des Seitenaufrufs nehmen.
  let adresse = location;
  try { adresse = new URL(performance.getEntriesByType('navigation')[0]?.name || location.href); } catch { /* alter Browser */ }
  const { search: suche, hash } = adresse;
  const pruefe = () => {
    const ansicht = document.body.dataset.ansicht;
    if (!sollFragen({ gespeichert: loadAuto().saved, ansicht, suche, hash: location.hash || hash, uebersprungen })) return;
    if (document.body.classList.contains('live-on')) return;
    frage({ pflicht: ansicht === 'route' });
  };
  datenschutzBereit().then(() => {
    setTimeout(pruefe, 300);
    window.addEventListener('tankplaner:tab', () => setTimeout(pruefe, 0));
  });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-fahrzeug-neu]')) frage({ aendern: true }); });
}

if (typeof document !== 'undefined') init();
