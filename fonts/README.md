# Schriften

- `nunito.woff2`: Nunito (variabel, 200–1000), lateinischer Ausschnitt. Lizenz: `OFL-Nunito.txt`.
- `zmg-Medium.woff2`, `zmg-Bold.woff2`, `zmg-Black.woff2`: Zen Maru Gothic, Ausschnitt mit Kana, Satzzeichen und den Kanji aus `index.html`. Lizenz: `OFL-ZenMaruGothic.txt`.

Beide Schriften stehen unter der SIL Open Font License 1.1. Die Ausschnitte wurden mit `pyftsubset` aus den Originaldateien von github.com/google/fonts erstellt. Die Seite lädt sie von hier, nicht von Google-Servern. Für Kanji, die nicht enthalten sind, etwa in eingefügten Liedtexten, nimmt der Browser eine Systemschrift.

Neu erzeugen, nachdem Wörter mit neuen Kanji dazugekommen sind:

```
python3 -c "s=open('index.html',encoding='utf-8').read();open('kanji.txt','w',encoding='utf-8').write(''.join(sorted({c for c in s if 0x3400<=ord(c)<=0x9FFF})))"
pyftsubset ZenMaruGothic-Bold.ttf --unicodes="U+0020-007E,U+00A0-00FF,U+2010-2027,U+2030-203A,U+2190-2193,U+2212,U+25A0-25FF,U+2605-2606,U+266A-266B,U+3000-30FF,U+31F0-31FF,U+FF01-FF9F" --text-file=kanji.txt --flavor=woff2 --layout-features='*' --output-file=fonts/zmg-Bold.woff2
```
