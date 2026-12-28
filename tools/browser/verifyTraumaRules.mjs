// verifyTraumaRules.mjs: the hands-on trauma rules (src/sim3d/trauma/rules.js) in plain node, and
// that the procedures they lead to still stop the bleeding on a real case.
//   node tools/browser/verifyTraumaRules.mjs
import { bleedingWounds, packable, createHold, createPacking, pushesToFill, FIRM } from "../../src/sim3d/trauma/rules.js";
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
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
