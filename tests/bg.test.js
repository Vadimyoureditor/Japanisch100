// Test: eigene Song-Datei läuft beim Tab-Wechsel weiter (kleiner Player), Cover/Song per Einfügen oder Hineinziehen
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../index.html');
let fail = 0;
const ok = (c, msg, extra = '') => { console.log(c ? 'OK  ' : 'FAIL', msg, extra); if (!c) fail++; };
function wav(sec) {
  const sr = 8000, n = sr * sec, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / sr * 2 * Math.PI * 440) * 8000), 44 + i * 2);
  return b;
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const hid = (p, s) => p.$eval(s, e => e.hidden);
const playing = p => p.evaluate(() => [...document.querySelectorAll('audio')].some(a => !a.paused) || !!window.__auPlaying?.());

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('__i')) { localStorage.setItem('jp100.v1', JSON.stringify({ heard: { baka: 1 }, opt: { lrok: false, krs: false } })); sessionStorage.setItem('__i', 1); } });
  await p.goto(URL); await p.click('.tab[data-v=song]'); await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=baka]'); await p.waitForSelector('#sgd[data-sg=baka]');
  await p.setInputFiles('#auf', { name: 'mein-song.wav', mimeType: 'audio/wav', buffer: wav(30) });
  await p.waitForSelector('#apl [data-act=aplay]');
  // Nach dem Laden spielt der Song von selbst; sonst einmal auf Abspielen
  await p.waitForTimeout(500); if (await p.evaluate(() => __au().paused)) await p.click('#apl [data-act=aplay]'); await p.waitForTimeout(300);
  ok(await hid(p, '#aum'), 'Im Song-Tab kein kleiner Player');
  await p.click('.tab[data-v=train]'); await p.waitForTimeout(400);
  ok(!(await hid(p, '#aum')) && /mein-song/.test(await p.textContent('#aum')), 'Anderer Tab: kleiner Player mit Songname');
  const t0 = await p.evaluate(() => window.__au ? __au().currentTime : 0);
  await p.waitForTimeout(800);
  ok(await p.evaluate(() => !__au().paused) && await p.evaluate(() => __au().currentTime) > t0, 'Song läuft im anderen Tab weiter');
  await p.click('#aum [data-act=aumplay]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => __au().paused) && /Abspielen/.test(await p.getAttribute('#aum [data-act=aumplay]', 'aria-label')), 'Pausieren im kleinen Player');
  await p.click('#aum [data-act=aumplay]');
  ok(await p.evaluate(() => !__au().paused), 'Weiterspielen im kleinen Player');
  await p.click('.tab[data-v=cards]'); await p.waitForTimeout(200);
  ok(!(await hid(p, '#aum')), 'Bleibt auch im nächsten Tab');
  await p.click('#aum [data-act=aumgo]'); await p.waitForSelector('#sgd[data-sg=baka]');
  ok(await hid(p, '#aum') && await p.evaluate(() => !__au().paused), 'Zum Song: zurück, Song läuft weiter, kleiner Player weg');
  await p.click('.tab[data-v=learn]'); await p.waitForTimeout(200);
  await p.click('#aum [data-act=aumx]');
  ok(await hid(p, '#aum') && await p.evaluate(() => __au().paused), 'Schließen: Song stoppt, Player weg');
  await p.click('.tab[data-v=kana]'); await p.waitForTimeout(200);
  ok(await hid(p, '#aum'), 'Nach dem Schließen taucht er nicht wieder auf');
  // Cover per Einfügen (Strg+V)
  await p.click('.tab[data-v=song]'); await p.waitForSelector('#sgd[data-sg=baka]'); await p.evaluate(() => __tvm(true));
  const before = await p.evaluate(() => [...document.querySelectorAll('.cart img')].map(i => i.src).join(' '));
  await p.evaluate(png => { const u = Uint8Array.from(atob(png), c => c.charCodeAt(0)); const dt = new DataTransfer(); dt.items.add(new File([u], 'bild.png', { type: 'image/png' }));
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); }, PNG.toString('base64'));
  await p.waitForTimeout(400);
  const after = await p.evaluate(() => [...document.querySelectorAll('.cart img')].map(i => i.src).join(' '));
  ok(/^blob:/.test(after) && after !== before, 'Bild mit Strg+V wird zum Cover', after.slice(0, 30));
  // Song-Datei per Hineinziehen
  await p.evaluate(w => { const u = Uint8Array.from(atob(w), c => c.charCodeAt(0)); const dt = new DataTransfer(); dt.items.add(new File([u], 'gezogen.wav', { type: 'audio/wav' }));
    document.querySelector('#view').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, wav(3).toString('base64'));
  await p.waitForTimeout(500);
  ok(/gezogen/.test(await p.textContent('#apl')), 'Song-Datei hineingezogen wird geladen');
  // Einfügen in ein Textfeld bleibt normales Einfügen
  ok(errs.length === 0, 'Keine Fehler', errs.join(' | '));
  await b.close();
  console.log(fail ? `${fail} FEHLER` : 'ALLES OK'); process.exit(fail ? 1 : 0);
})();
