# C-LAEF: Evidenz und lokaler Vergleich

Stand: 9. Dezember 2026. Vorläufige Produktentscheidung des Nutzers: 75 % C-LAEF in den ersten 48 Stunden. Diese Gewichtung ist eine bewusste Startannahme und kein Ergebnis der folgenden Studien.

## Veröffentlichte Untersuchungen

- [RC LACE, EPS-Bericht 2025, veröffentlicht März 2026, Seiten 6–7](https://www.rclace.eu/media/files/Predictability/reports/Report_EPS_2025_032026.pdf): C-LAEF AlpeAdria wurde im Winter, Sommer und Herbst 2025 geprüft. Die dargestellten HARP-Auswertungen nutzen ungefähr 250 österreichische Stationen und zeigen Verbesserungen für fast alle Variablen gegenüber dem damaligen C-LAEF-Vorgänger. Der Bericht beschreibt auch Änderungen der Testkonfiguration. Das ist kein Vergleich mit Wettras aktuellem ICON/ECMWF/GFS-Konsens.
- [Wastl et al. 2021, doi:10.1002/qj.3986](https://doi.org/10.1002/qj.3986): Sommer-/Wintervergleich des älteren 2,5-km-C-LAEF mit ALADIN-LAEF und IFS-ENS. Vorteile bei mehreren Parametern, aber auch ein nächtlicher Warm-/Trockenbias in tiefen Alpentälern im Sommer. Ergebnisse des damaligen Ensembles sind nicht unmittelbar auf den heute eingebundenen 1-km-Kontrolllauf übertragbar.
- [GeoSphere, 22. September 2026](https://www.geosphere.at/de/aktuelles/news/geosphere-austria-leistungsstaerkeres-vorhersagsystem-fuer-den-alpen-adria-raum): beschreibt acht Aktualisierungen täglich, 60 Stunden, ein Kilometer Auflösung und Verbesserungen lokaler Wetterphänomene. Die Mitteilung liefert keine konkrete optimale Mischung mit den anderen Wettra-Modellen.

Ein direkt übertragbarer veröffentlichter Nachweis für exakt 75 % oder C-LAEF als alleinige Standardquelle wurde bei dieser Recherche nicht gefunden. Das ist keine Aussage, dass kein solcher Vergleich existiert.

## Umsetzung 1.6.3

- Live- und Widget-Konsens verwenden 75 % C-LAEF vor 48 Stunden. Bei fehlendem Modell/Parameter greift die normalisierte Restgewichtung. Außerhalb der geprüften Region keine zusätzliche Anfrage. Ab 48 Stunden C-LAEF-Gewicht null.
- Niederschlag und Böen bleiben gewichtete Mediane: 75 % bedeutet bei gültigem C-LAEF-Wert dessen direkte Übernahme. Temperatur, Windgeschwindigkeit, Druck und Bewölkung bleiben gewichtete Mittelwerte.
- Unveränderte Originalarchive; neue kompakte Aufzeichnungen mit bis zu 98 Tagen. Fehler der alten 36-Einträge-Grenze umgangen: vier Abrufe täglich verdrängten Prognosen vor der Neun-Tage-Reifegrenze.
- Vergleich ausschließlich auf gemeinsamen endlichen Stunden je Parameter; ein gültiger Zeitpunkt zählt pro Horizont nur einmal (frühester verfügbarer Abruf). Abrufzeit ist ausdrücklich nicht Modellstartzeit.
- Kandidaten 0/25/50/75/100 %. Fehler MAE, Bias und intern quadratische Fehler; Regenkontingenz bei 0,1 mm/h mit Treffern, verpassten Ereignissen und Fehlalarmen. Anzahl Stunden und unterschiedlicher UTC-Tage werden gezeigt.
- ERA5 bleibt vorerst als gekennzeichnete Näherung. Die aktuelle App-Auswertung lädt höchstens 30 Referenztage; das 98-Tage-Archiv bleibt für externe längere Auswertungen exportierbar. Der dynamische zeitliche Split ist nur explorativ, keine Grundlage zur automatischen Freigabe.

## Nächster Messschritt

Die GeoSphere-API `station/historical/klima-v2-1h/metadata` und eine reale stündliche Antwort für Graz wurden geprüft. Sie enthalten Stationskoordinaten, Höhe, Parameterbeschreibung und Qualitätsflags. Wind fehlt an manchen Stationen vollständig. Die GeoJSON-Antwort der geprüften Stationsschnittstelle lieferte zudem Koordinaten in anderer Reihenfolge als die INCA-Schnittstelle: nicht ungeprüft dieselbe Normalisierung verwenden.

Für belastbare Stationsverifikation müssen zusätzliche Vorhersagen exakt an den gewählten Stationskoordinaten vorab gespeichert werden; nachträglich abgerufene Vorhersagen sind kein Ersatz. Temperatur-Stundenmessung, Wind-Stundenmittel und Regen-/Böenintervalle müssen getrennt zeitlich zugeordnet werden. Flags 0/unbekannt sind keine qualitätsgesicherten Messwerte. Fehlende Werte bleiben fehlend. Die Wahl der Station muss Gelände, Messhöhe und Exposition sichtbar berücksichtigen. Diese Stationssammlung ist in 1.6.3 noch nicht aktiviert.

Vor späterer Änderung der Gewichte: Versuchszeitraum und feste Kandidaten vorab festlegen, genügend unabhängige Wettertage und Niederschlagsereignisse sammeln, frühere Daten zur Auswahl und spätere unangetastete Tage zur Bestätigung verwenden. Tages-/Wetterlagenblöcke statt einzelne Stunden für Unsicherheitsintervalle. 8–12 Wochen sind ein erster Arbeitsrahmen, keine statistische Garantie; eine Winterserie beweist keine Sommergüte. Lokale Daten begründen zunächst lokale Entscheidungen. Unabhängige Messungen ersetzen ERA5 als primäre Referenz; ERA5 bleibt ergänzend. Keine automatische Optimierung vor belegtem Vorteil.
