// Spracherkennung im Browser (Maria Arkadieff, 2026-12-29): Whisper large-v3-turbo über WebGPU, ganz auf dem Gerät.
// Der Ton verlässt den Rechner nicht. Aus dem Netz kommt nur das Modell, einmal, von Hugging Face in fester Fassung,
// danach aus dem Zwischenspeicher des Browsers. transformers.js und onnxruntime liegen daneben in unserem Bündel
// (scripts/sprechen-web.mjs), nichts kommt von einem CDN.
import { AutoProcessor, AutoTokenizer, WhisperForConditionalGeneration, env } from './transformers.min.js';

const MODEL = 'onnx-community/whisper-large-v3-turbo';
// Feste Fassung des Modells, wie auf dem iPhone: Ändert sich das Modell bei Hugging Face, merkt die App das nicht
const REVISION = '20ccdf3fb3c2a33b7f66a4da0ce50b4b1c2db0c0';
// q4f16: kleinste Fassung, die mit WebGPU rechnet (braucht „shader-f16“, das haben Safari 26 und Chrome am Mac)
const DTYPE = { encoder_model: 'q4f16', decoder_model_merged: 'q4f16' };

env.allowLocalModels = false;
// WASM von uns, nicht vom CDN (sonst lädt onnxruntime von jsdelivr)
env.backends.onnx.wasm.wasmPaths = new URL('./', import.meta.url).href;

let parts = null;
let loading = null;
// Sprache des laufenden Gesprächs: einmal erkannt, dann für alle weiteren Stücke dieselbe
let language = null;

function load(progress) {
  loading ??= (async () => {
    const [processor, tokenizer, model] = await Promise.all([
      AutoProcessor.from_pretrained(MODEL, { revision: REVISION }),
      AutoTokenizer.from_pretrained(MODEL, { revision: REVISION }),
      WhisperForConditionalGeneration.from_pretrained(MODEL, { revision: REVISION, device: 'webgpu', dtype: DTYPE, progress_callback: progress }),
    ]);
    parts = { processor, tokenizer, model };
    return parts;
  })();
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

async function recognize(audio, fresh) {
  const { processor, tokenizer, model } = parts ?? (await load());
  const { input_features } = await processor(audio);
  // Neu bestimmen beim fertigen Satz und solange das Stück kurz ist: Nach einer Sekunde Ton rät Whisper oft falsch
  if (fresh || !language || audio.length < 16000 * 3) {
    // Whisper sagt selbst, welche Sprache es hört: ein Schritt ab „Anfang“, das nächste Zeichen ist die Sprache
    const first = await model.generate({ inputs: input_features, decoder_input_ids: [model.generation_config.decoder_start_token_id], max_new_tokens: 1 });
    const token = tokenizer.decode([Number(first.tolist()[0].at(-1))]);
    language = /^<\|[a-z]{2,3}\|>$/.test(token) ? token.slice(2, -2) : null;
  }
  const ids = await model.generate({ inputs: input_features, language: language ?? undefined, task: 'transcribe', max_new_tokens: 128 });
  return { text: tokenizer.batch_decode(ids, { skip_special_tokens: true })[0].trim(), language: language ?? '' };
}

self.addEventListener('message', async ({ data }) => {
  const { id, type } = data;
  try {
    if (type === 'load') {
      await load((p) => {
        if (p.status === 'progress') self.postMessage({ id, type: 'progress', file: p.file, loaded: p.loaded, total: p.total });
      });
      self.postMessage({ id, type: 'done' });
    } else if (type === 'recognize') {
      self.postMessage({ id, type: 'done', heard: await recognize(data.audio, data.fresh) });
    }
  } catch (error) {
    self.postMessage({ id, type: 'error', message: String(error?.message ?? error) });
  }
});
