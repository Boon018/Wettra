# Wettra 1.6.5.b1

Bei Fehlerkorrekturen nur `buildNumber` in `package.json` erhöhen (b1, b2, …). Bei neuen Funktionen oder größeren Überarbeitungen die Version erhöhen und `buildNumber` auf 0 setzen.

[Wettra öffnen](https://boon018.github.io/Wettra/) · [Eigenständige HTML-Datei](https://boon018.github.io/Wettra/standalone.html) · [Scriptable-Widget einrichten](https://boon018.github.io/Wettra/widget.html)

Wettra ist eine lokale, kontofreie Wetter-PWA für Österreich. Die Standardsprache ist Deutsch; in **Einstellungen → Sprache** kannst du auf Englisch wechseln. Standardort ist Graz. Vienna/Wien kann über die Ortswahl ausgewählt werden.

## GeoSphere-Prognosen

C-LAEF wird für Standorte im regionalen Gebiet über Open-Meteo abgerufen und in „Modelle“ mit Temperatur, Niederschlag und Wind verglichen. Das lokale Prognosejournal erfasst C-LAEF zur späteren Auswertung. Die Quelle verwendet das native Modell `geosphere_claef_austria` mit bis zu 60 Stunden Vorhersage. Vorläufige Gewichtung für die ersten 48 Stunden: C-LAEF 75 %, ICON 12,5 %, ECMWF 7,5 %, GFS 5 %. Fehlende Werte werden je Variable aus den übrigen Modellen mit normalisierten Gewichten ergänzt. Ab 48 Stunden gelten die bisherigen globalen Gewichte. Niederschlag und Böen verwenden weiterhin den gewichteten Median und entsprechen damit bei verfügbaren C-LAEF-Werten vollständig C-LAEF. Die aktuelle Momentanschätzung bleibt Best Match.

INCA wird direkt vom GeoSphere Data Hub abgerufen. Die Wetterseite zeigt Niederschlagsmengen pro 15-Minuten-Intervall bis drei Stunden nach Ausgabe. Regen und Schnee sind als Wasseräquivalent enthalten. Der Ausgabezeitpunkt, gespeicherte Daten und fehlende Werte sind gekennzeichnet. Die App speichert je Ort einen Cache, aktualisiert frühestens nach 15 Minuten und pausiert die automatische Abfrage im Hintergrund. Nach Fehlern wird frühestens nach fünf Minuten automatisch erneut versucht. Abgelaufene Intervalle werden ausgeblendet.

Die Kurzfristansicht ist eine Ergänzung zur stündlichen PWA- und Widget-Prognose. Scriptable verwendet weiterhin die gemeinsame Konsensberechnung. Datenquellen sind [GeoSphere INCA](https://data.hub.geosphere.at/dataset/nowcast-v1-15min-1km) und [C-LAEF via Open-Meteo](https://open-meteo.com/en/docs/geosphere-austria-api), mit Quellenangabe gemäß CC BY 4.0.

## Prognosevergleich

Das kompakte Journal unter `journal:` speichert bis zu 392 Abrufe über 98 Tage. Bestehende `snapshots:`- und `scores:`-Einträge bleiben unverändert und lesbar. Neue Daten entstehen nur bei Nutzung; iOS führt keine verlässliche Hintergrundsammlung aus. Bei Speicherknappheit bleibt der bisherige Datenträgerbestand erhalten und die bestehende Speicherwarnung erscheint. Regelmäßig exportieren; Daten verschiedener Geräte werden nicht zusammengeführt.

Die Auswertung vergleicht 0/25/50/75/100 % C-LAEF bei vollständig übereinstimmenden Modellstunden separat für Temperatur, Niederschlag, Wind und Böen sowie 0–6, 6–24 und 24–48 Stunden ab Abrufzeit. ERA5 liefert in diesem Release die Referenz; dort fehlen Böen, weshalb für diese keine scheinbaren Nullfehler erzeugt werden. Der frühere/spätere Zeitraum wird nach UTC-Tagen getrennt und pro Auswertung neu berechnet. Das ist eine explorative Ansicht, kein eingefrorener unabhängiger Bestätigungstest. Bis zu 30 Referenztage werden je Aufruf geladen. Eine spätere Langzeitauswertung kann die vollständigen exportierten 98 Tage verwenden. Es werden keine Gewichte automatisch gelernt.

[Recherche und Versuchsplan](docs/forecast-verification.md) beschreiben die veröffentlichten Tests und den nächsten Schritt mit Stationsdaten.

## Funktionen

- Aktuelles Wetter, stündliche und 16-tägige Prognose, Regenmengen pro Stunde und Wahrscheinlichkeiten.
- Konsens aus GeoSphere C-LAEF, DWD ICON, ECMWF IFS und NOAA GFS; historische ERA5-Daten, Modellvergleich und lokale Prognoseauswertung.
- Ortssuche inklusive österreichischer Postleitzahlen, GPS auf unterstützten Browsern und Favoriten.
- GeoSphere-Warnungen und eine eigene RainViewer-Radaransicht mit Zeitachse.
- Lokale Einstellungen, gespeicherte Orte und Wettercache; kein App-Backend, Konto, Tracking oder Analytics.
- Optionales Scriptable-Widget für iPhone und iPad. iOS steuert den tatsächlichen Widget-Aktualisierungszeitpunkt; Wettra fordert jeweils eine erneute Aktualisierung nach 30 Minuten an.

Jeder Browser und jedes Gerät speichert seine Daten separat. Wetter- und Ortsdienste erhalten die für die Anfrage nötigen Koordinaten bzw. Suchbegriffe. Der `alpen.v1.`-Speicherpräfix bleibt zur Kompatibilität mit bestehenden Installationen erhalten.

## Entwicklung und Tests

Node.js 22: `npm ci`, `npm run build`, `npm test`, `npm run check:artifact`, `npx playwright install --with-deps chromium webkit`, danach `npm run test:browser`. Die GitHub-Actions-Workflows installieren ihre Browser auf frischen GitHub-hosted Ubuntu-Runnern.

UI-Nachrichten liegen getrennt in `src/ui/messages.de.js` und `src/ui/messages.en.js`. Neue dynamische Texte verwenden `t(key, params)` mit stabilen Schlüsseln. Ein Übergangsadapter deckt noch nicht migrierte HTML-Vorlagen ab; Änderungen an bestehenden Speicherformaten sind dafür nicht nötig.

`src/` ist die maßgebliche Codebasis. `index.html`, `dist/` und das Widget-Skript sind generierte Ausgaben. Der Pages-Workflow testet und baut zuerst, veröffentlicht anschließend ausschließlich `dist/` und prüft die ausgelieferte Website.

## Veröffentlichungsadresse und Lizenz

GitHub Pages: <https://boon018.github.io/Wettra/>. Einmalig unter **Repository → Settings → Pages → Build and deployment → Source** „GitHub Actions“ auswählen. Danach veröffentlicht der Pages-Workflow nach jedem erfolgreichen Push auf `main`; der öffentliche Pfad bleibt `/Wettra/`.

Die Projektlizenz liegt in [LICENSE.md](LICENSE.md). Sie erlaubt kostenlose Nutzung, Änderung und kostenlose Weitergabe, untersagt aber den Verkauf ohne vorherige schriftliche Erlaubnis. Wetter- und Kartendaten unterliegen weiterhin ihren jeweiligen Drittanbieterbedingungen und Namensnennungspflichten.
