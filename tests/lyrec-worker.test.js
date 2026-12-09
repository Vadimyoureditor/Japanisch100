// Rauchtest für lyrec-worker.js: startet über http (Modul-Worker gehen nicht über file://).
// Hugging Face wird im Test blockiert, der Worker muss dann mit {type:'err'} antworten.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
let fail = 0;
const ok = (c, msg, extra = '') => { console.log(c ? 'OK  ' : 'FAIL', msg, extra); if (!c) fail++; };

const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

(async () => {
  await new Promise(res => srv.listen(8765, res));
  const b = await chromium.launch(), ctx = await b.newContext(), csp = [];
  await ctx.route(/huggingface\.co|hf\.co/, r => r.abort());
  const p = await ctx.newPage();
  p.on('console', m => { if (/Content Security Policy|Content-Security-Policy/i.test(m.text())) csp.push(m.text()) });
  await p.goto('http://localhost:8765/index.html');
  const r = await p.evaluate(() => new Promise(res => {
    const w = new Worker('lyrec-worker.js', { type: 'module' }), got = [];
    let errEv = null;
    w.onerror = e => { errEv = e.message || 'error'; };
    w.onmessage = e => { got.push(e.data.type); if (e.data.type === 'err' || e.data.type === 'ready') { w.terminate(); res({ got, errEv, msg: e.data.msg || '' }); } };
    w.postMessage({ type: 'load', model: 'onnx-community/whisper-small', device: 'wasm', dtype: 'q8' });
    setTimeout(() => { w.terminate(); res({ got, errEv, msg: 'timeout' }); }, 20000);
  }));
  ok(!r.errEv, 'Worker startet ohne Fehler', r.errEv || '');
  ok(r.got.includes('err'), 'Ohne Netz antwortet der Worker mit err', JSON.stringify(r) );
  ok(!csp.length, 'keine CSP-Verletzung', JSON.stringify(csp));
  await b.close(); srv.close(); process.exit(fail);
})();
