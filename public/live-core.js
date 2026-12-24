// Live-Fahrt: reine Rechenlogik ohne Browser-Abhängigkeiten (auch in Node testbar).
// Koordinaten sind [lon, lat] wie in GeoJSON.

const EARTH_RADIUS_KM = 6371;
const toRad = (d) => (d * Math.PI) / 180;

export function haversineKm([lon1, lat1], [lon2, lat2]) {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

// Alarmstufen: Entfernung (Straßen-km) bis zur Ausfahrt zur Tankstelle.
export const STAGES = [
  { id: 'vorschau', km: 10, text: 'In etwa 10 km' },
  { id: 'bald', km: 3, text: 'In 3 km abfahren' },
  { id: 'jetzt', km: 0.8, text: 'Jetzt abfahren' },
];
// Restreichweite: Warnung, wenn weniger als so viele km über der Reserve bleiben.
export const RANGE_WARN_KM = 25;
// Ab dieser Entfernung zur Route gilt man als „abseits der Route“.
export const OFF_ROUTE_KM = 0.6;

// Strecke mit kumulierten Straßenkilometern je Punkt (Luftlinie hochgerechnet auf die Routenlänge).
export function buildTrack(coords, roadKm) {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + haversineKm(coords[i - 1], coords[i]));
  const total = cum[cum.length - 1];
  const scale = roadKm > 0 && total > 0 ? roadKm / total : 1;
  return { coords, cum: cum.map((k) => k * scale), totalKm: total * scale };
}

// Projektion eines Punktes auf ein Segment, lokal eben gerechnet (für kurze Segmente genau genug).
function project(p, a, b) {
  const kx = Math.cos(toRad(p[1])) * 111.32;
  const ky = 110.57;
  const ax = (a[0] - p[0]) * kx; const ay = (a[1] - p[1]) * ky;
  const bx = (b[0] - p[0]) * kx; const by = (b[1] - p[1]) * ky;
  const dx = bx - ax; const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0;
  const x = ax + t * dx; const y = ay + t * dy;
  return { t, distKm: Math.hypot(x, y) };
}

// Wo auf der Route bin ich? Liefert { routeKm, offRouteKm, idx }.
// `hintIdx` (letzte Position) beschleunigt die Suche und verhindert Sprünge bei Kreuzungen der eigenen Route.
export function locate(point, track, hintIdx = null) {
  const { coords, cum } = track;
  const n = coords.length;
  const search = (from, to) => {
    let best = { distKm: Infinity, idx: 0, t: 0 };
    for (let i = Math.max(0, from); i < Math.min(n - 1, to); i++) {
      const r = project(point, coords[i], coords[i + 1]);
      if (r.distKm < best.distKm) best = { distKm: r.distKm, idx: i, t: r.t };
    }
    return best;
  };
  let best = hintIdx == null ? search(0, n) : search(hintIdx - 20, hintIdx + 600);
  if (hintIdx != null && best.distKm > OFF_ROUTE_KM) {
    const all = search(0, n);
    if (all.distKm < best.distKm) best = all;
  }
  if (n === 1) best = { distKm: haversineKm(point, coords[0]), idx: 0, t: 0 };
  const segKm = n > 1 ? cum[best.idx + 1] - cum[best.idx] : 0;
  return { routeKm: cum[best.idx] + best.t * segKm, offRouteKm: best.distKm, idx: best.idx };
}

// Ziele der Fahrt aus der Antwort von /api/stations: die Stopps des Tankplans,
// sonst die beste erreichbare Tankstelle.
export function targetsFrom(prices) {
  // Getankt und die Reichweite reicht bis zum Ziel: kein Tankstopp, kein Tank-Alarm.
  if (prices?.getankt) return [];
  if (prices?.plan?.stops?.length) {
    return prices.plan.stops.map((s, i) => ({ ...s.station, liters: s.liters, step: i + 1, steps: prices.plan.stops.length }));
  }
  const all = [...(prices?.stations || []), ...(prices?.nlStations || [])]
    .filter((s) => s.reachable !== false && typeof s.routeKm === 'number')
    .sort((a, b) => a.total - b.total);
  return all.length ? [{ ...all[0], liters: prices.liters, step: 1, steps: 1 }] : [];
}

// Nächstes Ziel, das noch vor mir liegt. Eine Tankstelle gilt 1 km nach ihrer Ausfahrt als passiert.
export function nextTarget(targets, progressKm, done = new Set()) {
  return targets.find((t) => !done.has(key(t)) && t.routeKm + 1 > progressKm) || null;
}

export function key(s) {
  return s.id || `${s.lat},${s.lng}`;
}

// Welche Alarmstufe ist bei dieser Entfernung fällig, die noch nicht gemeldet wurde?
// Meldet nur die engste fällige Stufe, damit beim Start kurz vor der Tankstelle nicht drei Alarme kommen.
export function dueStage(distKm, fired = new Set()) {
  const due = STAGES.filter((s) => distKm <= s.km);
  if (!due.length) return null;
  const tightest = due[due.length - 1];
  return fired.has(tightest.id) ? null : tightest;
}

// Restreichweite unterwegs: Angabe beim Planen minus gefahrene km.
// Gefahren = Maximum aus Fortschritt auf der Route und GPS-Wegstrecke (vorsichtig gerechnet).
export function rangeNow(startRangeKm, progressKm, odometerKm = 0) {
  if (startRangeKm == null) return null;
  return Math.max(0, Math.round(startRangeKm - Math.max(progressKm, odometerKm)));
}

// Reserve wie im Tankplan (lib/tankplan.js): 10 % der Reichweite, mindestens 30 km.
export function reserveKm(rangeKm) {
  return Math.max(30, Math.round(rangeKm * 0.1));
}

// Lage der Reichweite: 'ok', 'knapp' (Ziel nur noch mit wenig Puffer) oder 'kritisch' (Reserve angebrochen).
export function rangeStatus({ startRangeKm, rangeLeftKm, kmToTarget }) {
  if (rangeLeftKm == null) return null;
  const reserve = reserveKm(startRangeKm);
  if (rangeLeftKm <= reserve) return 'kritisch';
  if (kmToTarget != null && rangeLeftKm - kmToTarget < reserve) return 'knapp';
  if (kmToTarget == null && rangeLeftKm <= reserve + RANGE_WARN_KM) return 'knapp';
  return 'ok';
}

// Ankunftszeit in Minuten: aktuelle Geschwindigkeit, sonst Durchschnitt der geplanten Route.
export function etaMin(distKm, speedKmh, avgKmh) {
  const v = speedKmh > 15 ? speedKmh * 0.6 + avgKmh * 0.4 : avgKmh;
  return v > 0 ? Math.max(0, Math.round((distKm / v) * 60)) : null;
}

// Wie etaMin, dazu die gemeldete Verzögerung vor mir. Mitten im Stau zählt der Plan statt des Schneckentempos,
// sonst würde der Stau doppelt gerechnet (langsam hochgerechnet und als Verzögerung).
export function etaMitStau(distKm, speedKmh, avgKmh, { delayMin = 0, imStau = false } = {}) {
  const min = etaMin(distKm, imStau ? 0 : speedKmh, avgKmh);
  return min == null ? null : min + Math.round(delayMin);
}

// Zoomstufe der Live-Karte: schneller = weiter heraus (nächste Ausfahrt früh sehen),
// vor dem Abbiegen nah heran, damit man die Abzweigung genau erkennt.
export function liveZoom(speedKmh, turnDistKm) {
  if (turnDistKm != null && turnDistKm >= 0) {
    if (turnDistKm < 0.35) return 17;
    if (turnDistKm < 0.8 && speedKmh <= 90) return 16;
    if (turnDistKm < 1.5 && speedKmh > 90) return 14;
  }
  return speedKmh > 90 ? 12 : speedKmh > 50 ? 13 : 15;
}

// „16:42“ für die Ankunft in `min` Minuten.
export function ankunftUhr(min, now = new Date()) {
  if (min == null) return null;
  const t = new Date(now.getTime() + min * 60000);
  return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
}

// Infokarte oben in der schlanken Ansicht nur zeigen, wenn der Tankstopp nah ist (oder am Ziel).
export const ZIEL_NAH_KM = 15;
export function zielKarteZeigen({ details, arrived, targetDistKm }) {
  return Boolean(details || arrived || (targetDistKm != null && targetDistKm <= ZIEL_NAH_KM));
}

// Fahrtrichtung in Grad (0 = Norden) zwischen zwei Punkten.
export function bearing([lon1, lat1], [lon2, lat2]) {
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

// Punkt bei `km` Straßenkilometern auf der Route (für die Probefahrt).
export function pointAt(track, km) {
  const { coords, cum } = track;
  if (km <= 0) return { point: coords[0], idx: 0 };
  for (let i = 1; i < coords.length; i++) {
    if (cum[i] >= km) {
      const seg = cum[i] - cum[i - 1];
      const t = seg ? (km - cum[i - 1]) / seg : 0;
      const [a, b] = [coords[i - 1], coords[i]];
      return { point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], idx: i - 1 };
    }
  }
  return { point: coords[coords.length - 1], idx: coords.length - 1 };
}

// Rest der Route ab Index, für eine erneute Preisprüfung unterwegs (begrenzt auf `maxKm`).
export function remainingCoords(track, idx, maxKm) {
  const { coords, cum } = track;
  const out = [];
  for (let i = Math.max(0, idx); i < coords.length && cum[i] - cum[idx] <= maxKm; i++) out.push(coords[i]);
  return out.length >= 2 ? out : coords.slice(-2);
}

// Beste Tankstelle, die noch vor mir liegt und mit der Restreichweite (abzüglich Reserve) erreichbar ist.
// Gebraucht, wenn man am geplanten Stopp vorbeigefahren ist oder die Preise sich geändert haben.
export function bestAhead(stations, progressKm, { rangeLeftKm = null, startRangeKm = null, skip = new Set() } = {}) {
  const limit = rangeLeftKm == null ? Infinity : rangeLeftKm - reserveKm(startRangeKm ?? rangeLeftKm);
  return stations
    .filter((s) => typeof s.routeKm === 'number' && s.routeKm > progressKm + 0.8 && !skip.has(key(s)))
    .filter((s) => s.routeKm - progressKm + (s.detourKm || 0) / 2 <= limit)
    .sort((a, b) => a.total - b.total)[0] || null;
}

// ---------- Abbiegehinweise (Navigation in der App) ----------

const TURN = {
  0: 'Links abbiegen', 1: 'Rechts abbiegen', 2: 'Scharf links abbiegen', 3: 'Scharf rechts abbiegen',
  4: 'Leicht links abbiegen', 5: 'Leicht rechts abbiegen', 6: 'Geradeaus weiter', 8: 'Kreisverkehr verlassen',
  9: 'Wenden', 11: 'Losfahren', 12: 'Links halten', 13: 'Rechts halten',
};

// Text für ein Manöver, in Du-Form. `viaLegs` = Zahl der Zwischenziele (Tankstelle) oder Liste ihrer Namen
// (z. B. ['Hofladen', 'Tankstelle']), wenn unterwegs auch ein Hof angefahren wird.
export function turnText(step, viaLegs = 0) {
  if (step.type === 10) {
    const names = Array.isArray(viaLegs) ? viaLegs : Array(viaLegs).fill('Tankstelle');
    return step.leg < names.length ? `${names[step.leg]} erreicht` : 'Ziel erreicht';
  }
  if (step.type === 7) return `Im Kreisverkehr die ${step.exit || 1}. Ausfahrt nehmen${step.name ? ` auf ${step.name}` : ''}`;
  const base = TURN[step.type] || 'Weiter';
  if (!step.name) return base;
  return step.type === 12 || step.type === 13 || step.type === 6 ? `${base} Richtung ${step.name}` : `${base} auf ${step.name}`;
}

// Pfeilrichtung in Grad für die Anzeige (0 = geradeaus).
export function turnAngle(type) {
  return { 0: -90, 1: 90, 2: -135, 3: 135, 4: -45, 5: 45, 9: 180, 12: -25, 13: 25 }[type] ?? 0;
}

// Nächstes Manöver vor mir (Losfahren und reines Geradeaus zählen nicht).
export function nextStep(steps, progressKm) {
  if (!Array.isArray(steps)) return null;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    if (st.type === 11 || st.type === 6) continue;
    if (st.km > progressKm + 0.01) return { ...st, index: i };
  }
  return null;
}

// Ansagen je Manöver: höchstens zweimal, einmal vorher („In 500 Metern …“) und einmal kurz davor („Jetzt …“).
// Auf der Autobahn früher. Leichte Kurven und Spurhalten („Links halten“) nur einmal kurz davor,
// außer bei Autobahntempo (dort sind das meist Ausfahrten und Abzweige).
export function turnStages(speedKmh) {
  const fast = speedKmh > 80;
  return [
    { id: 'frueh', km: fast ? 1.5 : 0.4 },
    { id: 'jetzt', km: fast ? 0.3 : 0.1 },
  ];
}

const MINOR_TURNS = new Set([4, 5, 12, 13]);

// Welche Ansage ist für dieses Manöver fällig?
// `gapKm`: Abstand zum vorigen Manöver. Ist er kürzer als die frühe Ansage, kommt nur „Jetzt …“,
// sonst folgen zwei Ansagen direkt aufeinander. `level`: Ansagen-Umfang (siehe unten).
export function dueTurnCall(distKm, speedKmh, fired = new Set(), { type = 1, gapKm = Infinity, level = 'normal' } = {}) {
  if (level === 'aus') return null;
  const [early, now] = turnStages(speedKmh);
  const fast = speedKmh > 80;
  const single = level === 'wichtig' || gapKm < early.km + 0.2 || (MINOR_TURNS.has(type) && !fast);
  if (distKm <= now.km) return fired.has('jetzt') ? null : { ...now, single };
  if (distKm <= early.km && !single) return fired.has('frueh') ? null : { ...early, single };
  return null;
}

// Gesprochener Text für ein Manöver. Frühe Ansage mit Entfernung und Straße,
// „Jetzt“-Ansage knapp ohne Straße, außer es ist die einzige Ansage für dieses Manöver.
export function spokenTurn(step, { stageId, single = false, distKm = 0, viaLegs = 0 } = {}) {
  const withName = stageId === 'frueh' || single;
  const text = turnText(withName ? step : { ...step, name: '' }, viaLegs).replace(/^./, (ch) => ch.toLowerCase());
  return stageId === 'frueh' ? `${spokenDistance(distKm)} ${text}` : `Jetzt ${text}`;
}

// ---------- Ansagen-Umfang: Normal / Nur Wichtiges / Aus ----------

export const VOICE_KEY = 'tankplaner-ansagen';
export const VOICE_LEVELS = ['normal', 'wichtig', 'aus'];
export const VOICE_LABELS = { normal: 'Ansagen', wichtig: 'Nur Wichtiges', aus: 'Stumm' };

// Gespeicherten Umfang lesen. Wer früher „Ton aus“ gewählt hatte, bleibt stumm.
export function voiceLevelFrom(stored, oldSound = null) {
  if (VOICE_LEVELS.includes(stored)) return stored;
  return oldSound === 'aus' ? 'aus' : 'normal';
}

export function nextVoiceLevel(level) {
  return VOICE_LEVELS[(VOICE_LEVELS.indexOf(level) + 1) % VOICE_LEVELS.length];
}

// Was wird bei welchem Umfang gesprochen? Alles andere erscheint nur als Hinweis auf dem Bildschirm.
// Neuberechnung der Route und kleine Verkehrsmeldungen werden nie angesagt.
const SPOKEN = {
  normal: new Set(['abbiegen', 'tank-vorschau', 'tank-bald', 'tank-jetzt', 'reichweite', 'stau', 'stau-gross', 'ausweichen', 'neues-ziel', 'ankunft', 'tempo', 'pause', 'lenkzeit', 'wetter', 'wetter-gefahr']),
  // Pause gegen Müdigkeit und Lenkzeit gehören zur Sicherheit: auch bei „Nur Wichtiges“.
  wichtig: new Set(['abbiegen', 'tank-bald', 'tank-jetzt', 'reichweite', 'stau-gross', 'ausweichen', 'neues-ziel', 'tempo', 'pause', 'lenkzeit', 'wetter-gefahr']),
  aus: new Set(),
};
export function speaks(level, kind) {
  return (SPOKEN[level] || SPOKEN.normal).has(kind);
}

// Entfernung wie im Navi: „350 m“, „1,5 km“.
export function formatDistance(km) {
  if (km < 0.95) {
    const m = km * 1000;
    return `${m < 100 ? Math.max(10, Math.round(m / 10) * 10) : Math.round(m / 50) * 50} m`;
  }
  return `${(Math.round(km * 10) / 10).toLocaleString('de-DE')} km`;
}

// Gesprochene Entfernung: „In 500 Metern“, „In 1,5 Kilometern“.
export function spokenDistance(km) {
  if (km < 0.95) return `In ${Math.max(50, Math.round((km * 1000) / 50) * 50)} Metern`;
  const r = Math.round(km * 10) / 10;
  return `In ${r.toLocaleString('de-DE')} Kilometern`;
}

// Neuer Verbrauch unterwegs: Was im Tank ist, bleibt gleich, also ändert sich die Reichweite im Verhältnis
// alter zu neuem Verbrauch (6,5 → 5,7 l/100 km: aus 300 km werden 342 km).
export function rangeForConsumption(rangeKm, oldL, newL) {
  if (rangeKm == null || !(oldL > 0) || !(newL > 0)) return rangeKm ?? null;
  return Math.max(0, Math.round((rangeKm * oldL) / newL));
}

// ---------- Ansagen, wenn die App im Hintergrund ist ----------
// Web-Apps bekommen im Hintergrund (Telefonat, anderes App vorne, Bildschirm aus) meist keinen
// GPS-Standort mehr. Damit trotzdem keine Ausfahrt verpasst wird, schätzt die App, wie weit man
// seit dem letzten Standort gefahren ist (letztes Tempo × vergangene Zeit), und sagt das nächste
// Abbiegen danach an. Nur bei flüssiger Fahrt und höchstens 15 Minuten lang, sonst wäre es Raten.
export const SCHAETZ_AB_MS = 6000;
export const SCHAETZ_MAX_MS = 15 * 60 * 1000;
export const SCHAETZ_MIN_KMH = 25;

export function schaetzeFortschritt({ progressKm, fixAt, now, speedKmh }) {
  if (fixAt == null || !(speedKmh >= SCHAETZ_MIN_KMH)) return null;
  const ms = now - fixAt;
  if (ms < SCHAETZ_AB_MS || ms > SCHAETZ_MAX_MS) return null;
  return progressKm + (speedKmh * ms) / 3600000;
}

// Gesprochene Ansage nach Schätzung: ehrlich „etwa“ bzw. „gleich“ statt einer genauen Entfernung.
export function spokenTurnGeschaetzt(step, { stageId, distKm = 0, viaLegs = 0 } = {}) {
  const text = turnText(step, viaLegs).replace(/^./, (ch) => ch.toLowerCase());
  if (stageId === 'jetzt') return `Gleich ${text}`;
  const d = spokenDistance(Math.max(0.5, Math.round(distKm * 2) / 2)).replace(/^In /, 'In etwa ');
  return `${d} ${text}`;
}

// Text der Mitteilung im Hintergrund: „In 3,2 km: Rechts auf A40“ (bzw. „etwa“, wenn geschätzt).
export function hintergrundText(step, distKm, { geschaetzt = false, viaLegs = 0 } = {}) {
  if (!step) return 'Weiter der Route folgen.';
  return `${geschaetzt ? 'In etwa' : 'In'} ${formatDistance(distKm)}: ${turnText(step, viaLegs)}`;
}

// ---------- Karte in Fahrtrichtung drehen ----------
// Gespeichert wird nur die Ausnahme „Norden oben“; ohne Eintrag dreht die Karte mit.
export const NORDEN_KEY = 'tankplaner-karte-norden';

// Nächster Drehwinkel ohne Sprung über 0°/360°: geht immer den kurzen Weg und zählt fortlaufend weiter
// (aus 350° wird bei Kurs 10° also 370°, nicht 10°), damit die CSS-Drehung nicht einmal ganz herumwirbelt.
export function naechsterWinkel(aktuell, ziel) {
  if (ziel == null || Number.isNaN(ziel)) return aktuell;
  const diff = ((((ziel - aktuell) % 360) + 540) % 360) - 180;
  return aktuell + diff;
}

// Kantenlänge der quadratischen, gedrehten Karte: so groß wie die Bildschirm-Diagonale,
// damit beim Drehen nie eine leere Ecke sichtbar wird.
export function drehKante(breite, hoehe) {
  return Math.ceil(Math.hypot(breite, hoehe)) + 2;
}

// Wo der eigene Punkt auf dem Bildschirm stehen soll (y in Pixeln): zwischen Infokarte oben und Leiste unten.
// Mit Fahrtrichtung oben weiter unten, damit man mehr von der Straße vor sich sieht.
export function punktHoehe(oben, unten, gedreht) {
  return gedreht ? oben + (unten - oben) * 0.68 : (oben + unten) / 2;
}
