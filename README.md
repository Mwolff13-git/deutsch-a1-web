# Deutsch A1 · Uhrzeit / 时间表达

Eigenständige Lernwebseite mit 14 Uhrzeit-Lektionen auf Deutsch und Chinesisch. Uhrzeit ansehen, normal oder langsam anhören, laut nachsprechen und Hörquiz machen. **Keine Mikrofonanfrage, keine Aufnahme, kein Upload, kein Konto.** Der Fortschritt bleibt im Browser.

Pro Lektion gibt es eine Datei unter `inhalte/uhr/`. [Anleitung zur Inhaltsbearbeitung](INHALTE_BEARBEITEN.md). Audio und Herkunft stehen in `medien/`. Ungefähre Uhrzeiten und Zeitdauern haben eigene zweisprachige Antwortoptionen.

```sh
npm run check
npm test
python -m http.server 8000
```

Die A1-Verben-Seite, Android-Gesamt-App und deren Lernstände bleiben getrennt. Weitere A1-Module gehören nicht zur ersten Uhrversion.

### Freie Uhr
Stunden- oder Minutenzeiger auswählen, aufs große Zifferblatt tippen oder den Zeiger ziehen. Felder und Schritt-Tasten bleiben als Alternative. Jede Uhrzeit zeigt die Sprechweisen aus dem Android-Original: 24-Stunden-Form, Alltag, Tageszeit und gegebenenfalls eine regionale Form; bei Mitternacht zusätzlich 24:00 als Tagesende. Die 3.674 vorhandenen Stimme-27-Aufnahmen aus dem Original wurden für Browser zu MP3 konvertiert; „Langsam“ spielt denselben Clip mit 0,85-fachem Tempo. Keine neue Synthese und keine Verbindung zu Google. Die vorhandenen Lektionen und das Hörquiz benutzen weiterhin ihre bisherigen Audiodateien.
