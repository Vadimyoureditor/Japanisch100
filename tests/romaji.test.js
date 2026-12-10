// Test für romaji-worker.js: echte Zerlegung mit dem Wörterbuch im Repo, über http (Worker gehen nicht über file://).
// Alle Testsätze sind erfunden oder Alltagssätze, keine Liedtexte.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.gz': 'application/gzip' };
let fail = 0;
const ok = (c, msg, extra = '') => { console.log(c ? 'OK  ' : 'FAIL', msg, extra); if (!c) fail++; };

const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

const CASES = [
  ['今日はいい天気です', 'kyou wa ii tenki desu'],
  ['子供ね', 'kodomo ne'],
  ['ちょっと待って', 'chotto matte'],
  ['東京へ行きたい', 'toukyou e ikitai'],
  ['本を読みました', 'hon o yomimashita'],
  ['ばかみたい', 'baka mitai'],
  ['カラオケ', 'karaoke'],
  ['きっと大丈夫', 'kitto daijoubu'],
  ['こんにちは', 'konnichiwa'],
];

(async () => {
  await new Promise(res => srv.listen(8766, res));
  const b = await chromium.launch(), p = await b.newPage(), csp = [];
  p.on('console', m => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()); });
  await p.goto('http://localhost:8766/index.html');
  const t0 = Date.now();
  const r = await p.evaluate(lines => new Promise(res => {
    const w = new Worker('romaji-worker.js');
    w.onerror = e => res({ err: e.message || 'error' });
    w.onmessage = e => { w.terminate(); res(e.data); };
    w.postMessage({ id: 1, lines });
    setTimeout(() => res({ err: 'timeout' }), 60000);
  }), CASES.map(c => c[0]));
  ok(!r.err, 'Worker antwortet', r.err || ((Date.now() - t0) + ' ms'));
  (r.ro || []).forEach((ro, i) => ok(ro.replace(/ /g, '') === CASES[i][1].replace(/ /g, ''), `${CASES[i][0]} → ${CASES[i][1]}`, ro));
  // In der App: erkannter Text ohne Lesehilfe bekommt sie beim Öffnen des Songs (ausgedachter Testtext)
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('jp100.v1') || '{}'); s.lyrs = { baka: '[00:01.00]子供ね\n[00:03.00]ちょっと待って' }; s.lyra = { baka: 1 }; s.heard = { baka: 1 }; localStorage.setItem('jp100.v1', JSON.stringify(s)); });
  await p.reload(); await p.click('.tab[data-v=song]'); await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=baka]');
  await p.waitForFunction(() => / \| /.test((JSON.parse(localStorage.getItem('jp100.v1')).lyrs || {}).baka || ''), null, { timeout: 60000 }).catch(() => {});
  const ly = await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).lyrs.baka);
  ok(ly.replace(/ /g, '') === '[00:01.00]子供ね|kodomone\n[00:03.00]ちょっと待って|chottomatte', 'App ergänzt Romaji im gespeicherten Liedtext', ly);
  await p.waitForTimeout(400);
  ok(/kodomo ne/.test(await p.evaluate(() => document.body.innerText)), 'Romaji werden unter dem Liedtext angezeigt');
  ok(!csp.length, 'keine CSP-Verletzung', JSON.stringify(csp));
  await b.close(); srv.close(); process.exit(fail);
})();
