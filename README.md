# Japanisch 100

Eine eigenständige Lern-App für die 100 wichtigsten japanischen Alltagswörter, plus Vokabeln aus dem Meme-Song „Baka Mitai“ aus der Yakuza-Spielreihe.

Einfach `index.html` im Browser öffnen. Es gibt keinen Build-Schritt und keinen Server, und der Fortschritt wird im `localStorage` des Browsers gespeichert.

## Funktionen

- **Lernstrecke:** 10 Einheiten mit je 2 Lektionen und einer Wiederholung, als Bahnlinie mit Haltestellen dargestellt.
- **Übungen im Duolingo-Stil:** neues Wort vorstellen, Bedeutung wählen (Japanisch → Deutsch und umgekehrt), Hören (wenn das Gerät eine japanische Stimme hat), Romaji oder Kana tippen oder das Wort einsprechen (mit Toleranz für ō/ou und kleine Tippfehler), Paare finden. Falsche Antworten kommen am Ende der Lektion noch einmal.
- **Vokabeltrainer:** Beliebige Einheiten (auch den Yakuza-Song) sofort üben, ohne gesperrte Lektionen. Abfrage gemischt, Japanisch → Deutsch, Deutsch → Japanisch, Schreiben oder Karteikarten, mit 10, 20 oder allen Wörtern. Schwache und neue Wörter kommen zuerst, am Ende lassen sich die Fehler gezielt wiederholen. Aus der Wortliste kann man jede Suche oder jeden Filter direkt üben.
- **Karteikarten:** Leitner-System mit 5 Fächern (Abstände von 1, 2, 4, 8 und 16 Tagen), wählbare Richtung und freies Training. Im Wisch-Modus wird die Karte angetippt und umgedreht, dann nach links (falsch) oder rechts (richtig) gewischt; alternativ gibt es die Bewertung mit Nochmal, Schwer, Gut oder Leicht.
- **Beispielsätze:** Jedes Wort hat einen japanischen Beispielsatz mit Romaji und Übersetzung, das Wort ist im Satz markiert und der Satz lässt sich vorlesen. Bei leicht verwechselbaren Wörtern erklärt ein Hinweis den Unterschied (z. B. sumimasen und gomen nasai, kore, sore und are, die drei atsui).
- **Schrift:** Alle 46 Hiragana und 46 Katakana als Raster. Jedes Zeichen steigt durch Üben von Stufe 0 bis 5. Übungen: Zeichen lesen, Zeichen zur Lautschrift wählen, Zeichen hören, nachzeichnen und aus dem Kopf zeichnen. Ähnliche Zeichen (z. B. シ und ツ) werden gezielt gegenübergestellt. Beim Zeichnen prüft die App die Form (Vergleich mit dem gerenderten Schriftzeichen) und die Anzahl der Striche, die Strichreihenfolge prüft sie nicht.
- **Yakuza-Song:** Song-Pausen sind zwischen den Einheiten eingestreut und jederzeit über den eigenen Tab erreichbar. Die Song-Wörter lassen sich in die Karteikarten einmischen.
- **Vorlesen:** Jedes Wort lässt sich vorlesen, auch langsam und auf Wunsch mit der deutschen Bedeutung. Neue Wörter, Antworten und Karteikarten werden automatisch gesprochen (abschaltbar). Automatisch wird nur Japanisch gesprochen; die deutsche Bedeutung lässt sich in den Einstellungen für das Antippen und Listen-Vorlesen zuschalten. Mit „Liste vorlesen“ oder „Alle Song-Wörter vorlesen“ liest die App ganze Listen nacheinander vor (Japanisch, Deutsch, Japanisch langsam), mit Pause, Weiter und Stopp. In den Einstellungen lassen sich Stimme und Tempo wählen. Die Sprachausgabe nutzt die Stimmen des Geräts.
- **Spracheingabe:** Beim Schreiben kann man das Wort auch einsprechen (Web Speech API, Chrome, Edge, Safari). Das Mikrofon braucht die Erlaubnis des Browsers; in eingebetteten Vorschauen ist es oft gesperrt, dann einfach `index.html` direkt öffnen.
- **Töne:** Kurze, im Browser erzeugte Töne für richtig, fast richtig und falsch (Web Audio, keine Audiodateien, daher keine Lizenzfragen). In den Einstellungen abschaltbar.
- **Wortliste:** Suche nach Deutsch, Romaji oder Kana, mit Filter und Lernstand pro Wort.
- XP, Tagesziel und Lernserie (Tage in Folge), heller und dunkler Modus, Tastatursteuerung (1–4, Enter, Leertaste, Esc).

Die Wortlisten stehen als Arrays `UNITS` und `SONG` am Anfang des Skripts in `index.html`, die Beispielsätze in `EX` und die Unterschiede in `DF` (jeweils nach Kana geordnet). Alles lässt sich dort leicht anpassen.
