// The game's one server route. POST /api/talk writes one short line for a person in the game, using
// whichever of the owner's cloud models (providers.js) is up. Everything else is the static build.
//
// It is kept narrow so it cannot serve as a general free proxy: the caller sends the game's own
// fields (never a prompt), sizes are limited, the answer is one short reply, only pages from this
// site are served, and each visitor is rate limited. There is no spending cap.
import { buildPrompt, buildPartnerPrompt, parseReply } from "../src/dialogue/conversation/brain.js";
import { configured, askProvider } from "./providers.js";

const MAX_BODY = 24000;
const MAX_REPLY = 320;
const TRY_MS = 5000;           // one provider gets this long
const TOTAL_MS = 10000;        // and all of them together this long
const COOL_MS = 30000;         // a provider that failed is skipped this long
const COOL_SETUP_MS = 300000;  // longer for a bad key, model name or empty account

// Held in this Worker instance's memory: each Cloudflare location learns on its own which are down.
const coolUntil = new Map();
let turn = Math.floor(Math.random() * 1000);

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const str = (v, max) => typeof v === "string" && v.length <= max;
const list = (v, max, each) => Array.isArray(v) && v.length <= max && v.every(each);

/** The prompt for a request, or null when the request is not one the game would send. */
export function promptFor(b) {
  if (b?.kind === "test") return { system: 'Reply with JSON only: {"reply": "what you say", "facts": []}.', user: "Say hello in five words or fewer." };
  if (b?.kind === "patient") {
    const s = b.sheet;
    const short = (v) => v == null || typeof v === "number" || str(v, 80);
    if (!s || !short(s.name) || !short(s.age) || !short(s.sex) || !str(s.speaker, 80)) return null;
    if (!list(s.facts, 60, (f) => str(f?.id, 12) && str(f?.text, 500))) return null;
    if (!str(b.question, 400) || !b.question.trim()) return null;
    if (b.restate != null && !str(b.restate, 1200)) return null;
    if (!list(b.recent ?? [], 6, (r) => str(r, 400))) return null;
    const sheet = { name: s.name, age: s.age, sex: s.sex, speaker: s.speaker, toBystander: !!s.toBystander, manner: { breathless: !!s.manner?.breathless }, facts: s.facts };
    return buildPrompt(sheet, b.question, { restate: b.restate ?? null, recent: b.recent ?? [] });
  }
  if (b?.kind === "partner") {
    if (!str(b.partner, 60) || !str(b.readings, 800) || !str(b.plan, 800) || !str(b.text, 400) || !b.text.trim()) return null;
    if (!list(b.jobs, 40, (j) => str(j, 30) && /^[A-Za-z][A-Za-z0-9]*$/.test(j))) return null;
    return buildPartnerPrompt(b);
  }
  return null;
}

/** Takes turns between the providers that are not cooling off, moving on when one fails. */
async function answer(providers, prompt) {
  const at = turn++ % providers.length;
  const started = Date.now();
  for (const p of [...providers.slice(at), ...providers.slice(0, at)]) {
    if ((coolUntil.get(p.id) ?? 0) > Date.now()) continue;
    const left = Math.min(TRY_MS, TOTAL_MS - (Date.now() - started));
    if (left < 1000) break;
    try {
      const out = parseReply(await askProvider(p, prompt, AbortSignal.timeout(left)));
      if (out && out.reply.trim() && out.reply.length <= MAX_REPLY) return { reply: out.reply, facts: out.facts.slice(0, 20), via: p.id };
      console.warn(`talk: ${p.id} gave no usable reply`);
    } catch (e) {
      const status = e?.status;
      coolUntil.set(p.id, Date.now() + ([400, 401, 402, 403, 404].includes(status) ? COOL_SETUP_MS : COOL_MS));
      console.warn(`talk: ${p.id} failed (${status ?? e?.name ?? "error"})`); // never the key or what was said
    }
  }
  return null;
}

async function talk(request, env) {
  const origin = new URL(request.url).origin;
  if (request.method !== "POST") return json(405, { error: "POST only" });
  if (request.headers.get("origin") !== origin) return json(403, { error: "not from this site" });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return json(415, { error: "JSON only" });
  if (env.TALK_LIMIT) {
    const { success } = await env.TALK_LIMIT.limit({ key: request.headers.get("cf-connecting-ip") || "unknown" });
    if (!success) return json(429, { error: "too many requests" });
  }
  const providers = configured(env);
  if (!providers.length) return json(503, { error: "no cloud model is set up" });
  if (Number(request.headers.get("content-length")) > MAX_BODY) return json(413, { error: "too big" });
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json(413, { error: "too big" });
  let prompt = null;
  try { prompt = promptFor(JSON.parse(raw)); } catch { /* not JSON */ }
  if (!prompt) return json(400, { error: "bad request" });
  const out = await answer(providers, prompt);
  return out ? json(200, out) : json(503, { error: "no cloud model answered" });
}

export default {
  fetch(request, env) {
    return new URL(request.url).pathname === "/api/talk" ? talk(request, env) : env.ASSETS.fetch(request);
  },
};
