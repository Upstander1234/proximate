// The station call board's cases: a built case survives the trip through its key, and the 3D call's
// patient is the one built. Run: node src/scripts/verifyCallBoard.mjs
import { SCEN } from "../data/scenarios.js";
import { customKey, customParams, conditionGroups, drawCase } from "../sim3d/call/customCase.js";
import { loadScenario } from "../sim3d/call/scenario3d.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { CONDITION_LIST } from "../data/customScenario.js";
import { CONDITION_TAXONOMY } from "../data/conditionTaxonomy.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const picks = { conditions: ["opioidOD", "diabetesT2"], age: 58, gender: "male" };
const key = customKey(picks);
check("a built case round-trips", JSON.stringify(customParams(key)) === JSON.stringify(picks), key);
check("a written case is not a built one", customParams("od") === null);
check("a key with no known condition is refused", customParams("custom:nothing|40|female") === null);
// A condition with no place in the taxonomy is not offered. Only these two, which cannot be built.
check("every condition is classified but the one that cannot be built",
  CONDITION_LIST.filter((k) => !CONDITION_TAXONOMY[k]).sort().join() === "neonatalSepsis");
check("the picker lists every classified condition once",
  conditionGroups().flatMap((g) => g.keys).sort().join() === CONDITION_LIST.filter((k) => CONDITION_TAXONOMY[k]).sort().join());

const sc = loadScenario(key);
check("it loads as a 3D scenario", sc.sex === "male" && sc.age === 58 && sc.staging.posture === "supine", JSON.stringify(sc.staging));

const run = (k) => { const rt = createPatientRuntime(loadScenario(k)); for (let i = 0; i < 600; i++) rt.update(0.1); return rt.vitals; };
const dead = CONDITION_LIST.filter((k) => CONDITION_TAXONOMY[k]).filter((k) => {
  try { const v = run(customKey({ conditions: [k], age: 40, gender: "female" })); return !Number.isFinite(v.hr) || !Number.isFinite(v.rr); }
  catch { return true; }
});
check("every offered condition runs a minute as a built case", !dead.length, dead.join());
const od = run(customKey({ conditions: ["opioidOD"], age: 30, gender: "female" })), well = run("baseline");
check("the built overdose breathes slower than a healthy adult", od.rr < well.rr - 2, `rr ${od.rr} vs ${well.rr}`);

const burnKey = customKey({ conditions: ["thermalBurn"], age: 40, gender: "male", burn: 60 });
check("a burned area round-trips", customParams(burnKey)?.burn === 60, burnKey);
check("no burned area on a case without a burn", !("burn" in customParams(key)) && loadScenario(key).S?.patient?.burnTbsaFraction === undefined);
const burned = (burn) => {
  const rt = createPatientRuntime(loadScenario(customKey({ conditions: ["thermalBurn"], age: 40, gender: "male", burn })));
  for (let i = 0; i < 6000; i++) rt.update(0.1);
  return rt.patient;
};
const big = burned(60), small = burned(10);
check("the chosen area reaches the patient", big.burnTbsaFraction === 0.6 && small.burnTbsaFraction === 0.1, `${big.burnTbsaFraction} ${small.burnTbsaFraction}`);
check("a large burn leaks and a small one does not", big.capillaryLeak > 0.05 && (small.capillaryLeak || 0) < 0.01, `${big.capillaryLeak} vs ${small.capillaryLeak}`);

for (const kind of ["any", "medical", "trauma"]) {
  const k = drawCase(kind);
  check(`a random ${kind} case is a written one`, !!SCEN[k] && k !== "baseline" && (kind === "any" || SCEN[k].cat === kind), k);
}
const trauma = Object.keys(SCEN).filter((k) => SCEN[k].cat === "trauma");
check("none twice until all are run", drawCase("trauma", new Set(trauma.slice(1))) === trauma[0]);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
