// aiConfig.js: how the player wants people in the game to talk. Kept under its own key in this
// browser only: it can hold the player's API key, so it is never part of a save, a cloud sync or a log.
export const AI_KEY = "proximate.ai";

export const PROVIDERS = [["off", "Scripted only"], ["cloud", "Cloud AI, built into the game"], ["browser", "Model in this browser"], ["anthropic", "Claude, with my API key"], ["server", "My own server or provider"]];
export const BROWSER_MODELS = [
  ["auto", "Strongest this computer can run"],
  ["Qwen3-4B-q4f16_1-MLC", "Qwen3 4B, strong (about 2.3 GB, 3.4 GB of graphics memory)"],
  ["Qwen3-8B-q4f16_1-MLC", "Qwen3 8B, strongest (about 4.5 GB, 5.7 GB of graphics memory)"],
  ["Llama-3.2-3B-Instruct-q4f16_1-MLC", "Llama 3.2 3B (about 1.8 GB, 2.3 GB of graphics memory)"],
  ["Qwen3-1.7B-q4f16_1-MLC", "Qwen3 1.7B, light (about 1 GB, 2 GB of graphics memory)"],
];
export const DEFAULTS = {
  provider: "off", scope: "unmatched",
  claudeModel: "claude-opus-5-5", claudeKey: "",
  serverUrl: "http://localhost:11434/v1", serverModel: "", serverKey: "",
  browserModel: "auto",
  backupModel: false, // cloud: the player said yes to downloading a model to stand in
  voice: true, voiceVolume: 1, voiceGpu: false, mic: true,
};

const browserStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

export function createAiConfig({ storage = browserStorage() } = {}) {
  let saved = {};
  try {
    const raw = JSON.parse(storage?.getItem(AI_KEY) ?? "{}");
    for (const [k, d] of Object.entries(DEFAULTS)) if (typeof raw?.[k] === typeof d) saved[k] = raw[k];
  } catch { /* unreadable or blocked storage: defaults */ }
  const subs = new Set();
  const get = () => ({ ...DEFAULTS, ...saved });
  return {
    get,
    set(key, value) {
      if (!(key in DEFAULTS) || typeof value !== typeof DEFAULTS[key]) return false;
      saved[key] = value;
      try { storage?.setItem(AI_KEY, JSON.stringify(saved)); } catch { /* private window or full */ }
      for (const fn of subs) fn(get(), key);
      return true;
    },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}
