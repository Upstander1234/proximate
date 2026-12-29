// verifyCompressions3d.mjs: your own compressions and a partner who keeps compressing between
// shocks, driven against the real engine with no scene. Run: node src/scripts/verifyCompressions3d.mjs
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { createCardiac } from "../sim3d/call/cardiac.js";
import { createCompressions } from "../sim3d/call/compressions.js";
import { createPartner } from "../call/partner.js";
import { createMonitorLogic } from "../sim3d/equipment/monitorLogic.js";
import { ANALYZE_S, CHARGE_S } from "../sim3d/equipment/cardiacLogic.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); }
};

function rig(scen) {
  const rt = createPatientRuntime(scen);
  rt.arrive();
  const logic = createMonitorLogic({ rng: () => 0.5 });
  let t = 0;
  const lines = [], events = [];
  const partner = createPartner({ state: rt.state, name: "Sam", rng: () => 0.99 });
  const cpr = createCompressions({ runtime: rt, now: () => t, record: (kind, x) => events.push({ kind, ...x }), note: (s) => lines.push(s) });
  const sceneUi = { hands: {}, bagging: false, cpr, handsOff() { cpr.stop(); }, offChest: (o) => cpr.stop(o) };
  const cardiac = createCardiac({ monitor: { logic }, runtime: rt, sceneUi, partner, events, say: (s) => lines.push(s), now: () => t });
  const step = () => {
    t += 0.1; rt.update(0.1); cpr.update();
    const r = partner.tick(0.1, true); if (r) lines.push(r.say);
    cardiac.update(); logic.tick(t, 0.1, rt.vitals, {});
  };
  const run = (s) => { for (let i = 0; i < Math.round(s * 10); i++) step(); };
  /** Push at 100 a minute for s seconds, held 0.3 s (6 cm, less when tired). */
  const push = (s) => { for (let i = 0; i < Math.round(s / 0.6); i++) { cpr.down(); run(0.3); cpr.up(); run(0.3); } };
  const until = (cond, max) => { for (let i = 0; i < max && !cond(); i++) run(1); return cond(); };
  const active = () => rt.patient.cprActive || 0;
  return { rt, logic, cardiac, partner, cpr, lines, events, run, push, until, active };
}
const arrested = () => { const r = rig("respArrest"); r.until(() => r.rt.vitals.rhythm === "VF", 900); return r; };

// ---- your own --------------------------------------------------------------------------------
{
  const r = rig("respArrest");
  ok("refused while there is a pulse", !r.cpr.start() && !r.cpr.on, r.lines.at(-1));
}
{
  const r = arrested();
  ok("starts in arrest", r.cpr.start(), r.lines.at(-1));
  r.run(1);
  ok("hands resting on the chest pump nothing", r.active() < 0.05, r.active());
  r.push(36);
  ok("pushing moves blood", r.active() > 0.3, r.active());
  ok("the quality reaches the engine", r.rt.patient.cprQuality > 0.6, r.rt.patient.cprQuality);
  r.push(60);
  ok("you tire", r.cpr.stamina < 60, r.cpr.stamina);
  r.run(30);
  ok("stopping to rest stops the flow", r.active() < 0.2, r.active());
  r.cpr.stop({ end: true }); r.run(40);
  ok("Stop compressions ends them", r.active() < 0.1 && !r.rt.state.doses.some((d) => d.id === "cpr"), r.active());
}

// ---- the partner keeps going between shocks ---------------------------------------------------
{
  const r = arrested();
  r.partner.order("cpr"); r.run(0.5);
  ok("the partner is on the chest at once", r.partner.compressing, `${r.lines.at(-1)}`);
  r.run(20);
  ok("and moves blood", r.active() > 0.3, `${r.active()} ${r.lines.at(-1)}`);
  r.run(300);
  ok("and still is five minutes later", r.partner.compressing && r.active() > 0.3, r.active());

  r.logic.power(true); r.cardiac.padsOn("al"); r.cardiac.analyze(); r.run(1);
  ok("off the chest while the AED analyzes", !r.partner.compressing && !!r.partner.job);
  r.run(ANALYZE_S);
  ok("analysis finishes with no motion", !r.lines.some((l) => l.includes("Motion detected")));
  if (r.cardiac.device.state.charge) {
    r.run(CHARGE_S + 0.5);
    ok("still off while the AED charge waits", !r.partner.compressing);
    ok("shocks", r.cardiac.shock());
    ok("nobody touching at the shock", !r.events.some((e) => e.kind === "safety"));
    ok("back on the chest after the shock", r.partner.compressing && r.lines.some((l) => l.includes("Back on the chest")));
  } else {
    ok("back on the chest after no shock advised", r.partner.compressing);
  }
}
{
  const r = arrested();
  r.partner.order("cpr"); r.run(2);
  r.logic.power(true); r.cardiac.padsOn("al");
  r.cardiac.energy(200); r.cardiac.charge(); r.run(1);
  ok("pushes on while a manual charge builds", r.partner.compressing);
  r.run(CHARGE_S); r.cardiac.clear(); r.run(0.5);
  ok("Clear takes the hands off", !r.partner.compressing);
  r.cardiac.shock(); r.run(0.5);
  ok("resumes after the manual shock", r.partner.compressing);
  r.cardiac.clear(); r.run(12);
  ok("resumes by themselves when Clear leads to no shock", r.partner.compressing);
  r.partner.cancel(); r.run(40);
  ok("told to stop", !r.partner.job && r.active() < 0.1, r.active());
}

// ---- taking over ------------------------------------------------------------------------------
{
  const r = arrested();
  r.cpr.onStart = () => r.partner.cancel();
  r.partner.order("cpr"); r.run(2);
  ok("you take over from the partner", r.cpr.start() && !r.partner.job, r.lines.at(-1));
  r.push(12);
  ok("your compressions count", r.active() > 0.3, r.active());
  ok("the partner can take back", !r.partner.refusal("cpr"), r.partner.refusal("cpr"));
  r.partner.order("cpr"); r.partner.tick(0.1, true);
  r.cpr.stop({ quiet: true }); r.run(20);
  ok("handover keeps the compressions going", r.partner.compressing && r.active() > 0.3, `${r.active()} ${r.lines.at(-1)}`);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
