// Rechenteil für die Hofläden an der Route (ohne DOM, damit testbar).

// Welche Produkte der Einkaufsliste hat dieser Hof? Vermutete Produkte (aus dem Namen) zählen mit.
export function treffer(hof, liste) {
  return hof.produkte.filter((p) => liste.has(p.id)).map((p) => p.id);
}

// Wenige Stopps, die zusammen möglichst viel von der Liste abdecken (gierig: erst der Hof mit den meisten
// fehlenden Produkten, bei Gleichstand der mit dem kleineren Umweg; eingetragene Produkte vor vermuteten).
// Ergebnis: { stopps: [{ hof, produkte }], fehlt: [ids] }, Stopps in Fahrtrichtung.
export function einkaufsPlan(hoefe, liste, maxStopps = 3) {
  const offen = new Set(liste);
  const stopps = [];
  const genutzt = new Set();
  while (offen.size && stopps.length < maxStopps) {
    let best = null;
    for (const hof of hoefe) {
      if (genutzt.has(hof.id)) continue;
      const neu = hof.produkte.filter((p) => offen.has(p.id));
      if (!neu.length) continue;
      const score = neu.length * 10 + neu.filter((p) => p.sicher).length;
      if (!best || score > best.score || (score === best.score && hof.detourKm < best.hof.detourKm)) best = { hof, neu, score };
    }
    if (!best) break;
    genutzt.add(best.hof.id);
    best.neu.forEach((p) => offen.delete(p.id));
    stopps.push({ hof: best.hof, produkte: best.neu.map((p) => p.id) });
  }
  stopps.sort((a, b) => a.hof.routeKm - b.hof.routeKm);
  return { stopps, fehlt: [...offen] };
}

// Hofläden sortieren: mit Treffern aus der Liste zuerst (mehr Treffer, dann weniger Umweg), sonst Fahrtrichtung.
export function sortiere(hoefe, liste) {
  return [...hoefe].sort((a, b) => treffer(b, liste).length - treffer(a, liste).length || (liste.size ? a.detourKm - b.detourKm : a.routeKm - b.routeKm));
}

const TAGE_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const TAGE_DE = { Mo: 'Mo', Tu: 'Di', We: 'Mi', Th: 'Do', Fr: 'Fr', Sa: 'Sa', Su: 'So', PH: 'Feiertag' };

// OSM-Öffnungszeiten lesbar machen: „Mo-Fr 09:00-18:00; Su off“ → „Mo–Fr 09:00–18:00 · So zu“.
export function oeffnungDeutsch(oh) {
  if (!oh) return '';
  if (oh.trim() === '24/7') return 'rund um die Uhr';
  return oh
    .split(';')
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => r
      .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => TAGE_DE[d])
      .replace(/\b(off|closed)\b/gi, 'zu')
      .replace(/(\d)-(\d)/g, '$1–$2')
      .replace(/([A-Za-z])-([A-Za-z])/g, '$1–$2'))
    .join(' · ');
}

// Jetzt geöffnet? true/false, oder null, wenn die Angabe für eine sichere Aussage zu kompliziert ist
// (Monate, Feiertage als einzige Regel, Sonnenaufgang …). Unterstützt „Mo-Fr 08:00-18:00; Sa 08:00-12:00; Su off“.
export function offenJetzt(oh, now = new Date()) {
  if (!oh) return null;
  const text = oh.trim();
  if (text === '24/7') return true;
  const heute = TAGE_EN[now.getDay()];
  const minute = now.getHours() * 60 + now.getMinutes();
  let zeiten = null; // Zeitfenster für heute laut der letzten passenden Regel
  for (const raw of text.split(';')) {
    const regel = raw.trim();
    if (!regel) continue;
    const m = /^(?:((?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?(?:,(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)*)\s+)?(off|closed|\d\d:\d\d-\d\d:\d\d(?:,\s*\d\d:\d\d-\d\d:\d\d)*)$/.exec(regel);
    if (!m) return null;
    const [, tage, wann] = m;
    if (tage && !tageEnthalten(tage, heute)) continue;
    zeiten = /^(off|closed)$/.test(wann) ? [] : wann.split(',').map((z) => z.trim().split('-').map(minuten));
  }
  if (!zeiten) return false; // heute nicht genannt: geschlossen
  return zeiten.some(([von, bis]) => (bis > von ? minute >= von && minute < bis : minute >= von || minute < bis));
}

function minuten(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function tageEnthalten(tage, heute) {
  const idx = (d) => (TAGE_EN.indexOf(d) + 6) % 7; // Mo = 0 … So = 6
  return tage.split(',').some((teil) => {
    if (teil === 'PH') return false;
    const [a, b] = teil.split('-');
    if (!b) return a === heute;
    const h = idx(heute);
    const [s, e] = [idx(a), idx(b)];
    return s <= e ? h >= s && h <= e : h >= s || h <= e;
  });
}
