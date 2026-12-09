// Lesehilfe für erkannte Liedtexte: zerlegt japanischen Text mit kuromoji (Wörterbuch im Repo)
// und schreibt die Lesung in Hepburn-Umschrift. Läuft im Browser, nichts verlässt das Gerät.
/* global kuromoji */
importScripts('vendor/kuromoji/kuromoji.js');

const BASE = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so', た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no', は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo', や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro', わ: 'wa', ゐ: 'i', ゑ: 'e', を: 'o', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go', ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do', ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po', ゔ: 'vu',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o', ゃ: 'ya', ゅ: 'yu', ょ: 'yo', ゎ: 'wa',
};
const SMALL_Y = { ゃ: 'a', ゅ: 'u', ょ: 'o' };
const SMALL_V = { ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' };

const toHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

function kanaToRomaji(src) {
  const s = toHira(src);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s[i + 1];
    if (c === 'っ') { // kleines tsu: nächsten Konsonanten verdoppeln
      const r = n && BASE[n] ? romajiAt(s, i + 1).r : '';
      out += r ? (r.startsWith('ch') ? 't' : r[0]) : '~';
      continue;
    }
    if (c === 'ー') { const m = out.match(/[aeiou](?!.*[aeiou])/); out += m ? m[0] : ''; continue; }
    if (c === 'ん') { out += n && /[あいうえおやゆよ]/.test(n) ? "n'" : 'n'; continue; }
    const { r, len } = romajiAt(s, i);
    if (r) { out += r; i += len - 1; } else out += c;
  }
  return out;
}

function romajiAt(s, i) {
  const c = s[i], n = s[i + 1], b = BASE[c];
  if (!b) return { r: '', len: 1 };
  if (n && SMALL_Y[n] && /i$/.test(b) && b !== 'i') {
    const stem = b.slice(0, -1);
    return { r: (/^(sh|ch|j)$/.test(stem) ? stem : stem + 'y') + SMALL_Y[n], len: 2 };
  }
  if (n && SMALL_V[n] && /[ui]$/.test(b) && b.length > 1) {
    return { r: b.slice(0, -1) + SMALL_V[n], len: 2 };
  }
  return { r: b, len: 1 };
}

const KANA = /^[ぁ-ゟ゠-ヿー]+$/;
const PARTICLE = { は: 'wa', へ: 'e', を: 'o' };
const FIXED = { こんにちは: 'konnichiwa', こんばんは: 'konbanwa' };

function lineToRomaji(tk, line) {
  const words = [];
  for (const t of tk.tokenize(line)) {
    const surf = t.surface_form;
    if (/^\s+$/.test(surf)) continue;
    if (t.pos === '助詞' && PARTICLE[surf]) { words.push(PARTICLE[surf]); continue; }
    if (FIXED[surf]) { words.push(FIXED[surf]); continue; }
    const reading = t.reading && t.reading !== '*' ? t.reading : KANA.test(surf) ? surf : '';
    const r = reading ? kanaToRomaji(reading) : surf;
    // っ am Wortende (待っ|て): Konsonant des nächsten Worts verdoppeln und zusammenschreiben
    if (words.length && words[words.length - 1].endsWith('~')) { const w = words.pop().slice(0, -1); words.push(w + (/^[a-z]/.test(r) ? (r.startsWith('ch') ? 't' : r[0]) : '') + r); continue; }
    const glue = words.length && (t.pos === '助動詞' || (t.pos === '動詞' && t.pos_detail_1 === '非自立') || t.pos_detail_1 === '接尾');
    if (glue) words[words.length - 1] += r; else words.push(r);
  }
  return words.join(' ').replace(/~/g, '').replace(/\s+([,.!?])/g, '$1').trim();
}

let tk = null, wait = null;
function tokenizer() {
  if (tk) return Promise.resolve(tk);
  if (!wait) wait = new Promise((res, rej) => kuromoji.builder({ dicPath: 'vendor/kuromoji/dict/' }).build((e, t) => e ? rej(e) : res(tk = t)));
  return wait;
}

self.onmessage = async e => {
  const { id, lines } = e.data;
  try {
    const t = await tokenizer();
    self.postMessage({ id, ro: lines.map(l => lineToRomaji(t, l)) });
  } catch (err) {
    self.postMessage({ id, err: String(err && err.message || err) });
  }
};
self.kanaToRomaji = kanaToRomaji;
