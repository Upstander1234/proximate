// verifySceneEvents.mjs: the scene's own events (src/call/sceneEvents.js), moved out of App.jsx's
// tick so the 2D game and the 3D call share one copy. Two-sided checks.
//   node src/scripts/verifySceneEvents.mjs
import { readFileSync } from "node:fs";
import { hazardTick, laypersonHandoffTick, fireScenarioEvents } from "../call/sceneEvents.js";
import { SCEN } from "../data/scenarios.js";
import { physio } from "../physiology.js";

let pass = 0, fail = 0;
const ok = (c, name, info = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${info ? "  " + info : ""}`); } };

const call = ({ scen = "od", t = 80, onSceneAt = 10, ...rest } = {}) => {
  const n = { scen, t, doses: [], given: {}, devices: {}, vitals: {}, log: [], level: "emt", phase: "scene", onSceneAt, fired: {},
    crew: [{ id: "p1", name: "Sam", level: "emt", morale: 90 }], ...rest };
  physio(n);
  return n;
};
const S = (k) => SCEN[k];

// ── Hazard ────────────────────────────────────────────────────────────────
{
  const hit = () => 0, miss = () => 0.99;
  const n = call({ sizedUp: 1, busy: { id: "iv", left: 20 } });
  hazardTick(n, S("od"), { rng: hit });
  ok(n.hazardEventRolled === 1 && n.busy === null && n.log.at(-1)?.kind === "crit", "an unmitigated hazard interrupts the work");
  ok(n.crew[0].morale < 90, "and costs the crew morale", n.crew[0].morale);
  const before = n.log.length;
  hazardTick(n, S("od"), { rng: hit });
  ok(n.log.length === before, "it rolls once only");

  const m = call({ sizedUp: 1, busy: { id: "iv", left: 20 } });
  hazardTick(m, S("od"), { rng: miss });
  ok(m.hazardEventRolled === 1 && m.busy && m.log.length === 0, "a lucky roll changes nothing but is still used up");

  const police = call({ sizedUp: 1, policeCalled: 1, busy: { id: "iv", left: 20 } });
  hazardTick(police, S("od"), { rng: hit });
  ok(police.busy && police.log.length === 0, "calling police prevents it");
  const secured = call({ sizedUp: 1, securedIds: ["p1"], busy: { id: "iv", left: 20 } });
  hazardTick(secured, S("od"), { rng: hit });
  ok(secured.busy && secured.log.length === 0, "securing the scene prevents it");

  const early = call({ sizedUp: 1, t: 60 });
  hazardTick(early, S("od"), { rng: hit });
  ok(!early.hazardEventRolled, "nothing in the first minute after arrival");
  const unsized = call({});
  hazardTick(unsized, S("od"), { rng: hit });
  ok(!unsized.hazardEventRolled, "nothing before the player has sized up the scene");
  const safe = call({ scen: "benignFaint", sizedUp: 1 });
  hazardTick(safe, S("benignFaint"), { rng: hit });
  ok(!safe.hazardEventRolled, "nothing on a scene with no hazard");
  const riding = call({ sizedUp: 1, phase: "transport" });
  hazardTick(riding, S("od"), { rng: hit });
  ok(!riding.hazardEventRolled, "nothing once the patient is in the truck");
}

// ── Layperson handoff ─────────────────────────────────────────────────────
{
  const lay = (extra) => call({ level: "layperson", pendingHandoffUnit: "u1", ...extra });
  ok(!laypersonHandoffTick(lay({ t: 300 })), "not before five minutes on scene");
  const due = lay({ t: 310 });
  ok(laypersonHandoffTick(due) && due.handoffPending === 1, "due at five minutes with the ambulance there");
  ok(!laypersonHandoffTick(call({ level: "layperson", t: 400 })), "not without a transporting unit");
  ok(!laypersonHandoffTick(call({ level: "emt", pendingHandoffUnit: "u1", t: 400 })), "never for a provider");
  ok(!laypersonHandoffTick(lay({ t: 400, practiceScenarios: true })), "never in Practice Scenarios");
  ok(laypersonHandoffTick(call({ level: "emt", handoffPending: 1 })), "an already pending handoff stays pending");
}

// ── Scenario events ───────────────────────────────────────────────────────
{
  const at = S("od").events[0].at;
  const n = call({ t: 10 + at - 1 });
  ok(fireScenarioEvents(n, S("od")).length === 0 && !n.fired[0], "an event waits for its time from arrival");
  n.t = 10 + at;
  const fired = fireScenarioEvents(n, S("od"));
  ok(n.fired[0] === 1, "it fires at its time");
  ok(fired.length === 1 && n.log.at(-1)?.text === fired[0].text && n.vomited === 1, "what it says is logged and what it sets is set");
  const again = n.log.length;
  fireScenarioEvents(n, S("od"));
  ok(n.log.length === again, "it fires once");
  ok(fireScenarioEvents(call({ onSceneAt: null, t: 999 }), S("od")).length === 0, "nothing before arrival");

  // A crit event also goes on the on-screen alert queue; a quiet one does not.
  const fake = { events: [{ at: 5, fire: () => ({ kind: "crit", text: "She vomits.", set: { vomited: 1 } }) },
    { at: 5, fire: () => ({ kind: "beat", text: "The dog barks." }) }, { at: 5, fire: () => null }] };
  const m = call({ t: 20 });
  const out = fireScenarioEvents(m, fake);
  ok(out.length === 2 && m.vomited === 1, "a fired event can set state", JSON.stringify(out));
  ok((m.eventAlertQueue ?? []).length === 1 && m.eventAlertQueue[0].text === "She vomits.", "only the crit one is alerted");
  ok(m.fired[2] === 1 && m.log.length === 2, "an event that returns nothing is spent and silent");
}

// ── The 2D game runs this module, not a second copy ───────────────────────
{
  const app = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");
  const loop = readFileSync(new URL("../call/gameLoop.js", import.meta.url), "utf8");
  ok(loop.includes("hazardTick(n, S);") && loop.includes("if (laypersonHandoffTick(n)) return handoffResolve(n);") && loop.includes("fireScenarioEvents(n, S);"),
    "the shared game loop calls the three in the old order");
  ok(app.includes("tickGame") && !app.includes("n.hazardEventRolled=1") && !app.includes("scenEvt_") && !loop.includes("n.hazardEventRolled=1") && !loop.includes("scenEvt_"),
    "App.jsx runs the shared loop and keeps no copy of the rules");
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
