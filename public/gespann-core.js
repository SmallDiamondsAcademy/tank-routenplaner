// Tempo mit Anhänger und mit Winterreifen: reine Rechenlogik ohne Browser-Abhängigkeiten.
// Nur eine Orientierung ohne Gewähr. Es gelten immer die Schilder, die Fahrzeugpapiere und die Regeln im Land.
//
// Allgemeine Höchstgeschwindigkeiten für Pkw mit Anhänger außerorts, geprüft am 26.12.2026:
//  DE § 3 Abs. 3 und § 18 Abs. 5 StVO (80), 9. Ausnahmeverordnung zur StVO (100 mit Plakette, nur Autobahn und Kraftfahrstraße)
//  NL Art. 22 RVV 1990 (90 auf autosnelweg/autoweg, Anhänger bis 3,5 t), sonst 80
//  AT oesterreich.gv.at, Stand 12.01.2026 (nach Gewicht 100/80/70, Autobahn 100/80)
//  DK § 43 Færdselsloven (80; 100 nur mit dänischer Zulassung)   CH TCS (80; 100 nur mit Zulassung des Anhängers)
//  GB gov.uk/speed-limits, 02.01.2027 (60 mph auf Autobahn und zweibahniger Straße, sonst 50 mph)
//  BE, LU, FR laut ADAC und ACV: BE/FR über 3,5 t 90, darunter wie ohne Anhänger; LU 75, Autobahn 90 (bei Nässe 75)
// Andere Länder: keine Angabe, dann zeigt die App das normale Schild.

export const ANHAENGER = {
  leicht: 'Anhänger bis 750 kg, zusammen höchstens 3,5 t',
  mittel: 'Anhänger über 750 kg, zusammen höchstens 3,5 t',
  schwer: 'Zusammen über 3,5 t',
};
// Geschwindigkeitsindex der Reifen in km/h.
export const REIFEN = { 160: 'Q', 170: 'R', 180: 'S', 190: 'T', 210: 'H', 240: 'V' };

// Höchsttempo mit Anhänger in einem Land, null = keine eigene Grenze (oder Land unbekannt).
// schnell: Autobahn, auto: Kraftfahrstraße (Autostraße, autoweg).
export function anhaengerLimit(land, { anhaenger, tempo100 } = {}, { schnell = false, auto = false, nass = false, zweibahnig = false } = {}) {
  if (!ANHAENGER[anhaenger]) return null;
  const schwer = anhaenger === 'schwer';
  switch (land) {
    case 'DE': return tempo100 && (schnell || auto) ? 100 : 80;
    case 'NL': return schnell || auto ? 90 : 80;
    case 'AT':
      if (schnell || auto) return schwer ? 80 : 100;
      return { leicht: 100, mittel: 80, schwer: 70 }[anhaenger];
    case 'CH': case 'DK': return 80;
    case 'GB': return schnell || auto || zweibahnig ? 97 : 80; // 60 mph auf Autobahn und zweibahniger Straße, sonst 50
    case 'LU': return schnell && !nass ? 90 : 75;
    case 'BE': case 'FR': return schwer ? 90 : null;
    default: return null;
  }
}

// ---------- In welchem Land bin ich? ----------
// public/laender.json: @geo-maps/countries-land-1km 0.6.0 (aus OpenStreetMap, ODbL), vereinfacht auf 0,004°, ohne Inseln unter 0,0004 Quadratgrad.

function imRing([x, y], ring) {
  let drin = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) drin = !drin;
  }
  return drin;
}

// Länder an diesem Punkt und im Umkreis von etwa 2 km. Die Grenzen in public/laender.json sind vereinfacht,
// darum zählt nahe der Grenze jedes Land mit und die App nimmt den niedrigsten Wert.
export function laenderNahe(laender, [lon, lat], km = 2) {
  if (!laender) return [];
  const dLat = km / 110.5;
  const dLon = km / (111.3 * Math.cos((lat * Math.PI) / 180));
  const punkte = [[lon, lat]];
  for (let w = 0; w < 360; w += 45) punkte.push([lon + dLon * Math.cos((w * Math.PI) / 180), lat + dLat * Math.sin((w * Math.PI) / 180)]);
  return Object.keys(laender).filter((l) => punkte.some((p) => laender[l].some((ring) => imRing(p, ring))));
}

// ---------- Was gilt gerade für mich? ----------

// Schild der Straße + eigenes Fahrzeug → { limit, grund, hoechstens, warnAb }.
// limit: Zahl, 'none', 'signals' oder null (unbekannt), so zeigt es das Schild.
// grund: 'anhaenger', wenn der Anhänger die Zahl bestimmt. hoechstens: Obergrenze neben einer LED-Anzeige.
// warnAb: Tempolimit für die Warnung. Bei Reifen ist es die Reifen-Grenze ohne Zuschlag (siehe tempo-core.js).
export function fahrzeugLimit(limit, way, auto = {}, laender = [], nass = false) {
  const schnell = /^motorway/.test(way?.h || '');
  const werte = laender.map((l) => anhaengerLimit(l, auto, { schnell, auto: Boolean(way?.k), nass, zweibahnig: Boolean(way?.o) && /^(trunk|primary)$/.test(way.h) })).filter((v) => v != null);
  const max = werte.length ? Math.min(...werte) : null;
  const reifen = REIFEN[auto.reifenKmh] ? auto.reifenKmh : null;
  if (max != null) {
    if (limit === 'signals') return { limit, grund: 'anhaenger', hoechstens: max, warnAb: max };
    // Ohne Angabe zur Straße nur auf der Autobahn etwas zeigen: Sonst könnte es auch eine Straße im Ort sein.
    if (limit === 'none' || (limit == null && schnell) || (typeof limit === 'number' && limit > max)) {
      return { limit: max, grund: 'anhaenger', hoechstens: null, warnAb: max };
    }
  }
  if (reifen && (limit === 'none' || limit === 'signals')) return { limit, grund: 'reifen', hoechstens: limit === 'none' ? reifen : null, warnAb: reifen };
  return { limit: limit ?? null, grund: null, hoechstens: null, warnAb: limit ?? null };
}

export function gespannWarnText(r) {
  if (r.grund === 'anhaenger') return `Bitte Geschwindigkeit reduzieren. Mit Anhänger gilt hier in der Regel ${r.warnAb}.`;
  if (r.grund === 'reifen') return `Bitte Geschwindigkeit reduzieren. Deine Reifen sind mit ${r.warnAb} eingetragen.`;
  return `Bitte Geschwindigkeit reduzieren. Hier gilt ${r.warnAb}.`;
}

// Fahrzeit mit Anhänger: Der Server liefert sie für 80 und 100 km/h Höchsttempo mit (min80, min100).
// Tempo 100 nur mit Plakette, sonst zählt 80. Fehlen die Werte, bleibt die normale Fahrzeit.
export function mitAnhaenger(route, auto) {
  if (!route || !ANHAENGER[auto?.anhaenger]) return route;
  const min = auto.tempo100 ? route.min100 : route.min80;
  const neu = min > 0 ? { ...route, durationMin: Math.max(route.durationMin, min), anhaengerZeit: true } : { ...route };
  if (route.varianten) neu.varianten = route.varianten.map((v) => mitAnhaenger(v, auto));
  return neu;
}
