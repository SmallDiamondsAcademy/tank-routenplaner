// „Deine Ersparnis“: Tankvorgänge, die die App erkannt hat (Restreichweite erhöht), mit gespartem Geld.
// Vergleich: Tankstellen am Startort gegen die Tankstelle, an der laut App getankt wurde.
// Alles bleibt auf diesem Gerät. Liter und Preis lassen sich von Hand korrigieren.
import { flagge } from './gb-core.js';
import { loadLog, summarize, updateEntry, removeEntry } from './getankt.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const price3 = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const SHOWN = 8;

let showAll = false;

export function setupErsparnis() {
  const box = $('#ersparnis-inhalt');
  if (!box) return;
  render();
  window.addEventListener('tankplaner:getankt', render);
  // Andere Fenster/Tabs der App
  window.addEventListener('storage', (e) => { if (e.key === null || e.key?.startsWith('tankplaner-tankvorgaenge')) render(); });
  box.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-ers]');
    if (!btn) return;
    const id = btn.closest('[data-id]')?.dataset.id;
    if (btn.dataset.ers === 'alle') { showAll = !showAll; render(); }
    if (btn.dataset.ers === 'loeschen' && id && confirm('Diesen Tankvorgang löschen?')) { removeEntry(id); render(); }
    if (btn.dataset.ers === 'aendern' && id) {
      const form = btn.closest('[data-id]').querySelector('form');
      form.hidden = !form.hidden;
      if (!form.hidden) form.elements.liters.focus();
    }
  });
  box.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target;
    const id = form.closest('[data-id]')?.dataset.id;
    const num = (v) => Number(String(v).replace(',', '.'));
    updateEntry(id, { liters: num(form.elements.liters.value), price: num(form.elements.price.value) });
    render();
  });
}

function render() {
  const box = $('#ersparnis-inhalt');
  if (!box) return;
  const list = loadLog().sort((a, b) => b.at.localeCompare(a.at));
  if (!list.length) {
    box.innerHTML = `<p>Hier siehst du, wie viel Geld dir die Goldroute spart.</p>
      <p class="meta">So geht’s: Plane eine Fahrt mit Restreichweite. Hast du getankt, trag einfach die neue, höhere Restreichweite ein
        (oder in der Live-Fahrt auf „Getankt“ tippen). Die App erkennt das Tanken, merkt es sich hier und vergleicht deinen Preis
        mit den Tankstellen an deinem Startort. Alles bleibt nur auf diesem Gerät.</p>`;
    return;
  }
  const now = new Date();
  const sum = summarize(list, now);
  const tile = (label, x) => `<div class="ers-kachel">
      <span class="eyebrow">${label}</span>
      <strong class="${x.eur >= 0 ? 'good' : 'bad'}">${eur(x.eur)}</strong>
      <span class="meta">${x.count} × getankt · ca. ${x.liters.toLocaleString('de-DE')} l</span>
    </div>`;
  const rows = (showAll ? list : list.slice(0, SHOWN)).map(row).join('');
  box.innerHTML = `
    <div class="ers-kacheln">
      ${tile(MONATE[now.getMonth()], sum.month)}
      ${tile(String(now.getFullYear()), sum.year)}
      ${tile('Insgesamt', sum.total)}
    </div>
    <p class="meta">Gespart = (Preis an den Tankstellen am Startort − dein Preis) × Liter, abzüglich Umweg.
      Liter sind aus der gewonnenen Reichweite geschätzt (ca.), bis du sie änderst.${sum.unknown ? ` Bei ${sum.unknown} Tankvorgang${sum.unknown > 1 ? 'en' : ''} fehlt der Preis, trag ihn über „Ändern“ nach.` : ''}</p>
    <ul class="ers-liste">${rows}</ul>
    ${list.length > SHOWN ? `<button type="button" class="ghost compact" data-ers="alle">${showAll ? 'Weniger zeigen' : `Alle ${list.length} zeigen`}</button>` : ''}`;
}

function row(e) {
  const d = new Date(e.at);
  const when = `${d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' })}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`;
  const flag = e.station ? `${flagge(e.station.country)} ` : '';
  const where = e.station ? `${flag}${esc(e.station.name)}${e.station.place ? `, ${esc(e.station.place)}` : ''}` : 'Tankstelle unbekannt';
  const saved = e.savedEur == null
    ? '<span class="meta">Preis fehlt</span>'
    : `<strong class="${e.savedEur >= 0 ? 'good' : 'bad'}">${e.savedEur >= 0 ? '' : '−'}${eur(Math.abs(e.savedEur))}</strong>`;
  const detail = [
    `${e.litersEstimated ? 'ca. ' : ''}${e.liters.toLocaleString('de-DE')} l`,
    e.price != null ? `${e.station?.estimated && e.stationAssumed ? 'ca. ' : ''}${price3(e.price)} €/l` : null,
    e.refPrice != null ? `${esc(e.refLabel || 'Startort')}: ${price3(e.refPrice)} €/l` : null,
    e.beforeKm != null ? `Reichweite ${e.beforeKm} → ${e.afterKm} km` : `Reichweite danach ${e.afterKm} km`,
  ].filter(Boolean).join(' · ');
  return `<li data-id="${esc(e.id)}">
    <div class="ers-zeile">
      <div><span class="meta">${when}${e.trip ? ` · ${esc(e.trip)}` : ''}</span>
        <div>${where}${e.stationAssumed ? ' <span class="meta">(laut Tankplan angenommen)</span>' : ''}</div>
        <span class="meta">${detail}</span></div>
      <div class="ers-betrag">${saved}</div>
    </div>
    <div class="ers-knoepfe">
      <button type="button" class="ghost small" data-ers="aendern">Ändern</button>
      <button type="button" class="ghost small" data-ers="loeschen">Löschen</button>
    </div>
    <form class="ers-form" hidden>
      <label>Liter <input name="liters" type="text" inputmode="decimal" value="${e.liters}" required></label>
      <label>Preis €/l <input name="price" type="text" inputmode="decimal" value="${e.price != null ? price3(e.price) : ''}" placeholder="z. B. 1,659"></label>
      <button type="submit" class="primary compact">Speichern</button>
    </form>
  </li>`;
}
