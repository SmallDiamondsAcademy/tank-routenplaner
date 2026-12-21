// Messregionen der Preis-Ampel, gemeinsam für App und Server. Pro Region eine Tankerkönig-Abfrage (25 km Umkreis).
// Die App sucht die nächste Region zum eigenen Standort selbst heraus: Der Standort verlässt das Gerät dafür nicht.
export const REGIONS = [
  { id: 'ruhr', name: 'Ruhrgebiet', teil: 'Westen', lat: 51.4818, lng: 7.2162 },
  { id: 'muensterland', name: 'Münsterland', teil: 'Westen', lat: 51.9607, lng: 7.6261 },
  { id: 'niederrhein', name: 'Niederrhein (Kleve, Wesel)', teil: 'Westen', lat: 51.68, lng: 6.35 },
  { id: 'duesseldorf', name: 'Düsseldorf und Krefeld', teil: 'Westen', lat: 51.2562, lng: 6.68 },
  { id: 'rheinland', name: 'Rheinland (Köln)', teil: 'Westen', lat: 50.9375, lng: 6.9603 },
  { id: 'aachen', name: 'Aachen', teil: 'Westen', lat: 50.7753, lng: 6.0839 },
  { id: 'sauerland', name: 'Sauerland', teil: 'Westen', lat: 51.3, lng: 8.1 },
  { id: 'siegerland', name: 'Siegerland', teil: 'Westen', lat: 50.8748, lng: 8.0243 },
  { id: 'owl', name: 'Ostwestfalen (Bielefeld)', teil: 'Westen', lat: 52.0302, lng: 8.5325 },
  { id: 'koblenz', name: 'Koblenz und Mittelrhein', teil: 'Westen', lat: 50.3569, lng: 7.589 },
  { id: 'trier', name: 'Trier und Mosel', teil: 'Westen', lat: 49.7596, lng: 6.6439 },
  { id: 'saarland', name: 'Saarland', teil: 'Westen', lat: 49.3, lng: 6.98 },
  { id: 'rhein-main', name: 'Rhein-Main (Frankfurt)', teil: 'Westen', lat: 50.1109, lng: 8.6821 },
  { id: 'kassel', name: 'Nordhessen (Kassel)', teil: 'Westen', lat: 51.3127, lng: 9.4797 },
  { id: 'hannover', name: 'Hannover', teil: 'Norden', lat: 52.3759, lng: 9.732 },
  { id: 'braunschweig', name: 'Braunschweig und Wolfsburg', teil: 'Norden', lat: 52.3, lng: 10.6 },
  { id: 'osnabrueck', name: 'Osnabrück', teil: 'Norden', lat: 52.2799, lng: 8.0472 },
  { id: 'emsland', name: 'Emsland', teil: 'Norden', lat: 52.62, lng: 7.32 },
  { id: 'ostfriesland', name: 'Ostfriesland', teil: 'Norden', lat: 53.4, lng: 7.45 },
  { id: 'bremen', name: 'Bremen', teil: 'Norden', lat: 53.0793, lng: 8.8017 },
  { id: 'hamburg', name: 'Hamburg', teil: 'Norden', lat: 53.5511, lng: 9.9937 },
  { id: 'kiel', name: 'Schleswig-Holstein (Kiel)', teil: 'Norden', lat: 54.3233, lng: 10.1228 },
  { id: 'rostock', name: 'Ostsee (Rostock)', teil: 'Norden', lat: 54.0924, lng: 12.0991 },
  { id: 'berlin', name: 'Berlin', teil: 'Osten', lat: 52.52, lng: 13.405 },
  { id: 'magdeburg', name: 'Magdeburg', teil: 'Osten', lat: 52.1205, lng: 11.6276 },
  { id: 'leipzig', name: 'Leipzig und Halle', teil: 'Osten', lat: 51.4, lng: 12.2 },
  { id: 'dresden', name: 'Dresden', teil: 'Osten', lat: 51.0504, lng: 13.7373 },
  { id: 'erfurt', name: 'Thüringen (Erfurt)', teil: 'Osten', lat: 50.9848, lng: 11.0299 },
  { id: 'rhein-neckar', name: 'Rhein-Neckar (Mannheim)', teil: 'Süden', lat: 49.4875, lng: 8.466 },
  { id: 'karlsruhe', name: 'Karlsruhe', teil: 'Süden', lat: 49.0069, lng: 8.4037 },
  { id: 'freiburg', name: 'Freiburg und Schwarzwald', teil: 'Süden', lat: 47.999, lng: 7.8421 },
  { id: 'stuttgart', name: 'Stuttgart', teil: 'Süden', lat: 48.7758, lng: 9.1829 },
  { id: 'ulm', name: 'Ulm', teil: 'Süden', lat: 48.4011, lng: 9.9876 },
  { id: 'bodensee', name: 'Bodensee', teil: 'Süden', lat: 47.73, lng: 9.4 },
  { id: 'allgaeu', name: 'Allgäu (Kempten)', teil: 'Süden', lat: 47.7267, lng: 10.3139 },
  { id: 'augsburg', name: 'Augsburg', teil: 'Süden', lat: 48.3705, lng: 10.8978 },
  { id: 'muenchen', name: 'München', teil: 'Süden', lat: 48.1351, lng: 11.582 },
  { id: 'regensburg', name: 'Regensburg', teil: 'Süden', lat: 49.0134, lng: 12.1016 },
  { id: 'nuernberg', name: 'Nürnberg', teil: 'Süden', lat: 49.4521, lng: 11.0767 },
  { id: 'wuerzburg', name: 'Würzburg', teil: 'Süden', lat: 49.7913, lng: 9.9534 },
];
export const TEILE = ['Westen', 'Norden', 'Osten', 'Süden'];

export function regionById(id) {
  return REGIONS.find((r) => r.id === id) || null;
}

// Nächstgelegene Region (für so kurze Strecken reicht die ebene Näherung).
export function nearestRegion(lat, lng) {
  const cos = Math.cos((lat * Math.PI) / 180);
  const d = (r) => (r.lat - lat) ** 2 + ((r.lng - lng) * cos) ** 2;
  return REGIONS.reduce((a, b) => (d(b) < d(a) ? b : a));
}
