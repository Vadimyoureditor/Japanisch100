// Test: drei Stufen im Lernpfad, Freischalten je Stufe, Trainer nach Stufen, alte Trainer-Auswahl wird übernommen
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../index.html');
let fail = 0;
const ok = (c, msg, extra = '') => { console.log(c ? 'OK  ' : 'FAIL', msg, extra); if (!c) fail++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  // Alter Stand: Trainer mit Einheit 0 und Song 100 (Yakuza-Song) gewählt
  await p.addInitScript(() => { if (!sessionStorage.getItem('__i')) { localStorage.setItem('jp100.v1', JSON.stringify({ tr: { u: [0, 3, 100, 102], m: 'mix', n: 20 } })); sessionStorage.setItem('__i', 1); } });
  await p.goto(URL);
  ok(/Überleben/.test(await p.textContent('.intro h1')) && /330 Wörter in 33 Einheiten/.test(await p.textContent('.intro p')), 'Stufe 1: 330 Wörter in 33 Einheiten');
  ok(await p.$$eval('.tier', a => a.length) === 3, 'Drei Stufen zur Auswahl');
  await p.click('[data-act=tier][data-v="1"]');
  ok(/Alltag/.test(await p.textContent('.intro h1')) && /330 Wörter in 33 Einheiten/.test(await p.textContent('.intro p')), 'Stufe 2: 330 Wörter');
  const st = await p.$$eval('.path [data-act=node]', a => a.slice(0, 4).map(x => x.className + '|' + x.getAttribute('aria-label')));
  ok(!/gesperrt/.test(st[0]) && /gesperrt/.test(st[1]), 'Stufe 2: erste Lektion offen, zweite noch gesperrt', st.join(' / '));
  await p.click('[data-act=cont]');
  ok(!(await p.$eval('#ov', o => o.hidden)) && /Kleidung|服|ふく/.test(await p.textContent('#ov')), 'Weiterlernen startet die erste Lektion von Stufe 2');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  if (!(await p.$eval('#ov', o => o.hidden))) { const q = await p.$('[data-act=close], [data-act=quit]'); if (q) await q.click(); await p.waitForTimeout(200); const c = await p.$('#ov [data-act=close]'); if (c) await c.click(); }
  await p.waitForTimeout(1000); await p.reload(); // localStorage wird verzögert geschrieben
  ok(/Alltag/.test(await p.textContent('.intro h1')), 'Gewählte Stufe bleibt nach dem Neuladen');
  await p.click('[data-act=tier][data-v="2"]');
  ok(/Gespräche/.test(await p.textContent('.intro h1')) && /350 Wörter in 35 Einheiten/.test(await p.textContent('.intro p')), 'Stufe 3: 350 Wörter');
  ok(/Endstation: alle 1010 Wörter/.test(await p.textContent('.path')), 'Endstation zeigt alle 1010 Wörter');
  // Trainer
  await p.click('.tab[data-v=train]');
  const tr = await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).tr.u);
  ok(JSON.stringify(tr) === JSON.stringify([0, 3, 1000, 1002]), 'Alte Song-Auswahl im Trainer übernommen', JSON.stringify(tr));
  ok(await p.$$eval('.ug .uc', a => a.length) === 33, 'Trainer zeigt die Einheiten der Stufe 1');
  await p.click('[data-act=trt][data-v="9"]');
  const songs = await p.$$eval('.ug .uc', a => a.map(x => x.getAttribute('aria-pressed')));
  ok(songs.length >= 7 && songs[0] === 'true' && songs[2] === 'true', 'Songs: gewählte Songs bleiben markiert', songs.join());
  await p.click('[data-act=trt][data-v="2"]'); await p.click('[data-act=tall]');
  const tr2 = await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).tr.u);
  ok(tr2.length === 4 + 35 && tr2.includes(1000), '„Alle“ wählt die Einheiten dieser Stufe dazu', String(tr2.length));
  ok(/Training starten \(20 Wörter\)/.test(await p.textContent('#view')), 'Training mit 20 Wörtern startbar');
  // Wörterliste
  await p.click('.tab[data-v=words]'); await p.waitForTimeout(300);
  const n = await p.$$eval('.wg', a => a.length);
  ok(n >= 101, 'Wörterliste hat alle Einheiten', String(n));
  ok(errs.length === 0, 'Keine Fehler', errs.join(' | '));
  await b.close();
  console.log(fail ? `${fail} FEHLER` : 'ALLES OK'); process.exit(fail ? 1 : 0);
})();
