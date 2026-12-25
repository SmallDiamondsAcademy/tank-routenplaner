// „Schon umgesetzt“ im Reiter Wünsche: was in letzter Zeit neu dazugekommen ist, neueste zuerst.
// Bei jeder Neuerung, die Nutzer bemerken, oben einen Eintrag ergänzen.
// `worte` = weitere Suchwörter, damit die App beim Eintippen eines Wunsches sagen kann: „Das gibt es schon“.

export const NEUHEITEN = [
  { am: '2026-12-25', bereich: 'sonstiges', titel: 'Neue Startseite', text: 'Die Goldroute fragt, wie sie dich unterstützen kann. Ein Tipp führt direkt hin, und dein letzter Wunsch steht vorn.', link: '/anleitung.html#start', worte: 'start einstieg übersicht menü startseite begrüßung' },
  { am: '2026-12-25', bereich: 'einkauf', titel: 'Öffnungszeiten ergänzen', text: 'Fehlen bei einem Hof die Zeiten, kannst du sie anonym melden. Sie erscheinen, sobald zwei Leute dasselbe sagen.', link: '/anleitung.html#hoflaeden', worte: 'öffnungszeiten geöffnet offen fehlen melden besucher hofladen' },
  { am: '2026-12-25', bereich: 'einkauf', titel: 'Zeit verschenken', text: 'Eine Genussroute mit deinem Gruß als Geschenkkarte verschicken, zum Beispiel per WhatsApp.', link: '/anleitung.html#verschenken', worte: 'geschenk gutschein weihnachten geburtstag karte gruß' },
  { am: '2026-12-25', bereich: 'einkauf', titel: 'Genussrouten: Was ist jetzt offen?', text: 'Ein Tipp plant den Ausflug ab deinem Standort. Stopps kannst du tauschen, weglassen oder dazunehmen.', link: '/#einkauf', worte: 'ausflug interessen öffnungszeiten feiertag vorschlag umgebung' },
  { am: '2026-12-25', bereich: 'route', titel: 'Stau farbig auf der Route', text: 'Mit Minuten an der Stelle und in der Ankunftszeit, für deutsche Autobahnen.', link: '/anleitung.html#verkehr', worte: 'stau verzögerung ankunft ankunftszeit verkehr google' },
  { am: '2026-12-25', bereich: 'route', titel: 'Wetterwarnungen auf der Strecke', text: 'Glätte, Schnee, Nebel oder Sturm, passend zu deiner Abfahrt. Auch in der Live-Fahrt.', link: '/anleitung.html#wetter', worte: 'wetter glatteis temperatur regen gewitter hitze unwetter warnung' },
  { am: '2026-12-25', bereich: 'sonstiges', titel: 'Es schneit in der Goldroute', text: 'Bis Dreikönig. Die Schneeflocke oben schaltet den Schnee aus und wieder ein.', link: '/anleitung.html#schnee', worte: 'schnee schneien weihnachten winter flocken' },
  { am: '2026-12-23', bereich: 'einkauf', titel: 'Erzeuger: Lage per Standort setzen', text: 'Beim Eintragen setzt „Ich bin gerade dort“ die Nadel auf deinen Standort.', link: '/anleitung.html#hoflaeden', worte: 'hof eintragen adresse nadel hofladen' },
  { am: '2026-12-23', bereich: 'einkauf', titel: 'Wochenmärkte nach Ort und Tag suchen', text: 'Mit „Was gibt es hier?“ siehst und ergänzt du, was ein Markt anbietet.', link: '/#einkauf', worte: 'markt marktsuche bauernmarkt' },
  { am: '2026-12-23', bereich: 'einkauf', titel: 'Winzer, Brennereien und Mostereien', text: 'Wein, Bier, Likör und Saft direkt vom Erzeuger.', link: '/#einkauf', worte: 'weingut brauerei getränke saft likör' },
  { am: '2026-12-23', bereich: 'einkauf', titel: 'Imkereien und Manufakturen', text: 'Honig, Senf, Käse und mehr an deiner Route.', link: '/#einkauf', worte: 'imker honig handwerk' },
  { am: '2026-12-22', bereich: 'einkauf', titel: 'Regionale Spezialitäten zum Aussuchen', text: 'Der Reiter „Regional“ zeigt, was es wo Besonderes gibt.', link: '/#regional', worte: 'region spezialität saison' },
  { am: '2026-12-22', bereich: 'einkauf', titel: 'Telefon und Öffnungszeiten der Höfe', text: 'Auch Hofautomaten, die rund um die Uhr offen sind.', link: '/#einkauf', worte: 'geöffnet offen nummer automat kontakt hofladen' },
  { am: '2026-12-22', bereich: 'sonstiges', titel: 'Goldroute teilen', text: 'Per QR-Code, WhatsApp, E-Mail oder Link.', link: '/anleitung.html#teilen', worte: 'weiterempfehlen freunde empfehlen' },
  { am: '2026-12-21', bereich: 'live', titel: 'Karte dreht sich in Fahrtrichtung', text: 'Dein Auto fährt immer nach oben. Ein Tipp auf den Kompass stellt Norden nach oben.', link: '/anleitung.html#live', worte: 'kompass norden drehen' },
  { am: '2026-12-21', bereich: 'live', titel: 'Pausen gegen Müdigkeit', text: 'Vorschläge für gute Pausenplätze, auch mit Lenkzeiten für Berufsfahrer.', link: '/anleitung.html#pause', worte: 'rastplatz raststätte lkw lenkzeit pause' },
  { am: '2026-12-21', bereich: 'live', titel: 'Tempolimit und Warnung bei zu viel Tempo', text: 'Das Schild steht in der Live-Fahrt auf der Karte.', link: '/anleitung.html#live', worte: 'geschwindigkeit tempowarnung schnell' },
  { am: '2026-12-21', bereich: 'live', titel: 'Bedienung mit der Stimme', text: 'Zum Beispiel „Von Bochum nach Venlo“ oder „Voll getankt“.', link: '/anleitung.html#sprachbefehle', worte: 'sprache sprachsteuerung mikrofon sprechen sprachbedienung' },
  { am: '2026-12-21', bereich: 'route', titel: 'Günstigste, schnellste oder empfohlene Route', text: 'Du suchst dir aus, was dir wichtiger ist.', link: '/anleitung.html#routenwahl', worte: 'strecke routenwahl alternative' },
  { am: '2026-12-21', bereich: 'route', titel: 'Stau und Sperrungen', text: 'Mit Ausweichroute, wenn sie sich lohnt.', link: '/anleitung.html#verkehr', worte: 'verkehr verkehrsmeldung umleitung baustelle' },
  { am: '2026-12-21', bereich: 'route', titel: 'Genussrouten', text: 'Ausflüge mit Hofläden und schönen Zielen.', link: '/#einkauf', worte: 'ausflug ausflugsziel tour wandern' },
  { am: '2026-12-21', bereich: 'tanken', titel: 'Preis-Ampel', text: 'Zeigt, ob der Sprit in deiner Gegend gerade günstig oder teuer ist.', link: '/anleitung.html#route', worte: 'preisverlauf verlauf spritpreis' },
  { am: '2026-12-21', bereich: 'alarm', titel: 'Preis-Alarm aufs Handy', text: 'Eine Mitteilung, sobald dein Wunschpreis erreicht ist.', link: '/#alarm', worte: 'benachrichtigung mitteilung push erinnerung' },
];
