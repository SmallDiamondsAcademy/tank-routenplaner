// „Deine Daten sichern“: alle App-Daten dieses Geräts als Datei speichern/teilen oder als Code kopieren
// und auf einem neuen Gerät wieder einspielen. Nichts geht dabei an unseren Server.
import { erstelleSicherung, dateiName, zuCode, lies, spieleEin, inhalt, geheimeKeys, GEHEIM, ADMIN_KEY, ZULETZT_KEY } from './sicherung-core.js';

const $ = (sel) => document.querySelector(sel);
const box = $('#sicherung');

const meldung = (text, fehler = false) => {
  const el = $('#sicherung-meldung');
  el.textContent = text;
  el.classList.toggle('error', fehler);
};

function appVersion() {
  const m = /Version (\d+)/.exec($('#app-version')?.textContent || '');
  return m ? Number(m[1]) : null;
}

function zeigeStand() {
  let am = null;
  try { am = localStorage.getItem(ZULETZT_KEY); } catch { /* privater Modus */ }
  const d = am ? new Date(am) : null;
  $('#sicherung-stand').textContent = d && !Number.isNaN(d.getTime())
    ? `Letzte Sicherung: ${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}`
    : 'Noch keine Sicherung gespeichert.';

  let geheim = [];
  try { geheim = geheimeKeys(); } catch { /* privater Modus */ }
  $('#sicherung-admin').hidden = !geheim.includes(ADMIN_KEY);
  const persoenlich = geheim.filter((k) => k !== ADMIN_KEY || $('#sicherung-mit-admin').checked).map((k) => GEHEIM[k]);
  const warn = $('#sicherung-geheim');
  warn.hidden = !persoenlich.length;
  warn.textContent = persoenlich.length
    ? `Die Sicherung enthält deinen ${persoenlich.join(' und deinen ')}. Gib sie deshalb nicht an andere weiter.`
    : '';
}

function gemacht() {
  try { localStorage.setItem(ZULETZT_KEY, new Date().toISOString()); } catch { /* privater Modus */ }
  zeigeStand();
}

function sicherung() {
  return erstelleSicherung(localStorage, { mitAdmin: $('#sicherung-mit-admin').checked, version: appVersion() });
}

async function speichern() {
  meldung('');
  let s;
  try { s = sicherung(); } catch { meldung('Dieser Browser erlaubt hier keinen Speicherzugriff (privater Modus?).', true); return; }
  if (!Object.keys(s.daten).length) { meldung('Auf diesem Gerät ist noch nichts gespeichert, das sich sichern ließe.'); return; }
  const name = dateiName();
  const text = JSON.stringify(s, null, 1);
  const file = new File([text], name, { type: 'application/json' });
  // Am Handy: Teilen-Menü (Dateien sichern, iCloud, Drive, Mail an sich selbst …). Sonst normaler Download.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Tankplaner-Sicherung' });
      gemacht();
      meldung('Sicherung weitergegeben. Leg sie an einem Ort ab, an den du auch vom neuen Handy kommst.');
      return;
    } catch (e) {
      if (e?.name === 'AbortError') { meldung('Abgebrochen, keine Sicherung gespeichert.'); return; }
      // Teilen klappte nicht: Download versuchen.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  gemacht();
  meldung(`Gespeichert als „${name}“ (im Download-Ordner).`);
}

function einspielen(text) {
  const { sicherung: s, fehler } = lies(text);
  if (fehler) { meldung(fehler, true); return; }
  const vom = new Date(s.erstellt);
  const datum = Number.isNaN(vom.getTime()) ? '' : ` vom ${vom.toLocaleDateString('de-DE')}`;
  const frage = `Sicherung${datum} einspielen?\n\nEnthalten: ${inhalt(s).join(', ')}.\n\n`
    + 'Was schon auf diesem Gerät ist, bleibt erhalten; Tankvorgänge und Listen werden zusammengeführt. Einstellungen kommen aus der Sicherung.';
  if (!confirm(frage)) { meldung('Nichts geändert.'); return; }
  let zahl;
  try { zahl = spieleEin(s); } catch { meldung('Konnte nicht speichern: Speicher voll oder privater Modus.', true); return; }
  meldung(`Fertig: ${zahl.uebernommen} Einträge übernommen${zahl.tankvorgaenge ? `, jetzt ${zahl.tankvorgaenge} Tankvorgänge` : ''}. Die App lädt neu …`);
  setTimeout(() => location.reload(), 1500);
}

if (box) {
  zeigeStand();
  $('#sicherung-mit-admin').addEventListener('change', zeigeStand);
  $('#sicherung-speichern').addEventListener('click', speichern);
  $('#sicherung-laden').addEventListener('click', () => $('#sicherung-datei').click());
  $('#sicherung-datei').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 2_000_000) { meldung('Die Datei ist zu groß für eine Tankplaner-Sicherung.', true); return; }
    einspielen(await f.text());
  });
  $('#sicherung-kopieren').addEventListener('click', async () => {
    let code;
    try { code = zuCode(sicherung()); } catch { meldung('Kein Speicherzugriff (privater Modus?).', true); return; }
    try {
      await navigator.clipboard.writeText(code);
      gemacht();
      meldung('Code kopiert. Schick ihn dir selbst (Notiz, Mail) und füg ihn auf dem neuen Gerät unten ein.');
    } catch {
      $('#sicherung-code').value = code;
      $('#sicherung-code').select();
      meldung('Kopieren nicht erlaubt: Der Code steht unten im Feld, bitte selbst kopieren.');
    }
  });
  $('#sicherung-code-laden').addEventListener('click', () => einspielen($('#sicherung-code').value));
}
