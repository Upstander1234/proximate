// providers.js: one call, four places a model can live. Each takes {system, user} and returns the raw
// text of the reply. All are optional and loaded only when the player picks them.
import { REPLY_SCHEMA } from "./brain.js";
import { resolveModel, loadEngine, readyEngine, noThinking } from "../localEngine.js";
export { onModelProgress } from "../localEngine.js";

const TIMEOUT_MS = 12000;
// Models that accept a server-side retry on another model when a request is declined.
const HAS_FALLBACK = /^claude-(opus-5|opus-5-5|sonnet-5-5|fable-5-[12])$/;

async function claude({ system, user }, c, signal) {
  if (!c.claudeKey) throw new Error("No API key entered");
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  // The key is the player's own, typed into their own browser, and goes only to Anthropic.
  const client = new Anthropic({ apiKey: c.claudeKey, dangerouslyAllowBrowser: true, timeout: TIMEOUT_MS, maxRetries: 1 });
  const effort = /haiku-4|sonnet-4-5/.test(c.claudeModel) ? {} : { effort: "low" };
  const response = await client.beta.messages.create({
    model: c.claudeModel,
    max_tokens: 4000,
    system,
    messages: [{ role: "user", content: user }],
    output_config: { ...effort, format: { type: "json_schema", schema: REPLY_SCHEMA } },
    ...(HAS_FALLBACK.test(c.claudeModel) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
  }, { signal });
  if (response.stop_reason === "refusal") throw new Error("The model declined to answer");
  return response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}

// The player's own server (Ollama, LM Studio, llama.cpp) or another provider with the same interface.
async function server({ system, user }, c, signal) {
  const url = `${c.serverUrl.replace(/\/+$/, "")}/chat/completions`;
  const body = { ...(c.serverModel ? { model: c.serverModel } : {}), messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: 600, stream: false };
  const send = (extra) => fetch(url, {
    method: "POST", signal: AbortSignal.any([AbortSignal.timeout(TIMEOUT_MS), ...(signal ? [signal] : [])]),
    headers: { "content-type": "application/json", ...(c.serverKey ? { authorization: `Bearer ${c.serverKey}` } : {}) },
    body: JSON.stringify({ ...body, ...extra }),
  });
  let res = await send({ response_format: { type: "json_object" } });
  if (res.status === 400) res = await send({}); // not every server takes response_format
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()).choices?.[0]?.message?.content ?? "";
}

export async function loadBrowserModel(model) {
  if (!globalThis.navigator?.gpu) throw new Error("This browser has no WebGPU, so it cannot run a model itself");
  return loadEngine(await resolveModel(model));
}

async function browser({ system, user }, c) {
  const model = await resolveModel(c.browserModel);
  // While the model is still downloading the scripted answer stands: a question never waits on that.
  const engine = readyEngine(model);
  if (!engine) { loadBrowserModel(model).catch(() => {}); throw new Error("The model is still loading"); }
  const out = await engine.chat.completions.create({
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    max_tokens: 200, temperature: 0.7,
    response_format: { type: "json_object", schema: JSON.stringify(REPLY_SCHEMA) },
    ...noThinking(model),
  });
  return out.choices?.[0]?.message?.content ?? "";
}

// The game's own route (worker/index.js), which takes turns between cloud models. It gets the
// request as fields (prompt.cloud), not as a prompt.
const CLOUD_TIMEOUT_MS = 13000; // a second more than the route allows its providers
export async function askCloud(body, { signal } = {}) {
  const res = await fetch("/api/talk", {
    method: "POST", signal: AbortSignal.any([AbortSignal.timeout(CLOUD_TIMEOUT_MS), ...(signal ? [signal] : [])]),
    headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(res.status === 429 ? "Too many requests, wait a minute" : "Cloud AI is not available");
  return res.text();
}

/** Cloud first. If it fails, a backup model the player downloaded answers, once it is loaded. */
async function cloud(prompt, c, signal) {
  try {
    return await askCloud(prompt.cloud, { signal });
  } catch (e) {
    if (!c.backupModel || !readyEngine(await resolveModel(c.browserModel))) throw e;
    return browser(prompt, c);
  }
}

export function askModel(prompt, config, { signal } = {}) {
  const run = { cloud, anthropic: claude, server, browser }[config.provider];
  return run ? run(prompt, config, signal) : Promise.reject(new Error("No model selected"));
}
