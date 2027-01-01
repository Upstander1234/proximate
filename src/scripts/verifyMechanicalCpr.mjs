// verifyMechanicalCpr.mjs: mechanical CPR setup steps, pause counting and steady compressions (W254).
// node src/scripts/verifyMechanicalCpr.mjs
import { createMechanicalCpr, MECH_STEPS, LONG_PAUSE_S, MECH_REFRESH_S, MECH_QUALITY }
  from "../sim3d/call/mechanicalCpr.js";
import { callMoments } from "../sim3d/call/review.js";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };

const PR = { subj: "he", obj: "him", poss: "his", plural: false };

function rig({ position = "supine", refusal = null } = {}) {
  let t = 0;
  const r = {
    scenario: { pr: PR },
    position,
    patient: { cprQuality: 0.4 },
    state: { t: 0, doses: [] },
    log: [], events: [], given: [], dropped: [],
    setPosition(p, frac) { r.position = p; r.turned = { p, frac }; },
    give(id, amount) { r.given.push({ id, amount, t: r.state.t }); r.state.doses.push({ id, at: r.state.t }); },
    dropProc(id) { r.dropped.push(id); r.state.doses = r.state.doses.filter((d) => d.id !== id); },
  };
  const mech = createMechanicalCpr({
    runtime: r, now: () => t, canStart: () => (typeof refusal === "function" ? refusal(r) : refusal),
    record: (kind, extra) => r.events.push({ t, kind, ...extra }),
    note: (text) => r.log.push({ t, text }),
  });
  return { r, mech, at(sec) { t = sec; r.state.t = sec; } };
}

// ---- real step-by-step setup -------------------------------------------------------------------
{
  const { r, mech, at } = rig({ position: "left" });
  check("the steps are position, band, strap, start", MECH_STEPS.join(",") === "position,band,strap,start");
  check("nothing is running at first", !mech.running && mech.step === 0);
  const a0 = mech.actions();
  check("the ring offers positioning first", a0.length === 1 && a0[0].id === "mech_cpr_position" && /Position the patient/.test(a0[0].label), JSON.stringify(a0));
  check("the first step turns a side-lying patient flat", a0[0].run() === true && r.turned?.p === "supine" && mech.step === 1);
  at(1);
  const a1 = mech.actions();
  check("then the band and piston", a1[0].id === "mech_cpr_band" && /band/.test(a1[0].label) && a1[0].run() === true && mech.step === 2);
  const a2 = mech.actions();
  check("then the straps", a2[0].id === "mech_cpr_strap" && /Strap/.test(a2[0].label) && a2[0].run() === true && mech.step === 3 && mech.strapped);
  at(2);
  const a3 = mech.actions();
  check("then start", a3[0].id === "mech_cpr_start" && /Start/.test(a3[0].label));
  let started = 0; mech.onStart = () => { started++; };
  check("start runs the device", a3[0].run() === true && mech.running && started === 1);
  check("the device drives the engine's lucas procedure", r.given.some((g) => g.id === "lucas") && r.state.doses.some((d) => d.id === "lucas"));
  check("it sets compression quality and freshness", r.patient.cprQuality === MECH_QUALITY && r.patient._cprQualityAt === 2);
  check("the record carries the lucas procedure and its pause", r.events.some((e) => e.kind === "procedure" && e.id === "lucas" && e.pauseS === 2 && e.longPause === false));
  check("the ring then offers only stopping", mech.actions().length === 1 && mech.actions()[0].id === "mech_cpr_stop");
}

// ---- the pause is counted, and a long pause is noted -------------------------------------------
{
  const { r, mech, at } = rig();
  mech.next(); // position at t=0, pause begins
  at(4); mech.next(); // band
  at(8); mech.next(); // strap
  at(12); mech.update();
  check("a pause over the limit is noted in the call log once", r.log.filter((e) => /paused for 10 seconds/.test(e.text)).length === 1 && LONG_PAUSE_S === 10);
  const before = r.log.filter((e) => /paused for 10 seconds/.test(e.text)).length;
  at(13); mech.update();
  check("the long-pause log line is not repeated every frame", r.log.filter((e) => /paused for 10 seconds/.test(e.text)).length === before);
  at(16); mech.next(); // start
  const rec = r.events.find((e) => e.kind === "procedure" && e.id === "lucas");
  check("the record counts the full pause", rec && rec.pauseS === 16 && rec.longPause === true, JSON.stringify(rec));
  check("the start log says how long the pause was", r.log.some((e) => /paused for 16 seconds while the device went on/.test(e.text)));
  const lines = callMoments([{ t: 16, kind: "procedure", id: "lucas", pauseS: 16, longPause: true }], { pr: PR }).map((m) => m.text);
  check("the review says the device started and the pause was long", lines.some((x) => /mechanical CPR device/.test(x) && /paused for 16 seconds/.test(x) && /longer than 10 seconds/.test(x)), lines.join(" | "));
  const short = callMoments([{ t: 5, kind: "procedure", id: "lucas", pauseS: 2, longPause: false }], { pr: PR }).map((m) => m.text);
  check("a short pause is not called long", short.some((x) => /paused for 2 seconds/.test(x) && !/longer than 10 seconds/.test(x)), short.join(" | "));
  const none = callMoments([{ t: 5, kind: "procedure", id: "lucas", pauseS: 0, longPause: false }], { pr: PR }).map((m) => m.text);
  check("no pause is plainly no pause", none.some((x) => /Compressions were not paused\./.test(x)), none.join(" | "));
}

// ---- the device keeps the dose fresh and can be stopped ----------------------------------------
{
  const { r, mech, at } = rig();
  mech.next(); mech.next(); mech.next();
  at(100); mech.next();
  const n0 = r.given.filter((g) => g.id === "lucas").length;
  at(100 + MECH_REFRESH_S); mech.update();
  check("the dose is refreshed while it runs", r.given.filter((g) => g.id === "lucas").length === n0 + 1);
  r.state.doses = [];
  at(100 + MECH_REFRESH_S + 0.1); mech.update();
  check("a missing dose is put back at once", r.state.doses.some((d) => d.id === "lucas"));
  check("stopping drops the lucas procedure", mech.stop() === true && !mech.running && r.dropped.includes("lucas") && !r.state.doses.some((d) => d.id === "lucas"));
  check("stopping again does nothing", mech.stop() === false);
}

// ---- the same manual-compression gate blocks start ---------------------------------------------
{
  const { r, mech, at } = rig({ refusal: "You feel no carotid pulse." });
  mech.next(); at(1); mech.next(); at(2); mech.next(); at(3);
  const ok = mech.next();
  check("start is refused when manual compressions would be", ok === false && !mech.running && r.given.length === 0 && r.log.some((e) => /no carotid pulse/.test(e.text)));
  check("the device is still strapped and can start later", mech.strapped && mech.actions()[0].id === "mech_cpr_start");
}

// ---- wiring and protected files ----------------------------------------------------------------
{
  const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
  const mech = src("../sim3d/call/mechanicalCpr.js");
  check("the rule module has no physiology or drug/procedure import", !/physio|physiology|ecg|data\/drugs|data\/procedures/i.test(mech.replace(/\/\/.*$/gm, "")));
  const ui = src("../sim3d/call/sceneUi.js");
  check("sceneUi creates the device gated on the manual compression refusal", /createMechanicalCpr\(\{ runtime, now, record, note, canStart: \(\) => cpr\.refusal\(\) \}\)/.test(ui));
  check("sceneUi lists the device actions on the patient ring and updates it", /mech_cpr/.test(ui) && /mechanical\.actions\(\)/.test(ui) && /mechanical\.update\(\);/.test(ui));
  check("sceneUi stops the device on Clear", /handsOff\(\) \{ letGo\(true\); maskOff\(\); mechanical\.stop/.test(ui));
  const cardiac = src("../sim3d/call/cardiac.js");
  check("cardiac treats the device as motion and passes it to the CPR readout", /sceneUi\?\.mechanical\?\.running/.test(cardiac) && /device: deviceCpr/.test(cardiac));
  const feedback = src("../sim3d/call/cprFeedback.js");
  check("the CPR readout knows the device source", /source = "device"/.test(feedback) && /DEVICE_DEPTH_CM/.test(feedback));
  const call = src("../sim3d/game/call3d.js");
  check("call3d draws the device and hands over the partner's compressions", /createMechanicalCprView/.test(call) && /mechView\?\.sync/.test(call) && /sceneUi\.mechanical\.onStart/.test(call) && /partner\.cancel\(\)/.test(call));
  const review = src("../sim3d/call/review.js");
  check("review has a lucas sentence and the long pause wording", /e\.id === "lucas"/.test(review) && /longer than 10 seconds/.test(review));
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
