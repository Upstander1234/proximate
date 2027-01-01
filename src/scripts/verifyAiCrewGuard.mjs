// verifyAiCrewGuard.mjs: AI crews assess and transport only. The guard fails if a treatment verb
// is added later, and the source wiring keeps other units out of treatment in the world and radio.
// Run: node src/scripts/verifyAiCrewGuard.mjs
import { readFileSync } from "node:fs";
import { TASKS } from "../gear.js";
import {
  AI_CREW_VERBS, AI_CREW_STEPS, TREATMENT_VERBS, guardAiCrewAction, isTreatmentVerb,
  isTreatmentTask, aiCrewAllowsTask, isAiCrewMember,
} from "../call/aiCrew.js";

let pass = 0, fail = 0;
const ok = (c, name, extra = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const throws = (fn) => { try { fn(); return false; } catch { return true; } };

// ---- the action list contains only assess and transport verbs -----------------------------------
ok(Array.isArray(AI_CREW_VERBS) && AI_CREW_VERBS.length > 0, "there is an explicit AI crew verb list");
ok(AI_CREW_VERBS.every((v) => !isTreatmentVerb(v)), "no treatment verb in the AI crew list", AI_CREW_VERBS.join(","));
for (const v of AI_CREW_VERBS) ok(guardAiCrewAction(v) === v, `allowed verb passes: ${v}`);
for (const v of TREATMENT_VERBS) ok(throws(() => guardAiCrewAction(v)), `treatment verb is refused: ${v}`);
for (const v of ["drug", "airway", "iv", "shock", "splint", "cpr", "bvm", "oxygen", "dose", "intubate"]) {
  ok(throws(() => guardAiCrewAction(v)), `a treatment verb added later fails the guard: ${v}`);
}
ok(throws(() => guardAiCrewAction("treat")) && throws(() => guardAiCrewAction("splinting")),
  "treat and splinting are refused");
ok(throws(() => guardAiCrewAction("")), "an empty verb is refused");
ok(Array.isArray(AI_CREW_STEPS) && AI_CREW_STEPS.every((s) => AI_CREW_VERBS.includes(s)),
  "the radio crew step list is inside the allowed verbs");

// ---- every real task is either assessment or refused as treatment -------------------------------
const treatmentTasks = TASKS.filter(isTreatmentTask);
const assessTasks = TASKS.filter(aiCrewAllowsTask);
ok(treatmentTasks.length > 0 && assessTasks.length > 0, "real tasks split into treatment and assessment");
for (const t of treatmentTasks) {
  ok(!aiCrewAllowsTask(t), `AI crew cannot do treatment task: ${t.id}`);
  ok(!assessTasks.includes(t), `treatment task is not in the allowed list: ${t.id}`);
}
for (const t of assessTasks) {
  ok(!t.dose && !t.ivAttempt && !t.tqAttempt && !t.neoAction && !t.applyPads,
    `allowed task has no treatment field: ${t.id}`);
}
ok(isTreatmentTask({ id: "epiArrest", dose: "epiIV" }) && isTreatmentTask({ id: "tq", tqAttempt: 1 }),
  "drug and tourniquet tasks count as treatment");
ok(aiCrewAllowsTask({ id: "vitals", vitals: 1 }) && aiCrewAllowsTask({ id: "assessPupils", assessId: "pupils" }),
  "vitals and a pupil check are assessment");

// ---- the world crews are held to it, and the partner is not an AI crew --------------------------
ok(isAiCrewMember({ id: "amb1_0", unitId: "amb1", level: "emt" }) && !isAiCrewMember({ id: "partner", level: "emt" }),
  "other units' crews are AI crews; the player's partner is not");
const autonomy = read("../call/crewAutonomy.js");
ok(/isAiCrewMember/.test(autonomy) && /aiCrewAllowsTask/.test(autonomy) && /isTreatmentTask/.test(autonomy),
  "crewAutonomy filters AI crew hands to assessment tasks");
ok(/Dispatch, send the treating crew/.test(autonomy) && /I can assess and transport/.test(autonomy),
  "an AI crew says what it found and asks dispatch for the treating unit");
const arrivals = read("../call/unitArrivals.js");
ok(/isTreatmentTask/.test(arrivals) && /We can assess and transport, but not/.test(arrivals),
  "a pre-assigned treatment to an arriving AI crew is handed back to dispatch");
const radio = read("../dispatch/radio/index.js");
ok(/guardAiCrewAction\("assess"\)/.test(radio) && /guardAiCrewAction\("transport"\)/.test(radio)
  && /guardAiCrewAction\("handoff"\)/.test(radio) && /AI_CREW_STEPS/.test(radio),
  "the radio AI crews run their assess/transport steps through the guard");
ok(!/src\/physio|physiology\.js/.test(read("../call/aiCrew.js")), "no physiology in the guard");

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
