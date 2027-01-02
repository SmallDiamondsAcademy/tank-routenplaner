# Goldroute

Günstig tanken auf der Route und direkt beim Erzeuger einkaufen (früher „Tankplaner“).

Web-App, die für eine frei gewählte Strecke die günstigste Tankstelle findet, den Umweg mit einrechnet und zeigt, ob sich Tanken in den Niederlanden lohnt. Führt die Route in die Niederlande, zeigt sie außerdem, was man dort günstiger einkaufen kann und was nicht.

Läuft komplett auf **Cloudflare Pages**: Die Seite liegt in `public/`, die API-Aufrufe laufen über Pages Functions in `functions/api/`. Die API-Schlüssel bleiben dadurch auf dem Server und landen nie im Browser.

## Was die App macht

1. Start und Ziel suchen (openrouteservice, DE/NL/BE/LU)
2. Autoroute berechnen (openrouteservice)
3. Alle 15 km entlang der Route geöffnete Tankstellen im Umkreis von 5 km abfragen (Tankerkönig, nur Deutschland)
4. Pro Tankstelle die Kosten einer Füllung **inklusive Umweg** berechnen und sortieren
5. Mit dem aktuellen Durchschnittspreis in den Niederlanden vergleichen (CBS, täglich)
6. **Restreichweite und Tankplan:** Wer die Restreichweite laut Bordcomputer einträgt, sieht nur Tankstellen, die mit mindestens 30 km (bzw. 10 %) Reserve erreichbar sind. Liegt eine deutlich günstigere Tankstelle außer Reichweite weiter vorne (z. B. hinter der Grenze), schlägt der Tankplan vor, vorher nur ein paar Liter zu tanken und dort voll (`lib/tankplan.js`). Dazu kommt ein klares Urteil „Niederlande oder Deutschland“ inklusive Umweg.
7. Tankstellen in den Niederlanden entlang der Route aus OpenStreetMap (Overpass). Für NL gibt es keine offenen Einzelpreise, daher sind sie **geschätzt**: CBS-Tagesdurchschnitt, unbemannte Discounter (Tango, Tinq, Firezone …) und Autobahn-Raststätten mit den Abständen aus CBS 81567NED (`lib/nl-stations.js`, monatlich nachpflegen). Die Standorte liegen dauerhaft im KV-Binding `ALARME` (`nltank:<Kachel>`, `lib/nl-speicher.js`), weil Overpass oft ausfällt; der Zeitplan der Preis-Ampel füllt und erneuert sie alle 30 Tage.
   **Großbritannien:** Standorte aus `public/tanken/` (OpenStreetMap, Monatslauf `kartendaten.yml` mit `gebiet=gb`), Preis geschätzt aus dem Wochendurchschnitt von gov.uk, umgerechnet mit dem EZB-Kurs (`lib/gb-price.js`, `lib/gb-stations.js`, Abstände von Hand nachpflegen). Ist der Nutzer selbst in Großbritannien, liest die App die amtliche Preisliste (Fuel Finder, `functions/api/gb-preise.js`, `public/gb-sprit.js`); die Quelle antwortet nur dort. Englische Namen bei Ausflugszielen: `lib/gb.js`.
8. Einkaufen in den Niederlanden (eigener Reiter, immer erreichbar): was dort günstiger oder teurer ist, mit Beispielpreisen und abhakbarer Einkaufsliste (`lib/einkauf-nl.js`). Liegt das Ziel in NL, zeigt die App günstige Supermärkte im Umkreis von 5 km (OpenStreetMap über Overpass, ohne Schlüssel). Liegt es in DE, schlägt sie den nächsten Einkaufsort hinter der Grenze vor.
9. **Fahrt teilen:** Nach der Planung schickt der Knopf „Teilen“ Strecke und Tankplan per WhatsApp, Mail oder SMS (Teilen-Menü des Handys, am Computer WhatsApp Web). Der Link sieht so aus: `/?von=Bochum&nach=Venlo&reichweite=180&sprit=diesel` und plant die Fahrt beim Öffnen mit frischen Preisen neu. Er enthält keine Koordinaten; ein Start aus „Mein Standort“ kommt nur mit Häkchen hinein (`public/share.js`).

   **Vorschau beim Teilen:** `functions/index.js` setzt Bild und Text der Link-Vorschau je nach Link ein (`lib/vorschau.js`): Bild des Tages für `/`, passendes Bild für `/?zeige=tanken|hof|markt|ausflug|unterwegs`, Orte in der Überschrift für geteilte Fahrten. Bilder in `public/vorschau/`.
10. **Verkehr und Ausweichroute:** Staus, Sperrungen und Warnungen auf deutschen Autobahnen entlang der Route (Autobahn GmbH des Bundes, `verkehr.autobahn.de`, ohne Schlüssel, 3 Minuten zwischengespeichert). Welche Autobahnen die Route fährt, kommt aus den Abbiegehinweisen; die Fahrtrichtung einer Meldung über ihren Zielort („Richtung Dortmund“). Bei Sperrung oder Stau ab 5 Minuten sucht die App eine Route, die die Stelle umfährt (openrouteservice `avoid_polygons`, ca. 1 × 1 km), und zeigt, ob sie Zeit spart. In der Live-Fahrt prüft sie alle 5 Minuten die nächsten 200 km, sagt neue Meldungen ab 60 km an und bietet eine Ausweichroute zum Antippen an (`lib/verkehr.js`, `public/verkehr*.js`). Nicht enthalten: Bundes- und Landstraßen, Niederlande. Die Fahrzeiten von openrouteservice sind ohne Verkehr gerechnet. **Wetterwarnungen** (`lib/wetter.js`, `functions/api/wetter.js`, `public/wetter*.js`): bis zu 10 auf 0,1° gerundete Punkte der Route, je Punkt Vorhersage zur Ankunftszeit und amtliche Warnungen des DWD (nur Deutschland) über Bright Sky, 15 Minuten zwischengespeichert. In der Live-Fahrt alle 20 Minuten für die nächsten 200 km.

### Am Handy

Die Seite ist für Handys gebaut und lässt sich als App installieren (PWA):
- **Android/Chrome:** Knopf „App installieren“ oben rechts oder Menü → „App installieren“.
- **iPhone/Safari:** Teilen → „Zum Home-Bildschirm“.

Mit 📍 wird der eigene Standort als Start übernommen, ⇅ tauscht Start und Ziel.

Für die Niederlande gibt es keine offene Preis-API pro Tankstelle. Deshalb vergleicht die App mit dem Landesdurchschnitt.

## Einrichtung (einmalig, ca. 15 Minuten)

### 1. Kostenlose API-Schlüssel holen

| Dienst | Wofür | Anmeldung |
|---|---|---|
| Tankerkönig | Live-Spritpreise Deutschland | https://onboarding.tankerkoenig.de |
| openrouteservice | Ortssuche und Routen | https://openrouteservice.org/dev/#/signup |

### 2. Bei Cloudflare veröffentlichen

1. Im Cloudflare-Dashboard **Workers & Pages → Create → Pages → Connect to Git** wählen und dieses Repository verbinden.
2. Build-Einstellungen: Framework **None**, Build command **leer lassen**, Build output directory **`public`**.
3. Unter **Settings → Variables and Secrets** zwei Secrets anlegen:
   - `TANKERKOENIG_API_KEY`
   - `ORS_API_KEY`
4. Neu deployen. Die App ist dann unter `https://goldroute.smalldiamonds.de` erreichbar (eigene Domain, zusätzlich weiter unter `https://tank-routenplaner.pages.dev`).

Jeder Push auf `main` wird danach automatisch veröffentlicht.

### Preis-Ampel mit 7-Tage-Verlauf

Unter dem Routenformular zeigt eine Ampel, ob man jetzt tanken oder lieber warten sollte, dazu eine Grafik mit dem mittleren Preis (Median) der gewählten Region in den letzten 7 Tagen.

- Daten: Ein GitHub-Workflow (`.github/workflows/preis-ampel.yml`) ruft rund um die Uhr alle 15 Minuten `/api/ampel/sammeln` auf. Tankerkönig erlaubt höchstens eine Umkreissuche pro Minute und kein flächendeckendes Abrufen. Deshalb misst `/api/ampel` eine der 236 Regionen (`public/ampel-regionen.js`), wenn sie jemand ansieht und die letzte Messung älter als 50 Minuten ist; der Zeitplan misst je Lauf höchstens eine Region und nur solche, die in den letzten 7 Tagen angesehen wurden (dazu immer das Ruhrgebiet). „Aktueller Standort“ sucht die nächste Region auf dem Gerät heraus, der Standort wird weder verschickt noch gespeichert. Gespeichert wird nur Median und Tiefstpreis je Sorte, 8 Tage lang, in einem einzigen KV-Eintrag (`ampel:v1`) im Binding `ALARME`. Keine Einrichtung nötig, wenn der Preis-Alarm schon eingerichtet ist.
- Ansage (`lib/ampel.js`): Aus den Messungen entsteht der typische Tagesverlauf der Region. Ist es in den nächsten Stunden (6 bis 22 Uhr) voraussichtlich mindestens 3 Cent günstiger → rot „Lieber warten“. Liegt der Preis im unteren Bereich der Woche und es wird kaum günstiger → grün „Jetzt tanken“. Sonst gelb „Geht so“. Solange noch keine 7 Tage gesammelt sind, gilt der bekannte Tagesverlauf (morgens teuer, abends 19 bis 22 Uhr günstig) als Faustregel.
- Ohne KV-Binding zeigt die Ampel nur die Faustregel, ohne Grafik.

### Preis-Alarm aufs Handy (optional)

Im Reiter „🔔 Preis-Alarm“ legt man Ort, Umkreis, Kraftstoff und wahlweise einen Wunschpreis und/oder eine Uhrzeit fest. Das Handy bekommt dann eine Push-Mitteilung mit der günstigsten geöffneten Tankstelle: einmal täglich zur gewählten Stunde und sofort, wenn der Preis unter den Wunschpreis fällt (erneut erst nach weiteren 2 Cent oder wenn er zwischendurch wieder drüber war). Nachts (22 bis 6 Uhr) kommt nichts. Ein Tipp auf die Mitteilung startet die Navigation in Google Maps.

- Android/Chrome: direkt im Browser. iPhone: erst „Zum Home-Bildschirm“, dann aus der App heraus einschalten (ab iOS 16.4).
- Technik: Web Push mit VAPID und aes128gcm, ohne Fremdbibliothek (`lib/webpush.js`). Logik in `lib/alarm.js`, API unter `functions/api/alarm/`.
- Geprüft wird über `.github/workflows/preis-alarm.yml` alle 30 Minuten (etwa 6 bis 22 Uhr). Der Endpunkt `/api/alarm/pruefen` lässt höchstens einen Lauf pro 10 Minuten zu und fragt pro Lauf höchstens 3 Gebiete bei Tankerkönig ab (über den gemeinsamen Cache).

Einrichtung (einmalig):
1. Cloudflare-Dashboard → **Storage & Databases → KV → Create** (Name z. B. `tank-alarme`).
2. Die ID des Namespace in `wrangler.toml` unter `[[kv_namespaces]]` mit `binding = "ALARME"` eintragen (ist bereits erledigt). Weil das Repository eine `wrangler.toml` hat, verwaltet Cloudflare die Bindings dort und das Dashboard zeigt keinen „Add“-Knopf.
3. Fertig. Die VAPID-Schlüssel erzeugt die App beim ersten Aufruf selbst und legt sie im KV ab. Wer eigene möchte, setzt `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (und optional `VAPID_SUBJECT`) als Secrets.
4. Läuft die App nicht unter `tank-routenplaner.pages.dev`, in GitHub unter Settings → Secrets and variables → Actions → Variables `APP_URL` setzen.

**Zuverlässiger Zeitplan:** GitHub lässt geplante Läufe oft stundenlang aus. Deshalb gibt es im Ordner `zeitplan/` einen kleinen Cloudflare-Worker, der alle 15 Minuten Preis-Ampel und (6 bis 22 Uhr) Preis-Alarm anstößt. Einmalig einrichten: Cloudflare-Dashboard → **Workers & Pages → Create → Workers → Import a repository** → `tank-routenplaner` wählen, Name wie `name` in `zeitplan/wrangler.toml` (`tank-routenplaner`), Root directory `zeitplan`, Deploy command `npx wrangler deploy`. Die GitHub-Workflows laufen als Reserve weiter.

Hinweis: GitHub pausiert zeitgesteuerte Workflows, wenn das Repository 60 Tage keine Commits hatte. Dann unter Actions → „Preis-Alarm prüfen“ wieder aktivieren.

### Höfe und Betreiber-Nachrichten

Hofläden tragen sich unter `/hof-eintragen.html` selbst ein und sind nach der automatischen Prüfung (Pflichtfelder, Wortfilter, Limits) sofort sichtbar, ebenso ihre Änderungen (`lib/hoefe.js`). Anschauen muss der Betreiber nur Sonderfälle: gleicher Name am gleichen Ort, mehrfach gemeldete und zuvor ausgeblendete Höfe. Im Reiter „Betrieb“ (`/#admin`, Secret `WUENSCHE_ADMIN_KEY`) schaltet er Push-Nachrichten für sein Gerät ein (`lib/betreiber.js`): sofort bei neuem Hof, Meldung und Druck-Anfrage, dazu ab 8 Uhr eine Zusammenfassung, wenn es Neues gibt. Anleitung für Höfe: `/hof-anleitung.html`.

### Lokal testen

```bash
npm install
cp .dev.vars.example .dev.vars   # echte Schlüssel eintragen
npm run dev                      # http://localhost:8788
npm test                         # Tests ohne Internet
```

## Grenzen und Fairness

- **Öffentlicher Betrieb:** Alle Nutzer teilen sich einen Zwischenspeicher (Cloudflare Cache API, `lib/cache.js`, ohne Einrichtung und kostenlos, pro Rechenzentrum).
  - Tankerkönig: höchstens 3 Umkreissuchen (25 km, alle Sorten) pro Routensuche, auf ein Raster von ca. 5 km gelegt (`lib/tk-gebiet.js`). Jede Antwort gilt 5 Minuten für alle Nutzer, bis 15 Minuten, wenn in der letzten Minute schon eine Abfrage lief. Die App zeigt immer die Uhrzeit der ältesten verwendeten Preise. Fällt Tankerkönig aus oder greift das Limit, gibt es einen Hinweis statt eines Fehlers.
  - Tageslimit: höchstens etwa 700 Suchen pro Tag holen neue Preise (`SUCHEN_PRO_TAG` in `lib/tageslimit.js`, auch Preis-Updates der Live-Fahrt zählen). Danach gibt es bis Mitternacht nur geteilte Preise oder den Durchschnitt. Gezählt wird nur eine Zahl pro Tag in KV (`suchen:<Datum>`).
  - openrouteservice (gratis ca. 2.000 Routen und 1.000 Ortssuchen pro Tag): gleiche Strecken 1 Tag, Ortssuche 1 Woche zwischengespeichert. Der eigene Standort (📍) wird nie zwischengespeichert. Ist das Kontingent aufgebraucht, sieht der Nutzer „ausgelastet, später versuchen“.
  - Optional gegen Missbrauch: im Cloudflare-Dashboard unter Security → WAF eine Rate-Limiting-Regel für `/api/*` anlegen (im Gratis-Tarif ist eine Regel enthalten), z. B. 20 Anfragen pro 10 Sekunden und IP. Das geht nur mit eigener Domain, nicht auf `*.pages.dev`.
- **Rechtliches:** `public/impressum.html` und `public/datenschutz.html`. Wer Datenquellen oder Dienste ändert, muss die Datenschutzerklärung anpassen. Leaflet liegt in `public/vendor/leaflet` (BSD-2-Clause), damit keine Nutzerdaten an ein CDN gehen.
- Der Umweg wird über Luftlinie × 1,3 geschätzt, nicht exakt geroutet.
- Die Einkaufstipps in `lib/einkauf-nl.js` sind Durchschnittswerte (Stand 12/2026) und sollten etwa halbjährlich aktualisiert werden.
- Die NL-Preise pro Tankstelle sind Schätzungen. Die ACM hat am 05.11.2026 empfohlen, Preisdaten in NL verpflichtend und offen bereitzustellen. Sobald es das gibt, sollte `lib/nl-stations.js` darauf umgestellt werden.
- Die Ladensuche nutzt die öffentliche Overpass-API. Antworten werden pro Ort einen Tag lang gecacht.
- Nach Änderungen an Dateien in `public/` die Versionsnummer `VERSION` in `public/sw.js` um 1 hochzählen. Sie ist zugleich die Cache-Version und wird unten auf der Seite angezeigt ("Version 14"). Liegt auf dem Server eine neuere Version als auf dem Gerät, bietet die Seite "Jetzt aktualisieren" an.

## Quellen und Lizenzen

- Spritpreise Deutschland: [Tankerkönig](https://creativecommons.tankerkoenig.de), Daten der MTS-K, CC BY 4.0. Die Quellenangabe im Footer muss bleiben.
- Durchschnittspreise Niederlande: [CBS Statline 80416ned](https://opendata.cbs.nl)
- Routen und Ortssuche: [openrouteservice](https://openrouteservice.org)
- Verkehrsmeldungen: [Autobahn GmbH des Bundes](https://verkehr.autobahn.de), API dokumentiert unter [autobahn.api.bund.dev](https://autobahn.api.bund.dev)
- Wetter: [Deutscher Wetterdienst](https://www.dwd.de) (CC BY 4.0) über [Bright Sky](https://brightsky.dev)
- Läden und Karte: © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), ODbL
- Karte: © OpenStreetMap-Mitwirkende
