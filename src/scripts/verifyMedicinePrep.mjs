// verifyMedicinePrep.mjs: preparing an injectable medicine properly (W261). Pure: no browser.
//   node src/scripts/verifyMedicinePrep.mjs
// Rules in src/sim3d/call/medicinePrep.js, with the shift score's med-fault cost in
// src/sim3d/shift/shiftScore.js.
import { createMedicinePrep, PREP_MEDS, NO_AIR_MULT, SEALED_AMPULE, PREP_FAULTS, NEEDLES } from "../sim3d/call/medicinePrep.js";
import { rateCall, MED_PREP_COST } from "../sim3d/shift/shiftScore.js";

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log("FAIL", msg); } };

const epi = PREP_MEDS.find((m) => m.id === "epiIM");
const gluc = PREP_MEDS.find((m) => m.id === "glucagonIM");
ok(epi?.container === "ampule" && gluc?.container === "vial", "epinephrine is an ampule, glucagon is a vial");
ok(NEEDLES.includes("filter") && NEEDLES.includes("blunt") && NEEDLES.includes("regular"), "the tray has filter, blunt and regular needles");

// An ampule must be broken first: a draw from a sealed ampule fails, says why and draws nothing.
const p = createMedicinePrep();
const sealedDraw = p.draw("epiIM", { needle: "filter" });
ok(!sealedDraw.ok && !sealedDraw.drew && sealedDraw.why === SEALED_AMPULE, "drawing from a sealed ampule fails and says why");
ok(p.state.epiIM.drawn === false, "no medicine was drawn from the sealed ampule");
ok(p.give("epiIM").labelled === false, "the syringe is still empty and unlabelled");
ok(p.breakAmpule("epiIM").ok, "breaking the ampule works");
ok(!p.breakAmpule("epiIM").ok, "breaking it twice is refused");
ok(!p.breakAmpule("glucagonIM").ok, "a vial cannot be broken like an ampule");

// Filter and blunt needles are right for an ampule; a regular needle draws but records a fault.
const pFilter = createMedicinePrep(); pFilter.breakAmpule("epiIM");
const drawFilter = pFilter.draw("epiIM", { needle: "filter" });
ok(drawFilter.ok && drawFilter.fault === null && drawFilter.slow === 1, "a filter needle draws cleanly from an ampule");
const pBlunt = createMedicinePrep(); pBlunt.breakAmpule("epiIM");
const drawBlunt = pBlunt.draw("epiIM", { needle: "blunt" });
ok(drawBlunt.ok && drawBlunt.fault === null, "a blunt fill needle draws cleanly from an ampule");
const pReg = createMedicinePrep(); pReg.breakAmpule("epiIM");
const drawReg = pReg.draw("epiIM", { needle: "regular" });
ok(drawReg.ok && drawReg.drew && drawReg.fault === PREP_FAULTS.regularNeedle, "a regular needle draws but records a fault");

// Labelling: the name in the syringe, then giving is clean; unlabelled giving records a fault.
ok(!pFilter.give("epiIM").labelled && pFilter.give("epiIM").fault === PREP_FAULTS.unlabelled, "giving an unlabelled syringe records a fault");
ok(!pFilter.label("epiIM", "glucagon").ok, "the wrong medicine name is refused");
ok(!pFilter.label("glucagonIM", "glucagon").ok, "labeling an undrawn syringe is refused");
ok(pFilter.label("epiIM", "epinephrine").ok, "labeling with the medicine name works");
ok(pFilter.give("epiIM").labelled && pFilter.give("epiIM").fault === null, "giving a labelled syringe is clean");

// A vial primed with air draws normally; without air the draw takes much longer.
const pVial = createMedicinePrep();
ok(!pVial.injectAir("epiIM").ok, "an ampule has no stopper to inject air through");
const noAir = pVial.draw("glucagonIM", { needle: "blunt" });
ok(noAir.ok && noAir.slow === NO_AIR_MULT && NO_AIR_MULT > 1, "an unprimed vial draw takes much longer");
const pAir = createMedicinePrep();
ok(pAir.injectAir("glucagonIM").ok, "injecting air into the vial works");
ok(!pAir.injectAir("glucagonIM").ok, "priming twice is refused");
const withAir = pAir.draw("glucagonIM", { needle: "blunt" });
ok(withAir.ok && withAir.slow === 1, "a primed vial draws in the normal time");

// The fault costs care points in the existing shift score, and a clean call is not marked.
const base = { scen: "od", title: "Maria Lopez", complaint: "found unresponsive", kind: "ems", impression: "opioid", correct: true,
  died: false, vitals: { hr: 88, sbp: 128, spo2: 97, rr: 16, rhythm: "sinus" }, measured: ["pr", "bp", "spo2"],
  handoff: true, findings: 4, treatments: ["naloxone"], radio: { score: 100, via: "typed" }, chart: { score: 100 } };
const clean = rateCall(base);
const faulted = rateCall({ ...base, medFaults: [PREP_FAULTS.regularNeedle] });
const labelled = rateCall({ ...base, medFaults: [PREP_FAULTS.unlabelled] });
ok(clean.practice === 100 && clean.gaps.length === 0, "a clean call with no medicine fault is not marked down");
ok(clean.practice - faulted.practice === MED_PREP_COST, "a regular-needle fault costs the care axis its set cost");
ok(clean.practice - labelled.practice === MED_PREP_COST, "an unlabelled syringe fault costs the care axis its set cost");
ok(faulted.gaps.some((g) => g.includes("medicine preparation fault")), "the fault is named in the call's gaps");
ok(rateCall({ ...base, medFaults: [PREP_FAULTS.regularNeedle, PREP_FAULTS.unlabelled] }).practice < faulted.practice, "two faults cost more than one");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
