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

// Korrekturansicht: mit nachgebildetem Ergebnis aus erfundenen Zeilen
async function review(b) {
  const st = { opt: { lrok: true }, lyrs: { baka: 'alter Text' } };
  const { ctx, p, errs } = await openSong(b, { state: st });
  await p.setInputFiles('#auf', SONG); await p.waitForTimeout(300);
  await p.evaluate(() => { window.__lrSegs = [[{ t0: 1, t1: 3, text: 'こどもね' }, { t0: 5, t1: 5.1, text: 'あいうえお' }, { t0: 5.1, t1: 8, text: 'そらへ' }], [], []]; });
  await p.click('[data-act=lrec]'); await p.click('[data-act=lrsrc][data-v=file]');
  await p.waitForSelector('#ov:not([hidden]) .rvl');
  const rows = async () => p.$$eval('#ov [data-ri]', a => a.map(e => e.value));
  const times = async () => p.$$eval('#ov .rvl b', a => a.map(e => e.textContent));
  ok((await p.textContent('#rvs0')).includes('→ 子供'), 'Vorschlag „→ 子供“ unter der Zeile');
  await p.click('[data-act=rsug][data-v="0:0"]');
  ok((await rows())[0] === '子供ね' && !(await p.textContent('#rvs0')).includes('→'), 'Vorschlag übernommen, Chip weg', JSON.stringify(await rows()));
  await p.click('[data-act=rsh][data-v="0:1"]');
  ok((await times())[0] === '0:01.2', 'Zeit +0,2 s', (await times())[0]);
  await p.click('[data-act=rsh][data-v="1:1"]');
  ok((await times())[1] === '0:05.1', 'Zeit nicht über die nächste Zeile hinaus', (await times())[1]);
  await p.$eval('[data-ri="1"]', e => { e.focus(); e.setSelectionRange(2, 2); });
  await p.click('[data-act=rsplit][data-v="1"]');
  ok(JSON.stringify(await rows()) === JSON.stringify(['子供ね', 'あい', 'うえお', 'そらへ']), 'Teilen an der Cursorposition', JSON.stringify(await rows()));
  await p.click('[data-act=rmerge][data-v="1"]');
  ok(JSON.stringify(await rows()) === JSON.stringify(['子供ね', 'あいうえお', 'そらへ']), 'Verbinden mit der nächsten Zeile');
  await p.fill('[data-ri="1"]', 'あいう');
  await p.click('[data-act=rdel][data-v="2"]');
  ok(JSON.stringify(await rows()) === JSON.stringify(['子供ね', 'あいう']), 'Löschen; Eingaben bleiben erhalten', JSON.stringify(await rows()));
  await p.click('[data-act=rplay][data-v="1"]'); await p.waitForTimeout(400);
  const pl = await p.evaluate(() => ({ lab: document.querySelector('#apl [data-act=aplay]').getAttribute('aria-label'), t: document.querySelector('#aut').textContent }));
  ok(pl.lab === 'Song pausieren' && pl.t.startsWith('0:05'), 'Stelle anhören spielt die Song-Datei ab dieser Zeile', JSON.stringify(pl));
  await p.click('[data-act=rclose]');
  ok(!(await p.$eval('#ov', e => e.hidden)) && (await txt(p, '[data-act=rclose]')) === 'Verwerfen?', 'Schließen fragt erst nach');
  await p.click('[data-act=rsave]');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).lyrs.baka) === 'alter Text' && (await txt(p, '[data-act=rsave]')) === 'Ersetzen?', 'Vorhandener Text: erst „Ersetzen?“');
  await p.click('[data-act=rsave]');
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).lyrs.baka);
  ok(saved === '[00:01.20]子供ね\n[00:05.10]あいう', 'Gespeichert als LRC', JSON.stringify(saved));
  ok(await p.$eval('#ov', e => e.hidden) && (await p.$$('.lyl')).length === 2, 'Ansicht zu, Liedtext im Song-Tab mit Zeiten');
  // Zweimal Schließen verwirft
  await p.click('[data-act=lrec]'); await p.click('[data-act=lrsrc][data-v=file]'); await p.waitForSelector('#ov:not([hidden]) .rvl');
  await p.keyboard.press('Escape');
  ok(!(await p.$eval('#ov', e => e.hidden)) && (await txt(p, '[data-act=rclose]')) === 'Verwerfen?', 'Escape fragt ebenfalls erst nach');
  await p.keyboard.press('Escape');
  ok(await p.$eval('#ov', e => e.hidden) && await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).lyrs.baka) === saved, 'Zweimal Schließen verwirft ohne Speichern');
  // Song-Wechsel während der Erkennung
  await p.evaluate(() => { window.__lrDelay = 300; });
  await p.click('[data-act=lrec]'); await p.click('[data-act=lrsrc][data-v=file]');
  await p.waitForFunction(() => /Erkennen 1 von 3/.test(document.querySelector('#lrp').textContent));
  await p.click('.cov[data-v=lsw]'); await p.waitForSelector('#sgd[data-sg=lsw]');
  await p.waitForSelector('#ov:not([hidden]) .rvl');
  await p.click('[data-act=rsave]'); await p.click('[data-act=rsave]').catch(() => {});
  const ly = await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).lyrs);
  ok(/子供ね|こどもね/.test(ly.baka) && !ly.lsw, 'Song gewechselt: Ergebnis landet beim Start-Song', JSON.stringify(ly));
  ok(!errs.length, 'keine Fehler auf der Seite (Korrektur)', JSON.stringify(errs));
  await ctx.close();
}

// YouTube-Schnittstelle nachgebildet (aus dem Player-Test)
const YTMOCK=`(function(){window.__yt={loads:[],cues:[],block:{}};
 window.YT={Player:function(id,o){const self=this,el=document.getElementById(id),f=document.createElement('iframe');f.id=id;f.__tag=Math.random();f.src='about:blank';el.replaceWith(f);window.__yt.p=self;window.__yt.host=o.host;window.__yt.made=(window.__yt.made||0)+1;
  let st=-1,t0=0,base=0,vid=o.videoId;const now=()=>performance.now()/1000,cur=()=>st===1?base+(now()-t0):base,fire=x=>{st=x;o.events.onStateChange&&o.events.onStateChange({data:x})};
  self.vid=()=>vid;self.getCurrentTime=()=>cur();self.getDuration=()=>240;self.getPlayerState=()=>st;
  self.playVideo=()=>{if(window.__yt.block[vid]){o.events.onError({data:150});return}t0=now();fire(1)};
  self.pauseVideo=()=>{base=cur();fire(2)};self.seekTo=x=>{base=x;t0=now()};
  self.loadVideoById=x=>{vid=x.videoId;base=x.startSeconds||0;t0=now();window.__yt.loads.push(vid+'@'+base.toFixed(1));fire(1)};
  self.cueVideoById=x=>{vid=x.videoId;base=x.startSeconds||0;window.__yt.cues.push(vid);fire(5)};
  setTimeout(()=>o.events.onReady&&o.events.onReady({target:self}),30)}};
 setTimeout(()=>window.onYouTubeIframeAPIReady&&window.onYouTubeIframeAPIReady(),10)})();`;

// Ton im Browser: nachgebildete Tab-Aufnahme (Oszillator statt echtem Ton) und nachgebildete YouTube-Schnittstelle
const MOCKGDM = `(() => {
  window.__lrAudio = true; window.__lrStreams = [];
  if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: {} });
  navigator.mediaDevices.getDisplayMedia = async (o) => {
    window.__lrGdm = o;
    const ac = new AudioContext(), osc = ac.createOscillator(), d = ac.createMediaStreamDestination(); osc.connect(d); osc.start();
    const cv = document.createElement('canvas'), tr = [...cv.captureStream(1).getVideoTracks(), ...(window.__lrAudio ? d.stream.getAudioTracks() : [])];
    const s = new MediaStream(tr); window.__lrStreams.push(s); return s;
  };
})();`;

async function tabSrc(b) {
  // Firefox: kein Tab-Ton
  {
    const ctx = await b.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0' }), p = await ctx.newPage();
    await p.goto(URL); await p.click('.tab[data-v=song]'); await p.click('.cov[data-v=baka]'); await p.click('[data-act=lrec]');
    ok(await p.$eval('[data-act=lrsrc][data-v=tab]', e => e.disabled) && /Mit diesem Browser nur aus einer Song-Datei\./.test(await txt(p, '#lrp')), 'Firefox: Tab-Ton gesperrt, mit Hinweis');
    await ctx.close();
  }
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await ctx.route(/youtube\.com\/iframe_api/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: YTMOCK }));
  await p.addInitScript(MOCKW); await p.addInitScript(MOCKGDM);
  await p.addInitScript(() => { if (!sessionStorage.getItem('__i')) { localStorage.setItem('jp100.v1', JSON.stringify({ opt: { lrok: true } })); sessionStorage.setItem('__i', 1); } });
  await p.goto(URL); await p.click('.tab[data-v=song]'); await p.click('.cov[data-v=baka]'); await p.waitForSelector('#sgd[data-sg=baka]');
  await p.click('[data-act=lrec]');
  ok(await p.$eval('[data-act=lrsrc][data-v=tab]', e => e.disabled) && /Erst das Video laden\./.test(await txt(p, '#lrp')), 'Ohne geladenes Video: Tab-Ton gesperrt, mit Hinweis');
  await p.click('[data-act=ytok]'); await p.waitForFunction(() => window.__yt && window.__yt.p);
  await p.waitForFunction(() => { const e = document.querySelector('[data-act=lrsrc][data-v=tab]'); return e && !e.disabled; });
  ok(true, 'Mit geladenem Video ist Tab-Ton frei');
  await p.evaluate(() => { window.__yt.p.getCurrentTime = () => 1.0; window.__lrSegs = [[{ t0: 2, t1: 4, text: 'こどもね' }]]; });
  await p.click('[data-act=lrsrc][data-v=tab]');
  await p.waitForFunction(() => /Aufnahme/.test(document.querySelector('#lrp').textContent));
  const g = await p.evaluate(() => ({ loads: window.__yt.loads, o: window.__lrGdm }));
  ok(g.loads.some(x => x.endsWith('@0.0')), 'Video startet am Anfang', JSON.stringify(g.loads));
  ok(g.o && g.o.preferCurrentTab === true && g.o.audio && g.o.audio.echoCancellation === false, 'Aufnahme fragt den eigenen Tab mit Ton an', JSON.stringify(g.o));
  await p.waitForTimeout(1200);
  await p.click('[data-act=lrstop]');
  await p.waitForSelector('#ov:not([hidden]) .rvl');
  const t = await p.$$eval('#ov .rvl b', a => a.map(e => e.textContent));
  ok(t[0] === '0:03.0', 'Zeiten beziehen sich auf die Videozeit (Start bei 1,0 s)', JSON.stringify(t));
  ok(await p.evaluate(() => window.__lrStreams.every(s => s.getTracks().every(t => t.readyState === 'ended'))), 'Nach der Aufnahme sind alle Spuren beendet');
  await p.click('[data-act=rclose]'); await p.click('[data-act=rclose]');
  // Ohne Audiospur
  await p.evaluate(() => { window.__lrAudio = false; window.__lrWorkers = 0; });
  await p.click('[data-act=lrec]'); await p.click('[data-act=lrsrc][data-v=tab]');
  await p.waitForFunction(() => /Ohne Ton geht es nicht/.test(document.querySelector('#lrp').textContent));
  ok(/Bitte ‚Tab-Audio teilen‘ anhaken\./.test(await txt(p, '#lrp')) && await p.evaluate(() => window.__lrWorkers) === 0, 'Ohne Audiospur: Hinweis, keine Erkennung');
  ok(!errs.length, 'keine Fehler auf der Seite (Tab-Ton)', JSON.stringify(errs));
  await ctx.close();
}

// Einstellungen: Erkennungsmodell löschen widerruft die Einwilligung und leert den Modell-Cache
async function settings(b) {
  const ctx = await b.newContext(), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('__i')) { localStorage.setItem('jp100.v1', JSON.stringify({ opt: { lrok: true } })); sessionStorage.setItem('__i', 1); } });
  await p.goto(URL);
  const hasCache = await p.evaluate(() => 'caches' in window);
  if (hasCache) await p.evaluate(async () => { const c = await caches.open('transformers-cache'); await c.put(new Request('https://huggingface.co/x'), new Response('x')); });
  await p.click('[data-act=set]');
  ok(!!(await p.$('[data-act=lrdel]')), 'Einstellungen: „Erkennungsmodell löschen“ sichtbar bei Einwilligung');
  await p.click('[data-act=lrdel]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).opt.lrok) === false, 'Einwilligung widerrufen');
  if (hasCache) ok(!(await p.evaluate(() => caches.has('transformers-cache'))), 'Modell-Cache geleert');
  else console.log('INFO Cache-API hier nicht verfügbar (file://), Cache-Prüfung ausgelassen');
  ok(!(await p.$('[data-act=lrdel]')), 'Knopf danach weg');
  ok(!errs.length, 'keine Fehler auf der Seite (Einstellungen)', JSON.stringify(errs));
  await ctx.close();
}

// Nachbesserungen aus der Prüfung: Abbrechen beim Vorbereiten, zweiter Song, offene Übung, Spur beendet, Löschen während des Ladens
async function fixes(b) {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await ctx.route(/youtube\.com\/iframe_api/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: YTMOCK }));
  await p.addInitScript(MOCKW); await p.addInitScript(MOCKGDM);
  await p.addInitScript(() => { if (!sessionStorage.getItem('__i')) { localStorage.setItem('jp100.v1', JSON.stringify({ opt: { lrok: true } })); sessionStorage.setItem('__i', 1); } });
  await p.goto(URL); await p.click('.tab[data-v=song]'); await p.click('.cov[data-v=baka]'); await p.waitForSelector('#sgd[data-sg=baka]');
  await p.click('[data-act=ytok]'); await p.waitForFunction(() => window.__yt && window.__yt.p);
  await p.click('[data-act=lrec]');
  await p.waitForFunction(() => { const e = document.querySelector('[data-act=lrsrc][data-v=tab]'); return e && !e.disabled; });
  // 1. Abbrechen, während der aufgenommene Ton vorbereitet wird
  await p.evaluate(() => { const o = LR.prep; LR.prep = async (...a) => { await new Promise(r => setTimeout(r, 500)); return o(...a); }; window.__lrWorkers = 0; window.__lrSegs = [[{ t0: 2, t1: 4, text: 'こどもね' }]]; });
  await p.click('[data-act=lrsrc][data-v=tab]');
  await p.waitForFunction(() => /Aufnahme/.test(document.querySelector('#lrp').textContent));
  await p.waitForTimeout(700); await p.click('[data-act=lrstop]');
  await p.waitForFunction(() => /Ton vorbereiten/.test(document.querySelector('#lrp').textContent));
  await p.click('[data-act=lrstop]'); await p.waitForTimeout(900);
  ok(await p.evaluate(() => window.__lrWorkers) === 0 && !!(await p.$('[data-act=lrsrc][data-v=file]')) && await p.$eval('#ov', e => e.hidden), 'Abbrechen beim Vorbereiten: kein Worker, wieder Quellenwahl');
  // 6. Teilen über die Browserleiste beendet: Aufnahme endet und wird erkannt
  await p.click('[data-act=lrsrc][data-v=tab]');
  await p.waitForFunction(() => /Aufnahme/.test(document.querySelector('#lrp').textContent));
  await p.waitForTimeout(700);
  await p.evaluate(() => { const t = window.__lrStreams.at(-1).getAudioTracks()[0]; t.stop(); t.dispatchEvent(new Event('ended')); });
  await p.waitForSelector('#ov:not([hidden]) .rvl', { timeout: 5000 }).catch(() => {});
  ok(!(await p.$eval('#ov', e => e.hidden)), 'Teilen beendet: Aufnahme endet und wird erkannt');
  await p.click('[data-act=rclose]'); await p.click('[data-act=rclose]');
  // 3. Fertig, während eine Übung offen ist: Ergebnis wartet, Übung bleibt
  await p.setInputFiles('#auf', SONG); await p.waitForTimeout(300);
  await p.evaluate(() => { window.__lrDelay = 200; window.__lrSegs = [[{ t0: 1, t1: 3, text: 'こどもね' }], [], []]; });
  await p.click('[data-act=lrec]'); await p.click('[data-act=lrsrc][data-v=file]');
  await p.waitForFunction(() => /Erkennen 1 von 3/.test(document.querySelector('#lrp').textContent));
  await p.evaluate(() => { const o = document.querySelector('#ov'); o.innerHTML = '<div id="fake">Übung</div>'; o.hidden = false; });
  await p.waitForFunction(() => /Prüfen/.test(document.querySelector('#lrp').textContent));
  ok(!!(await p.$('#ov #fake')), 'Fertig bei offener Übung: Übung bleibt, Ergebnis wartet');
  await p.evaluate(() => { const o = document.querySelector('#ov'); o.hidden = true; o.innerHTML = ''; });
  await p.click('[data-act=lrshow]'); await p.waitForSelector('#ov:not([hidden]) .rvl');
  ok((await p.$$('#ov .rvl')).length === 1, '„Prüfen“ öffnet die Korrekturansicht');
  await p.click('[data-act=rclose]'); await p.click('[data-act=rclose]');
  // 2. Zweiter Song, während der erste noch erkannt wird
  await p.evaluate(() => { window.__lrDelay = 400; window.__lrWorkers = 0; });
  await p.click('[data-act=lrec]'); await p.click('[data-act=lrsrc][data-v=file]');
  await p.waitForFunction(() => /Erkennen 1 von 3/.test(document.querySelector('#lrp').textContent));
  await p.click('.cov[data-v=lsw]'); await p.waitForSelector('#sgd[data-sg=lsw]');
  await p.click('[data-act=lrec]'); await p.waitForTimeout(100);
  ok(/läuft noch/.test(await txt(p, '#toast')) && !(await p.$('#lrp:not([hidden])')), 'Zweiter Song: Hinweis, keine zweite Erkennung', await txt(p, '#toast'));
  await p.click('.cov[data-v=baka]'); await p.waitForSelector('#ov:not([hidden]) .rvl');
  await p.click('[data-act=rclose]'); await p.click('[data-act=rclose]');
  ok(await p.evaluate(() => window.__lrWorkers) === 1, 'Nur ein Worker');
  // 5. Modell löschen während des Ladens beendet den Worker
  await p.evaluate(() => { window.__lrDl = 400; window.__lrTerm = false; });
  await p.click('[data-act=lrec]'); await p.click('[data-act=lrsrc][data-v=file]');
  await p.waitForFunction(() => /Modell laden/.test(document.querySelector('#lrp').textContent));
  await p.click('[data-act=set]'); await p.click('[data-act=lrdel]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__lrTerm), 'Modell löschen beendet ein laufendes Laden');
  ok(!errs.length, 'keine Fehler auf der Seite (Nachbesserungen)', JSON.stringify(errs));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  try {
    await logic(b);
    await flow(b);
    await review(b);
    await tabSrc(b);
    await settings(b);
    await fixes(b);
  } finally { await b.close(); }
  process.exit(fail);
})();
