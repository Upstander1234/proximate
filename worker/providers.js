// providers.js: the cloud models the game may rotate between, read from the Worker's secrets. A
// provider is used only when its secrets are set. Keys live in Cloudflare, never in the repo, the
// game or a log.
//
// Set these as type "Secret" (Cloudflare dashboard > the Worker > Settings > Variables and Secrets,
// or `npx wrangler secret put NAME`). Plain variables are replaced on every deploy; secrets stay.
//   ANTHROPIC_API_KEY                      (ANTHROPIC_MODEL optional, e.g. claude-haiku-5-5 for speed)
//   OPENAI_API_KEY      and OPENAI_MODEL
//   GEMINI_API_KEY      and GEMINI_MODEL
//   GROQ_API_KEY        and GROQ_MODEL
//   OPENROUTER_API_KEY  and OPENROUTER_MODEL
//   MISTRAL_API_KEY     and MISTRAL_MODEL
//   DEEPSEEK_API_KEY    and DEEPSEEK_MODEL
//   CUSTOM1_URL, CUSTOM1_API_KEY, CUSTOM1_MODEL   (also CUSTOM2_, CUSTOM3_, CUSTOM4_): any other
//                                          OpenAI-compatible service, https base address with its version (…/v1, …/v4)
import Anthropic from "@anthropic-ai/sdk";
import { REPLY_SCHEMA } from "../src/dialogue/conversation/brain.js";

const DEFAULT_ANTHROPIC_MODEL = "claude-opus-5-6";
const HAS_FALLBACK = /^claude-(opus-5|opus-5-[56]|sonnet-5-[56]|fable-5-[12])$/;
const OPENAI_LIKE = {
  openai: "https://api.openai.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  groq: "https://api.groq.com/openai/v1",
  openrouter: "https://openrouter.ai/api/v1",
  mistral: "https://api.mistral.ai/v1",
  deepseek: "https://api.deepseek.com/v1",
};

export function configured(env) {
  const list = [];
  if (env.ANTHROPIC_API_KEY) list.push({ id: "anthropic", key: env.ANTHROPIC_API_KEY, model: env.ANTHROPIC_MODEL || DEFAULT_ANTHROPIC_MODEL });
  for (const [id, url] of Object.entries(OPENAI_LIKE)) {
    const key = env[`${id.toUpperCase()}_API_KEY`], model = env[`${id.toUpperCase()}_MODEL`];
    if (key && model) list.push({ id, url, key, model });
  }
  for (const n of [1, 2, 3, 4]) {
    const url = env[`CUSTOM${n}_URL`], key = env[`CUSTOM${n}_API_KEY`], model = env[`CUSTOM${n}_MODEL`];
    if (url?.startsWith("https://") && key && model) list.push({ id: `custom${n}`, url: url.replace(/\/+$/, ""), key, model });
  }
  return list;
}

async function anthropic(p, { system, user }, signal) {
  const client = new Anthropic({ apiKey: p.key, maxRetries: 0 });
  const response = await client.beta.messages.create({
    model: p.model,
    max_tokens: 4000,
    system,
    messages: [{ role: "user", content: user }],
    output_config: { ...(/haiku-4|sonnet-4-5/.test(p.model) ? {} : { effort: "low" }), format: { type: "json_schema", schema: REPLY_SCHEMA } },
    ...(HAS_FALLBACK.test(p.model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
  }, { signal });
  if (response.stop_reason !== "end_turn") return ""; // declined or cut short: try the next one
  return response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}

async function openaiLike(p, { system, user }, signal) {
  const body = {
    model: p.model,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    // OpenAI's newer models only take max_completion_tokens; reasoning counts against it.
    ...(p.id === "openai" ? { max_completion_tokens: 2000 } : { max_tokens: 1000 }),
    stream: false,
  };
  const send = (extra) => fetch(`${p.url}/chat/completions`, {
    method: "POST", signal,
    headers: { "content-type": "application/json", authorization: `Bearer ${p.key}` },
    body: JSON.stringify({ ...body, ...extra }),
  });
  let res = await send({ response_format: { type: "json_object" } });
  if (res.status === 400) res = await send({}); // not every service takes response_format
  if (!res.ok) throw Object.assign(new Error("provider error"), { status: res.status });
  return (await res.json()).choices?.[0]?.message?.content ?? "";
}

export const askProvider = (p, prompt, signal) => (p.id === "anthropic" ? anthropic : openaiLike)(p, prompt, signal);
