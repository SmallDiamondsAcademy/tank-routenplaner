// Verkehrsmeldungen: reine Rechenlogik ohne Browser-Abhängigkeiten (auch in Node testbar).
// Koordinaten sind [lon, lat].

const toRad = (d) => (d * Math.PI) / 180;
function km([lon1, lat1], [lon2, lat2]) {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

// Straßennamen aus den Abbiegehinweisen, damit der Server weiß, welche Autobahnen die Route fährt.
export function roadNames(steps = []) {
  return [...new Set((steps || []).map((s) => s.name).filter(Boolean))].slice(0, 300);
}

// „A40“ → „A 40“ (so steht es auf den Schildern und klingt in der Ansage richtig).
export function roadLabel(road) {
  return road ? road.replace(/^A(\d+)$/, 'A $1') : '';
}

// Lohnt es sich, deswegen eine Ausweichroute zu suchen? Sperrungen immer, Staus ab 5 Minuten
// Verzögerung oder bei stehendem Verkehr ohne Angabe zur Verzögerung.
export function significant(m) {
  if (!m) return false;
  if (m.kind === 'sperrung') return true;
  if (m.kind !== 'stau') return false;
  if (m.delayMin != null) return m.delayMin >= 5;
  return m.what === 'Stehender Verkehr' || m.what === 'Stau';
}

// Wie wichtig ist eine Meldung für die Sprachansage? 'stau-gross' (Sperrung, ab 15 Minuten Verzögerung
// oder stehender Verkehr ohne Zeitangabe), 'stau' (spürbar, ab 5 Minuten) oder null (nur auf dem Bildschirm).
export function voiceKind(m) {
  if (!significant(m)) return null;
  if (m.kind === 'sperrung') return 'stau-gross';
  if (m.delayMin != null) return m.delayMin >= 15 ? 'stau-gross' : 'stau';
  return m.what === 'Stehender Verkehr' ? 'stau-gross' : 'stau';
}

// Stellen, die die Ausweichroute umfahren soll. Nicht direkt an Start, Ziel oder Tankstelle
// (dort kann die Route nicht ausweichen), höchstens 3.
export function avoidPoints(messages, keepClear = [], { fromKm = 0 } = {}) {
  return messages
    .filter((m) => significant(m) && m.at && m.km >= fromKm)
    .filter((m) => keepClear.every((p) => !p || km(p, m.at) > 1.5))
    .slice(0, 3)
    .map((m) => m.at);
}

// Summe der bekannten Verzögerungen (Minuten) der Meldungen, die umfahren werden.
export function delaySum(messages) {
  return messages.filter(significant).reduce((sum, m) => sum + (m.delayMin || 0), 0);
}

// Mindestens so viele Minuten muss eine Ausweichroute sparen, damit die App sie empfiehlt.
// Kleinere Gewinne gehen im Alltag unter (Ampeln, Abfahrten, Schätzfehler der Stau-Angabe).
export const MIN_SAVE_MIN = 10;
// Zeitwert wie bei der Routenwahl: 12 € pro Stunde = 20 ct pro Minute.
export const ZEITWERT_EUR_MIN = 0.2;

const round2 = (n) => Math.round(n * 100) / 100;

// Vergleich: bisherige Route (Fahrzeit ohne Stau + Verzögerung) gegen Ausweichroute.
// Liefert { saveMin, worth, unknown, extraKm, extraEur, netEur, reason }.
//  - Sperrung: immer ausweichen (Mehrkosten werden trotzdem genannt).
//  - Verzögerung unbekannt: nicht empfehlen (nur anzeigen), weil kein echter Gewinn belegt ist.
//  - Verzögerung bekannt: nur empfehlen, wenn es mindestens `minSave` Minuten spart UND der Zeitgewinn
//    (Minuten × 20 ct) mehr wert ist als der zusätzliche Sprit (Mehr-km × Verbrauch × Preis).
//    reason: 'zeit' (spart zu wenig Zeit) oder 'kosten' (Umweg kostet mehr, als die Zeit wert ist).
export function compareRoutes({
  baseMin, altMin, delayMin, closed = false, minSave = MIN_SAVE_MIN,
  baseKm = null, altKm = null, consumption = 6.5, price = 1.75, zeitwert = ZEITWERT_EUR_MIN,
}) {
  if (!(altMin > 0) || !(baseMin > 0)) return { saveMin: 0, worth: false, unknown: true, reason: 'zeit' };
  const extraKm = baseKm > 0 && altKm > 0 ? Math.round((altKm - baseKm) * 10) / 10 : null;
  const extraEur = extraKm == null ? 0 : round2((extraKm * consumption) / 100 * price);
  const kosten = { extraKm, extraEur };
  if (closed) {
    return { saveMin: delayMin ? Math.round(baseMin + delayMin - altMin) : null, worth: true, unknown: !delayMin, ...kosten };
  }
  if (!delayMin) {
    return { saveMin: null, worth: false, unknown: true, extraMin: Math.max(0, Math.round(altMin - baseMin)), reason: 'zeit', ...kosten };
  }
  const saveMin = Math.round(baseMin + delayMin - altMin);
  const netEur = round2(saveMin * zeitwert - extraEur);
  if (saveMin < minSave) return { saveMin, worth: false, unknown: false, netEur, reason: 'zeit', ...kosten };
  if (netEur <= 0) return { saveMin, worth: false, unknown: false, netEur, reason: 'kosten', ...kosten };
  return { saveMin, worth: true, unknown: false, netEur, ...kosten };
}

// Mehrkosten/Ersparnis an Sprit in Worten: „etwa 1,20 € mehr Sprit (9 km Umweg)“ oder „spart auch Sprit“.
export function kostenText({ extraKm, extraEur }) {
  if (extraKm == null) return '';
  if (extraEur < 0.1 && extraKm < 1) return extraKm <= -1 ? 'spart auch Sprit' : 'kaum Umweg';
  if (extraKm <= -1) return 'spart auch Sprit';
  const eur = extraEur.toFixed(2).replace('.', ',');
  return `etwa ${eur} € mehr Sprit (${Math.round(extraKm)} km Umweg)`;
}

// Kurztext für Liste und Banner: „Stau · A 40 · 6 km lang · +20 min“.
export function shortLine(m) {
  const parts = [m.what];
  if (m.road) parts.push(roadLabel(m.road));
  if (m.lengthKm >= 1) parts.push(`${m.lengthKm.toLocaleString('de-DE')} km lang`);
  if (m.delayMin) parts.push(`+${m.delayMin} min`);
  else if (m.speedKmh && m.kind === 'stau') parts.push(`${m.speedKmh} km/h`);
  return parts.join(' · ');
}

// Ansage im Live-Modus: „Achtung, Stau auf der A 40 in 12 Kilometern. Etwa 20 Minuten Verzögerung.“
export function spokenMessage(m, distKm) {
  const where = distKm < 1 ? 'direkt vor dir' : `in ${Math.round(distKm)} Kilometern`;
  const road = m.road ? ` auf der ${roadLabel(m.road)}` : '';
  const what = m.kind === 'sperrung' ? 'Sperrung' : m.kind === 'stau' ? m.what : `Verkehrsmeldung: ${m.what}`;
  const delay = m.delayMin ? ` Etwa ${m.delayMin} Minuten Verzögerung.` : '';
  return `Achtung, ${what}${road} ${where}.${delay}`;
}

// Welche Meldungen sind neu und liegen im Ansagebereich vor mir?
export function dueMessages(messages, progressKm, announced = new Set(), aheadKm = 60) {
  return messages.filter((m) => !announced.has(m.id) && m.km >= progressKm - 0.3 && m.km - progressKm <= aheadKm);
}
