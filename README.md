# Japanisch 100

Eine Lern-App für japanische Alltagswörter und Karaoke-Songs, als einzelne HTML-Datei. Es gibt keinen Build-Schritt und keinen Server. Der Lernstand bleibt im Browser (`localStorage`, eigene Dateien in IndexedDB) und verlässt das Gerät nicht.

**Online:** https://vadimyoureditor.github.io/Japanisch100/ (sobald GitHub Pages eingeschaltet ist, siehe unten). Lokal genügt es, `index.html` im Browser zu öffnen.

## Funktionen

- **Lernpfad:** 1010 Alltagswörter in 101 Einheiten und drei Stufen: Überleben (Reise und das Nötigste), Alltag (Einkaufen, Arbeit, Freizeit) und Gespräche (Meinungen, Gefühle, Höflichkeits- und lockere Sprache). Jede Stufe ist von Anfang an offen, innerhalb einer Stufe geht es der Reihe nach. Jede Einheit hat Lektionen und eine Wiederholung, in Stufe 1 liegen dazwischen Song-Pausen.
- **Übungen:** Neue Wörter vorstellen, Bedeutung wählen (Japanisch → Deutsch und umgekehrt), Hören, Romaji oder Kana tippen, die deutsche Bedeutung tippen, einsprechen und Paare finden. Falsche Antworten kommen am Ende als Fehlerrunde zurück. Ob die Antwort richtig war, steht direkt unter der Eingabe.
- **Schreibvarianten:** Andere Formen desselben Worts zählen als richtig, zum Beispiel ほんとに für ほんと. Die App zeigt dann, wie man das Wort noch schreiben kann. Eine zu lockere Form ist falsch, wenn die höfliche Form gefragt ist.
- **Vokabeltrainer und Karteikarten:** Freies Üben ohne gesperrte Lektionen. Karteikarten nach dem Leitner-System, auch im Wisch-Modus, und auf Wunsch mit allen gelernten Wörtern oder nur den Song-Wörtern.
- **Beispielsätze:** Mit Romaji, Übersetzung und einer Aufschlüsselung Wort für Wort. Bei leicht verwechselbaren Wörtern erklärt ein Hinweis den Unterschied.
- **Schrift:** Alle Hiragana und Katakana, mit Lesen, Hören, Nachzeichnen, Zeichnen aus dem Kopf und dem Zeichen in echten Wörtern („Welches Zeichen fehlt?“). Pro Zeichen zählen höchstens 5 Punkte am Tag, Stufe 5 braucht also mindestens neun Übungstage.
- **Songs:** Sieben Songs, auszuwählen per Cover: Baka Mitai, Last Summer Whisper, Mayonaka no Door, Remember Summer Days, Night Dancer, Bunny Girl und Kawaikute Gomen. Zu jedem Song gibt es Vokabeln und Lektionen.
- **Video mit eigenen Untertiteln:** Das YouTube-Video läuft eingebettet im Song-Tab. Darunter erscheinen die eigenen Untertitel: die aktuelle Zeile mit Romaji und Übersetzung, dazu die nächste Zeile. Die Zeiten setzt man selbst: Video abspielen und bei jedem Zeilenanfang tippen oder Enter drücken. Beim Wechsel in einen anderen Tab läuft das Video klein unten rechts weiter.
- **Karaoke-Modus:** Großer Liedtext, der mitläuft, und eine Zeile lässt sich in Schleife üben.
  - **Mit eigener Song-Datei:** Zwischen „Mit Gesang“, „Gesang leise“ und „Instrumental“ lässt sich ohne Stocken umschalten. Fehlt eine Instrumental-Datei, filtert die App die Stimme heraus.
  - **Mit YouTube:** Video und Liedtext laufen zusammen. Ist zusätzlich eine Karaoke-Version eingetragen, wechselt die App beim Umschalten zwischen den beiden Videos.
- **Karaoke durch Anhören freischalten:** Ein neuer Song wird zuerst einmal ganz angehört (▶ Song anhören). Dabei erkennt die App den japanischen Text einmalig im eigenen Browser, aus der eigenen Song-Datei oder aus dem Ton des Tabs (auch YouTube). Jedes Tonstück wird an seiner Stelle im Video einsortiert, Pausieren, Spulen oder langes Laden verschieben also nichts. Wer etwa 85 % des Songs gehört hat, schaltet Karaoke frei, und die Untertitel laufen ab dann mit. Gespult zählt nicht als gehört.
- **Romaji zum Mitsingen:** Erkannte Liedtexte bekommen automatisch eine Lesehilfe in lateinischer Schrift (Zerlegung mit kuromoji im Browser), damit man auch ohne japanische Schrift mitsingen kann.
- **Quiz zu den Videos:** Jedes Video hat ein kurzes Quiz zu seinem Thema. Die Stufe richtet sich nach dem Lernstand: Einsteiger wählen aus und sehen Romaji, Fortgeschrittene mischen beide Richtungen, wer viel gemacht hat, tippt die Antworten. Lange Videos bekommen mehr Fragen.
- **Eigener Song im Hintergrund:** Die eigene Song-Datei läuft beim Wechsel in einen anderen Tab weiter, mit einem kleinen Player unten (Pause, zurück zum Song, schließen). Cover-Bilder und Song-Dateien lassen sich mit Strg+V einfügen oder auf die Seite ziehen.
- **Karaoke-Raum:** Das Video läuft im gezeichneten Karaoke-Fernseher, davor sitzt die Gruppe (Haru, Mio, Dai). Vor und nach einem Song passiert zufällig etwas wie in einer echten Karaoke-Box (26 Szenen): Das Telefon klingelt (延長しますか？), das Personal bringt Getränke und Essen, die Punktzahl erscheint, die Freunde loben, feiern einen Geburtstag, wollen ein Foto oder fragen nach dem nächsten Lied. Man antwortet per Tippen oder Sprechen. Die Szenen springen bewusst von Bild zu Bild statt flüssig animiert zu sein. Abschaltbar in den Einstellungen.
- **Videos:** Eigener Tab mit ausgewählten YouTube-Lernvideos, direkt eingebettet und untereinander, links Titel und worum es geht. Gezählt wird die echte Abspielzeit, XP gibt es fürs Anschauen; pro 15 Minuten dürfen 2 Minuten fehlen, etwa für Werbung. Dazu empfehlenswerte Kanäle.
- **Vorlesen, Töne, Lernserie, Tagesziel, heller und dunkler Modus und Tastatursteuerung.**

## Liedtext und Untertitel

Liedtexte sind urheberrechtlich geschützt und deshalb nicht enthalten. Man fügt sie selbst im Song-Tab ein, eine Liedzeile pro Zeile:

```
夏の終わり | natsu no owari | Ende des Sommers
```

Der erste Teil ist Japanisch, der zweite die Lesehilfe und der dritte die eigene Übersetzung. Zeitmarken im LRC-Format (`[00:41.20]` am Zeilenanfang) setzt die App beim Untertitel-Setzen selbst, man kann sie aber auch von Hand eintragen.

## Videos und eigene Dateien

Für alle sieben Songs ist ein YouTube-Video vorgeschlagen, für sechs davon auch eine Version ohne Gesang: offizielle Instrumental- oder Off-Vocal-Versionen, wo es sie gibt, sonst nachgespielte Karaoke-Versionen. Für „Remember Summer Days“ ließ sich keine finden. Läuft eine Version etwas anders als das Original, stellt man im Karaoke-Modus den Versatz nach. Unter „Video ändern“ lässt sich jeder Link ersetzen. Erlaubt ein Video das Einbetten nicht, sagt die App das und bittet um einen anderen Link.

Der eingebettete Player läuft nur, wenn die App als Webseite geöffnet ist, etwa über GitHub Pages. In eingebetteten Vorschauen, die fremde Videos sperren, zeigt die App stattdessen einen Link.

Songs, Cover und Liedtexte sind nicht Teil dieses Repositorys. Eigene Song- und Cover-Dateien wählt man in der App, sie bleiben nur im Browser.

## Datenschutz und Rechtliches

- Die Schriften liegen in `fonts/` und werden nicht von Google geladen.
- YouTube lädt erst nach einem Klick auf „Video laden“, über `youtube-nocookie.com`. Die Wahl lässt sich in den Einstellungen widerrufen.
- Vor der ersten Spracheingabe weist die App darauf hin, dass der Browser die Aufnahme an seinen Anbieter schickt.
- `impressum.html` und `datenschutz.html` sind in der App verlinkt.
- Eine Content-Security-Policy erlaubt nur eigene Dateien und YouTube.

## Fremde Bibliotheken

- `vendor/transformers/`: [transformers.js](https://github.com/huggingface/transformers.js) 4.3.2 (Apache-2.0) und die WebAssembly-Dateien von [onnxruntime-web](https://github.com/microsoft/onnxruntime) (MIT) für „Liedtext erkennen“. Sie liegen im Repo, damit die Seite dafür keinen fremden Server braucht. Lizenztexte: `vendor/transformers/LICENSE`.
- `vendor/kuromoji/`: [kuromoji.js](https://github.com/takuyaa/kuromoji.js) 0.1.2 (Apache-2.0) mit dem Wörterbuch mecab-ipadic, für die Romaji der erkannten Liedtexte. Lizenz und Hinweise: `vendor/kuromoji/LICENSE`, `vendor/kuromoji/NOTICE.md`.

## GitHub Pages einschalten

1. Im Repository unter **Settings → Pages** öffnen.
2. Bei **Build and deployment** als Quelle **Deploy from a branch** wählen, dann den Branch **main** und den Ordner **/ (root)**, und speichern.

Nach ein bis zwei Minuten ist die App unter der Adresse oben erreichbar.

## Anpassen

Die Wortlisten stehen als `UNITS` und `SONGS` im Skript von `index.html`. Beispielsätze stehen in `EX`, Unterschiede zwischen ähnlichen Wörtern in `DF`, Schreibvarianten in `VAR` und die vorgeschlagenen Videos in `YTD`.
