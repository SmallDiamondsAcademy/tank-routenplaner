// Regionale Spezialitäten: was es in einer Gegend typischerweise direkt beim Erzeuger (Hofladen, Hofautomat,
// Imkerei, Fischzucht, Weingut) zu kaufen gibt. Kommt man in der Live-Fahrt in eine Region, blendet die Karte
// das kurz ein; bei der Planung stehen die Regionen der Route über den Hofläden. Nur Erzeugnisse, keine Ketten.
// Jede Region ist ein Kreis (Mittelpunkt, Radius in km). `monate` = Saison (1 = Januar); ohne `monate` ganzjährig.
// `teil` ordnet die Gegend in der Auswahl der Genussrouten ein.
// Diese Liste ist handgepflegt und darf wachsen.

const FRUEHJAHR_SPARGEL = [4, 5, 6];

export const REGIONEN = [
  { id: 'niederrhein', name: 'Niederrhein', teil: 'Westen', lat: 51.62, lng: 6.35, km: 35, dinge: [
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'limburg-nl', name: 'Nord-Limburg (Venlo)', teil: 'Niederlande', lat: 51.42, lng: 6.12, km: 22, dinge: [
    { icon: '🌱', text: 'Limburger Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍄', text: 'Champignons' },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7, 8] },
  ] },
  { id: 'muensterland', name: 'Münsterland', teil: 'Westen', lat: 51.96, lng: 7.55, km: 40, dinge: [
    { icon: '🥓', text: 'Westfälischer Knochenschinken' },
    { icon: '🍞', text: 'Pumpernickel vom Hofbäcker' },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'sauerland', name: 'Sauerland', teil: 'Westen', lat: 51.22, lng: 8.15, km: 40, dinge: [
    { icon: '🐟', text: 'Forellen aus Teichwirtschaften' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
    { icon: '🥩', text: 'Sauerländer Schinken und Wurst' },
  ] },
  { id: 'ammerland', name: 'Ammerland', teil: 'Norden', lat: 53.2, lng: 7.95, km: 25, dinge: [
    { icon: '🥓', text: 'Ammerländer Schinken' },
    { icon: '🐟', text: 'Räucheraal' },
  ] },
  { id: 'altes-land', name: 'Altes Land', teil: 'Norden', lat: 53.52, lng: 9.7, km: 20, dinge: [
    { icon: '🍎', text: 'Äpfel direkt vom Obsthof', monate: [8, 9, 10, 11, 12, 1, 2, 3, 4] },
    { icon: '🍒', text: 'Kirschen', monate: [6, 7] },
    { icon: '🧃', text: 'Apfelsaft und Obstbrand' },
  ] },
  { id: 'vierlande', name: 'Vier- und Marschlande', teil: 'Norden', lat: 53.45, lng: 10.15, km: 12, dinge: [
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🥬', text: 'Gemüse vom Feld', monate: [5, 6, 7, 8, 9, 10] },
  ] },
  { id: 'dithmarschen', name: 'Dithmarschen', teil: 'Norden', lat: 54.12, lng: 9.05, km: 30, dinge: [
    { icon: '🥬', text: 'Kohl (größtes Kohlanbaugebiet Europas)', monate: [9, 10, 11, 12, 1, 2] },
    { icon: '🐑', text: 'Lammfleisch vom Deich' },
  ] },
  { id: 'heide', name: 'Lüneburger Heide', teil: 'Norden', lat: 53.1, lng: 10.0, km: 40, dinge: [
    { icon: '🍯', text: 'Heidehonig', monate: [8, 9, 10, 11, 12, 1, 2, 3, 4, 5] },
    { icon: '🐑', text: 'Heidschnucken-Fleisch' },
    { icon: '🥔', text: 'Heide-Kartoffeln', monate: [7, 8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🫐', text: 'Heidelbeeren', monate: [7, 8] },
  ] },
  { id: 'teltow', name: 'Teltow', teil: 'Osten', lat: 52.4, lng: 13.27, km: 10, dinge: [
    { icon: '🥕', text: 'Teltower Rübchen', monate: [10, 11, 12, 1, 2, 3] },
  ] },
  { id: 'beelitz', name: 'Beelitz', teil: 'Osten', lat: 52.24, lng: 12.97, km: 15, dinge: [
    { icon: '🌱', text: 'Beelitzer Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
  ] },
  { id: 'werder', name: 'Werder (Havel)', teil: 'Osten', lat: 52.38, lng: 12.93, km: 10, dinge: [
    { icon: '🍒', text: 'Kirschen', monate: [6, 7] },
    { icon: '🍎', text: 'Obst und Obstwein' },
  ] },
  { id: 'spreewald', name: 'Spreewald', teil: 'Osten', lat: 51.87, lng: 14.0, km: 25, dinge: [
    { icon: '🥒', text: 'Spreewälder Gurken' },
    { icon: '🫒', text: 'Leinöl aus der Ölmühle' },
    { icon: '🌶️', text: 'Meerrettich' },
  ] },
  { id: 'lausitz', name: 'Oberlausitz', teil: 'Osten', lat: 51.25, lng: 14.55, km: 30, dinge: [
    { icon: '🐟', text: 'Lausitzer Teichkarpfen', monate: [9, 10, 11, 12, 1, 2, 3] },
  ] },
  { id: 'aischgrund', name: 'Aischgrund', teil: 'Süden', lat: 49.68, lng: 10.72, km: 20, dinge: [
    { icon: '🐟', text: 'Aischgründer Spiegelkarpfen', monate: [9, 10, 11, 12, 1, 2, 3, 4] },
  ] },
  { id: 'fraenkische-schweiz', name: 'Fränkische Schweiz', teil: 'Süden', lat: 49.75, lng: 11.3, km: 25, dinge: [
    { icon: '🍒', text: 'Kirschen (großes Kirschanbaugebiet)', monate: [6, 7] },
    { icon: '🥃', text: 'Obstbrände' },
  ] },
  { id: 'franken-wein', name: 'Weinfranken', teil: 'Süden', lat: 49.8, lng: 10.05, km: 30, dinge: [
    { icon: '🍷', text: 'Silvaner im Bocksbeutel vom Winzer' },
  ] },
  { id: 'thueringen', name: 'Thüringer Wald', teil: 'Osten', lat: 50.65, lng: 10.8, km: 40, dinge: [
    { icon: '🌭', text: 'Thüringer Rostbratwurst und Leberwurst vom Hofmetzger' },
    { icon: '🫐', text: 'Heidelbeeren', monate: [7, 8] },
  ] },
  { id: 'rhoen', name: 'Rhön', teil: 'Westen', lat: 50.45, lng: 9.95, km: 30, dinge: [
    { icon: '🐑', text: 'Rhönschaf' },
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
  ] },
  { id: 'mosel', name: 'Mosel', teil: 'Westen', lat: 49.95, lng: 7.1, km: 30, dinge: [
    { icon: '🍷', text: 'Riesling direkt vom Weingut' },
    { icon: '🍑', text: 'Weinbergpfirsich', monate: [8, 9] },
  ] },
  { id: 'rheinhessen', name: 'Rheinhessen', teil: 'Westen', lat: 49.85, lng: 8.1, km: 25, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'pfalz', name: 'Pfalz', teil: 'Westen', lat: 49.3, lng: 8.1, km: 35, dinge: [
    { icon: '🌰', text: 'Esskastanien („Keschde“)', monate: [10, 11] },
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🥩', text: 'Saumagen vom Hofmetzger' },
  ] },
  { id: 'schwetzingen', name: 'Schwetzingen', teil: 'Süden', lat: 49.38, lng: 8.57, km: 15, dinge: [
    { icon: '🌱', text: 'Schwetzinger Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'buehl', name: 'Bühl (Baden)', teil: 'Süden', lat: 48.7, lng: 8.13, km: 10, dinge: [
    { icon: '🫐', text: 'Bühler Zwetschgen', monate: [8, 9] },
  ] },
  { id: 'kaiserstuhl', name: 'Kaiserstuhl', teil: 'Süden', lat: 48.1, lng: 7.67, km: 15, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🍑', text: 'Obst', monate: [6, 7, 8, 9, 10] },
  ] },
  { id: 'schwarzwald', name: 'Schwarzwald', teil: 'Süden', lat: 48.1, lng: 8.2, km: 55, dinge: [
    { icon: '🥓', text: 'Schwarzwälder Schinken' },
    { icon: '🍒', text: 'Kirschwasser vom Hofbrenner' },
    { icon: '🐟', text: 'Schwarzwaldforellen' },
  ] },
  { id: 'bodensee', name: 'Bodensee', teil: 'Süden', lat: 47.65, lng: 9.4, km: 30, dinge: [
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3, 4] },
    { icon: '🐟', text: 'Felchen vom Fischer' },
    { icon: '🥃', text: 'Obstbrand' },
  ] },
  { id: 'allgaeu', name: 'Allgäu', teil: 'Süden', lat: 47.7, lng: 10.3, km: 45, dinge: [
    { icon: '🧀', text: 'Allgäuer Bergkäse und Emmentaler aus Hofkäsereien' },
    { icon: '🥛', text: 'Heumilch' },
  ] },
  { id: 'schrobenhausen', name: 'Schrobenhausener Land', teil: 'Süden', lat: 48.56, lng: 11.26, km: 15, dinge: [
    { icon: '🌱', text: 'Schrobenhausener Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'ruegen', name: 'Rügen und Ostseeküste', teil: 'Norden', lat: 54.4, lng: 13.4, km: 40, dinge: [
    { icon: '🍊', text: 'Sanddorn (Saft, Öl, Fruchtaufstrich)' },
    { icon: '🐟', text: 'Räucherfisch vom Fischer' },
  ] },
  { id: 'teutoburger-wald', name: 'Teutoburger Wald', teil: 'Westen', lat: 52.0, lng: 8.75, km: 25, dinge: [
    { icon: '🥓', text: 'Westfälischer Schinken' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'soester-boerde', name: 'Soester Börde', teil: 'Westen', lat: 51.57, lng: 8.15, km: 18, dinge: [
    { icon: '🍞', text: 'Pumpernickel' },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'bergisches-land', name: 'Bergisches Land', teil: 'Westen', lat: 51.05, lng: 7.3, km: 22, dinge: [
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
    { icon: '🥛', text: 'Milch und Käse vom Hof' },
  ] },
  { id: 'vorgebirge', name: 'Vorgebirge (Bornheim)', teil: 'Westen', lat: 50.77, lng: 6.97, km: 12, dinge: [
    { icon: '🌱', text: 'Bornheimer Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🥬', text: 'Gemüse vom Feld', monate: [5, 6, 7, 8, 9, 10] },
  ] },
  { id: 'eifel', name: 'Eifel', teil: 'Westen', lat: 50.35, lng: 6.6, km: 35, dinge: [
    { icon: '🐟', text: 'Forellen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'ahrtal', name: 'Ahrtal', teil: 'Westen', lat: 50.53, lng: 7.05, km: 12, dinge: [
    { icon: '🍷', text: 'Spätburgunder vom Winzer' },
  ] },
  { id: 'mittelrhein', name: 'Mittelrheintal', teil: 'Westen', lat: 50.17, lng: 7.7, km: 18, dinge: [
    { icon: '🍷', text: 'Riesling vom Winzer' },
    { icon: '🍒', text: 'Mittelrhein-Kirschen', monate: [6, 7] },
  ] },
  { id: 'westerwald', name: 'Westerwald', teil: 'Westen', lat: 50.6, lng: 7.95, km: 22, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'nahe', name: 'Nahe', teil: 'Westen', lat: 49.82, lng: 7.72, km: 14, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
  { id: 'rheingau', name: 'Rheingau', teil: 'Westen', lat: 50.02, lng: 7.98, km: 12, dinge: [
    { icon: '🍷', text: 'Riesling vom Winzer' },
  ] },
  { id: 'saarland', name: 'Saarland und Bliesgau', teil: 'Westen', lat: 49.28, lng: 7.1, km: 25, dinge: [
    { icon: '🐑', text: 'Bliesgau-Lamm' },
    { icon: '🧃', text: 'Apfelsaft und Viez von Streuobstwiesen' },
  ] },
  { id: 'wetterau', name: 'Wetterau', teil: 'Westen', lat: 50.35, lng: 8.85, km: 18, dinge: [
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🧃', text: 'Apfelwein vom Kelterer' },
  ] },
  { id: 'odenwald', name: 'Odenwald', teil: 'Westen', lat: 49.65, lng: 8.95, km: 22, dinge: [
    { icon: '🧀', text: 'Odenwälder Kochkäse' },
    { icon: '🧃', text: 'Apfelwein und Apfelsaft' },
  ] },
  { id: 'nordhessen', name: 'Nordhessen', teil: 'Westen', lat: 51.28, lng: 9.55, km: 32, dinge: [
    { icon: '🌭', text: 'Ahle Wurst vom Hofmetzger' },
    { icon: '🍒', text: 'Witzenhäuser Kirschen', monate: [6, 7] },
  ] },
  { id: 'nordfriesland', name: 'Nordfriesland', teil: 'Norden', lat: 54.6, lng: 8.95, km: 30, dinge: [
    { icon: '🐑', text: 'Salzwiesenlamm' },
    { icon: '🦐', text: 'Nordseekrabben vom Kutter', monate: [3, 4, 5, 6, 7, 8, 9, 10, 11] },
  ] },
  { id: 'schlei', name: 'Angeln und Schlei', teil: 'Norden', lat: 54.62, lng: 9.8, km: 18, dinge: [
    { icon: '🥩', text: 'Fleisch vom Angler Sattelschwein' },
    { icon: '🐟', text: 'Räucherfisch' },
  ] },
  { id: 'holsteinische-schweiz', name: 'Holsteinische Schweiz', teil: 'Norden', lat: 54.15, lng: 10.6, km: 22, dinge: [
    { icon: '🥓', text: 'Holsteiner Katenschinken' },
    { icon: '🐟', text: 'Fisch aus den Seen' },
  ] },
  { id: 'ostfriesland', name: 'Ostfriesland', teil: 'Norden', lat: 53.45, lng: 7.4, km: 28, dinge: [
    { icon: '🦐', text: 'Nordseekrabben vom Kutter', monate: [3, 4, 5, 6, 7, 8, 9, 10, 11] },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'emsland', name: 'Emsland', teil: 'Norden', lat: 52.7, lng: 7.35, km: 28, dinge: [
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'oldenburger-muensterland', name: 'Oldenburger Münsterland', teil: 'Norden', lat: 52.78, lng: 8.2, km: 22, dinge: [
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'mittelweser', name: 'Mittelweser (Nienburg)', teil: 'Norden', lat: 52.65, lng: 9.2, km: 18, dinge: [
    { icon: '🌱', text: 'Nienburger Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'wendland', name: 'Wendland', teil: 'Norden', lat: 53.0, lng: 11.1, km: 20, dinge: [
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'harz', name: 'Harz', teil: 'Norden', lat: 51.75, lng: 10.65, km: 30, dinge: [
    { icon: '🥩', text: 'Fleisch vom Roten Höhenvieh' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
    { icon: '🐟', text: 'Forellen' },
  ] },
  { id: 'seenplatte', name: 'Mecklenburgische Seenplatte', teil: 'Osten', lat: 53.45, lng: 12.6, km: 38, dinge: [
    { icon: '🐟', text: 'Maränen und Räucherfisch vom Fischer' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'uckermark', name: 'Uckermark', teil: 'Osten', lat: 53.15, lng: 13.85, km: 28, dinge: [
    { icon: '🥩', text: 'Rindfleisch vom Uckermärker Rind' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'havelland', name: 'Havelland', teil: 'Osten', lat: 52.62, lng: 12.65, km: 20, dinge: [
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'altmark', name: 'Altmark', teil: 'Osten', lat: 52.7, lng: 11.45, km: 30, dinge: [
    { icon: '🌱', text: 'Spargel aus der Altmark', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'saale-unstrut', name: 'Saale-Unstrut', teil: 'Osten', lat: 51.2, lng: 11.75, km: 20, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
  { id: 'elbland', name: 'Sächsisches Elbland (Meißen)', teil: 'Osten', lat: 51.13, lng: 13.52, km: 18, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
  { id: 'erzgebirge', name: 'Erzgebirge', teil: 'Osten', lat: 50.6, lng: 13.0, km: 30, dinge: [
    { icon: '🐟', text: 'Forellen' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'hohenlohe', name: 'Hohenlohe', teil: 'Süden', lat: 49.18, lng: 9.75, km: 25, dinge: [
    { icon: '🥩', text: 'Fleisch vom Schwäbisch-Hällischen Landschwein' },
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
  { id: 'remstal', name: 'Remstal', teil: 'Süden', lat: 48.81, lng: 9.4, km: 14, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
  ] },
  { id: 'schwaebische-alb', name: 'Schwäbische Alb', teil: 'Süden', lat: 48.4, lng: 9.4, km: 38, dinge: [
    { icon: '🫘', text: 'Alblinsen' },
    { icon: '🐑', text: 'Alblamm' },
  ] },
  { id: 'ortenau', name: 'Ortenau', teil: 'Süden', lat: 48.47, lng: 8.02, km: 15, dinge: [
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🥃', text: 'Obstbrände' },
  ] },
  { id: 'markgraeflerland', name: 'Markgräflerland', teil: 'Süden', lat: 47.8, lng: 7.65, km: 14, dinge: [
    { icon: '🍷', text: 'Gutedel vom Winzer' },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'knoblauchsland', name: 'Knoblauchsland (Nürnberg)', teil: 'Süden', lat: 49.51, lng: 11.05, km: 8, dinge: [
    { icon: '🥬', text: 'Gemüse vom Feld', monate: [4, 5, 6, 7, 8, 9, 10, 11] },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'altmuehltal', name: 'Altmühltal', teil: 'Süden', lat: 48.93, lng: 11.2, km: 22, dinge: [
    { icon: '🐑', text: 'Altmühltaler Lamm' },
  ] },
  { id: 'hallertau', name: 'Hallertau und Abensberg', teil: 'Süden', lat: 48.68, lng: 11.8, km: 20, dinge: [
    { icon: '🌱', text: 'Abensberger Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🌿', text: 'Hopfenspargel', monate: [3, 4] },
  ] },
  { id: 'oberpfalz', name: 'Oberpfalz (Stiftland)', teil: 'Süden', lat: 49.87, lng: 12.32, km: 20, dinge: [
    { icon: '🐟', text: 'Oberpfälzer Karpfen', monate: [9, 10, 11, 12, 1, 2, 3, 4] },
  ] },
  { id: 'bayerischer-wald', name: 'Bayerischer Wald', teil: 'Süden', lat: 49.0, lng: 13.1, km: 32, dinge: [
    { icon: '🥃', text: 'Bärwurz und Obstbrände' },
    { icon: '🫐', text: 'Heidelbeeren', monate: [7, 8] },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'chiemgau', name: 'Chiemgau', teil: 'Süden', lat: 47.86, lng: 12.45, km: 22, dinge: [
    { icon: '🐟', text: 'Renken aus dem Chiemsee' },
    { icon: '🧀', text: 'Käse aus Hofkäsereien' },
  ] },
  { id: 'tegernsee', name: 'Tegernsee und Tölzer Land', teil: 'Süden', lat: 47.73, lng: 11.65, km: 20, dinge: [
    { icon: '🧀', text: 'Käse aus Heumilch' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'achterhoek', name: 'Achterhoek (Winterswijk)', teil: 'Niederlande', lat: 52.0, lng: 6.55, km: 18, dinge: [
    { icon: '🧀', text: 'Käse vom Bauernhof' },
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
  { id: 'zuid-limburg', name: 'Süd-Limburg (Valkenburg)', teil: 'Niederlande', lat: 50.85, lng: 5.88, km: 14, dinge: [
    { icon: '🍎', text: 'Äpfel und Birnen', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🍯', text: 'Limburger Apfelkraut (Stroop)' },
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
];

// Reihenfolge der Gruppen in Auswahllisten.
export const TEILE = ['Westen', 'Norden', 'Osten', 'Süden', 'Niederlande'];

const R = 6371;
function km([lng1, lat1], [lng2, lat2]) {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Was es dort jetzt gibt: Saisonware (gerade Saison) zuerst, dann Ganzjähriges. Außerhalb der Saison nichts.
export function jetztDort(region, now = new Date()) {
  const m = now.getMonth() + 1;
  const saison = region.dinge.filter((d) => d.monate?.includes(m)).map((d) => ({ ...d, saison: true }));
  const immer = region.dinge.filter((d) => !d.monate).map((d) => ({ ...d, saison: false }));
  return [...saison, ...immer];
}

// Region, in die man gerade hineinfährt: Punkt bis `vorKm` vor dem Rand, noch nicht gezeigt, und es gibt jetzt etwas.
export function regionBei(punkt, { gezeigt = new Set(), vorKm = 3, now = new Date(), regionen = REGIONEN } = {}) {
  return regionen
    .map((r) => ({ r, d: km(punkt, [r.lng, r.lat]) - r.km }))
    .filter(({ r, d }) => d <= vorKm && !gezeigt.has(r.id) && jetztDort(r, now).length)
    .sort((a, b) => a.d - b.d)[0]?.r || null;
}

// Regionen entlang einer Route (Koordinaten [lng, lat]) in Fahrtrichtung, nur mit etwas, das es jetzt gibt.
export function regionenDerRoute(coords, { now = new Date(), regionen = REGIONEN } = {}) {
  const step = Math.max(1, Math.floor(coords.length / 300));
  const treffer = new Map();
  for (let i = 0; i < coords.length; i += step) {
    for (const r of regionen) {
      if (!treffer.has(r.id) && km(coords[i], [r.lng, r.lat]) <= r.km) treffer.set(r.id, { region: r, i });
    }
  }
  return [...treffer.values()].sort((a, b) => a.i - b.i).map((t) => t.region).filter((r) => jetztDort(r, now).length);
}

// Hofläden der Route, die in der Region liegen.
export function hoefeInRegion(region, hoefe) {
  return hoefe.filter((h) => km([h.lng, h.lat], [region.lng, region.lat]) <= region.km);
}
