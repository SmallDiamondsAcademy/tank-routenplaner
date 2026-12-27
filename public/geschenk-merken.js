// Erhaltene Geschenke bleiben auf diesem Gerät, bis man sie entfernt: So sind sie auch da, wenn man die Goldroute
// erst auf den Startbildschirm legt oder den Tag später aussucht. Auf der Startseite stehen sie ganz oben.
import { entpacke, packe } from './geschenk-core.js';

export const GESCHENKE_KEY = 'tankplaner-geschenke';
export const GESCHENKE_MAX = 5;

/** Gemerkte Geschenke, neuestes zuerst: [{ code, g }]. Kaputtes fällt heraus. */
export function gemerkteGeschenke(storage = globalThis.localStorage) {
  try {
    const liste = JSON.parse(storage.getItem(GESCHENKE_KEY) || '[]');
    return (Array.isArray(liste) ? liste : []).map((code) => ({ code, g: entpacke(code) })).filter((x) => x.g).slice(0, GESCHENKE_MAX);
  } catch { return []; }
}

function speichere(codes, storage) {
  try {
    if (codes.length) storage.setItem(GESCHENKE_KEY, JSON.stringify(codes.slice(0, GESCHENKE_MAX)));
    else storage.removeItem(GESCHENKE_KEY);
  } catch { /* privater Modus: dann bleibt es beim Link */ }
}

export function merkeGeschenk(g, storage = globalThis.localStorage) {
  const code = packe(g);
  if (code) speichere([code, ...gemerkteGeschenke(storage).map((x) => x.code).filter((c) => c !== code)], storage);
}

export function vergissGeschenk(code, storage = globalThis.localStorage) {
  speichere(gemerkteGeschenke(storage).map((x) => x.code).filter((c) => c !== code), storage);
}

function init() {
  const el = document.querySelector('#start-geschenk');
  if (!el) return;
  const zeige = () => {
    const alle = gemerkteGeschenke();
    el.hidden = !alle.length;
    el.replaceChildren(...alle.map(({ code, g }) => {
      const zeile = document.createElement('div');
      zeile.className = 'sg-zeile';
      zeile.innerHTML = '<h3></h3><p>Such dir einen Tag aus, dann plant die Goldroute euren Ausflug.</p><div class="sg-knoepfe"><button type="button" class="primary">Tag aussuchen</button><button type="button" class="ghost">Entfernen</button></div>';
      zeile.querySelector('h3').textContent = `🎁 ${g.von ? `Ein Geschenk von ${g.von}` : 'Dein Geschenk'}`;
      zeile.querySelector('.primary').addEventListener('click', () => { location.hash = `geschenk=${code}`; });
      zeile.querySelector('.ghost').addEventListener('click', () => {
        if (!window.confirm('Geschenk von der Startseite entfernen? Über den Link in deiner Nachricht kannst du es wieder öffnen.')) return;
        vergissGeschenk(code);
        zeige();
      });
      return zeile;
    }));
  };
  window.addEventListener('tankplaner:tab', (e) => { if (e.detail === 'start') zeige(); });
  zeige();
}

if (typeof document !== 'undefined') init();
