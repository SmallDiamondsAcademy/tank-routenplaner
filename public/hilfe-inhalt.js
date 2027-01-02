// Texte für „So geht’s“: je Bereich ein Satz, drei kurze Schritte und ein Tipp.
// Neuer Bereich: hier eintragen, Bild in hilfe-bilder.js, Knopf mit hilfeKnopf('id') oder data-hilfe="id" an die Überschrift.
// `braucht` blendet einen Bereich aus, wenn es ihn auf der Seite nicht gibt. `los` sagt, wohin „Ausprobieren“ führt.
// `anker` ist die Stelle in der ausführlichen Anleitung.

export const BEREICHE = {
  tanken: {
    titel: 'Günstig tanken', kurz: 'Die beste Tankstelle auf deiner Strecke',
    satz: 'Du sagst, wohin es geht. Die Goldroute zeigt dir, wo sich das Tanken lohnt.',
    schritte: ['Start und Ziel eintippen oder über „Sprechen“ ansagen.', 'Restreichweite vom Bordcomputer eintragen. Dann siehst du nur Tankstellen, die du sicher erreichst.', '„Losfahren“ sucht die Preise und startet gleich die Navigation.'],
    tipp: 'Erst einmal schauen? „Nur planen und ansehen“ zeigt Route, Preise und Tankplan in Ruhe.',
    anker: 'route', los: { tab: 'route', ziel: '#plan' },
  },
  strecken: {
    titel: 'Deine Lieblinge', kurz: 'Lieblingsziele und Strecken mit einem Tipp',
    satz: 'Orte und Wege, die du oft fährst, musst du nur einmal eingeben.',
    schritte: ['„Lieblingsziel hinzufügen“ antippen oder das Herz bei einem Hof, Markt oder Ausflugsziel.', 'Fester Start dabei? Start und Ziel eintragen, dann „Strecke merken“.', 'Ab jetzt genügt ein Tipp, und die App plant mit frischen Preisen.'],
    tipp: 'Nicht mehr gebraucht? „Löschen“ antippen. Den Namen kannst du auch ansagen: „Zur Arbeit“. Gemerkt wird alles nur auf diesem Gerät.',
    anker: 'strecken', braucht: '#strecken', los: { tab: 'route', ziel: '#plan' },
  },
  live: {
    titel: 'Live-Fahrt', kurz: 'Navigation, die ans Tanken denkt',
    satz: 'Die Goldroute führt dich über die günstige Tankstelle bis ans Ziel.',
    schritte: ['Handy in die Halterung, dann „Losfahren“ oder „Live-Fahrt starten“.', 'Folge Karte und Stimme. Vor der Tankstelle meldet sich die App rechtzeitig.', 'Getankt? Tipp auf „Getankt“, und die Reichweite stimmt wieder.'],
    tipp: 'Mit „Probefahrt ansehen“ läuft die ganze Fahrt im Zeitraffer, ideal zum Ausprobieren zu Hause.',
    anker: 'live', los: { tab: 'route', ziel: '#plan' },
  },
  verkehr: {
    titel: 'Stau und Wetter', kurz: 'Früh wissen, was vor dir liegt',
    satz: 'Nach dem Planen siehst du, was dich auf der Strecke erwartet.',
    schritte: ['Route planen. Stau auf deutschen Autobahnen erscheint farbig auf der Karte, von Orange bis Dunkelrot.', 'Bei Glätte, Schnee oder Nebel steht ein Hinweis ganz oben. Fährst du später los, stell beim Wetter die Abfahrt ein.', 'Unterwegs meldet sich die App. Lohnt sich eine Umleitung, entscheidest du mit einem Tipp.'],
    tipp: 'Staus in der Stadt, auf Landstraßen und im Ausland kennt die App nicht.',
    anker: 'verkehr', los: { tab: 'route', ziel: '#plan' },
  },
  ampel: {
    titel: 'Preis-Ampel', kurz: 'Jetzt tanken oder lieber warten?',
    satz: 'Die Ampel vergleicht den Preis in deiner Region mit den letzten sieben Tagen.',
    schritte: ['Region und Kraftstoff wählen.', 'Grün heißt: guter Moment zum Tanken.', 'Rot heißt: Wenn es geht, lieber später tanken.'],
    tipp: 'Die kleine Kurve zeigt, wie sich der Preis entwickelt hat.',
    anker: 'route', braucht: '#ampel', los: { tab: 'route', ziel: '#ampel' },
  },
  wichtig: {
    titel: 'Gerade wichtig', kurz: 'Der Spartipp, auf den es jetzt ankommt',
    satz: 'Oben auf der Startseite steht, was beim Tanken im Moment Geld spart.',
    schritte: ['Startseite öffnen und den obersten Tipp lesen. Läuft etwas ab, steht dabei, wie lange du noch Zeit hast.', 'Weitere Spartipps darunter aufklappen.', 'Mehr wissen? Die Quelle steht bei jedem Tipp.'],
    tipp: 'Was vorbei ist, verschwindet von selbst. Trag deine Tankgröße unter „Mein Auto“ ein, dann rechnet die App mit deinem Tank.',
    anker: 'start', braucht: '#wichtig',
  },
  alarm: {
    titel: 'Preis-Alarm', kurz: 'Dein Handy sagt, wann es günstig ist',
    satz: 'Du musst nicht mehr nachschauen. Die Goldroute meldet sich bei dir.',
    schritte: ['Ort und Kraftstoff wählen.', 'Wunschpreis oder eine feste Uhrzeit einstellen.', 'Einschalten und Mitteilungen erlauben. Fertig.'],
    tipp: 'Geprüft wird etwa alle 30 Minuten zwischen 6 und 22 Uhr. Am iPhone muss die Goldroute dafür auf dem Home-Bildschirm liegen.',
    anker: 'alarm', los: { tab: 'alarm' },
  },
  holland: {
    titel: 'Tanken in Holland', kurz: 'Lohnt sich der Weg über die Grenze?',
    satz: 'Führt deine Strecke in Grenznähe, rechnet die Goldroute ehrlich nach.',
    schritte: ['Route wie gewohnt planen.', 'Du siehst, welches Land unterm Strich günstiger ist. Umweg und Sprit sind schon abgezogen.', 'Unter „Beutezug“ steht, was sich drüben sonst noch lohnt.'],
    tipp: 'Preise einzelner Tankstellen in den Niederlanden sind geschätzt, weil es dort keine offenen Preisdaten gibt.',
    anker: 'route', los: { tab: 'route', ziel: '#plan' },
  },
  auto: {
    titel: 'Mein Auto', kurz: 'Einmal einstellen, immer passend',
    satz: 'Mit deinen Werten stimmen Tankplan, Füllmenge und Ersparnis.',
    schritte: ['„Mein Auto“ beim Planen aufklappen.', 'Kraftstoff, Tankgröße und Verbrauch eintragen. Beim E-Auto „Elektro“ wählen, dann Akku und Verbrauch.', 'Das war es. Die App merkt sich alles, nur auf diesem Gerät.'],
    tipp: 'Mit Anhänger oder Winterreifen? Beides stellst du hier ein. Verbraucht er unterwegs mehr oder weniger? In der Live-Fahrt einfach den Verbrauch antippen.',
    anker: 'auto', braucht: '#auto', los: { tab: 'route', ziel: '#auto' },
  },
  einkauf: {
    titel: 'Unterwegs beim Hof', kurz: 'Eier, Käse, Honig direkt an der Strecke',
    satz: 'Nimm auf dem Weg etwas Frisches mit und bezahl direkt den Erzeuger.',
    schritte: ['Beim Planen „Unterwegs einkaufen?“ aufklappen und „Ja“ wählen.', 'Antippen, was du brauchst, oder gleich Imkerei, Manufaktur oder Wochenmarkt.', 'Die App plant passende Höfe ein, die bei deiner Ankunft nicht geschlossen haben.'],
    tipp: 'Beim Hof stehen Telefon und Öffnungszeiten, soweit bekannt. „Hinfahren“ macht einen Zwischenstopp.',
    anker: 'hoflaeden', braucht: '#einkauf-frage', los: { tab: 'route', ziel: '#einkauf-frage' },
  },
  markt: {
    titel: 'Wochenmarkt finden', kurz: 'Heute, morgen oder am Samstag',
    satz: 'Welcher Markt ist wann in deiner Nähe? Hier steht es.',
    schritte: ['Ort eingeben oder deinen Standort nehmen.', 'Tag und Umkreis wählen.', 'Markt aussuchen. „Hinfahren“ setzt ihn als Ziel.'],
    tipp: 'Warst du schon dort? Mit „Sag, was es gibt“ hilfst du anderen, ganz anonym.',
    anker: 'beutezug', braucht: '#markt', los: { tab: 'einkauf', ziel: '#markt' },
  },
  genuss: {
    titel: 'Genussrouten', kurz: 'Ein schöner Ausflug, fertig geplant',
    satz: 'Höfe, Burgen, Seen und Aussicht, verbunden zu einer Rundfahrt mit Uhrzeiten.',
    schritte: ['„Was ist jetzt bei mir offen?“ antippen, oder Gegend, Tag und Dauer selbst wählen.', 'Gefällt dir ein Stopp nicht? „Tauschen“ oder „Weglassen“.', 'Live-Fahrt starten, und die Goldroute führt dich von Stopp zu Stopp.'],
    tipp: 'Du fährst elektrisch? Mit „Elektro“ in „Mein Auto“ oder dem Häkchen hier bevorzugt die App Stopps mit Ladesäule in Laufweite.',
    anker: 'genuss', braucht: '#genuss', los: { ereignis: 'tankplaner:ausflug' },
  },
  ueberraschung: {
    titel: 'Lass dich leiten', kurz: 'Ein Tag voller Überraschungen',
    satz: 'Sag nur, worauf du Lust hast. Wohin es geht, erfährst du unterwegs.',
    schritte: ['Themen antippen, zum Beispiel Romantik oder Action, dann Dauer und Tag.', '„Überrasch mich“: Die schönsten Orte in deiner Nähe liegen verpackt bereit.', 'Losfahren. Bei jeder Ankunft verrät dir die Goldroute, wo du bist.'],
    tipp: 'Zu neugierig? Tippe ein Päckchen an, dann zeigt es sich sofort.',
    anker: 'ueberraschung', braucht: '#ueberraschung', los: { ereignis: 'tankplaner:ueberraschung' },
  },
  reise: {
    titel: 'Urlaub, Dienstreise, Feierabend', kurz: 'Schöne Tage und Abende, wo du gerade bist',
    satz: 'Sag, wo du bist und wie lange. Die Goldroute füllt deine Tage oder zeigt dir, was alles geht.',
    schritte: ['Urlaub oder Dienstreise antippen, dann Ort und Tage wählen.', '„Plan vorschlagen“ füllt jeden Tag. Oder „Ideen zeigen“ und mit „Dazu“ selbst aussuchen.', 'Tag antippen, „Losfahren“, und die Goldroute führt dich hin und zurück.'],
    tipp: 'Gefällt dir ein Tag nicht? „Anderer Vorschlag“ stellt ihn neu zusammen. Der Plan bleibt gespeichert, bis du ihn löschst.',
    anker: 'reise', braucht: '#reise', los: { ereignis: 'tankplaner:reise' },
  },
  kinder: {
    titel: 'Erlebnistag für Kinder', kurz: 'Spielen, staunen, toben',
    satz: 'Ein Tag, der zum Alter der Kinder passt. Nahe und kostenlose Ziele kommen zuerst.',
    schritte: ['Alter antippen, auch mehrere. Dazu drinnen oder draußen, Dauer und Tag.', '„Erlebnistag planen“: Ihr seht Orte, Uhrzeiten und was ihr einpacken solltet.', 'Gefällt etwas nicht? „Tauschen“ oder „Andere Idee“. Dann Live-Fahrt starten.'],
    tipp: 'Mit „Als Überraschung für die Kinder“ bleiben die Ziele bis zur Ankunft geheim.',
    anker: 'kinder', braucht: '#kinder', los: { ereignis: 'tankplaner:kinder' },
  },
  verschenken: {
    titel: 'Zeit verschenken', kurz: 'Ein Ausflug als Geschenkkarte',
    satz: 'Verschenk einen gemeinsamen Tag statt noch eines Päckchens.',
    schritte: ['Einen Ausflug planen, der zu dem Menschen passt.', '„Zeit verschenken“ antippen, Namen und Gruß eintragen.', 'Per WhatsApp oder E-Mail schicken. Der Tag wird später ausgesucht.'],
    tipp: 'Dein Startort steht nicht auf der Karte.',
    anker: 'verschenken', braucht: '#genuss', los: { hash: '#verschenken-los' },
  },
  hoftour: {
    titel: 'Hoftour', kurz: 'Ein Einkaufszettel, eine kurze Runde',
    satz: 'Die Goldroute findet die kürzeste Tour durch Hofläden mit dem, was du brauchst.',
    schritte: ['Auf dem Zettel anhaken, was du brauchst. Ohne Startort geht es an deinem Standort los.', 'Die App verbindet bis zu vier passende Höfe.', '„Live-Fahrt starten“ antippen. Hat ein Hof zu, sucht „Nicht bekommen“ andere in der Nähe.'],
    tipp: 'Die Fahrtkosten sind mit dem Verbrauch deines Autos gerechnet.',
    anker: 'beutezug', braucht: '#tour', los: { tab: 'einkauf', ziel: '#tour' },
  },
  regional: {
    titel: 'Regionale Spezialitäten', kurz: 'Schinken, Käse, Spargel und mehr',
    satz: 'Such dir aus, worauf du Appetit hast. Die Goldroute zeigt, wo es herkommt.',
    schritte: ['Überall, in deiner Nähe oder in einer Gegend suchen.', 'Eine Sorte antippen, oder „Jetzt Saison“.', 'Hof aussuchen und mit „Als Ziel nehmen“ hinfahren.'],
    tipp: 'Steht die Spezialität nicht ausdrücklich beim Hof, lieber kurz vorher anrufen.',
    anker: 'regional', braucht: '#spezial', los: { tab: 'regional' },
  },
  ersparnis: {
    titel: 'Deine Ersparnis', kurz: 'Sieh, was es dir gebracht hat',
    satz: 'Jeder günstige Tankstopp zählt. Hier siehst du, was zusammenkommt.',
    schritte: ['Nach dem Tanken in der Live-Fahrt auf „Getankt“ tippen oder beim Planen die neue Reichweite eintragen.', 'Die App vergleicht deinen Preis mit den Tankstellen rund um deinen Startort.', 'Liter nicht ganz richtig? Du kannst sie anpassen.'],
    tipp: 'Deine Tankvorgänge bleiben nur auf diesem Gerät.',
    anker: 'ersparnis', braucht: '#ersparnis', los: { tab: 'route', ziel: '#ersparnis' },
  },
  wuensche: {
    titel: 'Wünsche', kurz: 'Bau die Goldroute mit',
    satz: 'Fehlt dir etwas? Sag es, und andere stimmen mit ab.',
    schritte: ['Wählen, worum es geht: Idee, Problem oder ein Erzeuger, der fehlt.', 'Kurz beschreiben und abschicken.', 'Nach einer kurzen Prüfung können alle abstimmen. Den Stand siehst du am Wunsch.'],
    tipp: 'Beim Tippen siehst du gleich, ob es das schon gibt.',
    anker: 'wuensche', los: { tab: 'wuensche' },
  },
  app: {
    titel: 'Als App aufs Handy', kurz: 'Ein Tipp, und sie ist immer dabei', nurImBrowser: true,
    satz: 'Leg die Goldroute auf deinen Home-Bildschirm. Dann öffnet sie sich wie jede andere App.',
    plattform: {
      ios: ['In Safari auf Teilen tippen (Quadrat mit Pfeil nach oben, manchmal erst auf „⋯“).', 'Nach unten wischen und „Zum Home-Bildschirm“ wählen.', '„Hinzufügen“ antippen und ab jetzt das neue Symbol benutzen.'],
      android: ['In Chrome oben rechts auf das Menü ⋮ tippen.', '„App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen.', 'Bestätigen und ab jetzt das neue Symbol benutzen.'],
      sonst: ['iPhone: in Safari auf Teilen, dann „Zum Home-Bildschirm“.', 'Android: in Chrome Menü ⋮, dann „App installieren“.', 'Am Rechner: Symbol „Installieren“ rechts in der Adressleiste.'],
    },
    tipp: 'Am iPhone ist das nötig, damit der Preis-Alarm dir Mitteilungen schicken darf.',
    anker: 'app',
  },
  sicherung: {
    titel: 'Daten sichern', kurz: 'Alles mitnehmen aufs neue Handy',
    satz: 'Deine Angaben liegen nur auf diesem Gerät. Mit einer Sicherung geht nichts verloren.',
    schritte: ['„Sicherung speichern“ antippen.', 'Datei gut aufheben, zum Beispiel in der Cloud oder als E-Mail an dich selbst.', 'Auf dem neuen Handy „Sicherung einspielen“ wählen.'],
    tipp: 'Ohne Datei geht es auch: Kopier den Code und füge ihn auf dem neuen Gerät ein.',
    anker: 'sicherung', braucht: '#sicherung', los: { tab: 'route', ziel: '#sicherung' },
  },
};

/** Reihenfolge und Gruppen in der Übersicht. */
export const GRUPPEN = [
  { titel: 'Unterwegs', bereiche: ['tanken', 'live', 'strecken', 'verkehr', 'ampel', 'wichtig', 'alarm', 'holland', 'auto'] },
  { titel: 'Direkt vom Erzeuger', bereiche: ['einkauf', 'markt', 'ueberraschung', 'reise', 'kinder', 'genuss', 'verschenken', 'hoftour', 'regional'] },
  { titel: 'Rund um die App', bereiche: ['ersparnis', 'wuensche', 'app', 'sicherung'] },
];

/** Welches Gerät? Bestimmt die Anleitung zum Installieren. */
export function plattformVon(userAgent = '', touchMac = false) {
  if (/iPhone|iPad|iPod/.test(userAgent) || touchMac) return 'ios';
  if (/Android/.test(userAgent)) return 'android';
  return 'sonst';
}

/** Gruppen mit den Bereichen, die es in dieser App gibt. `alsApp`: läuft schon vom Home-Bildschirm. */
export function sichtbareGruppen(hat, { alsApp = false } = {}) {
  return GRUPPEN.map((g) => ({
    ...g,
    bereiche: g.bereiche.filter((id) => (!BEREICHE[id].braucht || hat(BEREICHE[id].braucht)) && !(BEREICHE[id].nurImBrowser && alsApp)),
  })).filter((g) => g.bereiche.length);
}

export function schritteVon(id, plattform = 'sonst') {
  const b = BEREICHE[id];
  return b.schritte || b.plattform[plattform] || b.plattform.sonst;
}

/** Knopf „So geht’s“ für die Überschrift eines Bereichs. */
export function hilfeKnopf(id) {
  return `<button type="button" class="hilfe-knopf" data-hilfe="${id}" aria-haspopup="dialog" aria-label="So geht’s: ${BEREICHE[id].titel}">So geht’s</button>`;
}
