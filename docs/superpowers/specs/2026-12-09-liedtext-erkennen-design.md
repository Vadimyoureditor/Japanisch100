# Liedtext aus der eigenen Song-Datei erkennen

Stand: 9. Dezember 2026

## Worum es geht

Der Liedtext soll mit Zeitmarken in der App stehen, damit Untertitel und Karaoke mitlaufen, ohne dass man ihn suchen, einfügen und von Hand synchronisieren muss. Es geht ausdrücklich auch um die sieben Songs in der App, nicht nur um gemeinfreie Lieder.

Liedtexte sind urheberrechtlich geschützt. Die App darf sie deshalb nicht veröffentlichen, auch nicht abgeschrieben oder Zeile für Zeile. Privat für sich selbst darf man einen Text aber aufschreiben (§ 53 UrhG). Die Lösung: Die App erkennt den Text aus der Song-Datei, die man selbst ausgewählt hat, direkt im eigenen Browser. Der Text bleibt auf dem Gerät, wie ein eingefügter Liedtext heute.

## Ziele

- Ein Knopf „Liedtext erkennen“ im Song-Tab macht aus der eigenen Song-Datei einen Liedtext mit Zeitmarken (LRC).
- Erkennungsfehler werden abgeglichen und lassen sich bequem von Hand korrigieren:
  - **Abgleich:** Die App vergleicht jede erkannte Zeile mit den Song-Wörtern des Songs (die Vokabeln in der App) und schlägt bei ähnlich klingenden Stellen die richtige Schreibweise vor, zum Beispiel ばかみたい → バカみたい. Vorschläge werden markiert und mit einem Tipp übernommen, nie stillschweigend.
  - **Korrekturansicht:** Alle Zeilen stehen untereinander, jede mit Zeitmarke, einem Knopf, der genau diese Stelle der Song-Datei noch einmal abspielt, und einem Textfeld. Zeiten lassen sich um ±0,2 s verschieben, Zeilen teilen, zusammenfügen und löschen.
  - Erst „Speichern“ übernimmt den Text.
- Das Abgleichen und Korrigieren macht die App für den Nutzer, nicht der Entwickler: Richtige Originaltexte dürfen nicht ins öffentliche Repo.
- Danach laufen Untertitel unter dem Video und der Karaoke-Modus ohne weiteres Zeitensetzen mit, soweit Song-Datei und Video gleich lang sind. Abweichungen gleicht der vorhandene Untertitel-Versatz aus.

## Nicht-Ziele

- Kein Erkennen aus dem YouTube-Ton: Die App hat keinen Zugriff auf den Ton eines eingebetteten Videos.
- Keine automatische Romaji-Umschrift und keine Übersetzung in dieser Runde. Beides kann später kommen, die vorhandene Schreibweise `Japanisch | Romaji | Deutsch` bleibt zum Ergänzen von Hand.
- Kein Abgleich mit einem bereits eingefügten Text („nur Zeiten setzen“). Das wäre ein eigener, späterer Schritt.

## Was auf keinen Fall passieren darf

- Der Ton oder der erkannte Text verlässt das Gerät.
- Der Text wird ohne Prüfung gespeichert oder überschreibt einen vorhandenen Liedtext ungefragt.
- Die Seite friert während der Erkennung ein.
- Modell oder Bibliothek werden ohne Einwilligung von fremden Servern geladen.

## Rahmenbedingungen

- Die App ist eine einzelne Seite auf GitHub Pages ohne Server.
- Die Content-Security-Policy erlaubt bisher nur eigene Dateien und YouTube.
- Bisher gehen ohne Einwilligung keine Daten an Dritte. Das soll so bleiben.
- In der Artifact-Vorschau sind fremde Server gesperrt. Dort zeigt die App nur den Hinweis, dass die Erkennung auf der Webseite läuft.

## Ansätze

Gewählt wurde Ansatz D aus dem Gespräch: Erkennung im eigenen Browser. Verworfen wurden:

- **Text aus einer freien Datenbank laden (LRCLIB):** bequem, aber die Texte sind nicht lizenziert, und die App würde sie verbreiten.
- **Lizenzen der Rechteinhaber:** der einzige Weg zum vollständigen Text für alle, aber langsam, unsicher und oft kostenpflichtig. Bleibt als möglicher späterer Schritt offen.
- **Zitate einzelner Zeilen:** legal, aber kein vollständiger, mitlaufender Text.

## Wie es gebaut wird

**Erkennung:** Whisper über transformers.js (npm-Paket `@huggingface/transformers`, Version 4). Die Bibliothek und ihre WebAssembly-Dateien liegen im Repo unter `vendor/`, damit dafür kein weiterer fremder Dienst nötig ist. Die Modelle kommen beim ersten Mal von Hugging Face und liegen danach im Browser-Cache.

**Modell zur Wahl:**

- „Schnell“: whisper-base, etwa 80 MB.
- „Genau“: whisper-small, etwa 250 MB, voreingestellt.

Auf Geräten mit WebGPU rechnet die Grafikkarte, sonst WebAssembly.

**Ablauf:**

1. Der Knopf „Liedtext erkennen“ steht im Liedtext-Bereich. Ohne eigene Song-Datei ist er gesperrt und zeigt „Erst eigene Song-Datei wählen“.
2. Beim ersten Mal fragt die App: Für die Erkennung lädt der Browser einmalig ein Sprachmodell von Hugging Face (USA). Dabei geht die IP-Adresse dorthin, der Ton bleibt auf dem Gerät. Die App merkt sich die Zustimmung; sie lässt sich in den Einstellungen widerrufen.
3. Die App wandelt die Datei in 16 kHz Mono um, hebt die Stimme an (Mitte der Stereo-Kanäle, Bandpass etwa 150 bis 4500 Hz) und schickt den Ton an einen Web Worker.
4. Der Worker lädt das Modell und erkennt den Text auf Japanisch mit Zeitmarken, in 30-Sekunden-Stücken mit Überlappung.
5. Fortschritt erscheint im Liedtext-Bereich: erst der Modell-Download in Prozent, dann die Erkennung nach Stücken. Ein „Abbrechen“-Knopf beendet den Worker.
6. Das Ergebnis wird bereinigt: leere Abschnitte, ♪-Zeichen und von Whisper erfundene Wiederholungen fliegen raus.
7. Abgleich mit den Song-Wörtern: Ähnlichkeit über die Lesung (Kana, Katakana und Hiragana gleichgesetzt, kleine Abweichungen erlaubt). Treffer werden als Vorschlag markiert.
8. Die Korrekturansicht öffnet sich mit allen Zeilen. Steht schon ein Liedtext da, fragt die App vor dem Speichern: „Ersetzen?“
9. Mit „Speichern“ gilt der Text wie ein eingefügter Liedtext: Untertitel, Karaoke und Wortmarkierung nutzen ihn sofort.

**Sicherheit und Datenschutz:**

- Die CSP bekommt `'wasm-unsafe-eval'` dazu, und `connect-src` erlaubt `https://huggingface.co` und `https://*.hf.co`. Die Bibliothek selbst kommt aus dem eigenen Repo.
- Die Datenschutzerklärung bekommt einen Abschnitt „Liedtext erkennen“ mit Anbieter, Zweck, Rechtsgrundlage (Einwilligung), USA-Übermittlung und Widerruf.

**Tests:**

- Die Oberfläche wird mit einem nachgebildeten Worker getestet: Ablauf, Einwilligung, Fortschritt, Abbrechen, Abgleich-Vorschläge, Korrekturansicht (Abspielen einer Zeile, Zeit verschieben, Teilen, Zusammenfügen, Löschen), Ersetzen-Frage, kein Einfrieren.
- Eine echte Erkennung lässt sich in der Entwicklungsumgebung erst testen, wenn huggingface.co dort freigegeben ist. Sonst prüft sie der Nutzer auf der Webseite.

## Entscheidungen des Entwicklers (zum Prüfen)

- Voreingestellt ist „Genau“ (whisper-small). Auf dem Handy ist der Download groß, deshalb steht die Größe vor dem Laden dabei.
- In den Einstellungen gibt es „Erkennungsmodell löschen“. Das leert den Browser-Cache für das Modell und widerruft die Einwilligung.
- Die Korrekturansicht öffnet sich als Vollbild-Ansicht wie die Lektionen. So ist auf dem Handy genug Platz.
- Bibliothek und WebAssembly-Dateien im Repo machen es um etwa 20 bis 25 MB größer.

## Was dem Entwickler überlassen bleibt

- Wie die Wiederholungen genau erkannt werden und wie die Teilstücke zusammengesetzt werden.
- Das genaue Aussehen von Fortschritt und Einwilligungsdialog, im Stil der App.
- Ob die Stimmanhebung die Erkennung tatsächlich verbessert. Wenn nicht, fällt sie weg.
