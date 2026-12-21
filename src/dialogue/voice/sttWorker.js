// sttWorker.js: speech to text on this computer. The microphone audio never leaves the browser.
import { pipeline } from "@huggingface/transformers";

const MODEL = "onnx-community/moonshine-base-ONNX";
let asr = null;
const load = () => (asr ??= pipeline("automatic-speech-recognition", MODEL, {
  device: "wasm", dtype: { encoder_model: "fp32", decoder_model_merged: "q4" },
}).catch((e) => { asr = null; throw e; }));

self.onmessage = async ({ data }) => {
  try {
    const run = await load();
    if (!data.samples) { self.postMessage({ id: data.id, text: "" }); return; }
    const out = await run(data.samples);
    self.postMessage({ id: data.id, text: (out.text || "").trim() });
  } catch (e) { self.postMessage({ id: data.id, error: e?.message || String(e) }); }
};
