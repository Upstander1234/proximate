// ttsWorker.js: Kokoro off the main thread, so speaking never stalls a frame.
import { KokoroTTS } from "kokoro-js";

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
let tts = null, loading = null;

function load(gpu) {
  if (tts) return Promise.resolve(tts);
  loading ??= (async () => {
    const useGpu = gpu && !!self.navigator?.gpu;
    tts = await KokoroTTS.from_pretrained(MODEL, useGpu ? { dtype: "fp32", device: "webgpu" } : { dtype: "q8", device: "wasm" });
    return tts;
  })().catch((e) => { loading = null; throw e; });
  return loading;
}

let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  const { id, text, voice, speed, gpu } = data;
  queue = queue.then(async () => {
    try {
      const audio = await (await load(gpu)).generate(text, { voice, speed });
      const wav = audio.toWav();
      self.postMessage({ id, wav }, [wav]);
    } catch (e) { self.postMessage({ id, error: e?.message || String(e) }); }
  });
};
