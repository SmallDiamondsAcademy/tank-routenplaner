// Kreuz zum Löschen: Jedes Eingabefeld mit data-loeschbar bekommt rechts ein ×,
// das den Eintrag mit einem Tipp leert. Das × erscheint nur, wenn etwas drinsteht.

const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

export function machLoeschbar(input) {
  if (!input || input.dataset.loeschbarFertig) return;
  input.dataset.loeschbarFertig = '1';
  const huelle = document.createElement('span');
  huelle.className = 'eingabe';
  input.replaceWith(huelle);
  huelle.append(input);

  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.className = 'loeschen';
  const name = input.closest('label')?.firstChild?.textContent?.trim() || 'Eingabe';
  knopf.setAttribute('aria-label', `${name} löschen`);
  knopf.title = `${name} löschen`;
  knopf.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>';
  huelle.append(knopf);

  const zeigen = () => { knopf.hidden = proto.get.call(input) === ''; };
  // Auch wenn die App den Wert selbst setzt (Tauschen, Standort, Sprache, gespeichertes Auto), das × nachziehen.
  Object.defineProperty(input, 'value', {
    configurable: true,
    get() { return proto.get.call(this); },
    set(v) { proto.set.call(this, v); zeigen(); },
  });
  input.addEventListener('input', zeigen);
  input.addEventListener('change', zeigen);

  // Label würde sonst beim Tippen auf das × das Feld fokussieren und die Tastatur öffnen.
  knopf.addEventListener('mousedown', (e) => e.preventDefault());
  knopf.addEventListener('click', (e) => {
    e.preventDefault();
    leere(input);
    input.focus({ preventScroll: true });
  });
  zeigen();
}

/** Feld leeren und so tun, als hätte man selbst gelöscht (damit z. B. der gemerkte Standort verfällt). */
export function leere(input) {
  if (!input) return;
  input.value = '';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

export function setupLoeschen(root = document) {
  root.querySelectorAll('input[data-loeschbar]').forEach(machLoeschbar);
}
