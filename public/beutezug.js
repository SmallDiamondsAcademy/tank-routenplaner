// Reiter „Beutezug“: immer nur ein Teil offen, oben umschaltbar. So muss niemand an fünf Formularen vorbeiscrollen.
// Wer von woanders in einen Teil führt (Startseite, Hilfe, Geschenk, Ergebnis), ruft vorher zeigeTeil(id) auf.
export const TEILE = ['tour', 'markt', 'genuss', 'kinder', 'ueberraschung', 'reise', 'holland'];

/** Öffnet einen Teil und schließt die anderen. Unbekannte Namen ändern nichts. */
export function zeigeTeil(id) {
  if (!TEILE.includes(id)) return;
  for (const t of TEILE) document.getElementById(t)?.classList.toggle('teil-zu', t !== id);
  document.querySelectorAll('.teil-wahl [data-teil]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.teil === id)));
  // Karten, die zugeklappt waren, messen sich neu aus.
  setTimeout(() => window.dispatchEvent(new Event('resize')), 0);
}

// Zuletzt Genutztes (start.js merkt es sich) steht beim nächsten Besuch schon offen.
const JE_VORHABEN = { hof: 'tour', markt: 'markt', ausflug: 'genuss', verschenken: 'genuss', kinder: 'kinder', ueberraschung: 'ueberraschung', reise: 'reise' };

if (typeof document !== 'undefined') {
  try { zeigeTeil(JE_VORHABEN[localStorage.getItem('tankplaner-vorhaben')]); } catch { /* privater Modus */ }
  document.querySelector('.teil-wahl')?.addEventListener('click', (e) => {
    const knopf = e.target.closest('[data-teil]');
    if (knopf) zeigeTeil(knopf.dataset.teil);
  });
}
