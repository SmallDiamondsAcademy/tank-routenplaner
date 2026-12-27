// Preis ohne Vertrag und frei/belegt für die Ladestopps. Kommt über unseren Server von MobiData BW (lib/ladepreise.js).
// Fehlt etwas oder ist es unklar, steht das genau so da: Ein falscher Preis ist schlimmer als keiner.
const FRISCH_MS = 15 * 60000;

/** Holt die Meldungen zu den Säulen und hängt sie als `info` an. Fehler sind kein Drama: Dann fehlt nur diese Zeile. */
export async function ladeInfos(saeulen) {
  if (!saeulen.length) return false;
  try {
    const res = await fetch('/api/ladepreise', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ saeulen: saeulen.slice(0, 12).map(({ id, lat, lng, kw, brand }) => ({ id, lat, lng, kw, brand: String(brand || '').slice(0, 200) })) }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return false;
    const daten = await res.json();
    for (const s of saeulen) {
      const neu = daten.saeulen?.[s.id];
      // Bei einem Teilausfall bleibt die alte Meldung stehen, sie trägt ja ihre Uhrzeit.
      if (neu || !daten.partial) s.info = neu || null;
    }
    return true;
  } catch {
    return false;
  }
}

const euro = (ct) => (ct / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const uhr = (iso) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const tag = (iso) => iso.split('-').reverse().join('.');

/** „2 von 4 frei“, „alle 4 belegt“ … oder null, wenn unbekannt oder älter als eine Viertelstunde. */
export function statusText(info, jetzt = Date.now()) {
  const s = info?.status;
  if (!s || jetzt - Date.parse(info.stand) > FRISCH_MS) return null;
  if (s.frei) return `${s.frei} von ${s.gesamt} frei`;
  if (s.gestoert === s.gesamt) return 'zurzeit außer Betrieb';
  return s.gesamt === 1 ? 'belegt' : s.gestoert ? `keine frei, ${s.gestoert} von ${s.gesamt} außer Betrieb` : `alle ${s.gesamt} belegt`;
}

export const nichtsFrei = (info, jetzt) => !!statusText(info, jetzt) && !info.status.frei;

export const preisText = (info) => (info?.preis ? `${euro(info.preis.ct)} € je kWh` : null);

/** Kosten in Cent für kWh, ohne Standgebühr. */
export const kostenCent = (preis, kwh) => preis.ct * kwh + preis.start;

function gebuehrText({ gebuehr }) {
  if (!gebuehr) return '';
  const ct = gebuehr.ct.toLocaleString('de-DE');
  return gebuehr.abMin ? `Ab ${gebuehr.abMin} Minuten kann eine Standgebühr von ${ct} Cent je Minute dazukommen.` : `Dazu kommen ${ct} Cent je Minute.`;
}

/** Zeilen unter einem Ladestopp (HTML). `esc` macht fremden Text sicher. */
export function infoHtml(stopp, esc) {
  const { info } = stopp;
  if (info === undefined) return '';
  const status = statusText(info);
  const p = info?.preis;
  const zeilen = [];
  if (status) zeilen.push(`<span class="${info.status.frei ? 'good' : 'bad'}"><strong>Gerade ${status}</strong></span> <span class="meta small">(${uhr(info.stand)} Uhr)</span>`);
  if (p) {
    zeilen.push(`<strong>${preisText(info)}</strong> ohne Vertrag, zusammen etwa ${Math.round(kostenCent(p, stopp.kwh) / 100)} €${p.start ? ` mit ${euro(p.start)} € Startgebühr` : ''}`);
    zeilen.push(`<span class="meta small">${gebuehrText(p)} Preis vom ${tag(p.am)}, gemeldet für ${esc(info.name || stopp.brand)}.</span>`);
  } else zeilen.push('<span class="meta small">Preis nicht bekannt. Bitte an der Säule oder in deiner Lade-App prüfen.</span>');
  return `<div class="lade-info">${zeilen.join('<br>')}</div>`;
}

export const PREIS_HINWEIS = 'Preise ohne Vertrag und frei/belegt: Meldungen der Betreiber über <a href="https://mobidata-bw.de/" target="_blank" rel="noopener">MobiData BW</a>, unter anderem EnBW AG und Eco-Movement (<a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>), von uns zugeordnet und mit Mehrwertsteuer gerechnet, nur in Deutschland. Mit Ladekarte oder App gilt oft ein anderer Preis. Es zählt der Preis an der Säule.';
