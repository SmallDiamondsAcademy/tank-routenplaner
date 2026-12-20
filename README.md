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
6. Bei Start oder Ziel in den Niederlanden: Einkaufstipps (`lib/einkauf-nl.js`)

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
- Die Einkaufstipps in `lib/einkauf-nl.js` sind Durchschnittswerte (Stand 12/2026) und sollten regelmäßig aktualisiert werden.

## Quellen und Lizenzen

- Spritpreise Deutschland: [Tankerkönig](https://creativecommons.tankerkoenig.de), Daten der MTS-K, CC BY 4.0. Die Quellenangabe im Footer muss bleiben.
- Durchschnittspreise Niederlande: [CBS Statline 80416ned](https://opendata.cbs.nl)
- Routen und Ortssuche: [openrouteservice](https://openrouteservice.org)
- Karte: © OpenStreetMap-Mitwirkende
