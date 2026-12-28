// verifyMedEd3d.mjs: every written case loads for the 3D call, stages somewhere in the flat and
// runs on the engine for two minutes on scene, with no browser.
import { loadScenario, CASES } from "../sim3d/call/scenario3d.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { walkUpPlan } from "../sim3d/world/walkUpPlan.js";
import { walkUpPosture } from "../sim3d/world/walkUpPosture.js";
import { PI } from "../gear.js";

const plan = walkUpPlan(5.5, 7, 3);
const failed = [];
const realError = console.error;
let engineErrors = 0;
console.error = (...a) => { engineErrors++; realError(...a); };
for (const key of CASES) {
  try {
    const before = engineErrors;
    const sc = loadScenario(key);
    if (!sc.staging.place) walkUpPosture(plan, sc.staging); // a place's own are verifyPlaces3d.mjs's
    const missing = (sc.S.imps ?? []).filter((c) => !PI[c]);
    if (missing.length) throw new Error(`unknown impression ${missing}`);
    const rt = createPatientRuntime(sc);
    rt.arrive();
    for (let t = 0; t < 120; t++) { rt.update(1); rt.takeEvents(); rt.takeChanges(); }
    rt.rouse(); rt.pupils(); rt.conclude(sc.S.imps?.[0]);
    if (engineErrors > before) throw new Error("the engine logged an error");
    if (!rt.patient) throw new Error("no patient");
  } catch (e) { failed.push(`${key}: ${e.message}`); }
}
console.log(failed.join("\n"));
console.log(`${CASES.length - failed.length} of ${CASES.length} cases load and run in the 3D call`);
process.exit(failed.length ? 1 : 0);
