// „Ist das dein Hof?“: findet Höfe, die schon aus OpenStreetMap auf der Karte sind. Übernimmt ein Hof seinen
// Karteneintrag, bleibt er fest damit verknüpft (`osm`), und der alte Eintrag verschwindet, egal wo die Nadel sitzt.
import { EINTRAG_ARTEN } from './hof-arten.js';
import { haversineKm } from './live-core.js';
import { oeffnungDeutsch } from './hof-core.js';
import { zahlartenAus } from './zahlung.js';
import { wocheAus, planAus } from './oeffnung-core.js';

export const OSM_ID = /^(node|way|relation)-\d{1,15}$/;
export const osmAus = (id) => { const s = String(id ?? '').replace(/^osm-/, ''); return OSM_ID.test(s) ? s : ''; };

// Bekannte Angaben eines Karteneintrags in der Form des Eintragsformulars.
export function alsFormular(h) {
  const w = wocheAus(h.oeffnungszeiten || '');
  const plan = w ? planAus(w.woche, { rund: w.rund }) : '';
  return {
    osm: osmAus(h.id),
    name: h.name || '',
    art: EINTRAG_ARTEN.includes(h.art) ? h.art : 'hofladen',
    bio: Boolean(h.bio),
    strasse: h.adresse || '',
    ort: h.ort || '',
    produkte: (h.produkte || []).map((p) => p.id),
    oeffnungsplan: plan,
    // Was nicht in den Wochenplan passt („nach Vereinbarung“), kommt lesbar ins Hinweisfeld.
    oeffnungszeiten: plan ? '' : oeffnungDeutsch(h.oeffnungszeiten || '').slice(0, 120),
    zahlung: zahlartenAus(h.zahlung?.arten),
    zahlungHinweis: h.zahlung?.hinweis || '',
    website: h.website || '',
    telefon: String(h.telefon || '').slice(0, 30),
    kontaktmail: h.email || '',
    lat: h.lat,
    lng: h.lng,
  };
}

// Höfe um einen Punkt, nächste zuerst. `maxKm` = echte Luftlinie zum Punkt.
export async function vorhandeneHoefe([lat, lng], maxKm) {
  const res = await fetch(`/api/hof-umkreis?lat=${lat}&lon=${lng}&km=${Math.max(3, Math.ceil(maxKm) + 1)}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'Die Karte antwortet gerade nicht.');
  return body.hoflaeden
    .map((h) => ({ ...h, km: haversineKm([lng, lat], [h.lng, h.lat]) }))
    .filter((h) => h.km <= maxKm)
    .sort((a, b) => a.km - b.km);
}
