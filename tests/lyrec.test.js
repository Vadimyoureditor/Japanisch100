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

// Szenen im Karaoke-Raum aus, damit sie die Abläufe hier nicht unterbrechen (eigener Test: room.test.js)
const NOSC = () => { const k = 'jp100.v1'; try { const s = JSON.parse(localStorage.getItem(k) || '{}'); if (!s.opt || s.opt.krs !== false) { s.opt = Object.assign({}, s.opt, { krs: false }); localStorage.setItem(k, JSON.stringify(s)); } } catch (e) {} };
async function openSong(b, opt = {}) {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(MOCKW); await p.addInitScript(NOSC); await p.addInitScript(() => { window.__noAuto = true; });
  if (opt.state) await p.addInitScript(s => { if (!sessionStorage.getItem('__init')) { localStorage.setItem('jp100.v1', s); sessionStorage.setItem('__init', 1); } }, JSON.stringify(opt.state));
  await p.goto(URL);
  await p.click('.tab[data-v=song]');
  await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=baka]'); await p.waitForSelector('#sgd[data-sg=baka]');
  return { ctx, p, errs };
}

const LS = p => p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).lyrs || {});
const clearLy = async p => { await p.evaluate(()=>__ly.edit()); await p.click('[data-act=lydel]'); await p.click('[data-act=lydel]'); };
const AUP = p => p.evaluate(() => document.querySelector('#apl [data-act=aplay]').getAttribute('aria-label'));

const SHORT = { name: 'kurz.wav', mimeType: 'audio/wav', buffer: wav(8) };
const seek = (p, t) => p.$eval('#aus', (e, t) => { e.value = t; e.dispatchEvent(new Event('input', { bubbles: true })); }, t);
const kab = p => p.$eval('#kau', e => ({ off: e.disabled, t: e.textContent }));

async function flow(b) {
  // Ohne Einwilligung: beim ersten Abspielen kurze Frage, Song läuft trotzdem
  {
    const { ctx, p, errs } = await openSong(b);
    ok(await p.$eval('#lrp', e => e.hidden), 'Ohne Song-Datei und ohne Video: nichts zu sehen');
    ok(!(await p.$('#lyta')) && !(await p.$('[data-act=lyed]')), 'Ohne Liedtext: kein Eingabefeld, nichts zum Bearbeiten');
    ok((await kab(p)).off && /Song einmal anhören/.test((await kab(p)).t), 'Karaoke gesperrt, bis der Song einmal gehört ist');
    await p.setInputFiles('#auf', SONG); await p.waitForSelector('[data-act=lrok]');
    const ask = await txt(p, '#lrp');
    ok(/Untertitel mitschreiben\?.*Hugging Face \(ca\. 250 MB\)/.test(ask) && await p.evaluate(() => window.__lrWorkers) === 0 && await AUP(p) === 'Song pausieren', 'Erstes Abspielen: Song läuft, kurze Frage, noch kein Worker', ask);
    await p.click('[data-act=lrno]');
    await p.click('#apl [data-act=aplay]'); await p.click('#apl [data-act=aplay]'); await p.waitForTimeout(200);
    ok(await p.$eval('#lrp', e => e.hidden) && await p.evaluate(() => window.__lrWorkers) === 0, '„Nein“: keine Erkennung, keine erneute Frage');
    ok(!errs.length, 'keine Fehler auf der Seite (Frage)', JSON.stringify(errs));
    await ctx.close();
  }
  const { ctx, p, errs } = await openSong(b, { state: { opt: { lrok: true } } });
  await p.evaluate(() => { window.__lrDl = 400; window.__lrDelay = 300; window.__lrSegs = [[{ t0: 1, t1: 3, text: 'こどもね' }], [], [{ t0: 10, t1: 12, text: 'うみ' }]]; });
  await p.setInputFiles('#auf', SONG);
  await p.waitForFunction(() => /Untertitel entstehen … 16 %/.test(document.querySelector('#lrp').textContent));
  ok(await AUP(p) === 'Song pausieren', 'Mit Einwilligung: Abspielen startet die Erkennung still mit');
  const t0 = Date.now(); await p.evaluate(() => 1); const lag = Date.now() - t0;
  ok(lag < 200, 'Seite bleibt während der Erkennung bedienbar', lag + ' ms');
  await p.waitForFunction(() => !!(JSON.parse(localStorage.getItem('jp100.v1')).lyrp || {}).baka);
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')));
  ok(st.lyrp.baka === '[00:01.00]子供ね\n[01:00.00]うみ' && !(st.lyrs || {}).baka && !(await p.$$('.lyl')).length, 'Ergebnis wartet, bis der Song gehört ist (Song-Wort schon übernommen)', JSON.stringify(st.lyrp));
  ok(await p.$eval('#ov', e => e.hidden) && await p.$eval('#lrp', e => e.hidden), 'Keine Ansicht geht auf, kein Hinweis bleibt stehen');
  // Abbrechen mitten in Fenster 2, danach neu starten durch Abspielen
  await p.click('#apl [data-act=aplay]');
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('jp100.v1')); delete s.lyrp; localStorage.setItem('jp100.v1', JSON.stringify(s)); });
  await p.reload(); await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=baka]'); await p.waitForSelector('#sgd[data-sg=baka]'); await p.waitForTimeout(400);
  await p.evaluate(() => { window.__lrTerm = false; window.__lrDl = 10; window.__lrDelay = 400; window.__lrSegs = [[{ t0: 1, t1: 3, text: 'こどもね' }], [], []]; });
  await p.click('#apl [data-act=aplay]');
  await p.waitForFunction(() => /Untertitel entstehen … 60 %/.test(document.querySelector('#lrp').textContent));
  await p.click('[data-act=lrstop]');
  ok(await p.evaluate(() => window.__lrTerm), 'Abbrechen beendet den Worker');
  await p.waitForTimeout(600);
  ok(!(await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).lyrp || {})).baka && await p.$eval('#lrp', e => e.hidden), 'Nach Abbrechen nichts gespeichert, Zeile weg');
  // Kein Gesang
  await p.evaluate(() => { window.__lrDelay = 10; window.__lrSegs = [[{ t0: 1, t1: 2, text: '♪' }], [], []]; });
  await p.click('#apl [data-act=aplay]'); await p.click('#apl [data-act=aplay]');
  await p.waitForFunction(() => /Kein Gesang erkannt/.test(document.querySelector('#lrp').textContent));
  ok(true, 'Kein Gesang: kurze Meldung');
  // Modell lässt sich nicht laden (hier: nicht auf der Webseite)
  await p.click('[data-act=lrstop]');
  await p.evaluate(() => { window.__lrFail = true; });
  await p.click('#apl [data-act=aplay]'); await p.click('#apl [data-act=aplay]');
  await p.waitForFunction(() => /nur auf der Webseite/.test(document.querySelector('#lrp').textContent));
  ok(!!(await p.$('#lrp a[href^="https://vadimyoureditor.github.io/"]')), 'Laden klappt nicht: Hinweis mit Link zur Webseite');
  await p.click('[data-act=lrstop]');
  // Song-Wechsel während der Erkennung
  await p.evaluate(() => { window.__lrFail = false; window.__lrDelay = 300; window.__lrSegs = [[{ t0: 1, t1: 3, text: 'こどもね' }], [], []]; });
  await p.click('#apl [data-act=aplay]'); await p.click('#apl [data-act=aplay]');
  await p.waitForFunction(() => /Untertitel entstehen … [4-9]/.test(document.querySelector('#lrp').textContent));
  await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=lsw]'); await p.waitForSelector('#sgd[data-sg=lsw]');
  await p.waitForFunction(() => /子供ね/.test((JSON.parse(localStorage.getItem('jp100.v1')).lyrp || {}).baka || ''));
  ok(!(await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).lyrp || {})).lsw, 'Song gewechselt: Ergebnis landet beim Start-Song');
  ok(!errs.length, 'keine Fehler auf der Seite (Ablauf)', JSON.stringify(errs));
  await ctx.close();
}

// Einmal anhören schaltet Karaoke frei; Vorspulen zählt nicht, Pausieren schadet nicht
async function listen(b) {
  const { ctx, p, errs } = await openSong(b, { state: { opt: { lrok: true } } });
  await p.evaluate(() => { window.__lrDelay = 50; window.__lrSegs = [[{ t0: 1, t1: 2, text: 'こどもね' }]]; });
  // Vorspulen bis kurz vor Schluss: zählt nicht
  await p.setInputFiles('#auf', SHORT); await p.waitForTimeout(300); await seek(p, 7.6); await p.waitForTimeout(1500);
  ok((await kab(p)).off && !(await LS(p)).baka, 'Vorgespult: Karaoke bleibt gesperrt, Untertitel warten', JSON.stringify(await kab(p)));
  // Von vorn, mit Pause in der Mitte
  await seek(p, 0); await p.click('#apl [data-act=aplay]'); await p.waitForTimeout(1500);
  await p.click('#apl [data-act=aplay]'); await p.waitForTimeout(1200);
  ok((await kab(p)).off, 'Pausiert: noch gesperrt');
  await p.click('#apl [data-act=aplay]');
  await p.waitForFunction(() => !document.querySelector('#kau').disabled, null, { timeout: 15000 });
  ok(/Karaoke freigeschaltet/.test(await txt(p, '#toast')), 'Nach dem Durchhören: Karaoke freigeschaltet');
  await p.waitForTimeout(300);
  ok((await LS(p)).baka === '[00:01.00]子供ね' && (await p.$$('.lyl')).length === 1, 'Jetzt sind die Untertitel da', (await LS(p)).baka);
  ok(!(await p.$('[data-act=lyfix]')) && !(await p.$('[data-act=lyed]')), 'Erkannter Liedtext lässt sich nicht bearbeiten');
  // Chromium schreibt localStorage etwas verzögert weg: nicht in derselben Millisekunde neu laden
  await p.waitForTimeout(1000); await p.reload(); await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=baka]'); await p.waitForSelector('#sgd[data-sg=baka]');
  ok(!(await kab(p)).off, 'Freischaltung bleibt nach Neuladen');
  ok(!errs.length, 'keine Fehler auf der Seite (Anhören)', JSON.stringify(errs));
  await ctx.close();
}

// Korrekturansicht: über „Korrigieren“ bei erkannten Untertiteln (erfundene Zeilen)
async function review(b) {
  const st = { opt: { lrok: true }, lyrs: { baka: '[00:01.00]こどもね\n[00:05.00]あいうえお\n[00:05.10]そらへ' }, lyra: { baka: 1 } };
  const { ctx, p, errs } = await openSong(b, { state: st });
  await p.setInputFiles('#auf', SONG); await p.waitForTimeout(300);
  await p.evaluate(()=>__ly.fix()); await p.waitForSelector('#ov:not([hidden]) .rvl');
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
  const saved = (await LS(p)).baka;
  ok(saved === '[00:01.20]子供ね\n[00:05.10]あいう', 'Korrigiert gespeichert als LRC, ohne Rückfrage', JSON.stringify(saved));
  ok(await p.$eval('#ov', e => e.hidden) && (await p.$$('.lyl')).length === 2, 'Ansicht zu, Liedtext im Song-Tab mit Zeiten');
  await p.evaluate(()=>__ly.fix()); await p.waitForSelector('#ov:not([hidden]) .rvl');
  await p.keyboard.press('Escape');
  ok(!(await p.$eval('#ov', e => e.hidden)) && (await txt(p, '[data-act=rclose]')) === 'Verwerfen?', 'Escape fragt ebenfalls erst nach');
  await p.keyboard.press('Escape');
  ok(await p.$eval('#ov', e => e.hidden) && (await LS(p)).baka === saved, 'Zweimal Schließen verwirft ohne Speichern');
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

const ytPage = async b => {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await ctx.route(/youtube\.com\/iframe_api/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: YTMOCK }));
  await p.addInitScript(MOCKW); await p.addInitScript(MOCKGDM);
  await p.addInitScript(NOSC); await p.addInitScript(() => { window.__noAuto = true; });
  await p.addInitScript(() => { if (!sessionStorage.getItem('__i')) { localStorage.setItem('jp100.v1', JSON.stringify({ opt: { lrok: true } })); sessionStorage.setItem('__i', 1); } });
  await p.goto(URL); await p.click('.tab[data-v=song]'); await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=baka]'); await p.waitForSelector('#sgd[data-sg=baka]');
  return { ctx, p, errs };
};
const endTrack = p => p.evaluate(() => { const t = window.__lrStreams.at(-1).getAudioTracks()[0]; t.stop(); t.dispatchEvent(new Event('ended')); });

const ytDur = (p, d) => p.evaluate(d => { window.__yt.p.getDuration = () => d; }, d);
const ytEnd = p => p.evaluate(() => { window.__yt.p.pauseVideo(); window.__yt.p.getPlayerState = () => 0; });

async function tabSrc(b) {
  {
    const ctx = await b.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0' }), p = await ctx.newPage();
    await p.goto(URL); await p.click('.tab[data-v=song]'); await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=baka]');
    ok(await p.$eval('#lrp', e => e.hidden), 'Firefox ohne Song-Datei: nichts zu sehen');
    await ctx.close();
  }
  const { ctx, p, errs } = await ytPage(b);
  ok(await p.$eval('#lrp', e => e.hidden), 'Ohne geladenes Video: nichts zu sehen');
  await p.click('[data-act=ytok]'); await p.waitForFunction(() => window.__yt && window.__yt.p);
  await p.waitForSelector('[data-act=lrgo]');
  ok((await txt(p, '#lrp')) === '▶ Song anhören', 'Mit geladenem Video: „▶ Song anhören“');
  await ytDur(p, 3);
  await p.evaluate(() => { window.__lrSegs = [[{ t0: 2, t1: 3, text: 'こどもね' }]]; });
  await p.click('[data-act=lrgo]');
  await p.waitForFunction(() => /♪/.test(document.querySelector('#lrp').textContent));
  const g = await p.evaluate(() => ({ loads: window.__yt.loads, o: window.__lrGdm }));
  ok(g.loads.some(x => x.endsWith('@0.0')), 'Video startet am Anfang', JSON.stringify(g.loads));
  ok(g.o && g.o.preferCurrentTab === true && g.o.audio && g.o.audio.echoCancellation === false, 'Aufnahme fragt den eigenen Tab mit Ton an', JSON.stringify(g.o));
  // Pause in der Mitte schadet nicht
  await p.waitForTimeout(1200); await p.evaluate(() => window.__yt.p.pauseVideo()); await p.waitForTimeout(1000); await p.evaluate(() => window.__yt.p.playVideo());
  await p.waitForTimeout(2200); await ytEnd(p);
  await p.waitForFunction(() => /子供ね/.test(JSON.parse(localStorage.getItem('jp100.v1')).lyrs.baka || ''));
  ok((await LS(p)).baka === '[00:02.00]子供ね', 'Zeiten passen zur Videozeit, trotz Pause', (await LS(p)).baka);
  ok(!(await kab(p)).off, 'Song gehört: Karaoke frei');
  ok(await p.evaluate(() => window.__lrStreams.every(s => s.getTracks().every(t => t.readyState === 'ended'))), 'Nach der Aufnahme sind alle Spuren beendet');
  ok(!!(await p.$('#ysub')) && await p.$eval('#lrp', e => e.hidden), 'Danach: Untertitel statt Knopf');
  // Vorgespult: zu wenig gehört, nichts wird erkannt, nichts geht kaputt
  await clearLy(p);
  await p.evaluate(() => { window.__lrWorkers = 0; });
  await ytDur(p, 30);
  await p.click('[data-act=lrgo]');
  await p.waitForFunction(() => /♪/.test(document.querySelector('#lrp').textContent));
  await p.waitForTimeout(800); await p.evaluate(() => window.__yt.p.seekTo(28.5, true)); await p.waitForTimeout(1800); await ytEnd(p); await p.waitForTimeout(800);
  ok(/♪/.test(await txt(p, '#lrp')) && await p.evaluate(() => window.__lrWorkers) === 0, 'Vorgespult und Video zu Ende: wartet weiter, keine Erkennung');
  await endTrack(p); await p.waitForTimeout(400);
  ok(await p.evaluate(() => window.__lrWorkers) === 0 && !(await LS(p)).baka && (await txt(p, '#lrp')) === '▶ Song anhören', 'Teilen beendet: verworfen, wieder „▶ Song anhören“');
  // Ohne Audiospur
  await p.evaluate(() => { window.__lrAudio = false; window.__lrWorkers = 0; window.__yt.p.getPlayerState = () => 2; });
  await p.click('[data-act=lrgo]');
  await p.waitForFunction(() => /Ohne Ton geht es nicht/.test(document.querySelector('#lrp').textContent));
  ok(await p.evaluate(() => window.__lrWorkers) === 0, 'Ohne Audiospur: Hinweis, keine Erkennung');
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

// Nachbesserungen aus der Prüfung: Abbrechen beim Vorbereiten, zweiter Song, offene Übung, Löschen während des Ladens
async function fixes(b) {
  const { ctx, p, errs } = await ytPage(b);
  await p.click('[data-act=ytok]'); await p.waitForFunction(() => window.__yt && window.__yt.p);
  await p.waitForSelector('[data-act=lrgo]');
  // Abbrechen, während der aufgenommene Ton vorbereitet wird
  await ytDur(p, 2);
  await p.evaluate(() => { const o = LR.prep; LR.prep = async (...a) => { await new Promise(r => setTimeout(r, 600)); return o(...a); }; window.__lrWorkers = 0; window.__lrSegs = [[{ t0: 1, t1: 2, text: 'こどもね' }]]; });
  await p.click('[data-act=lrgo]');
  await p.waitForFunction(() => /♪/.test(document.querySelector('#lrp').textContent));
  await p.waitForTimeout(2300); await ytEnd(p);
  await p.waitForFunction(() => /Untertitel entstehen/.test(document.querySelector('#lrp').textContent));
  await p.click('[data-act=lrstop]'); await p.waitForTimeout(900);
  ok(await p.evaluate(() => window.__lrWorkers) === 0 && !(await LS(p)).baka, 'Abbrechen beim Vorbereiten: kein Worker, nichts gespeichert');
  // Fertig, während eine Übung offen ist: Übung bleibt, Ergebnis gespeichert
  await p.evaluate(() => { window.__lrDelay = 200; window.__lrSegs = [[{ t0: 1, t1: 3, text: 'こどもね' }], [], []]; });
  await p.setInputFiles('#auf', SONG);
  await p.waitForFunction(() => /Untertitel entstehen … [4-9]/.test(document.querySelector('#lrp').textContent));
  await p.evaluate(() => { const o = document.querySelector('#ov'); o.innerHTML = '<div id="fake">Übung</div>'; o.hidden = false; });
  await p.waitForFunction(() => /子供ね/.test(JSON.stringify(JSON.parse(localStorage.getItem('jp100.v1'))) || ''));
  ok(!!(await p.$('#ov #fake')), 'Fertig bei offener Übung: Übung bleibt, Ergebnis gespeichert');
  await p.evaluate(() => { const o = document.querySelector('#ov'); o.hidden = true; o.innerHTML = ''; });
  await p.click('#apl [data-act=aplay]');
  // Zweiter Song, während der erste noch erkannt wird
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('jp100.v1')); delete s.lyrp; delete s.lyrs; localStorage.setItem('jp100.v1', JSON.stringify(s)); });
  await p.reload(); await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=baka]'); await p.waitForSelector('#sgd[data-sg=baka]'); await p.waitForTimeout(400);
  await p.evaluate(() => { window.__lrDelay = 400; window.__lrWorkers = 0; window.__lrSegs = [[{ t0: 1, t1: 3, text: 'こどもね' }], [], []]; });
  await p.click('#apl [data-act=aplay]');
  await p.waitForFunction(() => /Untertitel entstehen … [4-9]/.test(document.querySelector('#lrp').textContent));
  await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=lsw]'); await p.waitForSelector('#sgd[data-sg=lsw]');
  await p.setInputFiles('#auf', SONG); await p.waitForTimeout(300);
  await p.waitForFunction(() => { const s = JSON.parse(localStorage.getItem('jp100.v1')); return /子供ね/.test(((s.lyrp || {}).baka || '') + ((s.lyrs || {}).baka || '')); });
  ok(await p.evaluate(() => window.__lrWorkers) === 1 && await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('jp100.v1')); return !(s.lyrp || {}).lsw && !(s.lyrs || {}).lsw; }), 'Nur ein Worker, Ergebnis beim ersten Song');
  // Modell löschen während des Ladens beendet den Worker
  await p.click('#apl [data-act=aplay]');
  await p.evaluate(() => { window.__lrDl = 400; window.__lrTerm = false; });
  await p.click('#apl [data-act=aplay]');
  await p.waitForFunction(() => /Untertitel entstehen … 16 %/.test(document.querySelector('#lrp').textContent));
  await p.click('[data-act=set]'); await p.$eval('[data-act=lrdel]', e => e.click()); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__lrTerm), 'Modell löschen beendet ein laufendes Laden');
  ok(!errs.length, 'keine Fehler auf der Seite (Nachbesserungen)', JSON.stringify(errs));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  try {
    await logic(b);
    await flow(b);
    await listen(b);
    await review(b);
    await tabSrc(b);
    await settings(b);
    await fixes(b);
  } finally { await b.close(); }
  process.exit(fail);
})();
