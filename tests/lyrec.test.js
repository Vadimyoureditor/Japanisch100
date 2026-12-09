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

// Nachgebildeter Worker: antwortet auf load mit dl 40, dl 100, ready und auf run mit window.__lrSegs[i].
const MOCKW = `(() => {
  const RealW = window.Worker;
  Object.assign(window, { __lrSegs: [], __lrTerm: false, __lrWorkers: 0, __lrDelay: 20, __lrDl: 10, __lrFail: false });
  window.Worker = function (u, o) {
    if (!String(u).includes('lyrec-worker')) return new RealW(u, o);
    window.__lrWorkers++;
    const w = { onmessage: null, onerror: null, dead: false, terminate() { w.dead = true; window.__lrTerm = true; } };
    const send = (d, ms) => setTimeout(() => { if (!w.dead && w.onmessage) w.onmessage({ data: d }); }, ms);
    w.postMessage = m => {
      if (m.type === 'load') {
        if (window.__lrFail) return send({ type: 'err', msg: 'Failed to fetch' }, 5);
        send({ type: 'dl', pct: 40 }, window.__lrDl); send({ type: 'dl', pct: 100 }, 2 * window.__lrDl); send({ type: 'ready' }, 3 * window.__lrDl);
      }
      if (m.type === 'run') send({ type: 'segs', i: m.i, segs: window.__lrSegs[m.i] || [] }, window.__lrDelay);
    };
    return w;
  };
})();`;

// WAV mit Sinuston, Mono, 8 kHz
function wav(sec) {
  const sr = 8000, n = sr * sec, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / sr * 2 * Math.PI * 440) * 8000), 44 + i * 2);
  return b;
}
const SONG = { name: 'test.wav', mimeType: 'audio/wav', buffer: wav(70) };
const txt = async (p, sel) => (await p.textContent(sel) || '').replace(/\s+/g, ' ').trim();

async function openSong(b, opt = {}) {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(MOCKW);
  if (opt.state) await p.addInitScript(s => { if (!sessionStorage.getItem('__init')) { localStorage.setItem('jp100.v1', s); sessionStorage.setItem('__init', 1); } }, JSON.stringify(opt.state));
  await p.goto(URL);
  await p.click('.tab[data-v=song]');
  await p.click('.cov[data-v=baka]'); await p.waitForSelector('#sgd[data-sg=baka]');
  return { ctx, p, errs };
}

async function flow(b) {
  const { ctx, p, errs } = await openSong(b);
  await p.click('[data-act=lrec]');
  ok(await p.$eval('[data-act=lrsrc][data-v=file]', e => e.disabled), 'Ohne Song-Datei ist „Aus Song-Datei“ gesperrt');
  await p.setInputFiles('#auf', SONG); await p.waitForTimeout(300);
  ok(!(await p.$eval('[data-act=lrsrc][data-v=file]', e => e.disabled)), 'Mit Song-Datei ist „Aus Song-Datei“ frei');
  await p.click('[data-act=lrsrc][data-v=file]'); await p.waitForSelector('[data-act=lrok]');
  const ask = await txt(p, '#lrp');
  ok(/Hugging Face \(USA\), etwa 250 MB/.test(ask) && await p.evaluate(() => window.__lrWorkers) === 0, 'Vor der Einwilligung: Hinweis mit Größe, kein Worker', ask);
  await p.evaluate(() => { window.__lrDl = 400; window.__lrDelay = 300; window.__lrSegs = [[{ t0: 1, t1: 3, text: 'こどもね' }], [], [{ t0: 10, t1: 12, text: 'うみ' }]]; });
  await p.click('[data-act=lrok]');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).opt.lrok === true), 'Einwilligung wird gespeichert');
  await p.waitForFunction(() => /Modell laden 40 %/.test(document.querySelector('#lrp').textContent));
  ok(true, 'Fortschritt: Modell laden 40 %');
  await p.waitForFunction(() => /Erkennen 1 von 3/.test(document.querySelector('#lrp').textContent));
  ok(true, 'Fortschritt: Erkennen 1 von 3');
  const t0 = Date.now(); await p.evaluate(() => 1); const lag = Date.now() - t0;
  ok(lag < 200, 'Seite bleibt während der Erkennung bedienbar', lag + ' ms');
  await p.waitForSelector('#ov:not([hidden]) .rvl');
  const lines = await p.$$eval('#ov .rvl', a => a.length);
  ok(lines === 2, 'Ergebnis öffnet die Korrekturansicht mit 2 Zeilen', lines);
  await p.evaluate(() => { document.querySelector('#ov').hidden = true; });
  // Abbrechen mitten in Fenster 2
  await p.evaluate(() => { window.__lrTerm = false; window.__lrDl = 10; window.__lrDelay = 400; });
  const before = await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).lyrs.baka || '');
  await p.click('[data-act=lrec]'); await p.click('[data-act=lrsrc][data-v=file]');
  await p.waitForFunction(() => /Erkennen 2 von 3/.test(document.querySelector('#lrp').textContent));
  await p.click('[data-act=lrstop]');
  ok(await p.evaluate(() => window.__lrTerm), 'Abbrechen beendet den Worker');
  ok(!!(await p.$('[data-act=lrsrc][data-v=file]')), 'Nach Abbrechen wieder die Quellenwahl');
  await p.waitForTimeout(600);
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).lyrs.baka || '') === before && await p.$eval('#ov', e => e.hidden), 'Nach Abbrechen kein neuer Text, keine Korrekturansicht');
  // Kein Gesang
  await p.evaluate(() => { window.__lrDelay = 10; window.__lrSegs = [[{ t0: 1, t1: 2, text: '♪' }], [], []]; });
  await p.click('[data-act=lrsrc][data-v=file]');
  await p.waitForFunction(() => /Kein Gesang erkannt/.test(document.querySelector('#lrp').textContent));
  ok(await p.$eval('#ov', e => e.hidden), 'Kein Gesang: Meldung, keine leere Korrekturansicht');
  // Modell lässt sich nicht laden (hier: nicht auf der Webseite)
  await p.evaluate(() => { window.__lrFail = true; });
  await p.click('[data-act=lrec]'); await p.click('[data-act=lrec]'); await p.click('[data-act=lrsrc][data-v=file]');
  await p.waitForFunction(() => /nur auf der Webseite/.test(document.querySelector('#lrp').textContent));
  ok(!!(await p.$('#lrp a[href^="https://vadimyoureditor.github.io/"]')), 'Laden klappt nicht: Hinweis mit Link zur Webseite');
  ok(!errs.length, 'keine Fehler auf der Seite (Ablauf)', JSON.stringify(errs));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  try {
    await logic(b);
    await flow(b);
  } finally { await b.close(); }
  process.exit(fail);
})();
