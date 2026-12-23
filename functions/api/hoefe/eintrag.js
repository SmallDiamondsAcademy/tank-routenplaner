import { json, error, leseJson } from '../../../lib/http.js';
import { kv } from '../../../lib/alarm-store.js';
import { fail } from '../alarm/index.js';
import { parseSchluessel, geheimHash, loadHof, saveHof, deleteHof, parseHof, fuerBesitzer, datenUebernehmen, loadIndex, parseDruckanfrage, naechsteAenderung, mitDaten, istDoppelt, GRUND_DOPPELT, DRUCK_ARTEN } from '../../../lib/hoefe.js';
import { bestaetigen, naechstePruefung, webseitePruefen } from '../../../lib/hof-bestaetigung.js';
import { melde } from '../../../lib/betreiber.js';
import { zaehlerstand } from '../../../lib/hof-zaehler.js';
import { druckHtml, DRUCK_FORMATE } from '../../../lib/hof-seite.js';

// Für den Hof selbst, mit dem Schlüssel aus dem Bearbeitungslink im Header "x-hof-schluessel" ("<id>.<geheim>").
// GET  /api/hoefe/eintrag → eigener Eintrag mit Status (sichtbar, wird angeschaut, ausgeblendet)
//   dazu `scans`: wie oft die gedruckten QR-Codes gescannt wurden (anonym gezählt)
// GET  /api/hoefe/eintrag?druck=a4|aufsteller|aufkleber → fertige Druckvorlage (HTML)
// POST /api/hoefe/eintrag  Body: Formularfelder → Änderung speichern; { loeschen: true } → Eintrag löschen
//   { druckanfrage: { was, anzahl, hinweis } } → Anfrage „drucken lassen“ an den Betreiber
//   { webseitePruefen: true } → „Bestätigter Erzeuger“: sucht den Link zur Hof-Seite auf der Webseite des Hofs
//   Änderungen sind sofort sichtbar (Ausnahmen: siehe datenUebernehmen in lib/hoefe.js).

async function eigenerHof(request, env) {
  const s = parseSchluessel(request.headers.get('x-hof-schluessel'));
  if (!s) return { antwort: error('Der Bearbeitungslink ist unvollständig.', 401) };
  const store = kv(env);
  const hof = await loadHof(store, s.id);
  if (!hof || hof.schluessel !== await geheimHash(s.geheim)) {
    return { antwort: error('Diesen Eintrag gibt es nicht (mehr), oder der Link stimmt nicht.', 404) };
  }
  return { store, hof };
}

export async function onRequestGet({ request, env }) {
  try {
    const { antwort, hof, store } = await eigenerHof(request, env);
    if (antwort) return antwort;
    const druck = new URL(request.url).searchParams.get('druck');
    if (druck) {
      if (!DRUCK_FORMATE.includes(druck)) return error('Unbekannte Druckvorlage.');
      const h = { id: hof.id, ...(hof.status === 'aktiv' ? hof.daten : hof.entwurf || hof.daten) };
      return new Response(druckHtml(h, { origin: new URL(request.url).origin, format: druck }), {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    const scans = await zaehlerstand(store, hof.id).catch(() => null);
    return json({ hof: fuerBesitzer(hof), scans });
  } catch (err) {
    return fail(err);
  }
}

// Antwort: { hof, ergebnis: 'bestaetigt' | 'vormerken' | 'nein', text }
async function pruefeWebseite(context, store, alt) {
  if (alt.status === 'abgelehnt') return error('Dein Eintrag ist zurzeit ausgeblendet und kann nicht bestätigt werden.', 409);
  if (alt.bestaetigt) return json({ hof: fuerBesitzer(alt), ergebnis: 'bestaetigt', text: 'Dein Betrieb ist schon bestätigt.' });
  const pruefungen = naechstePruefung(alt);
  if (!pruefungen) return error('Für heute haben wir oft genug nachgesehen. Morgen geht es weiter.', 429);
  const r = await webseitePruefen(alt, { eigenerHost: new URL(context.request.url).hostname });
  // Der Abruf dauert ein paar Sekunden. Hat sich der Eintrag solange geändert, gilt das Ergebnis nicht für ihn.
  const hof = await loadHof(store, alt.id);
  if (!hof || JSON.stringify([hof.daten, hof.status]) !== JSON.stringify([alt.daten, alt.status])) return error('Dein Eintrag wurde gerade geändert. Bitte prüf noch einmal.', 409);
  let neu = { ...hof, pruefungen };
  let { ergebnis, text } = r;
  if (ergebnis !== 'nein') {
    const index = await loadIndex(store);
    const doppelt = istDoppelt(index, hof.daten, hof.id);
    // Gibt es dort schon einen bestätigten Hof, entscheidet der Betreiber.
    if (ergebnis === 'bestaetigt' && istDoppelt(index.filter((h) => h.bestaetigt), hof.daten, hof.id)) ergebnis = 'vormerken';
    const wer = `${hof.daten.name}, ${hof.daten.ort}`;
    if (ergebnis === 'bestaetigt') {
      neu = bestaetigen(neu, 'webseite');
      // Wartete der Hof nur, weil ihn schon jemand eingetragen hatte, ist das jetzt geklärt.
      if (hof.status === 'pruefung' && hof.grund === GRUND_DOPPELT) Object.assign(neu, { status: 'aktiv', grund: '' });
      text = 'Geschafft! Dein Betrieb hat jetzt das Häkchen „Bestätigter Erzeuger“.';
      await melde(context, { title: '✅ Hof hat sich bestätigt', body: `${wer}, über ${r.url}. ${doppelt ? 'Dort gibt es noch einen zweiten, unbestätigten Eintrag, schau bitte kurz.' : 'Du musst nichts tun.'}`, tag: `bestaetigt-${hof.id}` });
    } else {
      neu.webFund = { url: r.url, am: new Date().toISOString() };
      text = 'Wir haben den Link gefunden. Wir vergleichen die Webseite noch kurz mit deinem Betrieb, dann bekommst du das Häkchen.';
      if (!hof.webFund) await melde(context, { title: '🌐 Hof möchte bestätigt werden', body: `${wer}: Der Link steht auf ${r.url}. Passt die Webseite zum Hof?`, tag: `bestaetigt-${hof.id}` });
    }
  }
  await saveHof(store, neu);
  return json({ hof: fuerBesitzer(neu), ergebnis, text });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    const { antwort, hof, store } = await eigenerHof(request, env);
    if (antwort) return antwort;
    const body = await leseJson(request);
    if (body?.loeschen === true) {
      await deleteHof(store, hof);
      return json({ geloescht: true });
    }
    if (body?.webseitePruefen === true) return await pruefeWebseite(context, store, hof);
    const aenderungen = naechsteAenderung(hof);
    if (!aenderungen) return error('Für heute hast du deinen Eintrag oft genug geändert. Morgen geht es weiter.', 429);
    if (body?.druckanfrage) {
      const d = parseDruckanfrage(body.druckanfrage);
      if (d.error) return error(d.error);
      const neu = { ...hof, druckanfrage: d.value, aenderungen };
      await saveHof(store, neu);
      if (!hof.druckanfrage?.offen) {
        await melde(context, { title: '🖨 Neue Druck-Anfrage', body: `${hof.daten.name}, ${hof.daten.ort}: ${d.value.anzahl} × ${DRUCK_ARTEN[d.value.was]}.`, tag: `druck-${hof.id}` });
      }
      return json({ hof: fuerBesitzer(neu) });
    }
    const parsed = parseHof(body);
    if (parsed.error) return error(parsed.error);
    const neu = mitDaten(hof, {
      email: parsed.value.email, specials: parsed.value.specials, feste: parsed.value.feste, aenderungen, updatedAt: new Date().toISOString(),
      ...datenUebernehmen(hof, parsed.value.daten, await loadIndex(store)),
    });
    await saveHof(store, neu);
    // Nur Sonderfälle melden, normale Änderungen stehen in der täglichen Zusammenfassung.
    if ((neu.entwurf && !hof.entwurf) || (neu.status === 'pruefung' && hof.status === 'abgelehnt')) {
      await melde(context, { title: '🌾 Bitte kurz anschauen', body: `${hof.daten.name}, ${hof.daten.ort}: ${neu.entwurf ? 'Name oder Karteneintrag gehören dort schon einem anderen Hof.' : 'Der ausgeblendete Hof hat seinen Eintrag überarbeitet.'}`, tag: `hof-${hof.id}` });
    }
    return json({ hof: fuerBesitzer(neu) });
  } catch (err) {
    return fail(err);
  }
}
