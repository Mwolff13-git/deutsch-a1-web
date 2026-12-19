# Lektionen bearbeiten

1. Kopiere `inhalte/_vorlagen/uhr.json` nach `inhalte/uhr/` und vergib eine neue stabile ID.
2. Trage die richtige Uhrzeit als `HH:MM`, Deutsch, Chinesisch, plausible Antwortzeiten und Audio-IDs ein. Die richtige Zeit muss genau einmal in `options` stehen. Ändere bestehende IDs nicht, wenn du nur Text korrigierst.
3. Ergänze den Dateinamen in `inhalte/module.json`. Wenn Audio hinzukommt, trage zuerst dessen Dateipfad, Länge und SHA-256 in `medien/manifest.json` ein. Dieselbe Aufnahme kann für langsamere Wiedergabe genutzt werden; `.slowRate` liegt zwischen 0,60 und 0,95. Keine privaten Dateien oder Zugangsdaten hinzufügen.
4. `npm run check` prüft Pfade, Übersetzungen, Antworten und die tatsächlichen Audiodateien. `npm test` prüft die Programmregeln. Öffne deine Änderung in einem eigenen GitHub-Branch und prüfe sie vor der Freigabe.

Für eine weitere Uhrlektion änderst du nur Dateien in `inhalte/` und bei Bedarf `medien/`. Eine neue Übungsart braucht erst einen neuen Baustein in `modules/`.
