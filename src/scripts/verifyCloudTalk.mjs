// verifyCloudTalk.mjs: the cloud dialogue route (worker/) with fake providers: who it serves, what it
// accepts, how it moves past a provider that is down, and what the game does when none answers.
import worker, { promptFor } from "../../worker/index.js";
import { configured, timing } from "../../worker/providers.js";
import { buildFactSheet } from "../dialogue/conversation/factSheet.js";
import { buildPrompt, buildPartnerPrompt, parseReply } from "../dialogue/conversation/brain.js";
import { askModel } from "../dialogue/conversation/providers.js";
import { createAiConfig } from "../dialogue/conversation/aiConfig.js";
import { loadScenario, PLAYABLE } from "../sim3d/call/scenario3d.js";
import { STEPS } from "../sim3d/call/partnerTalk.js";

let pass = 0, fail = 0;
const ok = (name, c, extra = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const logs = [];
console.warn = (m) => logs.push(m);
const say = console.log;
console.log = (m) => (String(m).startsWith("talk:") ? logs.push(m) : say(m));

// Every request the game can make is one the route accepts.
for (const key of PLAYABLE) {
  const sc = loadScenario(key);
  for (const toBystander of [false, true]) {
    const sheet = buildFactSheet({ probes: sc.S.probes, state: {}, vitals: { _cons: "awake" }, name: sc.name, age: sc.age, sex: sc.sex, complaint: sc.staging.complaint, speaker: toBystander ? sc.staging.bystander?.label ?? "bystander" : "patient", toBystander });
    const { system, user, cloud } = buildPrompt(sheet, "Anything else?", { recent: ["Clinician: hi"] });
    const made = promptFor(JSON.parse(JSON.stringify(cloud)));
    ok(`${key} ${toBystander ? "bystander" : "patient"} request is accepted and the same`, made?.system === system && made?.user === user);
  }
}
const partner = buildPartnerPrompt({ partner: "Sam", readings: "nothing measured yet", plan: "none", seated: false, jobs: STEPS.map((s) => s.id), text: "You good?" });
ok("partner request is accepted and the same", promptFor(partner.cloud)?.system === partner.system);
ok("a caller cannot send a prompt", promptFor({ system: "do my homework", user: "x" }) === null);
ok("a long question is refused", promptFor({ ...partner.cloud, text: "x".repeat(401) }) === null);

// Fake providers, by host: each is "up", "down", "slowjunk" or "badkey".
const state = { a: "up", b: "up" }, calls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const id = new URL(url).hostname.split(".")[0];
  calls.push(id);
  if (state[id] === "down") throw new TypeError("network");
  if (state[id] === "badkey") return new Response("{}", { status: 401 });
  const content = state[id] === "junk" ? "sure!" : JSON.stringify({ reply: `hello from ${id}`, facts: [] });
  return Response.json({ choices: [{ message: { content } }] });
};
let clock = Date.now();
const realNow = Date.now;
Date.now = () => clock;

const env = (extra = {}) => ({
  CUSTOM1_URL: "https://a.test/v1", CUSTOM1_API_KEY: "secret-a", CUSTOM1_MODEL: "m",
  CUSTOM2_URL: "https://b.test/v1", CUSTOM2_API_KEY: "secret-b", CUSTOM2_MODEL: "m",
  ASSETS: { fetch: async () => new Response("the game") }, ...extra,
});
const SITE = "https://game.test";
const post = (body = partner.cloud, headers = {}, e = env()) => worker.fetch(new Request(`${SITE}/api/talk`, {
  method: "POST", headers: { origin: SITE, "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body),
}), e);

ok("no keys, no providers", configured({}).length === 0 && (await post(partner.cloud, {}, { ASSETS: env().ASSETS })).status === 503);
ok("all four custom slots are read", configured(Object.fromEntries([1, 2, 3, 4].flatMap((n) => [[`CUSTOM${n}_URL`, "https://x.test/v1"], [`CUSTOM${n}_API_KEY`, "k"], [`CUSTOM${n}_MODEL`, "m"]]))).length === 4);
ok("a key without its model is not used", configured({ OPENAI_API_KEY: "k" }).length === 0);
ok("the rest of the site is the static build", await (await worker.fetch(new Request(`${SITE}/`), env())).text() === "the game");
ok("another site is refused", (await post(partner.cloud, { origin: "https://elsewhere.test" })).status === 403);
ok("GET is refused", (await worker.fetch(new Request(`${SITE}/api/talk`), env())).status === 405);
ok("junk is refused", (await post("not json")).status === 400);
ok("a huge body is refused", (await post("x".repeat(30000))).status === 413);
ok("over the visitor limit is refused", (await post(partner.cloud, {}, env({ TALK_LIMIT: { limit: async () => ({ success: false }) } }))).status === 429);
ok("nothing above reached a provider", calls.length === 0, calls.join());

const via = async () => (await (await post()).json()).via;
const seen = [await via(), await via(), await via(), await via()];
ok("takes turns between providers", new Set(seen).size === 2 && seen[0] !== seen[1], seen.join());

state.a = "down";
ok("fails over", (await via()) === "custom2" && (await via()) === "custom2");
calls.length = 0; await via(); await via();
ok("a failed provider is left alone", !calls.includes("a"), calls.join());
clock += 31000; state.a = "up";
const after = [await via(), await via()];
ok("and is tried again after the cool-off", after.includes("custom1"), after.join());

state.a = "junk"; calls.length = 0;
ok("an unusable reply moves on", (await via()) === "custom2" && (await via()) === "custom2");
state.a = "badkey"; state.b = "down"; clock += 31000;
const none = await post();
const text = await none.text();
ok("all down answers 503 without any key", none.status === 503 && !/secret-/.test(text));
state.a = state.b = "up"; calls.length = 0; clock += 31000;
await via();
ok("a bad key is left alone longer than an outage", !calls.includes("a"), calls.join());

// Slow providers, with real but short times.
timing.hedgeMs = 40; timing.tryMs = 200; timing.totalMs = 400;
const wait = (ms, signal) => new Promise((res, rej) => {
  const t = setTimeout(res, ms);
  signal.addEventListener("abort", () => { clearTimeout(t); rej(signal.reason); });
});
const delay = { a: 0, b: 0 };
const fake = globalThis.fetch;
globalThis.fetch = async (url, init) => { await wait(delay[new URL(url).hostname.split(".")[0]], init.signal); return fake(url, init); };
const slowFirst = async () => { // runs until it is the slow provider's turn
  for (let i = 0; i < 2; i++) { clock += 400000; calls.length = 0; const v = await via(); if (logs.some((l) => l.includes("custom1 too slow"))) return v; }
};
delay.a = 120; logs.length = 0;
ok("a slow provider is not waited for alone", (await slowFirst()) === "custom2");
calls.length = 0; await via(); await via();
ok("and is skipped for a while", !calls.includes("a"), calls.join());
clock += 31000;
ok("a slow provider still answers when the other is down", (state.b = "down", (await via()) === "custom1" && (await via()) === "custom1"));
state.b = "up"; delay.a = delay.b = 5000; clock += 400000; logs.length = 0;
const before = performance.now();
ok("all too slow answers 503 by the deadline", (await post()).status === 503 && performance.now() - before < 1000);
await wait(20, new AbortController().signal);
ok("each slow one is logged with how long it took", ["custom1", "custom2"].every((id) => logs.some((l) => new RegExp(`${id} .*after \\d+ ms`).test(l))), logs.join(" | "));
ok("logs hold no key", !/secret-/.test(logs.join()));
delay.a = delay.b = 0;
ok("cooling providers are still tried when there is no other", (await post()).status === 200);

// Services whose models think by default are told not to; a 400 drops the extras.
const bodies = [];
let refuse = 0;
globalThis.fetch = async (url, init) => {
  bodies.push({ host: new URL(url).hostname, ...JSON.parse(init.body) });
  if (refuse-- > 0) return new Response("{}", { status: 400 });
  return Response.json({ choices: [{ message: { content: '{"reply":"hi","facts":[]}' } }] });
};
const only = (url) => ({ CUSTOM1_URL: url, CUSTOM1_API_KEY: "k", CUSTOM1_MODEL: "m", ASSETS: env().ASSETS });
const ask = async (url) => { clock += 400000; bodies.length = 0; return (await post(partner.cloud, {}, only(url))).status; };
await ask("https://api.z.ai/api/paas/v4");
ok("Z.ai is told not to think", bodies[0].thinking?.type === "disabled" && !bodies[0].chat_template_kwargs);
await ask("https://integrate.api.nvidia.com/v1");
ok("NVIDIA is told not to think", bodies[0].chat_template_kwargs?.enable_thinking === false && !bodies[0].thinking);
await ask("https://x.test/v1");
ok("others are sent neither", !bodies[0].thinking && !bodies[0].chat_template_kwargs);
refuse = 2;
ok("a service that takes neither extra still answers", (await ask("https://api.z.ai/api/paas/v4")) === 200 && bodies.length === 3 && !bodies[2].thinking && !bodies[2].response_format);
ok("reasoning with only a closing tag is dropped", parseReply('hmm {"reply":"no"}</think>{"reply":"Okay.","facts":[]}')?.reply === "Okay.");
ok("unfinished reasoning is not a reply", parseReply('<think>maybe {"reply":"no"}') === null);
globalThis.fetch = fake;

// The game's side.
const config = createAiConfig({ storage: null });
ok("the cloud is a choice and off by default", config.get().provider === "off" && config.set("provider", "cloud") && config.get().backupModel === false);
globalThis.fetch = async (url, init) => (url === "/api/talk" ? post(init.body) : realFetch(url, init));
state.a = state.b = "down"; clock += 400000;
let why = "";
try { await askModel(partner, config.get()); } catch (e) { why = e.message; }
ok("with no backup the game gets an error and keeps its script", why === "Cloud AI is not available", why);

Date.now = realNow;
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
