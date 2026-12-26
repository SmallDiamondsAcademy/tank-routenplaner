// „Gerade wichtig“ auf der Startseite: der wichtigste Spartipp steht da, die übrigen klappen auf Wunsch auf.
import { aktuelleTipps } from './wichtig-core.js';
import { hilfeKnopf } from './hilfe-inhalt.js';
import { AUTO_KEY, loadAuto } from './auto.js';

const el = document.querySelector('#wichtig');

function meinAuto() {
  try {
    if (!localStorage.getItem(AUTO_KEY)) return {};
    const { fuel, tankL } = loadAuto();
    return { fuel, liter: tankL };
  } catch { return {}; }
}

function mach(tag, klasse, text) {
  const k = document.createElement(tag);
  if (klasse) k.className = klasse;
  if (text) k.textContent = text;
  return k;
}

function quelle({ name, url }) {
  const a = mach('a', 'wichtig-quelle', `Quelle: ${name}`);
  Object.assign(a, { href: url, target: '_blank', rel: 'noopener noreferrer' });
  return a;
}

let zuletzt = '';
function zeige() {
  const tipps = aktuelleTipps(Date.now(), meinAuto());
  const stand = JSON.stringify(tipps);
  if (stand === zuletzt) return;
  zuletzt = stand;
  el.hidden = !tipps.length;
  if (!tipps.length) return;

  const [erster, ...rest] = tipps;
  const kopf = mach('p', 'wichtig-kopf');
  kopf.append(mach('span', '', 'Gerade wichtig'));
  if (erster.frist) kopf.append(mach('span', 'wichtig-frist', erster.frist));
  const fuss = mach('div', 'wichtig-fuss');
  fuss.innerHTML = hilfeKnopf('wichtig');
  fuss.prepend(quelle(erster.quelle));
  el.replaceChildren(kopf, mach('h3', '', erster.titel), mach('p', '', erster.text), fuss);

  if (rest.length) {
    const mehr = mach('details', 'wichtig-mehr');
    mehr.append(mach('summary', '', rest.length === 1 ? 'Noch ein Spartipp' : `Noch ${rest.length} Spartipps`));
    for (const t of rest) {
      const tipp = mach('div', 'wichtig-tipp');
      tipp.append(mach('h4', '', t.titel), mach('p', '', t.text), quelle(t.quelle));
      mehr.append(tipp);
    }
    el.append(mehr);
  }
}

if (el) {
  zeige();
  window.addEventListener('tankplaner:tab', (e) => { if (e.detail === 'start') zeige(); });
  // Bleibt die App über Nacht offen, sollen keine abgelaufenen Tipps stehen bleiben.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) zeige(); });
}
