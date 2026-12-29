// verifyCloudTalk.mjs: the cloud dialogue route (worker/) with fake providers: who it serves, what it
// accepts, how it moves past a provider that is down, and what the game does when none answers.
import worker, { promptFor } from "../../worker/index.js";
import { configured } from "../../worker/providers.js";
import { buildFactSheet } from "../dialogue/conversation/factSheet.js";
import { buildPrompt, buildPartnerPrompt } from "../dialogue/conversation/brain.js";
import { askModel } from "../dialogue/conversation/providers.js";
import { createAiConfig } from "../dialogue/conversation/aiConfig.js";
import { loadScenario, PLAYABLE } from "../sim3d/call/scenario3d.js";
import { STEPS } from "../sim3d/call/partnerTalk.js";

let pass = 0, fail = 0;
const ok = (name, c, extra = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
console.warn = () => {};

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
