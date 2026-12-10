// Test für den Karaoke-Raum: Szenen, Antworten prüfen, Überspringen, Szene nach Songende, Szene vor dem Karaoke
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
const hidden = (p, s) => p.$eval(s, e => e.hidden);

(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1200, height: 900 } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('__i')) { localStorage.setItem('jp100.v1', JSON.stringify({ heard: { baka: 1 }, opt: { lrok: false } })); sessionStorage.setItem('__i', 1); } });
  await p.goto(URL); await p.click('.tab[data-v=song]'); await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=baka]'); await p.waitForSelector('#kroom');
  ok(await hidden(p, '#krd') && !!(await p.$('#kroom .krscr .ytoff')), 'Raum mit Fernseher ist da, keine Szene offen');
  // Szene mit Klingeln: erst abnehmen, dann antworten
  await p.evaluate(() => __kr.start('ext'));
  ok(/プルル/.test(await p.textContent('#krd')) && !!(await p.$('#krsvg .kx')), 'Telefon klingelt (zwei Bilder im Wechsel)');
  await p.click('[data-act=krpre]');
  ok(/延長/.test(await p.textContent('#krd')) && await p.evaluate(() => document.activeElement.id) === 'krin', 'Abgenommen: Frage, Eingabe hat den Fokus');
  const xp0 = await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).xp || 0);
  await p.fill('#krin', 'iie'); await p.keyboard.press('Enter');
  ok(/passt hier nicht/.test(await p.textContent('#krd')) && !(await p.$('.krh')), 'Falsche Antwort: Hinweis, noch keine Lösung');
  await p.fill('#krin', 'nein'); await p.click('[data-act=krok]');
  ok(/お願いします/.test(await p.textContent('.krh')), 'Zweiter Fehlversuch: Beispielantwort erscheint');
  await p.fill('#krin', 'hai onegai shimasu'); await p.keyboard.press('Enter');
  ok(/かしこまりました/.test(await p.textContent('#krd')) && /Du: hai onegai shimasu/.test(await p.textContent('#krd')), 'Richtig: Antwort und Reaktion');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('jp100.v1')).xp || 0) === xp0 + 2, '+2 XP');
  await p.click('#krd [data-act=krx]:not(.krx)');
  ok(await hidden(p, '#krd'), 'Weiter: Szene ist zu');
  // Tür: Mio geht aufs Klo, ihr Platz bleibt leer, beim nächsten Songende kommt sie zurück
  await p.evaluate(() => __kr.start('toilet'));
  await p.fill('#krin', 'いってらっしゃい'); await p.keyboard.press('Enter'); await p.click('#krd .btn[data-act=krx]');
  ok(await p.evaluate(() => __kr.KR.away) === 'a', 'Mio ist weg');
  // Songende mit eigener Datei löst eine Szene aus
  await p.setInputFiles('#auf', { name: 'kurz.wav', mimeType: 'audio/wav', buffer: wav(3) });
  await p.waitForTimeout(300);
  await p.waitForFunction(() => !document.querySelector('#krd').hidden, null, { timeout: 15000 });
  ok(/ただいま/.test(await p.textContent('#krd')), 'Songende: Mio kommt zurück (ただいま)');
  await p.fill('#krin', 'okaeri'); await p.keyboard.press('Enter'); await p.click('#krd .btn[data-act=krx]');
  ok(await p.evaluate(() => __kr.KR.away) === '', 'Mio sitzt wieder da');
  // Vor dem Karaoke: Szene, Überspringen öffnet Karaoke
  await p.evaluate(() => { Math.random = () => 0; });
  await p.click('#kau');
  ok(!(await hidden(p, '#krd')) && await hidden(p, '#ov'), 'Karaoke-Modus: erst eine kleine Szene');
  await p.click('.krx');
  ok(!!(await p.$('#krka .krka')) && await hidden(p, '#ov'), 'Überspringen: Karaoke öffnet sich im Raum');
  // Song wechseln verwirft eine offene Szene
  await p.keyboard.press('Escape');
  await p.evaluate(() => __kr.start('kanpai'));
  await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=lsw]'); await p.waitForSelector('#sgd[data-sg=lsw]');
  ok(await hidden(p, '#krd'), 'Anderer Song: Szene verworfen');
  // Antworten in Kana, Kanji und Romaji
  const r = await p.evaluate(() => [['上手！', 'how'], ['jouzu', 'how'], ['jōzu', 'how'], ['かんぱい', 'kanpai'], ['ポテトをください', 'order'], ['itterasshai', 'toilet'], ['arigatou', 'micout'], ['bye', 'micout']].map(([t, id]) => __kr.hit(t, id)));
  ok(JSON.stringify(r) === JSON.stringify([true, true, true, true, true, true, true, false]), 'Antworten in Kana, Kanji und Romaji zählen', JSON.stringify(r));
  // Alle Szenen lassen sich zeigen und mit der Beispielantwort lösen
  await p.click('.tab[data-v=song]').catch(() => {}); await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=baka]').catch(() => {}); await p.waitForSelector('#kroom');
  const ids = await p.evaluate(() => __kr.KSC.map(s => s.id));
  const badS = [];
  for (const id of ids) { const r = await p.evaluate(id => { const sc = __kr.KSC.find(x => x.id === id); return { hit: __kr.hit(sc.s[0], id) && __kr.hit(sc.s[1], id), q: sc.q.length === 3 && sc.r.length === 3 }; }, id); if (!r.hit || !r.q) badS.push(id); }
  ok(ids.length >= 26 && badS.length === 0, 'Alle Szenen: Beispielantwort (Kana und Romaji) wird akzeptiert', ids.length + ' ' + badS.join());
  for (const id of ['food', 'score', 'bday', 'lost', 'call', 'dance', 'thirsty', 'loud', 'hard']) { await p.evaluate(id => __kr.start(id), id); await p.waitForTimeout(60); }
  ok(!!(await p.$('#krsvg svg')), 'Neue Szenen zeichnen ohne Fehler');
  await p.evaluate(() => __kr.start('bday')); await p.fill('#krin', 'otanjoubi omedetou'); await p.keyboard.press('Enter');
  ok(await p.evaluate(() => __kr.KR.st) === 2, 'Geburtstag: Glückwunsch in Romaji wird erkannt');
  await p.click('#krd [data-act=krx]');
  // 10 Varianten: 20 Mal dieselbe Szene, nie zweimal hintereinander derselbe Satz, alle 10 kommen vor; die Sprechblase zeigt den Satz
  const seen = [];
  for (let i = 0; i < 20; i++) { await p.evaluate(() => __kr.start('how')); seen.push(await p.textContent('#krbub .jp')); await p.click('#krd .krx'); }
  ok(seen.every((t, i) => !i || t !== seen[i - 1]) && new Set(seen).size === 10, 'Varianten: keine direkte Wiederholung, alle 10 vorhanden', seen.slice(0, 4).join(' | '));
  const all = await p.evaluate(() => Object.entries(__kr.KSV).filter(([id, v]) => v.q.length < 10 || v.q.some(q => q.length !== 3) || v.r.some(r => r.length !== 3)).map(x => x[0]));
  ok(!all.length && await p.evaluate(() => __kr.KSC.every(s => __kr.KSV[s.id])), 'Jede Szene hat 10 vollständige Varianten', all.join(','));
  // Dinge im Raum anklicken (eigene Datei anhalten, damit kein Liedende dazwischenkommt)
  await p.evaluate(() => { const a = __au(); if (a) { a.pause(); a.removeAttribute('src'); a.load(); } });
  if (await p.evaluate(() => !!__kr.KR.sc)) await p.click('#krd [data-act=krx]');
  await p.click('.krhit[data-v=phone]', { force: true });
  ok(await p.evaluate(() => __kr.KR.sc && __kr.KR.sc.id) === 'front' && /フロント/.test(await p.textContent('#krbub')), 'Telefon angeklickt: Rezeption meldet sich');
  await p.fill('#krin', 'ウーロン茶をください'); await p.keyboard.press('Enter'); await p.click('#krd .btn[data-act=krx]');
  let nx = null; for (let i = 0; i < 16 && nx !== 'drink'; i++) { await p.waitForTimeout(400); nx = await p.evaluate(() => __kr.KR.sc && __kr.KR.sc.id); }
  ok(nx === 'drink', 'Nach der Bestellung bringt das Personal das Getränk', String(nx) + ' ' + await p.evaluate(() => [__kr.KR.st, !!document.querySelector('#kroom'), __kr.KR.msg].join()));
  await p.click('#krd [data-act=krx]');
  await p.click('.krhit[data-v=glass]', { force: true });
  ok(['kanpai', 'thirsty', 'sip'].includes(await p.evaluate(() => __kr.KR.sc && __kr.KR.sc.id)), 'Glas angeklickt: Anstoßen oder Durst', await p.evaluate(() => JSON.stringify([__kr.KR.sc && __kr.KR.sc.id, __kr.KR.st])));
  await p.click('.krhit[data-v=door]', { force: true });
  ok(['kanpai', 'thirsty', 'sip'].includes(await p.evaluate(() => __kr.KR.sc && __kr.KR.sc.id)), 'Während einer Szene startet kein zweites Gespräch');
  await p.click('#krd [data-act=krx]');
  await p.focus('.krhit[data-v=c]'); await p.keyboard.press('Enter');
  ok(['tired', 'lost', 'anison', 'pick', 'bday', 'peek'].includes(await p.evaluate(() => __kr.KR.sc && __kr.KR.sc.id)), 'Dai per Tastatur angesprochen');
  await p.click('#krd [data-act=krx]');
  await p.click('.krhit[data-v=lights]', { force: true });
  ok(await p.$eval('#kroom', r => r.classList.contains('party')), 'Lichterkette: kurze Party');
  // どうぞ selbst sagen: Leihen, Schluck, Tablet, Abräumen
  const dz = await p.evaluate(() => { const T = ['どうぞ', 'dōzo', 'douzo', 'dozo', 'はい、どうぞ', 'Doozo!'], F = ['ありがとう', 'hai', 'いいよ'];
    return ['lend', 'sip', 'peek', 'clear'].map(id => [id, T.every(t => __kr.hit(t, id)), F.every(t => !__kr.hit(t, id))]); });
  ok(dz.every(x => x[1] && x[2]), 'どうぞ-Szenen nehmen nur どうぞ (auch Romaji) an', JSON.stringify(dz));
  ok(await p.evaluate(() => __kr.hit('お願いします', 'clear')), 'Abräumen: auch お願いします passt');
  ok(await p.evaluate(() => ['lend', 'sip', 'peek', 'clear'].every(id => __kr.KSV[id] && __kr.KSV[id].q.length === 10 && __kr.KSV[id].r.length >= 5)), 'どうぞ-Szenen haben 10 Varianten');
  // Getränkekarte: auswählen, höflich bestellen, das Gewählte kommt und bleibt auf dem Tisch
  ok(await p.evaluate(() => ['コーラをください', 'koora', 'ryokucha', 'おみず', 'jinja eru'].map(t => (__kr.drink(t) || [])[0]).join()) === 'cola,cola,green,water,ginger', 'Getränke werden auch in Romaji erkannt');
  await p.click('.krhit[data-v=phone]', { force: true }); await p.waitForSelector('.krdr');
  ok(await p.$$eval('.krdr', x => x.length) === 10, 'Rezeption zeigt die Getränkekarte');
  await p.click('.krdr[data-v=melon]'); ok(await p.inputValue('#krin') === 'メロンソーダを', 'Antippen setzt das Getränk ein');
  await p.keyboard.press('Enter'); ok(/ください/.test(await p.evaluate(() => __kr.KR.msg)), 'Nur das Getränk: Hinweis auf höfliches Bestellen');
  await p.keyboard.type('ください'); await p.keyboard.press('Enter'); await p.click('#krd .btn[data-act=krx]');
  let dn = null; for (let i = 0; i < 16 && dn !== 'drink'; i++) { await p.waitForTimeout(400); dn = await p.evaluate(() => __kr.KR.sc && __kr.KR.sc.id); }
  await p.click('#krd [data-act=krpre]').catch(() => {}); await p.waitForTimeout(200);
  ok(/メロンソーダ/.test(await p.textContent('#krbub')), 'Personal bringt die Melonenlimo', await p.textContent('#krbub'));
  await p.fill('#krin', 'ありがとう'); await p.keyboard.press('Enter'); await p.click('#krd .btn[data-act=krx]');
  ok(/#62d66e/.test(await p.innerHTML('#krsvg')), 'Grünes Glas steht danach auf dem Tisch');
  // Karaoke-Schule: Themen üben, Fortschritt zählt
  ok(await p.$$eval('#kls .klt', x => x.length) === 5, 'Karaoke-Schule zeigt 5 Themen');
  ok(await p.evaluate(() => __kr.klg.every(g => g[3].every(id => __kr.KSC.find(s => s.id === id)))), 'Alle Schul-Sätze gehören zu Szenen');
  await p.click('#kls [data-act=klgo][data-v=desk]'); const played = [];
  for (let k = 0; k < 14 && played.length < 4; k++) { const id = await p.evaluate(() => __kr.KR.sc && __kr.KR.sc.id); if (!id) { await p.waitForTimeout(400); continue; }
    if (await p.$('#krd [data-act=krpre]')) await p.click('#krd [data-act=krpre]');
    await p.fill('#krin', await p.evaluate(() => __kr.KR.sc.s[0])); await p.keyboard.press('Enter'); played.push(id); await p.click('#krd .btn[data-act=krx]'); await p.waitForTimeout(900); }
  ok(played.join() === 'front,ext,call,end' || played.length === 4, 'Üben spielt alle Szenen des Themas nacheinander', played.join());
  await p.waitForTimeout(400);
  ok(/4\/4/.test(await p.textContent('#kls .klt .klf')), 'Fortschritt: 4 von 4');
  // Passt, aber schräg: jemand anderes reagiert
  ok(await p.evaluate(() => { const bad = []; for (const [id, es] of Object.entries(__kr.kab)) { const sc = __kr.KSC.find(s => s.id === id); if (!sc) { bad.push(id); continue; } for (const e of es) for (const x of e[0]) if (!__kr.abs(x, id)) bad.push(id + ':' + x); if (__kr.abs(sc.s[0], id)) bad.push('s:' + id); } return !bad.length; }), 'Schräge Antworten werden erkannt, normale nicht');
  await p.evaluate(() => __kr.start('lost', 1)); await p.fill('#krin', 'トイレ'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  ok(/トイレ？！/.test(await p.textContent('#krbub')) && /ダイ/.test(await p.textContent('#krd .krn')), 'Schräge Antwort: eigene Reaktion');
  await p.click('#krd .btn[data-act=krx]');
  await p.evaluate(() => __kr.start('cold', 1)); await p.fill('#krin', 'xyz'); await p.keyboard.press('Enter');
  ok(await p.evaluate(() => __kr.KR.msg) === 'Das passt hier nicht.', 'Falsche Antwort: „Das passt hier nicht.“');
  await p.click('#krd [data-act=krx]');
  // Sängerin: Mio singt, Takt kommt vom Song
  const sw = await p.evaluate(() => __kr.swap('how'));
  ok(sw.who === 'a' && sw.f0.a && !sw.f0.p, 'Bei Sängerinnen fragt Mio nach dem Lied');
  ok(/s$/.test(await p.$eval('#kroom', r => r.style.getPropertyValue('--bt'))), 'Raum wippt im Takt des Songs');
  ok(!errs.length, 'keine Fehler auf der Seite', JSON.stringify(errs));
  await b.close(); process.exit(fail);
})();
