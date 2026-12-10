// Romaji als Hauptzeile und Musik aus dem Nebenraum
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let fail = 0;
const ok = (c, msg, extra = '') => { console.log(c ? 'OK  ' : 'FAIL', msg, extra); if (!c) fail++; };
function wav(sec) { const sr = 22050, n = sr * sec, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / sr * 2 * Math.PI * 330) * 8000), 44 + i * 2); return b; }
// ausgedachter Testtext
const LRC = '[00:00.30]ねこがすき|neko ga suki|Ich mag Katzen\n[00:02.00]あめのひ|ame no hi|Regentag\n[00:04.00]おわり|owari|Ende\n';
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(l => { if (!sessionStorage.getItem('__i')) { localStorage.setItem('jp100.v1', JSON.stringify({ heard: { baka: 1, lsw: 1, mnd: 1, rsd: 1, ngd: 1, bng: 1, kwg: 1 }, opt: { krs: false, lrok: false }, lyr: l })); sessionStorage.setItem('__i', 1); } }, LRC);
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await p.click('.tab[data-v=song]'); await p.waitForSelector('#kroom');
  await p.waitForTimeout(1600);
  const bg = await p.evaluate(() => __bgm());
  ok(bg.on && /music\/[a-z-]+\.mp3$/.test(bg.src), 'Nebenraum-Musik läuft im Song-Tab, solange nichts spielt', bg.src.split('/').pop());
  await p.waitForFunction(() => __bgm().playing, null, { timeout: 5000 }).catch(() => {});
  ok((await p.evaluate(() => __bgm())).playing, 'Japanisches Stück wird abgespielt');
  // Karaoke mit eigener Datei: Japanisch groß
  await p.evaluate(() => __tvm(false));
  await p.click('[data-act=kara]');
  await p.setInputFiles('#kaf2', { name: 'k.wav', mimeType: 'audio/wav', buffer: wav(6) });
  await p.waitForSelector('[data-act=kaplay]', { timeout: 8000 });
  await p.waitForTimeout(900);
  ok(!(await p.evaluate(() => __bgm())).on, 'Im Karaoke ist die Nebenraum-Musik aus');
  await p.click('[data-act=kaplay]'); await p.waitForTimeout(900);
  const jp = await p.$eval('.kal.cur', e => [e.className, e.querySelector('.kaw').textContent, (e.querySelector('.kro') || {}).textContent]);
  ok(/\bjp\b/.test(jp[0]) && /ねこがすき/.test(jp[1]) && /neko ga suki/.test(jp[2]), 'Standard: japanische Schrift groß, Romaji klein', jp.join(' / '));
  await p.click('.lrob');
  await p.waitForTimeout(300);
  const ro = await p.$eval('.kal.cur', e => [e.className, e.querySelector('.kaw').textContent, (e.querySelector('.kro') || {}).textContent]);
  ok(/\brom\b/.test(ro[0]) && /neko ga suki/.test(ro[1]) && /ねこがすき/.test(ro[2]), 'Umschalter: Romaji groß, japanische Schrift klein', ro.join(' / '));
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1') || '{}').opt.lro) === true, 'Einstellung bleibt gespeichert');
  await p.screenshot({ path: path.join(require('os').tmpdir(), 'lro.png') });
  ok(!!(await p.$('#kaw')) && await p.$eval('#kroom', r => r.dataset.ka) === 'file', 'Karaoke läuft nach dem Umschalten weiter');
  await p.click('[data-act=kaend]'); await p.waitForTimeout(1600);
  ok((await p.evaluate(() => __bgm())).on, 'Nach dem Karaoke kommt die Nebenraum-Musik zurück');
  // Einstellung aus, anderer Tab
  await p.evaluate(() => { document.querySelector('[data-act=opt][data-v=bgm]').click(); });
  await p.waitForTimeout(1000);
  ok(!(await p.evaluate(() => __bgm())).on, 'Einstellung aus: keine Nebenraum-Musik');
  await p.evaluate(() => { document.querySelector('[data-act=opt][data-v=bgm]').click(); });
  await p.click('.tab[data-v=learn]').catch(() => p.click('.tab >> nth=0')); await p.waitForTimeout(1000);
  ok(!(await p.evaluate(() => __bgm())).on, 'Anderer Tab: keine Nebenraum-Musik');
  // Song im Fernseher wählen: freigeschaltet und Liedtext da, also startet gleich Karaoke
  await p.click('.tab[data-v=song]'); await p.waitForSelector('#kroom');
  await p.evaluate(() => __tvm(true)); await p.click('.cov[data-v=baka]');
  await p.waitForFunction(() => document.querySelector('#kroom')?.dataset.ka === 'file' && !!document.querySelector('#krka [data-act=kaplay][aria-label=Pausieren]'), null, { timeout: 10000 }).catch(() => {});
  ok(await p.$eval('#kroom', r => r.dataset.ka) === 'file' && !!(await p.$('#krka [data-act=kaplay][aria-label=Pausieren]')), 'Song im TV gewählt: Karaoke startet und spielt');
  await p.click('[data-act=kaend]');
  ok(!errs.length, 'keine Fehler auf der Seite', JSON.stringify(errs));
  await b.close(); process.exit(fail);
})();
