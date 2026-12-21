// Eigene Seite für jeden freigeschalteten Hof: /hof/<name>-<id>, z. B. /hof/hofladen-sonnenhof-mkx3a9b2c.
// Gemeinsam für Server (Seite bauen) und App (Links darauf), deshalb ohne DOM.
// Der Name im Pfad ist nur zum Lesen da; gefunden wird der Hof über die ID am Ende. Ändert der Hof seinen Namen,
// leitet die alte Adresse auf die neue weiter, gedruckte QR-Codes bleiben also gültig.

const UMLAUTE = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };
export const ID_MUSTER = /^[0-9a-z]{6,20}$/;

export function hofSlug(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => UMLAUTE[c])
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/, '');
}

// Pfad der Hof-Seite. `id` ohne das „hof-“, das die Hofladen-Suche davorsetzt.
export function hofPfad({ id, name }) {
  const roh = String(id ?? '').replace(/^hof-/, '');
  const slug = hofSlug(name);
  return `/hof/${slug ? `${slug}-` : ''}${roh}`;
}

// „hofladen-sonnenhof-mkx3a9b2c“ → { id: 'mkx3a9b2c', slug: 'hofladen-sonnenhof' }; ungültig → null.
export function ausPfad(teil) {
  const s = String(teil ?? '').toLowerCase();
  const i = s.lastIndexOf('-');
  const id = i < 0 ? s : s.slice(i + 1);
  if (!ID_MUSTER.test(id)) return null;
  return { id, slug: i < 0 ? '' : s.slice(0, i) };
}

// Unterseiten einer Hof-Seite.
export const UNTERSEITEN = ['aushang', 'einbetten', 'qr.svg'];

// Code zum Einbauen auf der eigenen Webseite des Hofs. Der Rahmen passt seine Höhe selbst an;
// ohne das kleine Skript (manche Baukästen erlauben keins) zeigt er einfach eine feste Höhe mit Bildlauf.
export function einbauCode(origin, hof) {
  const url = `${origin}${hofPfad(hof)}/einbetten`;
  const titel = `Produkte und Preise von ${String(hof.name ?? '').replace(/[<>"&]/g, '')}`;
  return `<iframe src="${url}" title="${titel}" loading="lazy" style="width:100%;max-width:720px;height:640px;border:0;border-radius:16px"></iframe>
<script>addEventListener("message",function(e){if(e.origin!=="${origin}"||!e.data||!e.data.tankplanerHoehe)return;document.querySelectorAll("iframe").forEach(function(f){if(f.contentWindow===e.source)f.style.height=e.data.tankplanerHoehe+"px"})})</script>`;
}

// Link, der in der Goldroute eine Route zum Hof vorbereitet (Start trägt der Nutzer selbst ein oder nimmt seinen Standort).
export function routeLink(hof) {
  const p = new URLSearchParams();
  p.set('nach', [hof.name, hof.ort].filter(Boolean).join(', '));
  p.set('ziel', `${hof.lat},${hof.lng}`);
  return `/?${p}`;
}
