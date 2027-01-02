// verifyGameLoop.mjs: the shared game loop module (src/call/gameLoop.js) used by the 2D app
// and the 3D call runtimes. Pure node, no engine import.
//   node src/scripts/verifyGameLoop.mjs
import { readFileSync } from "node:fs";
import { LIVE_PHASES, STEP_S, runFixedSteps, loopBlocked, tickGame } from "../call/gameLoop.js";

let pass = 0, fail = 0;
const ok = (name, cond, info = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${info ? ` (${info})` : ""}`); } };
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

// The fixed-step helper behaves exactly like the inline while loop it replaces.
{
  let acc = 0.37, ref = 0.37, ran = 0, refRan = 0;
  for (const dt of [0.05, 0.09, 0.01, 0.2, 0.03, 0.06, 0.1]) {
    acc = runFixedSteps(acc + dt, STEP_S, () => ran++);
    ref += dt;
    while (ref >= STEP_S) { ref -= STEP_S; refRan++; }
  }
  ok("runFixedSteps matches the while loop", ran === refRan && acc === ref, `${ran}/${refRan} ${acc}/${ref}`);
  ok("the shared step is 0.1 s", STEP_S === 0.1);
  let called = 0;
  ok("an empty accumulator runs nothing", runFixedSteps(0.05, STEP_S, () => called++) === 0.05 && called === 0);
}

// The loop guard holds outside live phases, behind a modal, and under a 3D view before arrival.
{
  const base = { phase: "scene", micnOpen: false, loadOpen: false, settingsOpen: false, confirmDeath: false,
    achievementsOpen: false, relationshipsOpen: false, ch1TutorialActive: false };
  const unitScreenShows = () => false;
  ok("live phases are the four call phases", LIVE_PHASES.join(",") === "scene,transport,response,approach");
  ok("a live scene runs", !loopBlocked(base, { unitScreenShows }));
  ok("a paused phase holds", loopBlocked({ ...base, phase: "cat" }, { unitScreenShows }));
  ok("a modal holds", loopBlocked({ ...base, settingsOpen: true }, { unitScreenShows }));
  ok("a unit screen holds", loopBlocked(base, { unitScreenShows: () => true }));
  ok("a 3D view holds response before the crew arrive", loopBlocked({ ...base, phase: "response" }, { unitScreenShows, call3d: true }));
  ok("a 3D view does not hold once they arrive", !loopBlocked({ ...base, phase: "response" }, { unitScreenShows, call3d: true, arrived: true }));
  ok("a 3D view does not hold a plain scene", !loopBlocked(base, { unitScreenShows, call3d: true }));
}

// The tick advances the clock, moves response to approach, and approach to scene.
{
  const ctx = {
    unitScreenShows: () => false, call3d: false, arrived: false,
    scenOf: () => ({ impression: "Found down.", bystanders: "A friend.", limit: 300 }),
    travelTimes: () => ({ drive: 1, need: 2 }),
    physio: (n) => { n.patient = { consciousness: "alert", seizing: false }; return {}; },
  };
  let s = { phase: "response", t: 0, speed: 1, log: [], fired: {} };
  s = tickGame(s, ctx);
  ok("a response tick adds one fixed step", Math.abs(s.t - 0.1) < 1e-9 && s.phase === "response", `t ${s.t}`);
  ctx.travelTimes = () => ({ drive: 0.05, need: 0.05 });
  s = tickGame(s, ctx);
  ok("response turns into approach at the drive time", s.phase === "approach", s.phase);
  s = tickGame(s, ctx);
  ok("approach turns into scene at the need time", s.phase === "scene" && s.onSceneAt === s.t, `${s.phase} ${s.onSceneAt}`);
  ok("arrival seeds the visible-event flags and the scene log", s._seizingFlag === false && s._unresponsiveFlag === false && s.log.length === 3);
  const held = { phase: "cat", t: 5 };
  ok("a held state comes back unchanged", tickGame(held, ctx) === held);
}

// App and the 3D runtimes both import the shared loop module.
{
  const app = src("App.jsx");
  ok("App imports tickGame and loopBlocked", /import \{ loopBlocked, tickGame \} from "\.\/call\/gameLoop\.js"/.test(app));
  ok("App calls tickGame for its interval", app.includes("tickGame(s,{"));
  ok("App keeps no inline tick guard or rule copy", !app.includes('const live=["scene","transport"') && !app.includes("fireScenarioEvents(n,S);") && !app.includes("unitArrivalsTick(n,physio"));
  const patient = src("sim3d/call/patientRuntime.js");
  ok("the 3D patient runtime imports the shared fixed step", patient.includes("STEP_S, runFixedSteps") && patient.includes("../call/gameLoop.js") && !patient.includes("const STEP = 0.1"));
  const runtime = src("call/callRuntime.js");
  ok("the 3D call runtime imports the shared fixed step", runtime.includes("STEP_S, runFixedSteps") && runtime.includes("./gameLoop.js") && !runtime.includes("const STEP = 0.1"));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
