// Welche Autobahnen fährt eine Route? Aus der Lage der Strecke, nicht aus den Abbiegehinweisen: openrouteservice
// nennt lange Autobahnstücke oft gar nicht (Köln–Hamburg: 400 km A 1 ohne Namen), dann fehlten die Staus dort.
// Grundlage: lib/autobahn-daten.js, gebaut aus OpenStreetMap von scripts/autobahnen-bauen.mjs.
// Je Autobahn eine Zeichenkette mit Rasterzellen (0,02°, rund 1,4 × 2,2 km), 4 Zeichen je Zelle zur Basis 36.
export const ZELLE = 0.02;
const X0 = 250; // Zelle bei 5° Ost
const Y0 = 2350; // Zelle bei 47° Nord

export const zelle = (lon, lat) => [Math.floor(lon / ZELLE + 1e-9), Math.floor(lat / ZELLE + 1e-9)];
export function code([x, y]) {
  const a = x - X0; const b = y - Y0;
  if (a < 0 || b < 0 || a > 1295 || b > 1295) return null;
  return a.toString(36).padStart(2, '0') + b.toString(36).padStart(2, '0');
}

// Alle Zellen entlang einer Linie, auch zwischen weit auseinanderliegenden Punkten.
export function zellenEntlang(coords) {
  const out = new Set();
  for (let i = 0; i < coords.length; i++) {
    const a = coords[i]; const b = coords[i + 1] || a;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / (ZELLE / 4)));
    for (let j = 0; j < n; j++) {
      const c = code(zelle(a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n));
      if (c) out.add(c);
    }
  }
  return out;
}

let raster; // Zelle → Autobahnen, einmal je Server-Instanz aufgebaut
let rasterVon;
function aufbauen(daten) {
  if (rasterVon === daten) return raster;
  raster = new Map();
  for (const [road, text] of Object.entries(daten)) {
    for (let i = 0; i < text.length; i += 4) {
      const c = text.slice(i, i + 4);
      const da = raster.get(c);
      if (da) da.push(road); else raster.set(c, [road]);
    }
  }
  rasterVon = daten;
  return raster;
}

// Autobahnen an der Strecke, die mit den meisten gemeinsamen Zellen zuerst. Querende Autobahnen teilen nur
// ein bis zwei Zellen und stehen hinten. Ob eine Meldung wirklich auf der Route liegt, prüft matchRoute().
export function autobahnenAnRoute(coords, daten) {
  const r = aufbauen(daten);
  const treffer = new Map();
  for (const c of zellenEntlang(coords)) for (const road of r.get(c) || []) treffer.set(road, (treffer.get(road) || 0) + 1);
  return [...treffer].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([road]) => road);
}
