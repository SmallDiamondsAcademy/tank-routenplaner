// Regionale Spezialitäten: was es in einer Gegend typischerweise direkt beim Erzeuger (Hofladen, Hofautomat,
// Imkerei, Fischzucht, Weingut) zu kaufen gibt. Kommt man in der Live-Fahrt in eine Region, blendet die Karte
// das kurz ein; bei der Planung stehen die Regionen der Route über den Hofläden. Nur Erzeugnisse, keine Ketten.
// Jede Region ist ein Kreis (Mittelpunkt, Radius in km). `monate` = Saison (1 = Januar); ohne `monate` ganzjährig.
// `teil` (Bundesland) ordnet die Gegend in der Auswahl der Genussrouten ein. `still: true`: nur dort wählbar, nicht auf der
// Route oder in der Live-Fahrt einblenden, weil es nichts gibt, was gerade für diese Gegend typisch ist.
// Diese Liste ist handgepflegt und darf wachsen.

const FRUEHJAHR_SPARGEL = [4, 5, 6];

export const REGIONEN = [
  { id: 'bodensee', name: 'Bodensee', teil: 'Baden-Württemberg', lat: 47.65, lng: 9.4, km: 30, dinge: [
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3, 4] },
    { icon: '🐟', text: 'Felchen vom Fischer' },
    { icon: '🥃', text: 'Obstbrand' },
  ] },
  { id: 'buehl', name: 'Bühl (Baden)', teil: 'Baden-Württemberg', lat: 48.7, lng: 8.13, km: 10, dinge: [
    { icon: '🫐', text: 'Bühler Zwetschgen', monate: [8, 9] },
  ] },
  { id: 'hegau', name: 'Hegau und Obere Donau', teil: 'Baden-Württemberg', lat: 47.93, lng: 8.88, km: 24, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🐟', text: 'Forellen' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'heilbronn', name: 'Heilbronner Land', teil: 'Baden-Württemberg', lat: 49.15, lng: 9.18, km: 20, dinge: [
    { icon: '🍷', text: 'Trollinger und Lemberger vom Winzer' },
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
  ] },
  { id: 'hochrhein', name: 'Hochrhein und Südschwarzwald', teil: 'Baden-Württemberg', lat: 47.65, lng: 8.20, km: 24, dinge: [
    { icon: '🥓', text: 'Schwarzwälder Schinken' },
    { icon: '🥃', text: 'Obstbrände' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'hohenlohe', name: 'Hohenlohe', teil: 'Baden-Württemberg', lat: 49.18, lng: 9.75, km: 25, dinge: [
    { icon: '🥩', text: 'Fleisch vom Schwäbisch-Hällischen Landschwein' },
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
  { id: 'kaiserstuhl', name: 'Kaiserstuhl', teil: 'Baden-Württemberg', lat: 48.1, lng: 7.67, km: 15, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🍑', text: 'Obst', monate: [6, 7, 8, 9, 10] },
  ] },
  { id: 'karlsruhe', name: 'Karlsruhe und Bruchsal', teil: 'Baden-Württemberg', lat: 49.07, lng: 8.45, km: 16, still: true, dinge: [
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
  ] },
  { id: 'kraichgau', name: 'Kraichgau und Stromberg', teil: 'Baden-Württemberg', lat: 49.08, lng: 8.75, km: 20, still: true, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'markgraeflerland', name: 'Markgräflerland', teil: 'Baden-Württemberg', lat: 47.8, lng: 7.65, km: 14, dinge: [
    { icon: '🍷', text: 'Gutedel vom Winzer' },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'neckar-alb', name: 'Neckar und Zollernalb', teil: 'Baden-Württemberg', lat: 48.35, lng: 8.80, km: 22, still: true, dinge: [
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'nordschwarzwald', name: 'Nordschwarzwald (Calw, Pforzheim)', teil: 'Baden-Württemberg', lat: 48.75, lng: 8.68, km: 22, dinge: [
    { icon: '🥓', text: 'Schwarzwälder Schinken' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'oberschwaben', name: 'Oberschwaben (Biberach)', teil: 'Baden-Württemberg', lat: 48.02, lng: 9.75, km: 26, still: true, dinge: [
    { icon: '🧀', text: 'Käse aus Hofkäsereien' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'ortenau', name: 'Ortenau', teil: 'Baden-Württemberg', lat: 48.47, lng: 8.02, km: 15, dinge: [
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🥃', text: 'Obstbrände' },
  ] },
  { id: 'ostalb', name: 'Ostalb (Aalen, Heidenheim)', teil: 'Baden-Württemberg', lat: 48.80, lng: 10.05, km: 25, dinge: [
    { icon: '🐑', text: 'Alblamm' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'remstal', name: 'Remstal', teil: 'Baden-Württemberg', lat: 48.81, lng: 9.4, km: 14, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
  ] },
  { id: 'schwaebische-alb', name: 'Schwäbische Alb', teil: 'Baden-Württemberg', lat: 48.4, lng: 9.4, km: 38, dinge: [
    { icon: '🫘', text: 'Alblinsen' },
    { icon: '🐑', text: 'Alblamm' },
  ] },
  { id: 'schwarzwald', name: 'Schwarzwald', teil: 'Baden-Württemberg', lat: 48.1, lng: 8.2, km: 55, dinge: [
    { icon: '🥓', text: 'Schwarzwälder Schinken' },
    { icon: '🍒', text: 'Kirschwasser vom Hofbrenner' },
    { icon: '🐟', text: 'Schwarzwaldforellen' },
  ] },
  { id: 'schwetzingen', name: 'Schwetzingen', teil: 'Baden-Württemberg', lat: 49.38, lng: 8.57, km: 15, dinge: [
    { icon: '🌱', text: 'Schwetzinger Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'filder', name: 'Stuttgart und Filder', teil: 'Baden-Württemberg', lat: 48.70, lng: 9.18, km: 14, dinge: [
    { icon: '🥬', text: 'Filderkraut', monate: [9, 10, 11, 12] },
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
  { id: 'tauberfranken', name: 'Tauberfranken und Bauland', teil: 'Baden-Württemberg', lat: 49.55, lng: 9.60, km: 24, dinge: [
    { icon: '🌾', text: 'Grünkern' },
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
  { id: 'ulm', name: 'Ulm und Donautal', teil: 'Baden-Württemberg', lat: 48.40, lng: 10.05, km: 22, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
  ] },
  { id: 'westallgaeu', name: 'Westallgäu (Wangen, Lindau)', teil: 'Baden-Württemberg', lat: 47.70, lng: 9.85, km: 18, still: true, dinge: [
    { icon: '🧀', text: 'Käse aus Hofkäsereien' },
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'aischgrund', name: 'Aischgrund', teil: 'Bayern', lat: 49.68, lng: 10.72, km: 20, dinge: [
    { icon: '🐟', text: 'Aischgründer Spiegelkarpfen', monate: [9, 10, 11, 12, 1, 2, 3, 4] },
  ] },
  { id: 'allgaeu', name: 'Allgäu', teil: 'Bayern', lat: 47.7, lng: 10.3, km: 45, dinge: [
    { icon: '🧀', text: 'Allgäuer Bergkäse und Emmentaler aus Hofkäsereien' },
    { icon: '🥛', text: 'Heumilch' },
  ] },
  { id: 'altmuehltal', name: 'Altmühltal', teil: 'Bayern', lat: 48.93, lng: 11.2, km: 22, dinge: [
    { icon: '🐑', text: 'Altmühltaler Lamm' },
  ] },
  { id: 'amberg-schwandorf', name: 'Amberg und Schwandorf', teil: 'Bayern', lat: 49.38, lng: 12.00, km: 26, still: true, dinge: [
    { icon: '🐟', text: 'Karpfen', monate: [9, 10, 11, 12, 1, 2, 3, 4] },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'rothenburg', name: 'Ansbach und Rothenburg', teil: 'Bayern', lat: 49.27, lng: 10.35, km: 24, dinge: [
    { icon: '🐟', text: 'Karpfen', monate: [9, 10, 11, 12, 1, 2, 3, 4] },
    { icon: '🌭', text: 'Fränkische Bratwurst vom Hofmetzger' },
  ] },
  { id: 'augsburg', name: 'Augsburger Land', teil: 'Bayern', lat: 48.30, lng: 10.72, km: 24, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'bamberg', name: 'Bamberg', teil: 'Bayern', lat: 49.90, lng: 10.90, km: 14, dinge: [
    { icon: '🥔', text: 'Bamberger Hörnla', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🥬', text: 'Gemüse vom Feld', monate: [5, 6, 7, 8, 9, 10] },
  ] },
  { id: 'bayerischer-wald', name: 'Bayerischer Wald', teil: 'Bayern', lat: 49.0, lng: 13.1, km: 32, dinge: [
    { icon: '🥃', text: 'Bärwurz und Obstbrände' },
    { icon: '🫐', text: 'Heidelbeeren', monate: [7, 8] },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'berchtesgaden', name: 'Berchtesgadener Land', teil: 'Bayern', lat: 47.75, lng: 12.95, km: 22, still: true, dinge: [
    { icon: '🧀', text: 'Käse aus Hofkäsereien' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'cham', name: 'Cham und Oberer Bayerischer Wald', teil: 'Bayern', lat: 49.27, lng: 12.65, km: 24, still: true, dinge: [
    { icon: '🐟', text: 'Forellen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'chiemgau', name: 'Chiemgau', teil: 'Bayern', lat: 47.86, lng: 12.45, km: 22, dinge: [
    { icon: '🐟', text: 'Renken aus dem Chiemsee' },
    { icon: '🧀', text: 'Käse aus Hofkäsereien' },
  ] },
  { id: 'coburg', name: 'Coburger Land und Obermain', teil: 'Bayern', lat: 50.20, lng: 11.08, km: 24, dinge: [
    { icon: '🌭', text: 'Coburger Bratwurst vom Hofmetzger' },
    { icon: '🐟', text: 'Karpfen', monate: [9, 10, 11, 12, 1, 2, 3, 4] },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'donau-ries', name: 'Donau-Ries und Dillingen', teil: 'Bayern', lat: 48.68, lng: 10.60, km: 26, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'erding', name: 'Erding und Ebersberg', teil: 'Bayern', lat: 48.18, lng: 12.02, km: 20, still: true, dinge: [
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'fichtelgebirge', name: 'Frankenwald und Fichtelgebirge', teil: 'Bayern', lat: 50.17, lng: 11.80, km: 30, still: true, dinge: [
    { icon: '🐟', text: 'Forellen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'fraenkische-schweiz', name: 'Fränkische Schweiz', teil: 'Bayern', lat: 49.75, lng: 11.3, km: 25, dinge: [
    { icon: '🍒', text: 'Kirschen (großes Kirschanbaugebiet)', monate: [6, 7] },
    { icon: '🥃', text: 'Obstbrände' },
  ] },
  { id: 'seenland', name: 'Fränkisches Seenland (Spalt, Gunzenhausen)', teil: 'Bayern', lat: 49.10, lng: 10.80, km: 22, dinge: [
    { icon: '🍒', text: 'Spalter Kirschen', monate: [6, 7] },
    { icon: '🐟', text: 'Karpfen', monate: [9, 10, 11, 12, 1, 2, 3, 4] },
  ] },
  { id: 'fuenfseenland', name: 'Fünfseenland (Starnberg, Ammersee)', teil: 'Bayern', lat: 47.97, lng: 11.18, km: 20, dinge: [
    { icon: '🐟', text: 'Renken vom Fischer' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'gaeuboden', name: 'Gäuboden (Straubing)', teil: 'Bayern', lat: 48.80, lng: 12.62, km: 26, dinge: [
    { icon: '🥒', text: 'Einlegegurken', monate: [6, 7, 8, 9] },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'hallertau', name: 'Hallertau und Abensberg', teil: 'Bayern', lat: 48.68, lng: 11.8, km: 20, dinge: [
    { icon: '🌱', text: 'Abensberger Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🌿', text: 'Hopfenspargel', monate: [3, 4] },
  ] },
  { id: 'knoblauchsland', name: 'Knoblauchsland (Nürnberg)', teil: 'Bayern', lat: 49.51, lng: 11.05, km: 8, dinge: [
    { icon: '🥬', text: 'Gemüse vom Feld', monate: [4, 5, 6, 7, 8, 9, 10, 11] },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'landshut', name: 'Landshut und Vilstal', teil: 'Bayern', lat: 48.48, lng: 12.25, km: 24, still: true, dinge: [
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'muenchen', name: 'München und Dachauer Land', teil: 'Bayern', lat: 48.20, lng: 11.52, km: 26, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'hersbruck', name: 'Nürnberger Land und Hersbrucker Alb', teil: 'Bayern', lat: 49.48, lng: 11.48, km: 20, still: true, dinge: [
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🍒', text: 'Kirschen', monate: [6, 7] },
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
  ] },
  { id: 'oberpfalz', name: 'Oberpfalz (Stiftland)', teil: 'Bayern', lat: 49.87, lng: 12.32, km: 20, dinge: [
    { icon: '🐟', text: 'Oberpfälzer Karpfen', monate: [9, 10, 11, 12, 1, 2, 3, 4] },
  ] },
  { id: 'passauer-land', name: 'Passauer Land', teil: 'Bayern', lat: 48.60, lng: 13.42, km: 26, still: true, dinge: [
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
    { icon: '🥃', text: 'Obstbrände' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'pfaffenwinkel', name: 'Pfaffenwinkel und Werdenfelser Land', teil: 'Bayern', lat: 47.65, lng: 11.00, km: 26, dinge: [
    { icon: '🥩', text: 'Fleisch vom Murnau-Werdenfelser Rind' },
    { icon: '🧀', text: 'Käse aus Hofkäsereien' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'regensburg', name: 'Regensburg und Donautal', teil: 'Bayern', lat: 49.00, lng: 12.12, km: 22, still: true, dinge: [
    { icon: '🥬', text: 'Gemüse vom Feld', monate: [5, 6, 7, 8, 9, 10] },
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'rottal', name: 'Rottal und Inntal', teil: 'Bayern', lat: 48.35, lng: 12.85, km: 28, still: true, dinge: [
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
    { icon: '🥃', text: 'Obstbrände' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'schrobenhausen', name: 'Schrobenhausener Land', teil: 'Bayern', lat: 48.56, lng: 11.26, km: 15, dinge: [
    { icon: '🌱', text: 'Schrobenhausener Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'bad-kissingen', name: 'Schweinfurt und Bad Kissingen', teil: 'Bayern', lat: 50.15, lng: 10.15, km: 22, still: true, dinge: [
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'spessart', name: 'Spessart und Bayerischer Untermain', teil: 'Bayern', lat: 49.97, lng: 9.35, km: 26, dinge: [
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
    { icon: '🧃', text: 'Apfelwein und Apfelsaft' },
  ] },
  { id: 'steigerwald', name: 'Steigerwald und Haßberge', teil: 'Bayern', lat: 49.98, lng: 10.50, km: 22, still: true, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🐟', text: 'Karpfen', monate: [9, 10, 11, 12, 1, 2, 3, 4] },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'tegernsee', name: 'Tegernsee und Tölzer Land', teil: 'Bayern', lat: 47.73, lng: 11.65, km: 20, dinge: [
    { icon: '🧀', text: 'Käse aus Heumilch' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'unterallgaeu', name: 'Unterallgäu (Memmingen, Mindelheim)', teil: 'Bayern', lat: 48.05, lng: 10.40, km: 20, still: true, dinge: [
    { icon: '🧀', text: 'Käse aus Hofkäsereien' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'franken-wein', name: 'Weinfranken', teil: 'Bayern', lat: 49.8, lng: 10.05, km: 30, dinge: [
    { icon: '🍷', text: 'Silvaner im Bocksbeutel vom Winzer' },
  ] },
  { id: 'oderbruch', name: 'Barnim und Oderbruch', teil: 'Berlin und Brandenburg', lat: 52.70, lng: 13.98, km: 28, dinge: [
    { icon: '🪿', text: 'Gänse und Enten vom Hof', monate: [11, 12] },
    { icon: '🥬', text: 'Gemüse vom Feld', monate: [5, 6, 7, 8, 9, 10] },
  ] },
  { id: 'beelitz', name: 'Beelitz', teil: 'Berlin und Brandenburg', lat: 52.24, lng: 12.97, km: 15, dinge: [
    { icon: '🌱', text: 'Beelitzer Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
  ] },
  { id: 'elbe-elster', name: 'Elbe-Elster-Land', teil: 'Berlin und Brandenburg', lat: 51.63, lng: 13.48, km: 28, still: true, dinge: [
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'flaeming', name: 'Fläming', teil: 'Berlin und Brandenburg', lat: 52.05, lng: 12.95, km: 30, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'frankfurt-oder', name: 'Frankfurt (Oder) und Schlaubetal', teil: 'Berlin und Brandenburg', lat: 52.25, lng: 14.52, km: 24, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🐟', text: 'Forellen' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'havelland', name: 'Havelland', teil: 'Berlin und Brandenburg', lat: 52.62, lng: 12.65, km: 20, dinge: [
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'senftenberg', name: 'Lausitzer Seenland (Senftenberg)', teil: 'Berlin und Brandenburg', lat: 51.48, lng: 13.95, km: 24, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'niederlausitz', name: 'Niederlausitz (Cottbus, Peitz)', teil: 'Berlin und Brandenburg', lat: 51.75, lng: 14.40, km: 26, dinge: [
    { icon: '🐟', text: 'Peitzer Karpfen', monate: [9, 10, 11, 12, 1, 2, 3] },
    { icon: '🫒', text: 'Leinöl aus der Ölmühle' },
  ] },
  { id: 'oberhavel', name: 'Oberhavel und Berliner Norden', teil: 'Berlin und Brandenburg', lat: 52.72, lng: 13.25, km: 22, still: true, dinge: [
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'oder-spree', name: 'Oder-Spree-Seenland', teil: 'Berlin und Brandenburg', lat: 52.30, lng: 14.05, km: 30, still: true, dinge: [
    { icon: '🐟', text: 'Fisch aus den Seen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'prignitz', name: 'Prignitz', teil: 'Berlin und Brandenburg', lat: 53.08, lng: 12.05, km: 30, dinge: [
    { icon: '🥬', text: 'Knieperkohl', monate: [10, 11, 12, 1, 2, 3] },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'ruppiner-land', name: 'Ruppiner Land', teil: 'Berlin und Brandenburg', lat: 52.97, lng: 12.88, km: 26, still: true, dinge: [
    { icon: '🐟', text: 'Fisch aus den Seen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'spreewald', name: 'Spreewald', teil: 'Berlin und Brandenburg', lat: 51.87, lng: 14.0, km: 25, dinge: [
    { icon: '🥒', text: 'Spreewälder Gurken' },
    { icon: '🫒', text: 'Leinöl aus der Ölmühle' },
    { icon: '🌶️', text: 'Meerrettich' },
  ] },
  { id: 'teltow', name: 'Teltow', teil: 'Berlin und Brandenburg', lat: 52.4, lng: 13.27, km: 10, dinge: [
    { icon: '🥕', text: 'Teltower Rübchen', monate: [10, 11, 12, 1, 2, 3] },
  ] },
  { id: 'uckermark', name: 'Uckermark', teil: 'Berlin und Brandenburg', lat: 53.15, lng: 13.85, km: 28, dinge: [
    { icon: '🥩', text: 'Rindfleisch vom Uckermärker Rind' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'werder', name: 'Werder (Havel)', teil: 'Berlin und Brandenburg', lat: 52.38, lng: 12.93, km: 10, dinge: [
    { icon: '🍒', text: 'Kirschen', monate: [6, 7] },
    { icon: '🍎', text: 'Obst und Obstwein' },
  ] },
  { id: 'hersfeld', name: 'Bad Hersfeld und Waldhessen', teil: 'Hessen', lat: 50.92, lng: 9.80, km: 22, still: true, dinge: [
    { icon: '🌭', text: 'Ahle Wurst vom Hofmetzger' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'frankfurt', name: 'Frankfurt und Rhein-Main', teil: 'Hessen', lat: 50.08, lng: 8.65, km: 18, dinge: [
    { icon: '🌿', text: 'Kräuter für Grüne Soße', monate: [3, 4, 5, 6, 7, 8, 9, 10] },
    { icon: '🧃', text: 'Apfelwein vom Kelterer' },
  ] },
  { id: 'giessen', name: 'Gießen und Lahntal', teil: 'Hessen', lat: 50.55, lng: 8.45, km: 20, still: true, dinge: [
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'marburg', name: 'Marburger Land', teil: 'Hessen', lat: 50.83, lng: 8.75, km: 24, still: true, dinge: [
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'nordhessen', name: 'Nordhessen', teil: 'Hessen', lat: 51.28, lng: 9.55, km: 32, dinge: [
    { icon: '🌭', text: 'Ahle Wurst vom Hofmetzger' },
    { icon: '🍒', text: 'Witzenhäuser Kirschen', monate: [6, 7] },
  ] },
  { id: 'odenwald', name: 'Odenwald', teil: 'Hessen', lat: 49.65, lng: 8.95, km: 22, dinge: [
    { icon: '🧀', text: 'Odenwälder Kochkäse' },
    { icon: '🧃', text: 'Apfelwein und Apfelsaft' },
  ] },
  { id: 'rheingau', name: 'Rheingau', teil: 'Hessen', lat: 50.02, lng: 7.98, km: 12, dinge: [
    { icon: '🍷', text: 'Riesling vom Winzer' },
  ] },
  { id: 'rhoen', name: 'Rhön', teil: 'Hessen', lat: 50.45, lng: 9.95, km: 30, dinge: [
    { icon: '🐑', text: 'Rhönschaf' },
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
  ] },
  { id: 'schwalm', name: 'Schwalm und Knüll', teil: 'Hessen', lat: 50.92, lng: 9.28, km: 22, still: true, dinge: [
    { icon: '🌭', text: 'Ahle Wurst vom Hofmetzger' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'taunus', name: 'Taunus', teil: 'Hessen', lat: 50.30, lng: 8.35, km: 20, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'vogelsberg', name: 'Vogelsberg', teil: 'Hessen', lat: 50.53, lng: 9.22, km: 22, still: true, dinge: [
    { icon: '🐟', text: 'Forellen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'waldeck', name: 'Waldecker Land', teil: 'Hessen', lat: 51.23, lng: 8.92, km: 22, still: true, dinge: [
    { icon: '🌭', text: 'Ahle Wurst vom Hofmetzger' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'wetterau', name: 'Wetterau', teil: 'Hessen', lat: 50.35, lng: 8.85, km: 18, dinge: [
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🧃', text: 'Apfelwein vom Kelterer' },
  ] },
  { id: 'fischland', name: 'Fischland und Darß', teil: 'Mecklenburg-Vorpommern', lat: 54.33, lng: 12.60, km: 20, still: true, dinge: [
    { icon: '🍊', text: 'Sanddorn (Saft, Öl, Fruchtaufstrich)' },
    { icon: '🐟', text: 'Räucherfisch' },
  ] },
  { id: 'griese-gegend', name: 'Ludwigslust und Parchim', teil: 'Mecklenburg-Vorpommern', lat: 53.35, lng: 11.60, km: 28, still: true, dinge: [
    { icon: '🍊', text: 'Sanddorn (Saft, Öl, Fruchtaufstrich)' },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'mecklenburgische-schweiz', name: 'Mecklenburgische Schweiz', teil: 'Mecklenburg-Vorpommern', lat: 53.78, lng: 12.75, km: 22, still: true, dinge: [
    { icon: '🐟', text: 'Fisch aus den Seen' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'seenplatte', name: 'Mecklenburgische Seenplatte', teil: 'Mecklenburg-Vorpommern', lat: 53.45, lng: 12.6, km: 38, dinge: [
    { icon: '🐟', text: 'Maränen und Räucherfisch vom Fischer' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'neubrandenburg', name: 'Neubrandenburg und Tollensesee', teil: 'Mecklenburg-Vorpommern', lat: 53.52, lng: 13.35, km: 24, still: true, dinge: [
    { icon: '🐟', text: 'Fisch aus den Seen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'rostock', name: 'Rostock und Warnow', teil: 'Mecklenburg-Vorpommern', lat: 53.98, lng: 12.15, km: 28, still: true, dinge: [
    { icon: '🐟', text: 'Räucherfisch' },
    { icon: '🍊', text: 'Sanddorn (Saft, Öl, Fruchtaufstrich)' },
  ] },
  { id: 'ruegen', name: 'Rügen und Ostseeküste', teil: 'Mecklenburg-Vorpommern', lat: 54.4, lng: 13.4, km: 40, dinge: [
    { icon: '🍊', text: 'Sanddorn (Saft, Öl, Fruchtaufstrich)' },
    { icon: '🐟', text: 'Räucherfisch vom Fischer' },
  ] },
  { id: 'schwerin', name: 'Schwerin und Wismar', teil: 'Mecklenburg-Vorpommern', lat: 53.77, lng: 11.42, km: 28, still: true, dinge: [
    { icon: '🐟', text: 'Fisch aus den Seen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'stettiner-haff', name: 'Stettiner Haff (Ueckermünde)', teil: 'Mecklenburg-Vorpommern', lat: 53.68, lng: 14.00, km: 22, still: true, dinge: [
    { icon: '🐟', text: 'Räucherfisch' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'vorpommern', name: 'Vorpommern und Usedom', teil: 'Mecklenburg-Vorpommern', lat: 53.95, lng: 13.65, km: 34, dinge: [
    { icon: '🐟', text: 'Hering vom Fischer', monate: [2, 3, 4] },
    { icon: '🐟', text: 'Räucherfisch' },
    { icon: '🍊', text: 'Sanddorn (Saft, Öl, Fruchtaufstrich)' },
  ] },
  { id: 'altes-land', name: 'Altes Land', teil: 'Niedersachsen und Bremen', lat: 53.52, lng: 9.7, km: 20, dinge: [
    { icon: '🍎', text: 'Äpfel direkt vom Obsthof', monate: [8, 9, 10, 11, 12, 1, 2, 3, 4] },
    { icon: '🍒', text: 'Kirschen', monate: [6, 7] },
    { icon: '🧃', text: 'Apfelsaft und Obstbrand' },
  ] },
  { id: 'ammerland', name: 'Ammerland', teil: 'Niedersachsen und Bremen', lat: 53.2, lng: 7.95, km: 25, dinge: [
    { icon: '🥓', text: 'Ammerländer Schinken' },
    { icon: '🐟', text: 'Räucheraal' },
  ] },
  { id: 'braunschweig', name: 'Braunschweiger Land', teil: 'Niedersachsen und Bremen', lat: 52.28, lng: 10.58, km: 28, dinge: [
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🌭', text: 'Braunschweiger Mettwurst vom Hofmetzger' },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'wesermarsch', name: 'Bremen und Wesermarsch', teil: 'Niedersachsen und Bremen', lat: 53.17, lng: 8.70, km: 26, still: true, dinge: [
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'celle', name: 'Celler Land und Südheide', teil: 'Niedersachsen und Bremen', lat: 52.62, lng: 10.15, km: 24, dinge: [
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🍯', text: 'Heidehonig', monate: [8, 9, 10, 11, 12, 1, 2, 3, 4, 5] },
  ] },
  { id: 'cuxland', name: 'Cuxland und Wurster Nordseeküste', teil: 'Niedersachsen und Bremen', lat: 53.68, lng: 8.70, km: 26, still: true, dinge: [
    { icon: '🦐', text: 'Nordseekrabben vom Kutter', monate: [3, 4, 5, 6, 7, 8, 9, 10, 11] },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'diepholz', name: 'Diepholzer Land', teil: 'Niedersachsen und Bremen', lat: 52.72, lng: 8.62, km: 22, dinge: [
    { icon: '🐑', text: 'Moorschnucken-Fleisch' },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'elbe-weser', name: 'Elbe-Weser-Dreieck (Rotenburg, Zeven)', teil: 'Niedersachsen und Bremen', lat: 53.23, lng: 9.25, km: 24, dinge: [
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🫐', text: 'Heidelbeeren', monate: [7, 8] },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'emsland', name: 'Emsland', teil: 'Niedersachsen und Bremen', lat: 52.7, lng: 7.35, km: 28, dinge: [
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'friesland', name: 'Friesland und Wilhelmshaven (Jever)', teil: 'Niedersachsen und Bremen', lat: 53.55, lng: 7.95, km: 20, still: true, dinge: [
    { icon: '🦐', text: 'Nordseekrabben vom Kutter', monate: [3, 4, 5, 6, 7, 8, 9, 10, 11] },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'goettingen', name: 'Göttingen und Untereichsfeld', teil: 'Niedersachsen und Bremen', lat: 51.52, lng: 10.05, km: 20, dinge: [
    { icon: '🌭', text: 'Eichsfelder Mettwurst vom Hofmetzger' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'bentheim', name: 'Grafschaft Bentheim', teil: 'Niedersachsen und Bremen', lat: 52.45, lng: 7.05, km: 20, dinge: [
    { icon: '🐖', text: 'Fleisch vom Bunten Bentheimer Schwein' },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'hannover', name: 'Hannover und Calenberger Land', teil: 'Niedersachsen und Bremen', lat: 52.33, lng: 9.75, km: 24, still: true, dinge: [
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'harz', name: 'Harz', teil: 'Niedersachsen und Bremen', lat: 51.75, lng: 10.65, km: 30, dinge: [
    { icon: '🥩', text: 'Fleisch vom Roten Höhenvieh' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
    { icon: '🐟', text: 'Forellen' },
  ] },
  { id: 'kehdingen', name: 'Kehdingen und Oste', teil: 'Niedersachsen und Bremen', lat: 53.72, lng: 9.25, km: 18, still: true, dinge: [
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'leinebergland', name: 'Leinebergland und Solling', teil: 'Niedersachsen und Bremen', lat: 51.82, lng: 9.85, km: 26, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🐟', text: 'Forellen' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'heide', name: 'Lüneburger Heide', teil: 'Niedersachsen und Bremen', lat: 53.1, lng: 10.0, km: 40, dinge: [
    { icon: '🍯', text: 'Heidehonig', monate: [8, 9, 10, 11, 12, 1, 2, 3, 4, 5] },
    { icon: '🐑', text: 'Heidschnucken-Fleisch' },
    { icon: '🥔', text: 'Heide-Kartoffeln', monate: [7, 8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🫐', text: 'Heidelbeeren', monate: [7, 8] },
  ] },
  { id: 'mittelweser', name: 'Mittelweser (Nienburg)', teil: 'Niedersachsen und Bremen', lat: 52.65, lng: 9.2, km: 18, dinge: [
    { icon: '🌱', text: 'Nienburger Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'oldenburger-muensterland', name: 'Oldenburger Münsterland', teil: 'Niedersachsen und Bremen', lat: 52.78, lng: 8.2, km: 22, dinge: [
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'osnabruecker-land', name: 'Osnabrücker Land', teil: 'Niedersachsen und Bremen', lat: 52.33, lng: 8.05, km: 26, still: true, dinge: [
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'ostfriesland', name: 'Ostfriesland', teil: 'Niedersachsen und Bremen', lat: 53.45, lng: 7.4, km: 28, dinge: [
    { icon: '🦐', text: 'Nordseekrabben vom Kutter', monate: [3, 4, 5, 6, 7, 8, 9, 10, 11] },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'papenburg', name: 'Papenburg und Leer', teil: 'Niedersachsen und Bremen', lat: 53.08, lng: 7.45, km: 20, still: true, dinge: [
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'uelzen', name: 'Uelzener Land', teil: 'Niedersachsen und Bremen', lat: 52.90, lng: 10.58, km: 24, still: true, dinge: [
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'wendland', name: 'Wendland', teil: 'Niedersachsen und Bremen', lat: 53.0, lng: 11.1, km: 20, dinge: [
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'weserbergland', name: 'Weserbergland', teil: 'Niedersachsen und Bremen', lat: 51.98, lng: 9.35, km: 28, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🐟', text: 'Forellen' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'rurland', name: 'Aachen, Düren und Heinsberg', teil: 'Nordrhein-Westfalen', lat: 50.95, lng: 6.25, km: 28, dinge: [
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍯', text: 'Rheinisches Apfelkraut' },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
  ] },
  { id: 'bergisches-land', name: 'Bergisches Land', teil: 'Nordrhein-Westfalen', lat: 51.05, lng: 7.3, km: 22, dinge: [
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
    { icon: '🥛', text: 'Milch und Käse vom Hof' },
  ] },
  { id: 'bonn', name: 'Bonn und Rhein-Sieg', teil: 'Nordrhein-Westfalen', lat: 50.72, lng: 7.20, km: 20, still: true, dinge: [
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
  ] },
  { id: 'duesseldorf', name: 'Düsseldorf und Neuss', teil: 'Nordrhein-Westfalen', lat: 51.20, lng: 6.70, km: 20, still: true, dinge: [
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'eifel', name: 'Eifel', teil: 'Nordrhein-Westfalen', lat: 50.35, lng: 6.6, km: 35, dinge: [
    { icon: '🐟', text: 'Forellen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'guetersloh', name: 'Kreis Gütersloh und Warendorf', teil: 'Nordrhein-Westfalen', lat: 51.95, lng: 8.22, km: 20, still: true, dinge: [
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'maerkischer-kreis', name: 'Märkischer Kreis und Unna', teil: 'Nordrhein-Westfalen', lat: 51.42, lng: 7.68, km: 22, still: true, dinge: [
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'minden', name: 'Mindener Land', teil: 'Nordrhein-Westfalen', lat: 52.33, lng: 8.80, km: 22, dinge: [
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🌭', text: 'Stippgrütze vom Hofmetzger', monate: [10, 11, 12, 1, 2, 3] },
  ] },
  { id: 'muensterland', name: 'Münsterland', teil: 'Nordrhein-Westfalen', lat: 51.96, lng: 7.55, km: 40, dinge: [
    { icon: '🥓', text: 'Westfälischer Knochenschinken' },
    { icon: '🍞', text: 'Pumpernickel vom Hofbäcker' },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'niederrhein', name: 'Niederrhein', teil: 'Nordrhein-Westfalen', lat: 51.62, lng: 6.35, km: 35, dinge: [
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'nordeifel', name: 'Nordeifel (Monschau)', teil: 'Nordrhein-Westfalen', lat: 50.62, lng: 6.32, km: 18, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🐟', text: 'Forellen' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'hochstift', name: 'Paderborner Land und Höxter', teil: 'Nordrhein-Westfalen', lat: 51.68, lng: 9.00, km: 28, dinge: [
    { icon: '🧀', text: 'Nieheimer Käse' },
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'ruhrgebiet', name: 'Ruhrgebiet', teil: 'Nordrhein-Westfalen', lat: 51.50, lng: 7.15, km: 28, still: true, dinge: [
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
  ] },
  { id: 'sauerland', name: 'Sauerland', teil: 'Nordrhein-Westfalen', lat: 51.22, lng: 8.15, km: 40, dinge: [
    { icon: '🐟', text: 'Forellen aus Teichwirtschaften' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
    { icon: '🥩', text: 'Sauerländer Schinken und Wurst' },
  ] },
  { id: 'siegerland', name: 'Siegerland und Wittgenstein', teil: 'Nordrhein-Westfalen', lat: 50.97, lng: 8.22, km: 24, still: true, dinge: [
    { icon: '🐟', text: 'Forellen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'soester-boerde', name: 'Soester Börde', teil: 'Nordrhein-Westfalen', lat: 51.57, lng: 8.15, km: 18, dinge: [
    { icon: '🍞', text: 'Pumpernickel' },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'teutoburger-wald', name: 'Teutoburger Wald', teil: 'Nordrhein-Westfalen', lat: 52.0, lng: 8.75, km: 25, dinge: [
    { icon: '🥓', text: 'Westfälischer Schinken' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'vorgebirge', name: 'Vorgebirge (Bornheim)', teil: 'Nordrhein-Westfalen', lat: 50.77, lng: 6.97, km: 12, dinge: [
    { icon: '🌱', text: 'Bornheimer Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🥬', text: 'Gemüse vom Feld', monate: [5, 6, 7, 8, 9, 10] },
  ] },
  { id: 'westmuensterland', name: 'Westmünsterland (Borken, Ahaus)', teil: 'Nordrhein-Westfalen', lat: 51.95, lng: 6.93, km: 22, still: true, dinge: [
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥬', text: 'Grünkohl', monate: [11, 12, 1, 2] },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'ahrtal', name: 'Ahrtal', teil: 'Rheinland-Pfalz und Saarland', lat: 50.53, lng: 7.05, km: 12, dinge: [
    { icon: '🍷', text: 'Spätburgunder vom Winzer' },
  ] },
  { id: 'hochwald', name: 'Hochwald und St. Wendeler Land', teil: 'Rheinland-Pfalz und Saarland', lat: 49.57, lng: 7.15, km: 22, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'hunsrueck', name: 'Hunsrück', teil: 'Rheinland-Pfalz und Saarland', lat: 49.98, lng: 7.42, km: 20, still: true, dinge: [
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'mittelrhein', name: 'Mittelrheintal', teil: 'Rheinland-Pfalz und Saarland', lat: 50.17, lng: 7.7, km: 18, dinge: [
    { icon: '🍷', text: 'Riesling vom Winzer' },
    { icon: '🍒', text: 'Mittelrhein-Kirschen', monate: [6, 7] },
  ] },
  { id: 'mosel', name: 'Mosel', teil: 'Rheinland-Pfalz und Saarland', lat: 49.95, lng: 7.1, km: 30, dinge: [
    { icon: '🍷', text: 'Riesling direkt vom Weingut' },
    { icon: '🍑', text: 'Weinbergpfirsich', monate: [8, 9] },
  ] },
  { id: 'nahe', name: 'Nahe', teil: 'Rheinland-Pfalz und Saarland', lat: 49.82, lng: 7.72, km: 14, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
  { id: 'pfalz', name: 'Pfalz', teil: 'Rheinland-Pfalz und Saarland', lat: 49.3, lng: 8.1, km: 35, dinge: [
    { icon: '🌰', text: 'Esskastanien („Keschde“)', monate: [10, 11] },
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🥩', text: 'Saumagen vom Hofmetzger' },
  ] },
  { id: 'rheinhessen', name: 'Rheinhessen', teil: 'Rheinland-Pfalz und Saarland', lat: 49.85, lng: 8.1, km: 25, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
  ] },
  { id: 'saarland', name: 'Saarland und Bliesgau', teil: 'Rheinland-Pfalz und Saarland', lat: 49.28, lng: 7.1, km: 25, dinge: [
    { icon: '🐑', text: 'Bliesgau-Lamm' },
    { icon: '🧃', text: 'Apfelsaft und Viez von Streuobstwiesen' },
  ] },
  { id: 'bitburg', name: 'Südeifel (Bitburg)', teil: 'Rheinland-Pfalz und Saarland', lat: 49.97, lng: 6.50, km: 22, still: true, dinge: [
    { icon: '🥃', text: 'Obstbrände' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'trier', name: 'Trier, Saar und Obermosel', teil: 'Rheinland-Pfalz und Saarland', lat: 49.65, lng: 6.52, km: 24, dinge: [
    { icon: '🍷', text: 'Riesling und Elbling vom Winzer' },
    { icon: '🧃', text: 'Viez (Apfelwein)' },
  ] },
  { id: 'westerwald', name: 'Westerwald', teil: 'Rheinland-Pfalz und Saarland', lat: 50.6, lng: 7.95, km: 22, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'westpfalz', name: 'Westpfalz (Kaiserslautern, Pirmasens)', teil: 'Rheinland-Pfalz und Saarland', lat: 49.38, lng: 7.62, km: 24, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'chemnitz-zwickau', name: 'Chemnitz und Zwickau', teil: 'Sachsen', lat: 50.78, lng: 12.65, km: 24, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'erzgebirge', name: 'Erzgebirge', teil: 'Sachsen', lat: 50.6, lng: 13.0, km: 30, dinge: [
    { icon: '🐟', text: 'Forellen' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'osterzgebirge', name: 'Freiberg und Osterzgebirge', teil: 'Sachsen', lat: 50.80, lng: 13.45, km: 22, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🐟', text: 'Forellen' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'leipzig', name: 'Leipziger Land', teil: 'Sachsen', lat: 51.30, lng: 12.40, km: 28, still: true, dinge: [
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🍯', text: 'Honig' },
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
  ] },
  { id: 'mittelsachsen', name: 'Mittelsachsen (Döbeln, Mittweida)', teil: 'Sachsen', lat: 51.05, lng: 12.95, km: 24, still: true, dinge: [
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'lausitz', name: 'Oberlausitz', teil: 'Sachsen', lat: 51.25, lng: 14.55, km: 30, dinge: [
    { icon: '🐟', text: 'Lausitzer Teichkarpfen', monate: [9, 10, 11, 12, 1, 2, 3] },
  ] },
  { id: 'saechsische-schweiz', name: 'Sächsische Schweiz', teil: 'Sachsen', lat: 50.93, lng: 14.08, km: 22, still: true, dinge: [
    { icon: '🐟', text: 'Forellen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'elbland', name: 'Sächsisches Elbland (Meißen)', teil: 'Sachsen', lat: 51.13, lng: 13.52, km: 18, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
  { id: 'torgau', name: 'Torgau und Dahlener Heide', teil: 'Sachsen', lat: 51.53, lng: 12.95, km: 24, still: true, dinge: [
    { icon: '🐟', text: 'Karpfen', monate: [9, 10, 11, 12, 1, 2, 3, 4] },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'vogtland', name: 'Vogtland', teil: 'Sachsen', lat: 50.45, lng: 12.15, km: 26, still: true, dinge: [
    { icon: '🐟', text: 'Forellen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'zittau', name: 'Zittauer Gebirge', teil: 'Sachsen', lat: 50.90, lng: 14.75, km: 16, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
  ] },
  { id: 'altmark', name: 'Altmark', teil: 'Sachsen-Anhalt', lat: 52.7, lng: 11.45, km: 30, dinge: [
    { icon: '🌱', text: 'Spargel aus der Altmark', monate: FRUEHJAHR_SPARGEL },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'anhalt', name: 'Anhalt und Wittenberg', teil: 'Sachsen-Anhalt', lat: 51.82, lng: 12.35, km: 30, still: true, dinge: [
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'harzvorland', name: 'Harzvorland (Halberstadt, Quedlinburg)', teil: 'Sachsen-Anhalt', lat: 51.86, lng: 11.10, km: 22, still: true, dinge: [
    { icon: '🍯', text: 'Honig' },
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'jerichower-land', name: 'Jerichower Land', teil: 'Sachsen-Anhalt', lat: 52.35, lng: 12.05, km: 26, still: true, dinge: [
    { icon: '🌱', text: 'Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'boerde', name: 'Magdeburger Börde', teil: 'Sachsen-Anhalt', lat: 52.08, lng: 11.52, km: 30, dinge: [
    { icon: '🧅', text: 'Zwiebeln aus der Börde', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'mansfeld', name: 'Mansfelder Land und Salzland', teil: 'Sachsen-Anhalt', lat: 51.62, lng: 11.62, km: 24, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
    { icon: '🍑', text: 'Obst', monate: [6, 7, 8, 9, 10] },
  ] },
  { id: 'saale-unstrut', name: 'Saale-Unstrut', teil: 'Sachsen-Anhalt', lat: 51.2, lng: 11.75, km: 20, dinge: [
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
  { id: 'schlei', name: 'Angeln und Schlei', teil: 'Schleswig-Holstein und Hamburg', lat: 54.62, lng: 9.8, km: 18, dinge: [
    { icon: '🥩', text: 'Fleisch vom Angler Sattelschwein' },
    { icon: '🐟', text: 'Räucherfisch' },
  ] },
  { id: 'dithmarschen', name: 'Dithmarschen', teil: 'Schleswig-Holstein und Hamburg', lat: 54.12, lng: 9.05, km: 30, dinge: [
    { icon: '🥬', text: 'Kohl (größtes Kohlanbaugebiet Europas)', monate: [9, 10, 11, 12, 1, 2] },
    { icon: '🐑', text: 'Lammfleisch vom Deich' },
  ] },
  { id: 'fehmarn', name: 'Fehmarn und Wagrien', teil: 'Schleswig-Holstein und Hamburg', lat: 54.38, lng: 11.02, km: 18, still: true, dinge: [
    { icon: '🐟', text: 'Räucherfisch' },
    { icon: '🥔', text: 'Kartoffeln' },
  ] },
  { id: 'flensburg', name: 'Flensburger Förde', teil: 'Schleswig-Holstein und Hamburg', lat: 54.75, lng: 9.35, km: 20, still: true, dinge: [
    { icon: '🐟', text: 'Räucherfisch' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'holsteinische-schweiz', name: 'Holsteinische Schweiz', teil: 'Schleswig-Holstein und Hamburg', lat: 54.15, lng: 10.6, km: 22, dinge: [
    { icon: '🥓', text: 'Holsteiner Katenschinken' },
    { icon: '🐟', text: 'Fisch aus den Seen' },
  ] },
  { id: 'kiel', name: 'Kieler Förde und Eckernförde', teil: 'Schleswig-Holstein und Hamburg', lat: 54.35, lng: 9.98, km: 26, dinge: [
    { icon: '🐟', text: 'Kieler Sprotten aus der Räucherei' },
    { icon: '🥓', text: 'Holsteiner Katenschinken' },
  ] },
  { id: 'lauenburg', name: 'Lauenburgische Seen', teil: 'Schleswig-Holstein und Hamburg', lat: 53.58, lng: 10.68, km: 22, dinge: [
    { icon: '🐟', text: 'Schaalsee-Maränen' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'luebeck', name: 'Lübecker Bucht', teil: 'Schleswig-Holstein und Hamburg', lat: 53.92, lng: 10.75, km: 18, still: true, dinge: [
    { icon: '🐟', text: 'Räucherfisch' },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
  ] },
  { id: 'mittelholstein', name: 'Mittelholstein und Unterelbe', teil: 'Schleswig-Holstein und Hamburg', lat: 53.95, lng: 9.72, km: 28, dinge: [
    { icon: '🐟', text: 'Glückstädter Matjes', monate: [6, 7, 8] },
    { icon: '🥓', text: 'Holsteiner Katenschinken' },
  ] },
  { id: 'nordfriesland', name: 'Nordfriesland', teil: 'Schleswig-Holstein und Hamburg', lat: 54.6, lng: 8.95, km: 30, dinge: [
    { icon: '🐑', text: 'Salzwiesenlamm' },
    { icon: '🦐', text: 'Nordseekrabben vom Kutter', monate: [3, 4, 5, 6, 7, 8, 9, 10, 11] },
  ] },
  { id: 'stormarn', name: 'Stormarn', teil: 'Schleswig-Holstein und Hamburg', lat: 53.76, lng: 10.25, km: 20, still: true, dinge: [
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🥔', text: 'Kartoffeln' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'sylt', name: 'Sylt, Föhr und Amrum', teil: 'Schleswig-Holstein und Hamburg', lat: 54.90, lng: 8.33, km: 30, dinge: [
    { icon: '🦐', text: 'Nordseekrabben vom Kutter', monate: [3, 4, 5, 6, 7, 8, 9, 10, 11] },
    { icon: '🦪', text: 'Sylter Austern' },
  ] },
  { id: 'vierlande', name: 'Vier- und Marschlande', teil: 'Schleswig-Holstein und Hamburg', lat: 53.45, lng: 10.15, km: 12, dinge: [
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7] },
    { icon: '🥬', text: 'Gemüse vom Feld', monate: [5, 6, 7, 8, 9, 10] },
  ] },
  { id: 'altenburg', name: 'Altenburger Land', teil: 'Thüringen', lat: 50.98, lng: 12.42, km: 16, dinge: [
    { icon: '🧀', text: 'Altenburger Ziegenkäse' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'erfurt', name: 'Erfurt und Thüringer Becken', teil: 'Thüringen', lat: 51.10, lng: 10.98, km: 28, dinge: [
    { icon: '🥬', text: 'Erfurter Brunnenkresse', monate: [9, 10, 11, 12, 1, 2, 3, 4] },
    { icon: '🍒', text: 'Kirschen', monate: [6, 7] },
    { icon: '🌭', text: 'Thüringer Rostbratwurst vom Hofmetzger' },
  ] },
  { id: 'hainich', name: 'Hainich und Eichsfeld', teil: 'Thüringen', lat: 51.25, lng: 10.32, km: 24, dinge: [
    { icon: '🌭', text: 'Eichsfelder Mettwurst vom Hofmetzger' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'kyffhaeuser', name: 'Kyffhäuser und Südharz', teil: 'Thüringen', lat: 51.45, lng: 10.95, km: 22, still: true, dinge: [
    { icon: '🌭', text: 'Thüringer Rostbratwurst vom Hofmetzger' },
    { icon: '🧃', text: 'Apfelsaft von Streuobstwiesen' },
    { icon: '🍯', text: 'Honig' },
  ] },
  { id: 'ostthueringen', name: 'Ostthüringen (Gera, Schleiz)', teil: 'Thüringen', lat: 50.72, lng: 12.00, km: 24, dinge: [
    { icon: '🐟', text: 'Karpfen aus den Plothener Teichen', monate: [9, 10, 11, 12, 1, 2, 3] },
    { icon: '🌭', text: 'Thüringer Rostbratwurst vom Hofmetzger' },
  ] },
  { id: 'saaleland', name: 'Saaleland (Saalfeld, Jena)', teil: 'Thüringen', lat: 50.75, lng: 11.50, km: 26, still: true, dinge: [
    { icon: '🌭', text: 'Thüringer Rostbratwurst vom Hofmetzger' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'thueringen', name: 'Thüringer Wald', teil: 'Thüringen', lat: 50.65, lng: 10.8, km: 40, dinge: [
    { icon: '🌭', text: 'Thüringer Rostbratwurst und Leberwurst vom Hofmetzger' },
    { icon: '🫐', text: 'Heidelbeeren', monate: [7, 8] },
  ] },
  { id: 'wartburg', name: 'Wartburgregion', teil: 'Thüringen', lat: 50.88, lng: 10.17, km: 22, still: true, dinge: [
    { icon: '🌭', text: 'Thüringer Rostbratwurst vom Hofmetzger' },
    { icon: '🍯', text: 'Honig' },
    { icon: '🦌', text: 'Wild aus der Region', monate: [10, 11, 12, 1] },
  ] },
  { id: 'achterhoek', name: 'Achterhoek (Winterswijk)', teil: 'Niederlande', lat: 52.0, lng: 6.55, km: 18, dinge: [
    { icon: '🧀', text: 'Käse vom Bauernhof' },
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
  { id: 'limburg-nl', name: 'Nord-Limburg (Venlo)', teil: 'Niederlande', lat: 51.42, lng: 6.12, km: 22, dinge: [
    { icon: '🌱', text: 'Limburger Spargel', monate: FRUEHJAHR_SPARGEL },
    { icon: '🍄', text: 'Champignons' },
    { icon: '🍓', text: 'Erdbeeren', monate: [5, 6, 7, 8] },
  ] },
  { id: 'zuid-limburg', name: 'Süd-Limburg (Valkenburg)', teil: 'Niederlande', lat: 50.85, lng: 5.88, km: 14, dinge: [
    { icon: '🍎', text: 'Äpfel und Birnen', monate: [8, 9, 10, 11, 12, 1, 2, 3] },
    { icon: '🍯', text: 'Limburger Apfelkraut (Stroop)' },
    { icon: '🍷', text: 'Wein vom Winzer' },
  ] },
  { id: 'cornwall', name: 'Cornwall', teil: 'England', lat: 50.35, lng: -4.9, km: 45, dinge: [
    { icon: '🥛', text: 'Clotted Cream, dicker Rahm zu Scones' },
    { icon: '🧀', text: 'Cornish Yarg, Käse im Brennnesselblatt' },
  ] },
  { id: 'cotswolds', name: 'Cotswolds', teil: 'England', lat: 51.83, lng: -1.85, km: 30, dinge: [
    { icon: '🧀', text: 'Gloucester-Käse' },
    { icon: '🥩', text: 'Lammfleisch vom Hof' },
  ] },
  { id: 'devon', name: 'Devon', teil: 'England', lat: 50.75, lng: -3.8, km: 38, dinge: [
    { icon: '🥛', text: 'Clotted Cream, dicker Rahm zu Scones' },
    { icon: '🍎', text: 'Apfelwein (Cider)' },
  ] },
  { id: 'herefordshire', name: 'Herefordshire', teil: 'England', lat: 52.08, lng: -2.75, km: 24, dinge: [
    { icon: '🥩', text: 'Hereford-Rind' },
    { icon: '🍎', text: 'Apfelwein (Cider)' },
  ] },
  { id: 'kent', name: 'Kent, der Garten Englands', teil: 'England', lat: 51.2, lng: 0.75, km: 38, dinge: [
    { icon: '🍒', text: 'Kirschen', monate: [6, 7] },
    { icon: '🍎', text: 'Äpfel', monate: [8, 9, 10, 11, 12] },
    { icon: '🍷', text: 'Wein und Sekt vom Winzer' },
  ] },
  { id: 'lake-district', name: 'Lake District', teil: 'England', lat: 54.5, lng: -3.1, km: 28, dinge: [
    { icon: '🌭', text: 'Cumberland-Bratwurst' },
    { icon: '🥩', text: 'Herdwick-Lamm' },
  ] },
  { id: 'lancashire', name: 'Lancashire', teil: 'England', lat: 53.85, lng: -2.65, km: 24, dinge: [
    { icon: '🧀', text: 'Lancashire-Käse' },
  ] },
  { id: 'leicestershire', name: 'Leicestershire (Melton Mowbray)', teil: 'England', lat: 52.75, lng: -1.0, km: 26, dinge: [
    { icon: '🧀', text: 'Stilton und Red Leicester' },
    { icon: '🥧', text: 'Melton Mowbray Pork Pie' },
  ] },
  { id: 'norfolk', name: 'Norfolk', teil: 'England', lat: 52.7, lng: 1.0, km: 40, dinge: [
    { icon: '🦀', text: 'Krebse aus Cromer', monate: [4, 5, 6, 7, 8, 9] },
    { icon: '🥔', text: 'Kartoffeln und Gemüse vom Hof' },
  ] },
  { id: 'northumberland', name: 'Northumberland', teil: 'England', lat: 55.35, lng: -1.8, km: 34, dinge: [
    { icon: '🐟', text: 'Geräucherter Hering aus Craster' },
    { icon: '🥩', text: 'Lammfleisch vom Hof' },
  ] },
  { id: 'peak-district', name: 'Peak District', teil: 'England', lat: 53.2, lng: -1.75, km: 26, dinge: [
    { icon: '🥧', text: 'Bakewell Pudding' },
    { icon: '🧀', text: 'Stilton aus Hartington' },
  ] },
  { id: 'somerset', name: 'Somerset', teil: 'England', lat: 51.15, lng: -2.85, km: 32, dinge: [
    { icon: '🧀', text: 'Cheddar aus der Heimat des Cheddars' },
    { icon: '🍎', text: 'Apfelwein (Cider)' },
  ] },
  { id: 'sussex', name: 'Sussex', teil: 'England', lat: 50.95, lng: -0.15, km: 38, dinge: [
    { icon: '🍷', text: 'Sekt und Wein vom Winzer' },
  ] },
  { id: 'worcestershire', name: 'Worcestershire (Evesham)', teil: 'England', lat: 52.12, lng: -2.05, km: 20, dinge: [
    { icon: '🌱', text: 'Spargel aus Evesham', monate: [4, 5, 6] },
    { icon: '🫐', text: 'Pflaumen aus Pershore', monate: [8, 9] },
    { icon: '🍎', text: 'Apfel- und Birnenwein' },
  ] },
  { id: 'west-yorkshire', name: 'West Yorkshire (Wakefield)', teil: 'England', lat: 53.72, lng: -1.5, km: 18, dinge: [
    { icon: '🌿', text: 'Rhabarber, im Dunkeln bei Kerzenlicht geerntet', monate: [1, 2, 3] },
  ] },
  { id: 'yorkshire-dales', name: 'Yorkshire Dales', teil: 'England', lat: 54.25, lng: -2.1, km: 28, dinge: [
    { icon: '🧀', text: 'Wensleydale-Käse' },
    { icon: '🥩', text: 'Lammfleisch vom Hof' },
  ] },
];

// Reihenfolge der Gruppen in Auswahllisten.
export const TEILE = [
  'Baden-Württemberg',
  'Bayern',
  'Berlin und Brandenburg',
  'Hessen',
  'Mecklenburg-Vorpommern',
  'Niedersachsen und Bremen',
  'Nordrhein-Westfalen',
  'Rheinland-Pfalz und Saarland',
  'Sachsen',
  'Sachsen-Anhalt',
  'Schleswig-Holstein und Hamburg',
  'Thüringen',
  'Niederlande',
  'England',
];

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
    .filter(({ r, d }) => !r.still && d <= vorKm && !gezeigt.has(r.id) && jetztDort(r, now).length)
    .sort((a, b) => a.d - b.d)[0]?.r || null;
}

// Regionen entlang einer Route (Koordinaten [lng, lat]) in Fahrtrichtung, nur mit etwas, das es jetzt gibt.
export function regionenDerRoute(coords, { now = new Date(), regionen = REGIONEN } = {}) {
  const step = Math.max(1, Math.floor(coords.length / 300));
  const treffer = new Map();
  for (let i = 0; i < coords.length; i += step) {
    for (const r of regionen) {
      if (!r.still && !treffer.has(r.id) && km(coords[i], [r.lng, r.lat]) <= r.km) treffer.set(r.id, { region: r, i });
    }
  }
  return [...treffer.values()].sort((a, b) => a.i - b.i).map((t) => t.region).filter((r) => jetztDort(r, now).length);
}

// Hofläden der Route, die in der Region liegen.
export function hoefeInRegion(region, hoefe) {
  return hoefe.filter((h) => km([h.lng, h.lat], [region.lng, region.lat]) <= region.km);
}
