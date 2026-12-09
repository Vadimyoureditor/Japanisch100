// Tests für „Liedtext erkennen“. Aufruf: node tests/lyrec.test.js
// Alle Testtexte sind erfunden. Echte Liedtexte gehören nicht ins Repo.
const path = require('path');
const { chromium } = require('playwright');
const URL = 'file://' + path.resolve(__dirname, '../index.html');
let fail = 0;
const ok = (c, msg, extra = '') => { console.log(c ? 'OK  ' : 'FAIL', msg, extra); if (!c) fail++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function logic(b) {
  const p = await b.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  const r = await p.evaluate(async () => {
    const o = {};
    o.w70 = LR.wins(16000 * 70, 16000);
    o.w10 = LR.wins(16000 * 10, 16000);
    o.merge = LR.merge([
      { s: 0, e: 30, segs: [{ t0: 1, t1: 4, text: 'あさ' }, { t0: 27, t1: 29, text: 'そらへ' }] },
      { s: 25, e: 55, segs: [{ t0: 2, t1: 4, text: 'そらへ' }, { t0: 10, t1: 12, text: 'うみ' }] },
    ]);
    const c = t => LR.clean([{ t0: 1, t1: 2, text: t }]);
    o.note = c('♪'); o.bye = c('ご視聴ありがとうございました'); o.aaa = c('あああああああ');
    o.paren = c(' (音楽) うみのうた ');
    o.dup = LR.clean([1, 2, 3, 4].map(i => ({ t0: i, t1: i + 1, text: 'そらへ' }))).map(l => l.txt);
    const ws = LR.words('baka'), w = ws.find(x => /[一-鿿]/.test(x.kanji));
    o.w = w;
    o.m1 = LR.match(w.kana + 'ね', [w.id]);
    o.m3 = LR.match('ばかみたいね', ws.map(x => x.id));
    o.m2 = LR.match(w.kanji, [w.id]);
    o.lrc = LR.lrc([{ t: 61.5, txt: 'うみ' }]);
    const ac = new OfflineAudioContext(2, 44100 * 2, 44100), buf = ac.createBuffer(2, 44100 * 2, 44100);
    o.prep = (await LR.prep(buf, true)).length;
    return o;
  });
  ok(eq(r.w70, [{ s: 0, e: 30 }, { s: 25, e: 55 }, { s: 50, e: 70 }]), 'wins: 70 s ergibt drei Fenster mit 5 s Überlappung', JSON.stringify(r.w70));
  ok(eq(r.w10, [{ s: 0, e: 10 }]), 'wins: 10 s ergibt ein Fenster');
  ok(r.merge.filter(x => x.text === 'そらへ').length === 1 && r.merge.find(x => x.text === 'そらへ').t0 === 27, 'merge: Segment in der Überlappung nur einmal, absolut 27 s', JSON.stringify(r.merge));
  ok(r.merge.map(x => x.t0).join() === '1,27,35', 'merge: Zeiten absolut und sortiert');
  ok(eq(r.note, []) && eq(r.bye, []) && eq(r.aaa, []), 'clean: ♪, Abspann-Floskel und Wiederholung fliegen raus');
  ok(eq(r.paren.map(l => l.txt), ['うみのうた']), 'clean: Klammerinhalt und Leerzeichen weg', JSON.stringify(r.paren));
  ok(eq(r.dup, ['そらへ', 'そらへ']), 'clean: gleiche Zeilen in Folge höchstens zweimal');
  ok(eq(r.m1, [{ a: 0, b: r.w.kana.length, to: r.w.kanji, id: r.w.id }]), 'match: Kana-Schreibweise bekommt den Vorschlag ' + r.w.kanji, JSON.stringify(r.m1));
  ok(eq(r.m2, []), 'match: richtige Schreibweise bekommt keinen Vorschlag');
  ok(r.m3.length === 1 && r.m3[0].to === '馬鹿みたい', 'match: bei überlappenden Wörtern gewinnt das längste', JSON.stringify(r.m3));
  ok(r.lrc === '[01:01.50]うみ', 'lrc: Zeitformat mm:ss.cc', r.lrc);
  ok(r.prep === 32000, 'prep: 2 s Stereo 44,1 kHz ergibt 32000 Samples mit 16 kHz', r.prep);
  ok(!errs.length, 'keine Fehler auf der Seite', JSON.stringify(errs));
  await p.close();
}

(async () => {
  const b = await chromium.launch();
  try {
    await logic(b);
  } finally { await b.close(); }
  process.exit(fail);
})();
