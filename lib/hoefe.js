// Hofläden, die sich selbst eintragen. Ablauf wie bei der Wunschbox:
//  1. Der Hof trägt sich ohne Konto ein und bekommt einmalig einen geheimen Bearbeitungslink.
//  2. Besteht er die automatische Prüfung (parseHof: Pflichtfelder, Wortfilter, Links), ist er sofort öffentlich.
//     Der Hof pflegt alles selbst, auch Änderungen gelten sofort. Der Betreiber wird nur benachrichtigt.
//  3. Angeschaut werden nur Sonderfälle (Status „pruefung“ oder ein Entwurf): gleicher Name am gleichen Ort wie ein
//     anderer Hof, mehrfach gemeldete Einträge und Höfe, die der Betreiber ausgeblendet hatte.
// Speicher: KV-Binding ALARME. "hof:<id>" = ganzer Eintrag (Metadaten für die Admin-Liste),
// "hoefe:index" = alle freigeschalteten Höfe in öffentlicher Form, damit die Routensuche nur einen Lesezugriff braucht.
import { PRODUKTE } from '../public/hof-produkte.js';
import { pruefeSortiment } from '../public/hof-tabelle.js';
import { pruefeSpecials, nichtAbgelaufen } from '../public/hof-specials.js';
import { pruefeFeste, festeNichtVorbei } from '../public/hof-feste.js';
import { EINTRAG_ARTEN } from '../public/hof-arten.js';
import { pruefeMaerkte } from '../public/hof-maerkte.js';
import { haversineKm } from './geo.js';
import { sha, newId } from './wuensche.js';
import { emailAus, profilUrl } from '../public/hof-kontakt.js';
import { planGueltig } from '../public/oeffnung-core.js';
import { pruefeAusnahmen } from '../public/ausnahmen.js';
import { zahlartenAus, ZAHLUNG_HINWEIS_MAX } from '../public/zahlung.js';
import { osmAus } from '../public/hof-vorhanden.js';
import { LINK, pruefeTexte, unerlaubtesWort } from '../public/wortfilter.js';
import { meldungenLoeschen } from './hof-meldungen.js';
import { bestaetigungPruefen } from './hof-bestaetigung.js';

export const NAME_MAX = 80;
export const TEXT_MAX = 300;
export const MEHR_MAX = 200;
export const ZEITEN_MAX = 120;
export const LIMIT_PRO_TAG = 3; // neue Einträge pro Anschluss (IP) und Tag
export const LIMIT_GESAMT = 40; // neue Einträge am Tag insgesamt, damit niemand die Prüfliste flutet
export const AENDERUNGEN_PRO_TAG = 40; // Speichern pro Hof und Tag
export const STATUS = ['pruefung', 'aktiv', 'abgelehnt'];
export const ARTEN = EINTRAG_ARTEN;
export const INDEX_KEY = 'hoefe:index';
// Doppelte vermeiden (nur bestätigte Höfe, siehe hof-bestaetigung.js; sonst ließen sich fremde Höfe ersetzen): Ein OSM-Eintrag fällt weg, wenn ihn ein eingetragener Hof übernommen hat (daten.osm, „Ist das dein Hof?“),
// wenn er so nah liegt, dass es fast sicher derselbe ist, oder wenn er in der Nähe denselben Namen trägt.
export const DUBLETTE_KM = 0.15;
export const DUBLETTE_NAME_KM = 3;
export const DUBLETTE_OSM_KM = 10; // weiter weg gilt die Verknüpfung nicht, damit niemand fremde Höfe verschwinden lässt
const ALLERWELT = /^(der|unser)?(hof|bauern|land)?(laden|hof|automat|markt|verkauf)$|^(milch|eier|kartoffel|regio)(tankstelle|automat|hof|laden)$/;
const nameKurz = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
// Grob Deutschland mit Grenzregionen (NL, BE, LU, AT, CH, DK, PL, CZ).
const BOX = { latMin: 47, latMax: 55.5, lngMin: 2.5, lngMax: 15.5 };

const PRODUKT_IDS = new Set(PRODUKTE.map((p) => p.id));

const clean = (s, max) => String(s ?? '')
  .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
  .replace(/[ \t]+/g, ' ')
  .replace(/\n{3,}/g, '\n\n')
  .trim()
  .slice(0, max);
const zeile = (s, max) => clean(s, max).replace(/\n/g, ' ');

export function safeWebsite(u) {
  const s = zeile(u, 200);
  if (!s) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (!['https:', 'http:'].includes(url.protocol) || !url.hostname.includes('.')) return null;
    return url.href;
  } catch {
    return null;
  }
}

// Prüft das Formular. Liefert { value: { daten, email } } oder { error }.
// `daten` ist alles, was später öffentlich zu sehen ist (auch `kontaktmail`); `email` sieht nur der Betreiber.
export function parseHof(body) {
  if (body?.fax) return { error: 'Abgelehnt.' }; // verstecktes Feld: nur Spam-Bots füllen es aus
  const name = zeile(body?.name, NAME_MAX);
  if (name.length < 3) return { error: 'Bitte gib den Namen deines Betriebs an.' };
  const art = ARTEN.includes(body?.art) ? body.art : 'hofladen';
  const strasse = zeile(body?.strasse, 80);
  const plz = zeile(body?.plz, 10);
  const ort = zeile(body?.ort, 60);
  if (ort.length < 2) return { error: 'Bitte gib den Ort an.' };
  if (plz && !/^\d{4,5}( ?[A-Z]{2})?$/i.test(plz)) return { error: 'Die Postleitzahl sieht nicht richtig aus.' };
  const lat = Number(body?.lat);
  const lng = Number(body?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { error: 'Bitte setz die Lage deines Betriebs auf der Karte.' };
  if (lat < BOX.latMin || lat > BOX.latMax || lng < BOX.lngMin || lng > BOX.lngMax) {
    return { error: 'Der Punkt liegt außerhalb von Deutschland und den Nachbarregionen.' };
  }
  // Produkt-Tabelle (hochgeladen oder im Formular gepflegt). Ihre Kategorien zählen als angekreuzte Produkte.
  const { sortiment, fehler } = pruefeSortiment(body?.sortiment);
  if (fehler.length) return { error: fehler[0] };
  const angekreuzt = Array.isArray(body?.produkte) ? body.produkte : [];
  const produkte = [...new Set([...angekreuzt, ...sortiment.map((r) => r.kategorie)])].filter((id) => PRODUKT_IDS.has(id));
  const mehr = zeile(body?.mehr, MEHR_MAX);
  if (!produkte.length && !mehr && !sortiment.length) return { error: 'Kreuz bitte mindestens ein Produkt an oder schreib, was es bei dir gibt.' };
  const beschreibung = clean(body?.beschreibung, TEXT_MAX);
  const oeffnungszeiten = zeile(body?.oeffnungszeiten, ZEITEN_MAX);
  // Wochenplan aus dem Formular (OSM-Format, siehe oeffnung-core.js). Daneben bleibt Platz für einen Hinweis.
  const oeffnungsplan = typeof body?.oeffnungsplan === 'string' ? body.oeffnungsplan.trim() : '';
  if (!planGueltig(oeffnungsplan)) return { error: 'Die Öffnungszeiten konnten nicht gelesen werden. Bitte im Wochenplan neu eintragen.' };
  // Betriebsferien und Sonderzeiten gehen dem Wochenplan vor.
  const au = pruefeAusnahmen(body?.ausnahmen);
  if (au.error) return { error: au.error };
  const zahlung = zahlartenAus(body?.zahlung);
  const zahlungHinweis = zeile(body?.zahlungHinweis, ZAHLUNG_HINWEIS_MAX);
  const textFehler = pruefeTexte([name, strasse, ort, mehr, beschreibung, oeffnungszeiten, zahlungHinweis, ...sortiment.flatMap((r) => [r.produkt, r.einheit, r.hinweis])]);
  if (textFehler) return { error: textFehler };
  const website = safeWebsite(body?.website);
  if (website === null) return { error: 'Die Webseite sieht nicht wie eine Internetadresse aus.' };
  if (unerlaubtesWort(website)) return { error: 'Diese Webseite können wir nicht verlinken.' };
  const facebook = profilUrl('facebook', zeile(body?.facebook, 300));
  if (facebook === null) return { error: 'Den Facebook-Link erkennen wir nicht. Öffne deine Seite bei Facebook und kopiere ihre Adresse, zum Beispiel facebook.com/dein-betrieb.' };
  const instagram = profilUrl('instagram', zeile(body?.instagram, 300));
  if (instagram === null) return { error: 'Den Instagram-Namen erkennen wir nicht. Gib ihn so an: @dein_betrieb. Oder kopiere den Link zu deinem Profil.' };
  if (unerlaubtesWort(decodeURIComponent(`${facebook} ${instagram}`))) return { error: 'Dieses Facebook- oder Instagram-Profil können wir nicht verlinken.' };
  const telefon = zeile(body?.telefon, 30);
  if (telefon && !/^[+\d][\d\s/()-]{4,}$/.test(telefon)) return { error: 'Die Telefonnummer bitte nur mit Ziffern, Leerzeichen, + / ( ) -.' };
  const email = zeile(body?.email, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return { error: 'Bitte gib eine E-Mail-Adresse für Rückfragen an. Sie wird nicht angezeigt.' };
  // Freiwillig und öffentlich, anders als die Adresse für Rückfragen.
  const kontaktmail = zeile(body?.kontaktmail, 120);
  if (kontaktmail && !emailAus(kontaktmail)) return { error: 'Die öffentliche E-Mail-Adresse sieht nicht richtig aus.' };
  if (body?.zustimmung !== true) return { error: 'Bitte bestätige die Bedingungen für Erzeuger.' };
  // Saison-Specials stehen neben den Daten, weil sie einzeln angehalten werden können (sofortPause).
  const sp = pruefeSpecials(body?.specials);
  if (sp.error) return { error: sp.error };
  // Hoffeste und Veranstaltungen gelten ebenso sofort (Termine, keine Hofdaten).
  const fe = pruefeFeste(body?.feste);
  if (fe.error) return { error: fe.error };
  const ma = pruefeMaerkte(body?.maerkte);
  if (ma.error) return { error: ma.error };
  return {
    value: {
      email,
      specials: sp.specials,
      feste: fe.feste,
      daten: {
        name, art, bio: body?.bio === true, strasse, plz, ort,
        lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5,
        produkte, mehr, sortiment, beschreibung, oeffnungszeiten, oeffnungsplan, website, telefon,
        ...(au.ausnahmen.length ? { ausnahmen: au.ausnahmen } : {}),
        ...(zahlung.length ? { zahlung } : {}),
        ...(zahlungHinweis ? { zahlungHinweis } : {}),
        ...(ma.maerkte.length ? { maerkte: ma.maerkte } : {}),
        ...(osmAus(body?.osm) ? { osm: osmAus(body.osm) } : {}),
        ...(kontaktmail ? { kontaktmail: emailAus(kontaktmail) } : {}),
        ...(facebook ? { facebook } : {}),
        ...(instagram ? { instagram } : {}),
      },
    },
  };
}

// Bearbeitungslink: "<id>.<geheim>". Gespeichert wird nur ein Hash des Geheimnisses.
export function newGeheim() {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const geheimHash = (geheim) => sha(`hof|${geheim}`);
export function parseSchluessel(s) {
  const m = /^([0-9a-z]{6,20})\.([0-9a-f]{32})$/.exec(String(s || ''));
  return m ? { id: m[1], geheim: m[2] } : null;
}
export const isHofId = (v) => typeof v === 'string' && /^[0-9a-z]{6,20}$/.test(v);

// Gibt es an diesem Ort schon einen öffentlichen Hof mit diesem Namen oder demselben Karteneintrag? Dann ist er vielleicht doppelt,
// oder jemand gibt sich als der Hof aus.
const namensschluessel = (d) => `${d.name}|${d.ort}`.toLowerCase().replace(/[^a-z0-9äöüß|]/g, '');
export const istDoppelt = (index, daten, id = null) => index.some((x) => x.id !== id
  && (namensschluessel(x) === namensschluessel(daten) || Boolean(daten.osm && x.osm === daten.osm)));
export const GRUND_DOPPELT = 'Diesen Betrieb hat hier anscheinend schon jemand eingetragen. Wir schauen kurz nach und melden uns bei dir.';
export const GRUND_GEMELDET = 'Nutzer haben deinen Eintrag gemeldet. Wir schauen kurz nach, solange ist er nicht zu sehen.';

// `ungeprueft`: Der Betreiber hat den Hof noch nie bestätigt. Nur solche Höfe können Meldungen ganz ausblenden.
export async function neuerHof({ daten, email, specials = [], feste = [] }, { doppelt = false, now = new Date().toISOString() } = {}) {
  const geheim = newGeheim();
  const hof = {
    id: newId(), status: doppelt ? 'pruefung' : 'aktiv', ungeprueft: true, daten, specials, feste, entwurf: null, email, grund: doppelt ? GRUND_DOPPELT : '',
    schluessel: await geheimHash(geheim), createdAt: now, updatedAt: now,
  };
  return { hof, schluessel: `${hof.id}.${geheim}` };
}

// Was der Hof selbst über den Bearbeitungslink sieht.
export const fuerBesitzer = (h) => ({ id: h.id, status: h.status, daten: h.daten, specials: h.specials || [], feste: h.feste || [], sofortPause: Boolean(h.sofortPause), druckanfrage: h.druckanfrage || null, bestaetigt: h.bestaetigt || null, webFund: h.webFund || null, entwurf: h.entwurf, grund: h.grund || '', email: h.email, createdAt: h.createdAt, updatedAt: h.updatedAt });
// Was der Betreiber sieht (alles außer dem Schlüssel-Hash).
export const fuerAdmin = (h) => { const { schluessel, ...rest } = h; return rest; };
// Was alle sehen: nur die Daten der freigegebenen Fassung, ohne E-Mail, dazu die noch nicht abgelaufenen Specials.
// Sind Specials und Termine angehalten (nach Meldungen oder vom Betreiber), fehlen sie überall in der App.
export const oeffentlich = (h) => ({
  id: h.id, ...h.daten,
  bestaetigt: Boolean(h.bestaetigt),
  specials: h.sofortPause ? [] : nichtAbgelaufen(h.specials),
  feste: h.sofortPause ? [] : festeNichtVorbei(h.feste),
});
// Die sofort sichtbaren Inhalte als Text: merkt sich, welchen Stand der Betreiber geprüft hat.
export const sofortStand = (h) => JSON.stringify([h.specials || [], h.feste || []]);

// Zählt das Speichern je Hof und Tag im Eintrag selbst mit. Liefert den neuen Zähler oder null, wenn es für heute reicht.
export function naechsteAenderung(h, now = new Date()) {
  const tag = now.toISOString().slice(0, 10);
  const n = h.aenderungen?.tag === tag ? h.aenderungen.n : 0;
  return n >= AENDERUNGEN_PRO_TAG ? null : { tag, n: n + 1 };
}

// Nach dem Speichern: neue Daten einsetzen und prüfen, ob die Bestätigung noch zu ihnen passt.
export const mitDaten = (hof, neu) => {
  const h = bestaetigungPruefen({ ...hof, ...neu });
  return h.webFund && h.daten.website !== hof.daten.website ? { ...h, webFund: null } : h;
};

// Was beim Speichern durch den Hof mit seinen Daten passiert. Normalfall: Die neue Fassung ist sofort sichtbar.
export function datenUebernehmen(hof, daten, index) {
  if (hof.status === 'aktiv') {
    // Nennt sich ein Hof um wie ein anderer, wartet die neue Fassung als Entwurf.
    if (istDoppelt(index, daten, hof.id) && !istDoppelt(index, hof.daten, hof.id)) return { entwurf: daten };
    return { daten, entwurf: null, grund: '' };
  }
  // Ausgeblendete Höfe kommen nicht von selbst zurück, sonst wäre das Ausblenden wirkungslos.
  return { daten, entwurf: null, status: 'pruefung', grund: hof.status === 'pruefung' ? hof.grund : '' };
}

// ---------- Speicher ----------

const meta = (h) => ({ n: h.daten.name.slice(0, 80), o: h.daten.ort.slice(0, 60), s: h.status, e: h.entwurf ? 1 : 0, k: nichtAbgelaufen(h.specials).length, f: festeNichtVorbei(h.feste).length, d: h.druckanfrage?.offen ? 1 : 0, da: h.druckanfrage?.offen ? h.druckanfrage.am : '', p: h.sofortPause ? 1 : 0, b: h.bestaetigt ? 1 : 0, w: h.webFund ? 1 : 0, r: h.daten.sortiment?.length || 0, c: h.createdAt, u: h.updatedAt });

export async function loadHof(store, id) {
  return store.get(`hof:${id}`, 'json');
}

export async function saveHof(store, h) {
  await store.put(`hof:${h.id}`, JSON.stringify(h), { metadata: meta(h) });
  await indexAktualisieren(store, h);
}

export async function deleteHof(store, h) {
  await store.delete(`hof:${h.id}`);
  await store.delete(`qrzahl:${h.id}`);
  await meldungenLoeschen(store, h.id);
  await indexAktualisieren(store, { ...h, status: 'geloescht' });
}

export async function loadIndex(store) {
  return (await store.get(INDEX_KEY, 'json')) || [];
}

// Hält die öffentliche Liste aktuell: freigeschaltete Höfe rein (mit der freigegebenen Fassung), alle anderen raus.
async function indexAktualisieren(store, h) {
  const alt = await loadIndex(store);
  const ohne = alt.filter((x) => x.id !== h.id);
  const neu = h.status === 'aktiv' ? [...ohne, oeffentlich(h)] : ohne;
  if (neu.length !== alt.length || h.status === 'aktiv') await store.put(INDEX_KEY, JSON.stringify(neu));
}

export async function listHoefe(store) {
  const out = [];
  let cursor;
  do {
    const page = await store.list({ prefix: 'hof:', cursor });
    for (const k of page.keys) {
      if (k.metadata) out.push({ id: k.name.slice(4), name: k.metadata.n, ort: k.metadata.o, status: k.metadata.s, entwurf: Boolean(k.metadata.e), specials: k.metadata.k || 0, feste: k.metadata.f || 0, druck: Boolean(k.metadata.d), druckAm: k.metadata.da || '', preise: k.metadata.r || 0, sofortPause: Boolean(k.metadata.p), bestaetigt: Boolean(k.metadata.b), webFund: Boolean(k.metadata.w), createdAt: k.metadata.c, updatedAt: k.metadata.u });
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

// ---------- In die Hofladen-Suche einmischen ----------

// Eingetragene Höfe als „Overpass-Element“, damit parseHoflaeden sie wie OSM-Höfe behandelt.
export function alsElement(h) {
  return { type: 'eigen', id: h.id, lat: h.lat, lon: h.lng, eigen: h, tags: {} };
}

// Eingetragene Höfe höchstens `radiusKm` (Luftlinie) von einem der Punkte entfernt.
export function hoefeNahe(index, coords, radiusKm) {
  if (!index.length || !coords.length) return [];
  let [latMin, latMax, lngMin, lngMax] = [90, -90, 180, -180];
  for (const [lng, lat] of coords) {
    latMin = Math.min(latMin, lat); latMax = Math.max(latMax, lat);
    lngMin = Math.min(lngMin, lng); lngMax = Math.max(lngMax, lng);
  }
  const dLat = radiusKm / 111;
  const dLng = radiusKm / (111 * Math.cos(((latMin + latMax) / 2) * (Math.PI / 180)));
  return index.filter((h) => h.lat >= latMin - dLat && h.lat <= latMax + dLat && h.lng >= lngMin - dLng && h.lng <= lngMax + dLng
    && coords.some((c) => haversineKm([h.lng, h.lat], c) <= radiusKm));
}

// OSM-Elemente plus eingetragene Höfe `eigene`; OSM-Einträge desselben Hofs fallen weg (siehe DUBLETTE_KM).
// `index` = alle eingetragenen Höfe: Auch wenn der Hof selbst knapp außerhalb der Suche liegt, soll sein alter Eintrag nicht auftauchen.
// Unbestätigte Höfe stehen neben dem Karteneintrag, ersetzen ihn aber nicht.
export function zusammenfuehren(osmElemente, eigene, index = eigene) {
  const alle = index.filter((h) => h.bestaetigt);
  const verknuepft = new Map(alle.filter((h) => h.osm).map((h) => [h.osm, h]));
  const doppelt = (el) => {
    if (typeof el.lat !== 'number') return false;
    const km = (h) => haversineKm([h.lng, h.lat], [el.lon, el.lat]);
    const v = verknuepft.get(`${el.type}-${el.id}`);
    if (v && km(v) <= DUBLETTE_OSM_KM) return true;
    const name = nameKurz(el.tags?.name);
    const eigenName = name.length >= 5 && !ALLERWELT.test(name) ? name : null;
    return alle.some((h) => {
      if (Math.abs(h.lat - el.lat) > 0.05) return false;
      const d = km(h);
      return d <= DUBLETTE_KM || (d <= DUBLETTE_NAME_KM && eigenName && nameKurz(h.name) === eigenName);
    });
  };
  return [...eigene.map(alsElement), ...osmElemente.filter((el) => !doppelt(el))];
}

// Lädt die freigeschalteten Höfe. Ohne KV-Speicher (oder bei einem Fehler) geht die Suche einfach ohne sie weiter.
export async function eingetrageneHoefe(env) {
  try {
    if (!env?.ALARME) return [];
    return await loadIndex(env.ALARME);
  } catch {
    return [];
  }
}

// ---------- Anfrage „Aufsteller drucken lassen“ ----------
// Vorerst nur eine Anfrage an den Betreiber (keine Bezahlung). Er sieht sie im Reiter „Betrieb“ und meldet sich per E-Mail.
export const DRUCK_ARTEN = { aufsteller: 'Tischaufsteller', aufkleber: 'Aufkleber', schild: 'Wetterfestes Schild (A4)', paket: 'Starterpaket (Schild, Aufsteller, Aufkleber)' };
export function parseDruckanfrage(roh, now = new Date().toISOString()) {
  const was = DRUCK_ARTEN[roh?.was] ? roh.was : null;
  if (!was) return { error: 'Bitte wähle aus, was gedruckt werden soll.' };
  const anzahl = Math.round(Number(roh?.anzahl));
  if (!Number.isFinite(anzahl) || anzahl < 1 || anzahl > 500) return { error: 'Bitte gib eine Stückzahl zwischen 1 und 500 an.' };
  const hinweis = zeile(roh?.hinweis, 300);
  if (LINK.test(hinweis)) return { error: 'Bitte keine Links in den Hinweis.' };
  if (unerlaubtesWort(hinweis)) return { error: 'Bitte formuliere den Hinweis freundlicher.' };
  return { value: { was, anzahl, hinweis, am: now, offen: true } };
}
