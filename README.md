# Tank- und Routenplaner

Tankplaner, um den Preisen ein Schnippchen zu schlagen.

Web-App, die für eine frei gewählte Strecke die günstigste Tankstelle findet, den Umweg mit einrechnet und zeigt, ob sich Tanken in den Niederlanden lohnt. Führt die Route in die Niederlande, zeigt sie außerdem, was man dort günstiger einkaufen kann und was nicht.

Läuft komplett auf **Cloudflare Pages**: Die Seite liegt in `public/`, die API-Aufrufe laufen über Pages Functions in `functions/api/`. Die API-Schlüssel bleiben dadurch auf dem Server und landen nie im Browser.

## Was die App macht

1. Start und Ziel suchen (openrouteservice, DE/NL/BE/LU)
2. Autoroute berechnen (openrouteservice)
3. Alle 15 km entlang der Route geöffnete Tankstellen im Umkreis von 5 km abfragen (Tankerkönig, nur Deutschland)
4. Pro Tankstelle die Kosten einer Füllung **inklusive Umweg** berechnen und sortieren
5. Mit dem aktuellen Durchschnittspreis in den Niederlanden vergleichen (CBS, täglich)
6. **Restreichweite und Tankplan:** Wer die Restreichweite laut Bordcomputer einträgt, sieht nur Tankstellen, die mit mindestens 30 km (bzw. 10 %) Reserve erreichbar sind. Liegt eine deutlich günstigere Tankstelle außer Reichweite weiter vorne (z. B. hinter der Grenze), schlägt der Tankplan vor, vorher nur ein paar Liter zu tanken und dort voll (`lib/tankplan.js`). Dazu kommt ein klares Urteil „Niederlande oder Deutschland“ inklusive Umweg.
7. Tankstellen in den Niederlanden entlang der Route aus OpenStreetMap (Overpass). Für NL gibt es keine offenen Einzelpreise, daher sind sie **geschätzt**: CBS-Tagesdurchschnitt, unbemannte Discounter (Tango, Tinq, Firezone …) und Autobahn-Raststätten mit den Abständen aus CBS 81567NED (`lib/nl-stations.js`, monatlich nachpflegen).
8. Einkaufen in den Niederlanden (eigener Reiter, immer erreichbar): was dort günstiger oder teurer ist, mit Beispielpreisen und abhakbarer Einkaufsliste (`lib/einkauf-nl.js`). Liegt das Ziel in NL, zeigt die App günstige Supermärkte im Umkreis von 5 km (OpenStreetMap über Overpass, ohne Schlüssel). Liegt es in DE, schlägt sie den nächsten Einkaufsort hinter der Grenze vor.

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
4. Neu deployen. Die App ist dann unter `https://tank-routenplaner.pages.dev` erreichbar (oder einer eigenen Domain).

Jeder Push auf `main` wird danach automatisch veröffentlicht.

### Lokal testen

```bash
npm install
cp .dev.vars.example .dev.vars   # echte Schlüssel eintragen
npm run dev                      # http://localhost:8788
npm test                         # Tests ohne Internet
```

## Grenzen und Fairness

- Tankerkönig bittet um sparsame Abfragen. Pro Route sind es höchstens 12 Abfragen, nacheinander, und Ergebnisse werden 5 Minuten gecacht. Bei vielen Nutzern lohnt sich später ein Cache in Cloudflare KV.
- openrouteservice erlaubt im Gratis-Tarif etwa 2.000 Routen und 1.000 Ortssuchen pro Tag.
- Der Umweg wird über Luftlinie × 1,3 geschätzt, nicht exakt geroutet.
- Die Einkaufstipps in `lib/einkauf-nl.js` sind Durchschnittswerte (Stand 12/2026) und sollten etwa halbjährlich aktualisiert werden.
- Die NL-Preise pro Tankstelle sind Schätzungen. Die ACM hat am 05.11.2026 empfohlen, Preisdaten in NL verpflichtend und offen bereitzustellen. Sobald es das gibt, sollte `lib/nl-stations.js` darauf umgestellt werden.
- Die Ladensuche nutzt die öffentliche Overpass-API. Antworten werden pro Ort einen Tag lang gecacht.
- Nach Änderungen an Dateien in `public/` die Cache-Version in `public/sw.js` hochzählen, damit installierte Apps sie sicher laden.

## Quellen und Lizenzen

- Spritpreise Deutschland: [Tankerkönig](https://creativecommons.tankerkoenig.de), Daten der MTS-K, CC BY 4.0. Die Quellenangabe im Footer muss bleiben.
- Durchschnittspreise Niederlande: [CBS Statline 80416ned](https://opendata.cbs.nl)
- Routen und Ortssuche: [openrouteservice](https://openrouteservice.org)
- Läden und Karte: © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), ODbL
- Karte: © OpenStreetMap-Mitwirkende
