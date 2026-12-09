# Liedtext erkennen – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein Knopf „Liedtext erkennen“ macht aus der eigenen Song-Datei oder aus dem Ton des YouTube-Videos im Song-Tab einen Liedtext mit Zeitmarken. Die Erkennung läuft komplett im Browser, Vorschläge kommen aus den Song-Wörtern, und gespeichert wird erst nach der Korrektur von Hand.

**Architecture:** Alle reine Logik (Fenster, Zusammenfügen, Bereinigen, Abgleich, LRC) steht in `index.html` und ist für Tests unter `window.LR` erreichbar. Ein Modul-Worker `lyrec-worker.js` lädt nur das Modell und erkennt ein einzelnes Audio-Stück. Die App zerlegt den Ton selbst in Fenster und schickt sie nacheinander an den Worker. Die Korrekturansicht ist eine Vollbild-Ansicht in `#ov` wie die Lektionen.

**Tech Stack:** transformers.js (`@huggingface/transformers` 4.3.2) samt onnxruntime-web-WASM, im Repo unter `vendor/transformers/`. Dazu Web Audio (`OfflineAudioContext`, `getDisplayMedia`) und Playwright-Tests mit Node.

**Spec:** `docs/superpowers/specs/2026-12-09-liedtext-erkennen-design.md`

## Global Constraints

- Ton und erkannter Text verlassen nie das Gerät. Nur das Modell wird geladen, und zwar erst nach der Einwilligung `S.opt.lrok`.
- Kein Liedtext, auch kein Teil eines echten Liedtexts, in Repo, Tests oder Commits. Testdaten sind erfundene Sätze.
- CSP: `script-src` bekommt `'wasm-unsafe-eval'`, `connect-src` bekommt `https://huggingface.co https://*.hf.co`. Sonst ändert sich nichts.
- Modelle:
  - Mit WebGPU: `onnx-community/whisper-large-v3-turbo`, `device:'webgpu'`, `dtype:{encoder_model:'fp16',decoder_model_merged:'q4'}`.
  - Sonst: `onnx-community/whisper-small`, `device:'wasm'`, `dtype:'q8'`.
  - Erkennungsoptionen: `language:'japanese'`, `task:'transcribe'`.
- Fenster sind 30 s lang mit 5 s Überlappung (Schritt 25 s). Der Ton wird auf 16 kHz Mono gebracht.
- Texte auf der Seite sind kurz und deutsch, ohne Erklärabsätze (Wunsch des Nutzers). Feste Texte:
  - Knopf: „Liedtext erkennen“
  - Quellen: „Aus Song-Datei“, „Ton im Browser aufnehmen“
  - Hinweis bei fehlendem Tab-Ton: „Mit diesem Browser nur aus einer Song-Datei.“
  - Einwilligung: „Für die Erkennung lädt dein Browser einmalig ein Sprachmodell von Hugging Face (USA), etwa {mb} MB. Dabei geht deine IP-Adresse dorthin, der Ton bleibt auf deinem Gerät.“ mit dem Knopf „Einverstanden“ und einem Link „Datenschutz“.
  - Speichern über vorhandenen Text: zweiter Tipp auf „Ersetzen?“
- Commits mit `git -c user.name=Claude -c user.email=noreply@anthropic.com`. Jede Commit-Nachricht endet mit den beiden Zeilen `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` und `Claude-Session: https://claude.ai/code/session_01723CWuaMRa5ENA6i78dKfY`.
- Bestehende Tests im Scratchpad (`/tmp/claude-0/s/244665037833/scratchpad/t/*.js`, 16 Stück) bleiben grün.

## Review Focus

1. **Song-Datei ohne Gesang oder sehr leise:** Es kommt kein Text heraus. Dann erscheint „Kein Gesang erkannt.“, und es öffnet sich keine leere Korrekturansicht (Test in Task 3).
2. **Lange Datei, zum Beispiel ein 10-minütiger Mix:** Fortschritt und Abbrechen funktionieren, und die Seite bleibt bedienbar, weil nichts davon im Haupt-Thread rechnet (Test in Task 3: Abbrechen mitten in Fenster 2 von 5).
3. **Korrekturansicht wird versehentlich geschlossen:** Das Ergebnis ist nicht sofort weg. Erst ein zweiter Tipp auf „Verwerfen?“ schließt die Ansicht (Test in Task 4).
4. **Song-Wechsel während der Erkennung:** Das Ergebnis landet beim Song, für den die Erkennung gestartet wurde, nicht bei `SG` (Test in Task 4).
5. **Tab-Aufnahme, bei der der Nutzer „Ton teilen“ nicht anhakt:** Der Stream hat keine Audiospur. Dann erscheint „Ohne Ton geht es nicht. Bitte ‚Tab-Audio teilen‘ anhaken.“, und es läuft keine stille Erkennung (Test in Task 5).

---

### Task 1: Reine Logik unter `window.LR`

**Files:**
- Modify: `index.html`. Neuer Block `// ---------- Liedtext erkennen ----------` direkt nach `lySection()`.
- Create: `tests/lyrec.test.js`. Node mit Playwright; die Datei `index.html` wird über `path.resolve(__dirname,'../index.html')` geladen. Sie gibt `OK`/`FAIL`-Zeilen aus wie die Scratchpad-Tests, und der Exit-Code ist die Zahl der Fehler.

**Interfaces:**
- Produces (alles auf `window.LR`):
  - `LR.wins(n:number, sr:number) -> {s:number,e:number}[]`: Sekunden, 30-s-Fenster mit Schritt 25 s, das letzte endet bei `n/sr`.
  - `LR.merge(ws:{s,e,segs:{t0,t1,text}[]}[]) -> {t0,t1,text}[]`: `segs` sind relativ zu `s`, das Ergebnis ist absolut. Ein Segment eines Fensters bleibt nur, wenn sein absolutes `t0` in `[s+2.5, e-2.5)` liegt. Ausnahmen: Beim ersten Fenster ist die Untergrenze `s`, beim letzten gibt es keine Obergrenze.
  - `LR.clean(segs) -> {t:number,txt:string}[]`, in dieser Reihenfolge:
    - Text trimmen.
    - `♪ ♫ ～` sowie Klammerinhalte wie `(音楽)` `[音楽]` `（拍手）` entfernen.
    - Leere Zeilen weglassen.
    - Zeilen mit `ご視聴ありがとうございました`, `チャンネル登録` oder `字幕` weglassen.
    - Zeilen weglassen, in denen eine Teilfolge von 1 bis 8 Zeichen mindestens fünfmal hintereinander steht.
    - Gleiche Zeilen in Folge auf höchstens 2 kürzen.
  - `LR.words(sid) -> {id,kana,kanji}[]` aus `SW[sid]` und `W`.
  - `LR.match(txt, ids) -> {a,b,to,id}[]`:
    - Für jedes Song-Wort mit `hira(kana).length>=2`: Zielschreibweise `to = kanji||kana`.
    - Ein Treffer ist eine Stelle `[a,b)` in `txt`, deren `hira()` gleich `hira(kana)` ist, deren Text aber nicht `to` ist.
    - Ab einer Lesungslänge von 4 gilt eine Stelle gleicher Länge auch mit Editierabstand 1 als Treffer.
    - Überlappende Treffer: Der längere gewinnt.
  - `LR.lrc(lines:{t,txt}[]) -> string`: eine Zeile pro Eintrag im Format `[mm:ss.cc]txt`, rückwärts lesbar mit `lyLines()`.
  - `LR.prep(buf:AudioBuffer, vocal:boolean) -> Promise<Float32Array>`:
    - Wandelt mit `OfflineAudioContext(1, ceil(dur*16000), 16000)` auf 16 kHz Mono um.
    - Bei `vocal` geht der Ton zusätzlich durch `highpass` 150 Hz und `lowpass` 4500 Hz.

- [ ] **Step 1: Tests schreiben**, alle mit erfundenen Daten:
  - `wins(16000*70,16000)` ergibt `[{s:0,e:30},{s:25,e:55},{s:50,e:70}]`.
  - `wins(16000*10,16000)` ergibt `[{s:0,e:10}]`.
  - `merge`: Ein Segment bei absolut 27 s erscheint aus Fenster 0 und aus Fenster 1. Es bleibt genau einmal übrig, nämlich aus Fenster 1.
  - `clean`:
    - `'♪'` verschwindet.
    - `'ご視聴ありがとうございました'` verschwindet.
    - `'あああああああ'` verschwindet.
    - Viermal `'そらへ'` hintereinander wird zweimal `'そらへ'`.
    - `' (音楽) うみのうた '` wird `'うみのうた'`.
  - `match`:
    - Mit `w=LR.words('baka')`, gewählt als das erste Wort, dessen `kanji` Katakana enthält: `LR.match(hira(w.kanji)+'ね',[w.id])` ergibt `[{a:0,b:w.kanji.length,to:w.kanji,id:w.id}]`.
    - `LR.match(w.kanji,[w.id])` ergibt `[]`.
  - `lrc`: Aus `[{t:61.5,txt:'うみ'}]` wird `'[01:01.50]うみ'`.
  - `prep`: Ein 2-s-AudioBuffer mit 44,1 kHz in Stereo ergibt ein `Float32Array` der Länge 32000.
- [ ] **Step 2:** Mit `node tests/lyrec.test.js` ausführen. Erwartet ist FAIL mit „LR is not defined“.
- [ ] **Step 3:** Die Funktionen in `index.html` umsetzen. Am Ende des Blocks steht `window.LR={wins,merge,clean,words,match,lrc,prep}`.
- [ ] **Step 4:** Mit `node tests/lyrec.test.js` ausführen. Erwartet ist, dass alle Zeilen OK sind und der Exit-Code 0 ist.
- [ ] **Step 5:** Commit mit der Nachricht „Liedtext erkennen: Logik für Fenster, Bereinigung, Abgleich und LRC“.

### Task 2: Worker, Bibliothek im Repo, CSP

**Files:**
- Create: `vendor/transformers/` mit dem Browser-Bundle aus dem npm-Paket und den `ort-wasm-simd-threaded.*`-Dateien, die das Bundle aus `onnxruntime-web/dist` nachlädt (welche das sind, zeigt `grep -o 'ort-wasm[a-z.-]*' bundle`). Dazu kommt `vendor/transformers/LICENSE` (Apache-2.0 von transformers.js, MIT von onnxruntime).
- Create: `lyrec-worker.js` (Modul-Worker)
- Modify: `index.html` (CSP-Meta), `README.md` (Abschnitt „Fremde Bibliotheken“)

**Interfaces:**
- Produces, Protokoll Hauptseite → Worker:
  - `{type:'load', model:string, device:'webgpu'|'wasm', dtype}`
  - `{type:'run', i:number, audio:Float32Array}`, das Array als Transferable übergeben
- Produces, Protokoll Worker → Hauptseite:
  - `{type:'dl', pct:number}`: 0 bis 100, über alle Dateien aus `progress_callback` (`loaded/total`)
  - `{type:'ready'}`
  - `{type:'segs', i, segs:{t0,t1,text}[]}`: Zeiten relativ zum Stück. Ein fehlendes Ende wird zur Stücklänge.
  - `{type:'err', msg:string}`
- Abbrechen ist immer `worker.terminate()`; der Worker braucht keine eigene Stopp-Nachricht.

- [ ] **Step 1:** Das Paket im Scratchpad holen: `npm pack @huggingface/transformers@4.3.2 onnxruntime-web@<Version aus dessen package.json>`. Bundle und WASM-Dateien nach `vendor/transformers/` kopieren. Die Gesamtgröße mit `du -sh vendor` notieren.
- [ ] **Step 2:** `lyrec-worker.js` schreiben:
  - `import {pipeline,env} from './vendor/transformers/<bundle>'`
  - `env.allowLocalModels=false`
  - `env.backends.onnx.wasm.wasmPaths=new URL('./vendor/transformers/',import.meta.url).href`
  - `env.backends.onnx.wasm.numThreads=1`
  - Bei `run`: `pipe(audio,{language:'japanese',task:'transcribe',return_timestamps:true})`. Aus `out.chunks` werden `segs`.
  - Jeder Fehler wird zu `{type:'err',msg:String(e&&e.message||e)}`.
- [ ] **Step 3:** CSP ergänzen, wie unter Global Constraints beschrieben.
- [ ] **Step 4: Rauchtest** `tests/lyrec-worker.test.js`. Die Seite unter `http://localhost` per `npx http-server -p 8765` laden (Module-Worker gehen nicht über `file://`) und `new Worker('lyrec-worker.js',{type:'module'})` anlegen. Erwartet:
  - Der Worker startet, das heißt es gibt kein `error`-Event am Worker-Objekt.
  - Auf `load` ohne Netz kommt `{type:'err'}`, nicht nichts.
  - Die Konsole zeigt keine CSP-Verletzung.
- [ ] **Step 5:** Die 16 Scratchpad-Tests ausführen. Erwartet: alle OK.
- [ ] **Step 6:** Commit mit der Nachricht „Liedtext erkennen: transformers.js im Repo, Worker, CSP“.

### Task 3: Ablauf im Song-Tab (Quelle Datei, Einwilligung, Fortschritt, Abbrechen)

**Files:**
- Modify: `index.html`:
  - `lySection()` bekommt den Knopf und `${lrPanel()}`.
  - Neue Aktionen in der Aktionstabelle bei `lysave:`.
  - `fresh().opt` bekommt `lrok:false`.
- Test: `tests/lyrec.test.js` erweitern. Ein nachgebildeter Worker per `addInitScript`: Er ersetzt `window.Worker` für URLs mit `lyrec-worker.js`, antwortet auf `load` mit `dl 40`, `dl 100`, `ready` und auf `run` nach 20 ms mit `window.__lrSegs[i]||[]`. `terminate()` setzt `window.__lrTerm=true`. Die Song-Datei ist ein im Test erzeugtes WAV mit 70 s Sinus.

**Interfaces:**
- Consumes: `LR.*` aus Task 1, das Protokoll aus Task 2, `auBlob`, `SW`, `S.opt`, `save()`, `toast()`.
- Produces:
  - `let LRS=null`: Zustand `{sid, src:'file'|'tab', phase:'pick'|'ask'|'dl'|'run'|'err', pct, i, n, msg, w:Worker}`.
  - `lrPanel() -> string`
  - `async lrPick() -> {id,device,dtype,mb}`: Mit `navigator.gpu` und einem Adapter wird es das große Modell, sonst das kleine. `mb` kommt aus der Konstante `LR_MB={big:800,small:250}`; Task 6 trägt die echten Werte ein.
  - `async lrRun(audio:Float32Array, offset:number) -> void`: Endet mit `rOpen(sid, lines)` aus Task 4 oder setzt `LRS.phase='err'`.
  - Aktionen: `lrec` (öffnen und schließen), `lrsrc` mit `data-v="file"|"tab"`, `lrok`, `lrstop`.
  - Texte: Fortschritt „Modell laden {pct} %“, dann „Erkennen {i} von {n}“, Knopf „Abbrechen“.
  - Klappt das Laden nicht: „Die Erkennung läuft nur auf der Webseite.“ mit einem Link auf `PAGES`.

- [ ] **Step 1: Tests schreiben:**
  - „Aus Song-Datei“ ist ohne Datei `disabled`, mit Datei nicht.
  - Ohne `lrok` erscheint der Einwilligungstext mit `{mb}`, und es wird kein Worker angelegt.
  - Nach „Einverstanden“ gilt `S.opt.lrok===true` (in `localStorage` geprüft).
  - Der Fortschritt zeigt „Modell laden 40 %“ und später „Erkennen 1 von 3“.
  - Abbrechen in Fenster 2: `__lrTerm===true`, das Panel steht wieder auf `pick`, und der Liedtext ist unverändert.
  - Alle `__lrSegs` leer: Es erscheint „Kein Gesang erkannt.“, und `#ov` bleibt `hidden` (Review Focus 1).
  - Während die nachgebildete Erkennung 3 Fenster mit je 300 ms abarbeitet, gibt `p.evaluate(()=>1)` jeweils in unter 200 ms Antwort (Review Focus 2).
- [ ] **Step 2:** Tests ausführen. Erwartet: FAIL, weil `[data-act=lrec]` nicht gefunden wird.
- [ ] **Step 3:** Umsetzen. Für die Quelle `file`:
  - `auBlob` mit `decodeAudioData` dekodieren.
  - `LR.prep(buf,true)`.
  - `LR.wins` bilden.
  - Die Fenster nacheinander als `run` schicken.
  - `LR.merge`, dann `LR.clean`.
  - Bei leerem Ergebnis die Meldung zeigen, sonst `rOpen`.
  - Den Worker nach Ende oder Fehler beenden.
- [ ] **Step 4:** Tests ausführen. Erwartet: alle OK.
- [ ] **Step 5:** Commit mit der Nachricht „Liedtext erkennen: Ablauf mit Song-Datei, Einwilligung, Fortschritt“.

### Task 4: Korrekturansicht und Speichern

**Files:**
- Modify: `index.html`. Neue Funktionen nach `lrRun` und CSS-Klassen `.rv*` im Stil von `.ov`/`.lt`.
- Test: `tests/lyrec.test.js` erweitern.

**Interfaces:**
- Consumes: `LR.match`, `LR.words`, `LR.lrc`, `AU`/`auURL`, `ytSt`, `YTP`, `ytLoad`, `S.lyrs`, `LY`, `lyCur`.
- Produces:
  - `let R=null`: Zustand `{sid, src, lines:{t,txt}[], ask:false, drop:false}`.
  - `rOpen(sid,lines)`
  - `rR()`: rendert in `#ov`.
  - Aktionen:
    - `rplay` mit `data-v=i`: spielt den Bereich `[t_i, t_{i+1})` ab, über `AU`, wenn `auURL` gesetzt ist, sonst über `YTP.seekTo` + `playVideo` mit Pause per Timer.
    - `rsh` mit `data-v="i:-1"|"i:1"`: ±0,2 s, nicht unter 0 und nicht über die Nachbarzeiten hinaus.
    - `rsplit` mit `data-v=i`: teilt an der Cursorposition des Felds `[data-ri=i]`. Die neue Zeile bekommt die Zeit `t_i` plus die Hälfte bis `t_{i+1}`.
    - `rmerge` mit `data-v=i`: hängt Zeile i+1 an Zeile i an.
    - `rdel` mit `data-v=i`.
    - `rsug` mit `data-v="i:k"`: ersetzt Treffer k von `LR.match(lines[i].txt, SW[R.sid])` durch `to`.
    - `rsave`
    - `rclose`
  - Eingaben in `[data-ri]` schreiben sofort in `R.lines[i].txt`, ohne neu zu rendern.
  - Vorschläge erscheinen als Chip `ばかみたい → バカみたい` unter der Zeile und werden nie automatisch übernommen.
  - `rsave`:
    - Steht schon ein Text in `lyrOf(R.sid).trim()` und gilt nicht `R.ask`, setzt es `R.ask=true` und der Knopf heißt „Ersetzen?“.
    - Sonst gilt `S.lyrs[R.sid]=LR.lrc(R.lines)`, dazu `LY=null`, `lyCur=-1`, `save()`, Ansicht schließen, `render()` und die Meldung „Liedtext gespeichert.“
  - `rclose`: Beim ersten Tipp gilt `R.drop=true` und der Knopf heißt „Verwerfen?“; beim zweiten schließt sich die Ansicht.

- [ ] **Step 1: Tests schreiben** mit einem nachgebildeten Ergebnis aus erfundenen Zeilen, darunter eine, die `hira(w.kanji)` aus Task 1 enthält:
  - Ein Chip zeigt `→ ${w.kanji}`. Nach dem Tipp steht `w.kanji` im Feld, und der Chip ist weg.
  - `rsh` mit `+1` verschiebt die Zeit um +0,2 s, aber nicht über die nächste Zeile hinaus.
  - `rsplit` bei Cursor 2 ergibt zwei Zeilen.
  - `rmerge` ergibt wieder eine Zeile.
  - `rdel` entfernt die Zeile.
  - `rplay` mit Song-Datei: `AU.currentTime` steht ungefähr bei `t_i`, und `AU.paused===false`.
  - Bei vorhandenem Liedtext ist nach dem ersten `rsave` noch nichts gespeichert, und der Knopf zeigt „Ersetzen?“; nach dem zweiten steht in `S.lyrs[sid]` LRC. Danach liefert `lyLines()` die Zeiten, und im Song-Tab gibt es `.lyl`.
  - `rclose` einmal: `#ov` ist noch offen. Zweimal: geschlossen (Review Focus 3).
  - Den Song vor dem Ende der Erkennung wechseln: Gespeichert wird unter dem Start-Song, und `S.lyrs` des neuen Songs bleibt unverändert (Review Focus 4).
- [ ] **Step 2:** Tests ausführen. Erwartet: FAIL.
- [ ] **Step 3:** Umsetzen.
- [ ] **Step 4:** Tests ausführen. Erwartet: alle OK.
- [ ] **Step 5:** Mit `node /tmp/claude-0/s/244665037833/scratchpad/t/yt.js` prüfen, dass die Untertitel mit dem gespeicherten LRC weiter laufen. Erwartet: alle OK.
- [ ] **Step 6:** Commit mit der Nachricht „Liedtext erkennen: Korrekturansicht mit Vorschlägen, Speichern mit Rückfrage“.

### Task 5: Quelle „Ton im Browser“ (YouTube)

**Files:**
- Modify: `index.html`
- Test: `tests/lyrec.test.js` erweitern. Dazu kommt die Mock-YouTube-API aus dem Scratchpad-Test `yt.js` (in den Test kopieren) und ein nachgebildetes `navigator.mediaDevices.getDisplayMedia`, das einen Stream aus `AudioContext` → `OscillatorNode` → `createMediaStreamDestination()` zurückgibt, wahlweise ohne Audiospur.

**Interfaces:**
- Consumes: `ytSt`, `YTP`, `ytLoad(sid,'v',0,true)`, `ytTimeM()`, `S.opt.ytok`, `lrRun` aus Task 3.
- Produces:
  - `lrCanTab() -> boolean`: wahr, wenn `getDisplayMedia` existiert, der User-Agent `Chrome/` enthält und nicht `Mobi|Android|iPhone|iPad` passt.
  - `async lrTab() -> {audio:Float32Array, offset:number}`:
    - `getDisplayMedia({video:true, audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}, preferCurrentTab:true, selfBrowserSurface:'include', systemAudio:'exclude'})`.
    - Videospuren sofort mit `stop()` beenden.
    - Ohne Audiospur einen Fehler mit dem festen Text aus Review Focus 5 werfen.
    - Aufnahme mit `new AudioContext({sampleRate:16000})` → `MediaStreamSource` → `ScriptProcessor(4096,1,1)`, die Samples sammeln.
    - Vorher `ytLoad(sid,'v',0,true)`. `offset` ist `ytTimeM()` beim ersten Sample.
    - Ende bei YouTube-Zustand 0 oder mit der Aktion `lrstop`. Danach alle Spuren mit `stop()` beenden und den AudioContext schließen.
  - Der Fortschritt zeigt während der Aufnahme „Aufnahme {m:ss}“ und den Knopf „Stopp“. `lrstop` beendet in dieser Phase die Aufnahme und startet die Erkennung mit dem, was bis dahin aufgenommen ist.
  - „Ton im Browser aufnehmen“ ist `disabled`, wenn `!lrCanTab()` (dann mit dem Hinweistext aus Global Constraints) oder wenn kein YouTube-Video bereit ist (`ytSt!==2`); im zweiten Fall steht der Hinweis „Erst das Video laden.“ dabei.
  - In der Erkennung wird `offset` auf alle Zeiten aufgeschlagen.

- [ ] **Step 1: Tests schreiben:**
  - Mit dem User-Agent von Firefox ist der Knopf `disabled`, und der Hinweis steht da.
  - Mit Chrome, YouTube-Einwilligung und nachgebildetem Player: Nach dem Start ist das Video `loads` `@0.0` gestartet, und der Fortschritt zeigt „Aufnahme“.
  - Nach `lrstop` läuft die Erkennung. Hat der Player beim Start 1,0 s gezeigt, sind alle Zeiten um 1,0 s versetzt.
  - Ein Stream ohne Audiospur ergibt die Meldung aus Review Focus 5, und es wird kein Worker angelegt.
  - Nach dem Ende gilt für jede Spur des nachgebildeten Streams `readyState==='ended'`.
- [ ] **Step 2:** Tests ausführen. Erwartet: FAIL.
- [ ] **Step 3:** Umsetzen.
- [ ] **Step 4:** `node tests/lyrec.test.js` und die 16 Scratchpad-Tests ausführen. Erwartet: alle OK.
- [ ] **Step 5:** Commit mit der Nachricht „Liedtext erkennen: Ton im Browser inklusive YouTube als Quelle“.

### Task 6: Einstellungen, Datenschutz, echte Größe, Veröffentlichen

**Files:**
- Modify:
  - `index.html`: `rD()` bekommt nach `sw('ytok',…)` den Knopf „Erkennungsmodell löschen“ mit `data-act="lrdel"`, nur sichtbar bei `S.opt.lrok`.
  - `datenschutz.html`: neuer Abschnitt „Liedtext erkennen“ nach dem YouTube-Abschnitt.
  - `README.md`: Funktionsliste.

**Interfaces:**
- Produces: Die Aktion `lrdel` ruft `await caches.delete('transformers-cache')` auf, setzt `S.opt.lrok=false`, ruft `save()` auf, zeigt „Erkennungsmodell gelöscht.“ und zeichnet den Dialog neu.

- [ ] **Step 1: Test:** Nach `lrdel` gilt `S.opt.lrok===false`, und `caches.has('transformers-cache')` ist `false` (vorher im Test mit `caches.open` angelegt).
- [ ] **Step 2:** Umsetzen. Der Datenschutz-Abschnitt nennt:
  - den Anbieter: Hugging Face, Inc., 20 Jay Street Suite 620, Brooklyn, NY 11201, USA,
  - den Zweck: das Laden des Sprachmodells,
  - die Daten: IP-Adresse und technische Anfragedaten, kein Ton und kein Text,
  - die Rechtsgrundlage: Art. 6 Abs. 1 lit. a DSGVO und § 25 Abs. 1 TDDDG,
  - die Übermittlung in die USA: Art. 49 Abs. 1 lit. a DSGVO, ausdrückliche Einwilligung,
  - die Speicherdauer: Browser-Cache bis zum Löschen,
  - den Widerruf: Einstellungen → „Erkennungsmodell löschen“.

  Dazu kommt der Hinweis, dass Ton und erkannter Text das Gerät nicht verlassen.
- [ ] **Step 3:** Die echten Größen ermitteln. Dafür über `get_environment`/`update_environment` den Zugriff auf `huggingface.co` und `cas-bridge.xethub.hf.co` für diese Umgebung anfragen. Danach über `https://huggingface.co/api/models/<id>/tree/main/onnx` die Größen der Dateien zu den gewählten `dtype` summieren und in `LR_MB` eintragen. Wird der Zugriff abgelehnt, bleiben die Schätzwerte, und der Nutzer erfährt das.
- [ ] **Step 4:** Mit Zugriff ein echter Durchlauf über `localhost` mit Chromium und einem erfundenen, gesprochenen japanischen Satz als Testdatei. Die Datei erzeugt `espeak-ng -v ja`, falls installiert, sonst wird der Schritt ausgelassen und das gemeldet. Erwartet: Die Korrekturansicht öffnet sich mit mindestens einer Zeile.
- [ ] **Step 5:** Alle Tests ausführen, also `tests/*.test.js` und die 16 Scratchpad-Tests. Erwartet: alle OK.
- [ ] **Step 6:** Commit mit der Nachricht „Liedtext erkennen: Einstellungen, Datenschutz, Modellgröße“, dann `git -c push.negotiate=true push origin main`. Danach den Pages-Lauf prüfen mit `gh api "repos/Vadimyoureditor/japanisch100/actions/runs?per_page=1&head_sha=$(git rev-parse HEAD)"`; erwartet ist `completed success`.
