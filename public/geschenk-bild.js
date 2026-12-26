// Zeichnung und Inhalt der Geschenkkarte, gemeinsam genutzt von der Vorschau beim Schenken und der Seite /geschenk.
import { ANLAESSE, dauerText, skizze, linie, themenText } from './geschenk-core.js';
import { andeutung, geheimName } from './ueberraschung-core.js';
import { ARTEN } from './genuss-core.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (s) => ARTEN[s.art]?.icon || '🧺';

// Skizze der Tour: goldene Linie durch die Stopps. Ohne Kartendienst, damit beim Auspacken nichts an Dritte geht.
function skizzeHtml(stopps, nr) {
  const p = skizze(stopps);
  return `<svg class="gk-skizze" viewBox="0 0 320 190" role="img" aria-label="Skizze der Tour mit ${stopps.length} ${stopps.length === 1 ? 'Stopp' : 'Stopps'}">
    <path class="gk-linie" pathLength="1" d="${linie(p)}"/>
    ${p.map((q, i) => `<g class="gk-punkt" style="--i:${i}" transform="translate(${q.x} ${q.y})"><circle r="12"/><text y="4">${nr + i}</text></g>`).join('')}
  </svg>`;
}

export function karteHtml(g) {
  const a = ANLAESSE[g.anlass];
  const stopps = g.tage.flat();
  let nr = 1;
  return `<article class="gk-karte">
    <p class="gk-anlass"><span aria-hidden="true">${a.icon}</span> ${a.titel}</p>
    <h1>${g.fuer ? `${esc(g.fuer)}, <em>ich schenke dir Zeit.</em>` : 'Ich schenke dir <em>Zeit.</em>'}</h1>
    ${g.gruss ? `<p class="gk-gruss">${esc(g.gruss).replace(/\n/g, '<br>')}</p>` : ''}
    ${g.von ? `<p class="gk-von">${esc(g.von)}</p>` : ''}
    <section class="gk-tour">
      <h2>${g.geheim ? 'Unser Überraschungstag' : 'Unser Ausflug'}${g.gegend && !g.geheim ? `: ${esc(g.gegend)}` : ''}</h2>
      <p class="gk-klein">${dauerText(g)}, ${stopps.length} ${stopps.length === 1 ? 'Stopp' : 'Stopps'}</p>
      ${g.themen ? `<p class="gk-thema">${esc(themenText(g))}</p>` : ''}
      ${g.geheim ? '<p class="gk-klein">Wohin es geht, erfährst du erst, wenn wir da sind.</p>' : ''}
      ${g.tage.map((t, i) => {
        const ab = nr;
        nr += t.length;
        return `${g.tage.length > 1 ? `<h3>Tag ${i + 1}</h3>` : ''}${g.geheim ? '' : skizzeHtml(t, ab)}
        <ol class="gk-stopps" start="${ab}">${t.map((s, n) => `<li><b>${ab + n}</b>${g.geheim
          ? `<span aria-hidden="true">🎁</span> <span>${geheimName(ab + n - 1)}<br><small>${andeutung({ typ: s.art === 'hof' ? 'hof' : 'ziel', item: s })}</small></span>`
          : `<span aria-hidden="true">${icon(s)}</span> <span>${esc(s.name)}</span>`}</li>`).join('')}</ol>`;
      }).join('')}
    </section>
    <p class="gk-schluss">Ich schenke dir Zeit, Geld und Nachhaltiges.</p>
  </article>`;
}
