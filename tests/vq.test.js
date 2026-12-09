// Test für das Quiz zu den Videos: Stufen nach Lernstand, Auswählen, Tippen, Ergebnis
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../index.html');
let fail = 0;
const ok = (c, msg, extra = '') => { console.log(c ? 'OK  ' : 'FAIL', msg, extra); if (!c) fail++; };

async function page(b, state) {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  // YouTube nicht laden: Videos-Tab zeigt dann nur die Vorschau
  await ctx.route(/youtube\.com|ytimg\.com/, r => r.abort());
  await p.addInitScript(s => { if (!sessionStorage.getItem('__i')) { localStorage.setItem('jp100.v1', s); sessionStorage.setItem('__i', 1); } }, JSON.stringify(state));
  await p.goto(URL); await p.click('.tab[data-v=vids]'); await p.waitForSelector('[data-act=vq]');
  return { ctx, p, errs };
}
// Richtige Antwort geben (Auswahl oder Tippen)
async function answer(p, right) {
  const it = await p.evaluate(() => { const q = __vq.get(), it = q.items[q.i]; return { k: it.k, opts: it.opts ? it.opts.map(o => o === it.e) : null, ro: it.e[1] }; });
  if (it.opts) { const i = right ? it.opts.indexOf(true) : it.opts.indexOf(false); await p.click(`[data-act=vqsel][data-v="${i}"]`); }
  else await p.fill('#vqi', right ? it.ro : 'xyzxyz');
  await p.keyboard.press('Enter');
  return it;
}

(async () => {
  const b = await chromium.launch();
  // Einsteiger
  let { ctx, p, errs } = await page(b, { xp: 0 });
  const n = await p.$$eval('[data-act=vq]', a => a.length);
  ok(n >= 5, 'Jedes Video hat einen Quiz-Knopf', String(n));
  await p.click('[data-act=vq]');
  let q = await p.evaluate(() => { const q = __vq.get(); return { u: q.u, n: q.items.length, ks: q.items.map(i => i.k) }; });
  ok(q.u === 1 && q.n === 5 && q.ks.every(k => k === 'jd'), 'Einsteiger: 5 Fragen, nur Auswählen', JSON.stringify(q));
  ok(!!(await p.$('#ov .vqro')) || !!(await p.$('#ov .big.jp')), 'Einsteiger sieht Romaji als Lesehilfe');
  ok(await p.$eval('[data-act=vqchk]', e => e.disabled), 'Prüfen erst nach einer Auswahl');
  await answer(p, true);
  ok(/Richtig/.test(await p.textContent('#ov')), 'Richtige Auswahl wird bestätigt');
  await p.keyboard.press('Enter');
  await answer(p, false);
  ok(/Richtige Lösung/.test(await p.textContent('#ov')), 'Falsche Auswahl zeigt die Lösung');
  await p.keyboard.press('Enter');
  for (let i = 2; i < q.n; i++) { await answer(p, true); await p.keyboard.press('Enter'); }
  ok(/Quiz geschafft/.test(await p.textContent('#ov')) && /4\/5/.test(await p.textContent('#ov')), 'Ende: 4 von 5 richtig');
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')));
  ok(st.xp === 4 && Object.values(st.vq || {})[0].best === 80, 'XP und Bestwert gespeichert', JSON.stringify({ xp: st.xp, vq: st.vq }));
  await p.click('[data-act=close]');
  ok(/Quiz · 80 %/.test(await p.textContent('#view')), 'Bestwert steht am Knopf');
  // Abbrechen fragt nach, Escape schließt
  await p.click('[data-act=vq]'); await answer(p, true);
  await p.click('[data-act=vqquit]');
  ok(/Quiz beenden\?/.test(await p.textContent('#ov')), 'Beenden mitten im Quiz fragt nach');
  await p.click('[data-act=vqstay]'); await p.keyboard.press('Escape');
  ok(await p.$eval('#ov', e => e.hidden), 'Escape schließt das Quiz');
  ok(errs.length === 0, 'Keine Fehler (Einsteiger)', errs.join(' | '));
  await ctx.close();

  // Profi: viel getippt; Kana-Video
  ({ ctx, p, errs } = await page(b, { xp: 900 }));
  const ids = await p.$$eval('[data-act=vq]', a => a.map(x => x.dataset.v));
  await p.click('[data-act=vq]');
  q = await p.evaluate(() => { const q = __vq.get(); return { u: q.u, n: q.items.length, ks: q.items.map(i => i.k) }; });
  ok(q.u === 3 && q.n === 7 && q.ks.filter(k => k === 'ty').length >= 4, 'Profi: mehr Fragen, meist tippen', JSON.stringify(q));
  // Tippen: Romaji ohne Leerzeichen und Kana werden akzeptiert
  const t = await p.evaluate(() => { const q = __vq.get(); return q.items.findIndex(i => i.k === 'ty'); });
  for (let i = 0; i < t; i++) { await answer(p, true); await p.keyboard.press('Enter'); }
  const e = await p.evaluate(() => { const q = __vq.get(); return q.items[q.i].e; });
  await p.fill('#vqi', e[1].replace(/\s/g, '').toUpperCase()); await p.keyboard.press('Enter');
  ok(/Richtig/.test(await p.textContent('#ov')), 'Getippt in Romaji (ohne Leerzeichen, groß) zählt', e[1]);
  await p.keyboard.press('Escape');
  const kv = await p.evaluate(ids => ids.find(id => { const q = __vq.build(id); return q.items[0].kana; }), ids);
  ok(!!kv, 'Es gibt ein Kana-Video', String(kv));
  await p.click(`[data-act=vq][data-v="${kv}"]`);
  const k = await p.evaluate(() => { const q = __vq.get(), it = q.items.find(i => i.k === 'ty'); return it && it.e; });
  if (k) { const i = await p.evaluate(() => { const q = __vq.get(); return q.items.findIndex(i => i.k === 'ty'); });
    for (let j = 0; j < i; j++) { await answer(p, true); await p.keyboard.press('Enter'); }
    await p.fill('#vqi', k[1]); await p.keyboard.press('Enter');
    ok(/Richtig/.test(await p.textContent('#ov')), 'Kana-Lesung getippt zählt', k.join(' ')); }
  // Langes Video am Anfang: mehr Fragen
  const long = await p.evaluate(id => { const s = JSON.parse(localStorage.getItem('jp100.v1')); return id; }, ids[0]);
  ok(errs.length === 0, 'Keine Fehler (Profi)', errs.join(' | '));
  await ctx.close();
  ({ ctx, p, errs } = await page(b, { xp: 0, vid: { [long]: { len: 1800 } } }));
  ok(await p.evaluate(id => __vq.build(id).items.length, long) === 7, 'Einsteiger mit langem Video: 7 Fragen');
  await ctx.close();
  await b.close();
  console.log(fail ? `${fail} FEHLER` : 'ALLES OK'); process.exit(fail ? 1 : 0);
})();
