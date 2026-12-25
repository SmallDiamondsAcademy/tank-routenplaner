// Freiwilliger Spitzname: steht nur im lokalen Speicher dieses Geräts (Klartext) und dient der Begrüßung.
// Er geht nur dann an den Server, wenn der Nutzer ihn in der Wunschbox ausdrücklich mitschickt.

export const NAME_KEY = 'tankplaner-name';
export const NAME_MAX = 24;

/** Bereinigt einen eingegebenen Namen. Leer, wenn nichts Brauchbares übrig bleibt. */
export function bereinigeName(text) {
  return String(text ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX);
}

export function leseName() {
  try { return bereinigeName(localStorage.getItem(NAME_KEY)); } catch { return ''; }
}

export function speichereName(text) {
  const name = bereinigeName(text);
  try {
    if (name) localStorage.setItem(NAME_KEY, name);
    else localStorage.removeItem(NAME_KEY);
  } catch { /* privater Modus */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('spitzname', { detail: name }));
  return name;
}

/** Begrüßung je nach Tageszeit. */
export function begruessung(name, stunde = new Date().getHours()) {
  return name ? `${tagesgruss(stunde)}, ${name}` : '';
}

export function tagesgruss(stunde = new Date().getHours()) {
  return stunde < 5 ? 'Gute Nacht' : stunde < 11 ? 'Guten Morgen' : stunde < 18 ? 'Hallo' : 'Guten Abend';
}

function zeigeGruss() {
  const el = document.getElementById('gruss');
  if (!el) return;
  const name = leseName();
  el.hidden = !name;
  el.querySelector('[data-gruss-text]').textContent = begruessung(name);
}

function init() {
  const el = document.getElementById('gruss');
  if (!el) return;
  el.querySelector('[data-gruss-aendern]')?.addEventListener('click', () => {
    const neu = window.prompt('Wie sollen wir dich nennen? Leer lassen, um den Namen zu löschen. Er bleibt nur auf diesem Gerät.', leseName());
    if (neu !== null) speichereName(neu);
  });
  window.addEventListener('spitzname', zeigeGruss);
  zeigeGruss();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
}
