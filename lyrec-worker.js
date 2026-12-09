// Liedtext erkennen: lädt das Whisper-Modell und erkennt einzelne Ton-Stücke.
// Die Bibliothek kommt aus dem eigenen Repo (vendor/transformers), das Modell von Hugging Face.
// Der Ton bleibt in diesem Worker; nichts davon wird verschickt.
import { pipeline, env } from './vendor/transformers/transformers.min.js';

env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = new URL('./vendor/transformers/', import.meta.url).href;
env.backends.onnx.wasm.numThreads = 1;

let pipe = null;
const files = {};
const pct = () => {
  const v = Object.values(files), tot = v.reduce((a, f) => a + (f.total || 0), 0), got = v.reduce((a, f) => a + (f.loaded || 0), 0);
  return tot ? Math.min(100, Math.round(got / tot * 100)) : 0;
};

self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'load') {
      pipe = await pipeline('automatic-speech-recognition', m.model, {
        device: m.device, dtype: m.dtype,
        progress_callback: p => {
          if (p.status === 'progress' && p.file) { files[p.file] = { loaded: p.loaded, total: p.total }; self.postMessage({ type: 'dl', pct: pct() }); }
        },
      });
      self.postMessage({ type: 'ready' });
    } else if (m.type === 'run') {
      const len = m.audio.length / 16000;
      const out = await pipe(m.audio, { language: 'japanese', task: 'transcribe', return_timestamps: true });
      const segs = (out.chunks || [{ timestamp: [0, len], text: out.text }]).map(c => ({
        t0: c.timestamp[0] || 0, t1: c.timestamp[1] == null ? len : c.timestamp[1], text: c.text,
      }));
      self.postMessage({ type: 'segs', i: m.i, segs });
    }
  } catch (e) {
    self.postMessage({ type: 'err', msg: String(e && e.message || e) });
  }
};
