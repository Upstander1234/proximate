// verifyTraumaRules.mjs: the hands-on trauma rules (src/sim3d/trauma/rules.js) in plain node, and
// that the procedures they lead to still stop the bleeding on a real case.
//   node tools/browser/verifyTraumaRules.mjs
import { bleedingWounds, packable, createHold, createPacking, pushesToFill, createTourniquet, splintable, createSplint, createSeal, sealable, createCut, cuttable, FIRM } from "../../src/sim3d/trauma/rules.js";
import { giveDose } from "../../src/physiology.js";
import { createPatientRuntime } from "../../src/sim3d/call/patientRuntime.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const rt = createPatientRuntime("fall");
rt.arrive();
const wounds = bleedingWounds(rt.patient._conditions);
const at = (loc) => wounds.find((w) => w.loc === loc);
check("the fall has bleeding wounds on the thigh, chest and scalp", ["legR", "torso", "head"].every(at), wounds.map((w) => w.loc).join());
check("the chest wound is on the left, as written", at("torso")?.side === "left");
check("only the thigh takes packing", packable(at("legR")) && !packable(at("torso")) && !packable(at("head")));
check("a case with no wounds offers nothing", bleedingWounds(createPatientRuntime("od").patient._conditions).length === 0);

const h = createHold(12);
for (let i = 0; i < 100; i++) h.update(0.1, { on: true, pressing: FIRM - 0.1 });
check("a light hand never finishes", !h.done && h.held === 0);
for (let i = 0; i < 100; i++) h.update(0.1, { on: true, pressing: 1 });
for (let i = 0; i < 30; i++) h.update(0.1, { on: false, pressing: 0 });
check("letting go loses the clot", h.held === 0 && !h.done);
let fired = 0;
for (let i = 0; i < 130; i++) if (h.update(0.1, { on: true, pressing: 1 })) fired++;
check("held without a break it finishes, once", h.done && fired === 1);

const p = createPacking(at("legR"));
check("a push beside the wound puts nothing in", !p.push(0.05) && p.fill === 0);
let n = 0;
while (!p.full && n < 50) { p.push(0); n++; }
check("the open fracture takes its full count of pushes", n === pushesToFill(at("legR")) && p.full, `${n}`);
check("a full wound takes no more", !p.push(0));

for (const id of ["directPressure", "pack"]) {
  const r = createPatientRuntime("fall");
  r.arrive();
  for (let i = 0; i < 100; i++) r.update(0.1);
  const before = r.patient.activeBleedRate;
  r.give(id);
  for (let i = 0; i < 50; i++) r.update(0.1);
  check(`${id} slows the bleeding in the engine`, r.patient.activeBleedRate < before, `${before} to ${r.patient.activeBleedRate}`);
}
// Circles of the mouse, `turns` of them.
const circles = (t, turns) => { for (let a = 0; a <= turns * 2 * Math.PI + 1e-9; a += Math.PI / 16) t.wind(10 * Math.cos(a), 10 * Math.sin(a)); };
const put = (d, pull, turns) => { const t = createTourniquet(); t.wrap(d, 0.24); t.pull(pull); t.grab(); circles(t, turns); return t; };
let q = put(0.1, 400, 1.5);
check("a tight strap high above the wound closes in a turn and a half", q.occluding);
q.release();
check("let go along the limb, the rod clips", q.locked && q.occluding);
q = put(0.1, 400, 1.25);
q.release();
check("let go across the limb, it spins back and bleeds again", !q.locked && q.angle === 0 && !q.occluding);
check("a slack strap runs the rod out first", !put(0.1, 0, 4).occluding);
check("below the wound does nothing", !put(-0.08, 400, 2).occluding);
check("over the wound does nothing", !put(0.01, 400, 2).occluding);
q = createTourniquet(); q.wrap(0.1, 0.24); q.pull(400); q.grab();
for (let i = 0; i < 200; i++) q.wind(i % 2 ? 10 : -10, 0);
check("sawing back and forth winds nothing", q.angle === 0, `${q.angle}`);

const r = createPatientRuntime("fall");
r.arrive();
for (let i = 0; i < 100; i++) r.update(0.1);
const b0 = r.patient.activeBleedRate;
giveDose(r.state, { id: "tq", at: r.state.t, location: "legR" });
for (let i = 0; i < 50; i++) r.update(0.1);
check("a tourniquet stops that limb's bleeding and no other", r.patient.activeBleedRate < b0 && r.patient.activeBleedRate > 0, `${b0} to ${r.patient.activeBleedRate}`);
const fall = createPatientRuntime("fall"), ankle = createPatientRuntime("minorSprain");
const limbs = (r) => splintable(r.patient._conditions, r.scenario.S.condition).map((l) => l.loc).join();
check("the open fracture and the sprained ankle want splinting", limbs(fall) === "legR" && limbs(ankle) === "ankleR", `${limbs(fall)} / ${limbs(ankle)}`);
check("an overdose has nothing to splint", limbs(createPatientRuntime("od")) === "");
const tied = (at, spots) => { const s = createSplint(0.9); s.lay(at); for (const [d, px] of spots) { const t = s.tie(d); if (t) s.pull(t, px); } return s; };
check("laid over the injury and tied snugly above and below, it holds", tied(0, [[0.15, 160], [-0.15, 160]]).holds);
check("tied on one side only, it does not", !tied(0, [[0.15, 160]]).holds);
check("tied slack, it does not", !tied(0, [[0.15, 40], [-0.15, 40]]).holds);
check("a tie cutting off the limb does not count", !tied(0, [[0.15, 160], [-0.15, 160], [0.25, 260]]).holds);
check("laid short of the injury, it does not", !tied(0.4, [[0.15, 160], [0.0, 160], [-0.04, 160]]).holds);
const chest = createPatientRuntime("openPneumothorax");
chest.arrive();
check("an open chest wound takes a seal, a thigh wound does not", bleedingWounds(chest.patient._conditions).some(sealable) && !sealable(at("legR")));
const lay = (wipe, off, exhaling) => { const s = createSeal(); s.wipe(wipe); return s.lay({ off, exhaling }); };
check("a seal stays on a wiped hole as the chest falls", lay(0.3, 0.01, true) === "sealed");
check("on wet skin it slides", lay(0.05, 0.01, true) === "wet");
check("off the hole it does not cover it", lay(0.3, 0.09, true) === "off");
check("laid on a breath in it traps air", lay(0.3, 0.01, false) === "air");
chest.give("chestSeal");
for (let i = 0; i < 100; i++) chest.update(0.1);
check("the 2D procedure seals the chest", chest.patient.chestSealApplied === true);
const snipped = (spots) => { const c = createCut(0.2); for (const [at_, off] of spots) c.push(at_, off); return c; };
const run = Array.from({ length: 12 }, (_, i) => [(i + 1) * 0.02, 0]);
check("shears pushed up the line cut it through", snipped(run).done);
check("jumping ahead of the slit cuts nothing", snipped([[0.15, 0]]).at === 0);
check("wandering off the line cuts nothing", snipped(run.map(([a]) => [a, 0.08])).at === 0);
check("a chest and a thigh can be cut open, a scalp cannot", cuttable(at("torso")) && cuttable(at("legR")) && !cuttable(at("head")));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
