// localEngine.js: the one in-browser language model. Which model depends on the graphics card; both the
// ambient patient lines (dialogueProvider.js) and answers to typed or spoken questions
// (conversation/providers.js) use this single engine, so it is downloaded and held once.
import { AI_KEY } from "./conversation/aiConfig.js";

// [id, approximate download in MB]. Sizes are estimates of the q4 weights.
const MODELS = {
  "Qwen3-8B-q4f16_1-MLC": 4500,
  "Qwen3-4B-q4f16_1-MLC": 2300,
  "Llama-3.2-3B-Instruct-q4f16_1-MLC": 1800,
  "Qwen3-1.7B-q4f16_1-MLC": 1000,
  "Qwen3-1.7B-q4f32_1-MLC": 1000,
};
const STRONG = "Qwen3-4B-q4f16_1-MLC", LIGHT = "Qwen3-1.7B-q4f16_1-MLC", NO_F16 = "Qwen3-1.7B-q4f32_1-MLC";

export let MODEL_ID = STRONG;
export let MODEL_DOWNLOAD_MB = MODELS[STRONG];
const setModel = (id) => { MODEL_ID = id; MODEL_DOWNLOAD_MB = MODELS[id] ?? MODELS[LIGHT]; return id; };

/**
 * The strongest model this computer is likely to run well.
 * @param {{f16:boolean, maxBufferBytes:number, memoryGb?:number, freeBytes?:number, saveData?:boolean}} c
 */
export function pickModel({ f16, maxBufferBytes, memoryGb, freeBytes, saveData }) {
  if (!f16) return NO_F16;
  // [G] 4B needs about 3.4 GB of graphics memory: ask for a large buffer limit and 8 GB of RAM
  // (the most a browser will report), room to store it, and no data saver.
  const roomy = freeBytes == null || freeBytes > 3e9;
  return maxBufferBytes >= 2 ** 30 && (memoryGb ?? 8) >= 8 && roomy && !saveData ? STRONG : LIGHT;
}

/** True once the player has picked a model. Nothing is downloaded before that. */
export function modelChosen() {
  try { const id = JSON.parse(globalThis.localStorage?.getItem(AI_KEY) ?? "{}").browserModel; return id === "auto" || !!MODELS[id]; } catch { return false; }
}

function chosen() {
  try { const id = JSON.parse(globalThis.localStorage?.getItem(AI_KEY) ?? "{}").browserModel; return MODELS[id] ? id : null; } catch { return null; }
}

export async function resolveModel(wanted) {
  if (MODELS[wanted]) return setModel(wanted);
  const mine = chosen();
  if (mine) return setModel(mine);
  try {
    const adapter = await globalThis.navigator?.gpu?.requestAdapter();
    if (!adapter) return setModel(LIGHT);
    const quota = await navigator.storage?.estimate?.().catch(() => null);
    return setModel(pickModel({
      f16: adapter.features.has("shader-f16"),
      maxBufferBytes: adapter.limits.maxBufferSize,
      memoryGb: navigator.deviceMemory,
      freeBytes: quota?.quota != null ? quota.quota - (quota.usage ?? 0) : undefined,
      saveData: navigator.connection?.saveData,
    }));
  } catch { return setModel(LIGHT); }
}

const STALL_MS = 180000; // no progress for this long means the download or load has hung
let engine = null, engineModel = null, loading = null, worker = null, progress = null;
const listeners = new Set();
const report = (p) => { progress = p; for (const fn of listeners) fn(p); };
/** Download and load progress: {progress 0..1, text} or null. */
export function onModelProgress(fn) { listeners.add(fn); fn(progress); return () => listeners.delete(fn); }
export const readyEngine = (model) => (engine && engineModel === model ? engine : null);

export function releaseEngine() {
  worker?.terminate();
  worker = null; engine = null; engineModel = null; loading = null; report(null);
}

export function loadEngine(model) {
  if (engine && engineModel === model) return Promise.resolve(engine);
  if (loading && engineModel === model) return loading;
  releaseEngine();
  engineModel = model;
  loading = (async () => {
    const webllm = await import("@mlc-ai/web-llm");
    const mine = (worker = new Worker(new URL("./localLlmWorker.js", import.meta.url), { type: "module" }));
    let timer, fail;
    const stalled = new Promise((_, reject) => { fail = reject; });
    const watch = () => { clearTimeout(timer); timer = setTimeout(() => fail(new Error("model load timed out")), STALL_MS); };
    watch();
    try {
      const made = await Promise.race([stalled, webllm.CreateWebWorkerMLCEngine(mine, model, {
        logLevel: "ERROR", initProgressCallback: (p) => { watch(); report(p); },
      })]);
      if (worker !== mine) throw new Error("model load replaced"); // another model was chosen meanwhile
      engine = made;
      report({ progress: 1, text: "ready" });
      return made;
    } catch (e) {
      if (worker === mine) releaseEngine();
      throw e;
    } finally { clearTimeout(timer); }
  })();
  return loading;
}

/** Qwen3 writes its reasoning out unless told not to: a spoken line wants none of it. */
export const noThinking = (model) => (/^Qwen3/.test(model) ? { extra_body: { enable_thinking: false } } : {});
