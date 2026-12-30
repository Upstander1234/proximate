// verifyScenarioObjectives.mjs: scenario objectives with success/failure rules
// (scenarios/objectives.js), the end-of-call learning points built on them
// (education/learningPoints.js).
// Pure node: none of these modules import the engine.
//   node src/scripts/verifyScenarioObjectives.mjs
import { readFileSync } from "node:fs";
import { SCEN } from "../data/scenarios.js";
import { PI } from "../gear.js";
import {
  GENERIC_OBJECTIVES, SCENARIO_OBJECTIVES, objectivesFor, normalizeRecord, ruleHolds,
  objectiveStatus, evaluateObjectives, objectiveLines,
} from "../scenarios/objectives.js";
import {
  MAX_POINTS, learningPoints, reviewCall, reviewLines, shiftLearningLines, shiftLearningPoints,
} from "../education/learningPoints.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => {
  if (ok) pass++;
  else { fail++; console.log(`FAIL ${name}${extra !== "" ? `  ${extra}` : ""}`); }
};
const EM_DASH = /\u2014/;
const RULE_KEYS = new Set(["given", "givenAny", "givenNone", "measured", "measuredAny", "impressionIn", "impressionSet",
  "impressionCorrect", "minFindings", "alive", "deceased", "closedOnScene", "handoff", "radioAtLeast", "chartAtLeast", "noExposure"]);

// A call that met every generic objective, for an arbitrary scenario key.
const goodCall = (scen, over = {}) => ({
  scen, treatments: [], measured: ["pr", "bp", "spo2"], findings: 3, impression: null, correct: false,
  died: false, disposition: null, handoff: true, radio: { score: 80 }, chart: { score: 85 }, stuck: [], minutes: 9, ...over,
});
const odGood = (over = {}) => goodCall("od", { impression: "ODPO", correct: true, treatments: ["naloxone_in"], ...over });
const statusOf = (ev, id) => ev.items.find((o) => o.id === id)?.status;

// -- Objective data integrity --------------------------------------------------------------
{
  const all = [...GENERIC_OBJECTIVES, ...Object.values(SCENARIO_OBJECTIVES).flat()];
  const ids = all.map((o) => o.id);
  check("objective ids are unique", new Set(ids).size === ids.length);
  check("every objective has a kind, title and learning point",
    all.every((o) => (o.kind === "core" || o.kind === "optional") && o.title?.trim() && o.learning?.trim()));
  check("no em dash in any objective title or learning point", all.every((o) => !EM_DASH.test(o.title + o.learning)));
  check("every objective has a success rule", all.every((o) => o.success && typeof o.success === "object"));
  const unknownKeys = [];
  const flat = (o) => Object.keys({ ...(o.success ?? {}), ...(o.fail ?? {}), ...(o.skipWhen ?? {}) });
  for (const o of all) for (const k of flat(o)) if (!RULE_KEYS.has(k)) unknownKeys.push(`${o.id}:${k}`);
  check("every rule condition is one the evaluator knows", unknownKeys.length === 0, unknownKeys.join(", "));
  let throws = false;
  try { ruleHolds({ madeUp: 1 }, normalizeRecord({})); } catch { throws = true; }
  check("an unknown condition is a loud error, not a silent pass", throws);
  // A learning point on a core objective, and any failure rule only where three is an active harm to catch.
  check("only core and optional kinds exist", all.every((o) => ["core", "optional"].includes(o.kind)));

  const badKey = Object.keys(SCENARIO_OBJECTIVES).filter((k) => !SCEN[k]);
  check("every scenario with objectives is a written scenario", badKey.length === 0, badKey.join(", "));
  const badCode = [], badGiven = [];
  for (const [k, list] of Object.entries(SCENARIO_OBJECTIVES)) {
    for (const o of list) {
      for (const code of o.success?.impressionIn ?? []) {
        if (!PI[code]) badCode.push(`${o.id}:${code}`);
        if (!(SCEN[k].imps ?? []).includes(code)) badCode.push(`${o.id}:${code} not in ${k}.imps`);
      }
      for (const id of [].concat(o.success?.given ?? [], o.success?.givenAny ?? [], o.success?.givenNone ?? [], o.fail?.givenNone ?? [], o.fail?.givenAny ?? [])) {
        if (typeof id !== "string" || !id.trim() || id === "tablets") badGiven.push(`${o.id}:${id}`);
      }
    }
  }
  check("impression objectives name a real impression code this scenario offers", badCode.length === 0, badCode.join(", "));
  check("treatment ids are concrete ids (never the ambiguous tablets bucket)", badGiven.length === 0, badGiven.join(", "));
  check("objectivesFor appends the scenario's own to the generic ones",
    objectivesFor("od").length === GENERIC_OBJECTIVES.length + SCENARIO_OBJECTIVES.od.length
    && objectivesFor("notARealScenario").length === GENERIC_OBJECTIVES.length);
}

// -- Generic objectives, two-sided ---------------------------------------------------------
{
  const call = goodCall("benignFaint", { impression: "ALOC" });
  const ev = evaluateObjectives("benignFaint", call);
  check("a complete call passes every generic objective", ev.passed && ev.coreMet === 3 && ev.coreCount === 3 && ev.optionalMet === 3 && ev.optionalCount === 3,
    JSON.stringify({ passed: ev.passed, core: ev.coreMet, opt: ev.optionalMet }));
  check("it stays clean with no scenario-specific objectives", ev.passed && ev.core.every((o) => o.status === "met"));

  const one = (over) => evaluateObjectives("benignFaint", { ...call, ...over });
  check("no impression: the name-it objective is missed and the call fails", statusOf(one({ impression: null }), "name-it") === "missed" && !one({ impression: null }).passed);
  check("missing SpO2 alone misses vitals", statusOf(one({ measured: ["pr", "bp"] }), "vitals") === "missed"
    && statusOf(one({ measured: ["pr", "bp"] }), "name-it") === "met");
  check("no handoff misses the handoff objective", statusOf(one({ handoff: false }), "handoff") === "missed" && !one({ handoff: false }).passed);
  check("an exposure misses the optional safety objective but does not fail the call",
    statusOf(one({ stuck: [{ what: "needle", gloved: true }] }), "scene-safety") === "missed"
    && one({ stuck: [{ what: "needle", gloved: true }] }).passed);
  check("a short radio patch misses the optional radio objective only",
    statusOf(one({ radio: { score: 40 } }), "radio") === "missed" && one({ radio: { score: 40 } }).passed);
  check("no chart misses the optional chart objective only",
    statusOf(one({ chart: null }), "chart") === "missed" && one({ chart: null }).passed);

  const dead = evaluateObjectives("benignFaint", { ...call, disposition: "deceased", impression: "CANT" });
  check("a death on scene needs no transport objectives and needs no vitals",
    statusOf(dead, "vitals") === "not-applicable" && statusOf(dead, "handoff") === "not-applicable"
    && statusOf(dead, "radio") === "not-applicable" && statusOf(dead, "chart") === "not-applicable"
    && statusOf(dead, "name-it") === "met" && dead.passed && dead.coreCount === 1 && dead.optionalCount === 1,
    JSON.stringify(dead.items.map((o) => [o.id, o.status])));
  const refused = evaluateObjectives("benignFaint", { ...call, disposition: "refused", handoff: false, impression: "ALOC" });
  check("a refusal still asks for vitals and an impression, not a handoff",
    statusOf(refused, "vitals") === "met" && statusOf(refused, "handoff") === "not-applicable" && refused.passed);

  // Gaps in the result are tolerated and count as not done.
  const empty = evaluateObjectives("od", {});
  check("an empty result fails cleanly and does not throw", !empty.passed && empty.core.every((o) => o.status === "missed"));
  check("normalizeRecord tolerates junk fields", normalizeRecord({ treatments: "x", measured: null, stuck: 3, radio: {} }).exposures === 0);
  const lines = objectiveLines(ev);
  check("objective lines lead with the tally and mark each objective", lines[0].startsWith("Objectives: 3 of 3 core met, 3 of 3 optional") && lines.some((l) => l === "  Met: Name what you think it is"), lines[0]);
  check("a failed call says so in the tally line", objectiveLines(one({ handoff: false }))[0].includes("Some core objectives were not met"));
}

// -- Scenario objectives: success rules, failure rules, and their skips --------------------
{
  const ev = evaluateObjectives("od", odGood());
  check("od: naloxone, an accepted impression and the generic set all pass", ev.passed && ev.coreMet === 5 && ev.coreCount === 5
    && statusOf(ev, "od-naloxone") === "met" && statusOf(ev, "od-impression") === "met");
  const noNaloxone = evaluateObjectives("od", odGood({ treatments: [] }));
  check("od: no naloxone misses its core objective and fails the call", statusOf(noNaloxone, "od-naloxone") === "missed" && !noNaloxone.passed);
  check("od: bagging alone is not naloxone", statusOf(evaluateObjectives("od", odGood({ treatments: ["bvm"] })), "od-naloxone") === "missed");
  check("od: naloxone by another route counts", ["naloxone_in", "naloxone_im", "naloxone_iv"].every((id) =>
    statusOf(evaluateObjectives("od", odGood({ treatments: [id] })), "od-naloxone") === "met"));
  check("od: RARF is accepted as well as ODPO", statusOf(evaluateObjectives("od", odGood({ impression: "RARF" })), "od-impression") === "met");
  check("od: an impression the scenario does not accept is missed", statusOf(evaluateObjectives("od", odGood({ impression: "ALOC" })), "od-impression") === "missed");
  check("od: a perfect call has no learning points", reviewCall(odGood()).learning.length === 0);

  const anaph = (over) => evaluateObjectives("anaph", goodCall("anaph", { impression: "ANPH", correct: true, ...over }));
  check("anaph: epinephrine meets the core objective", statusOf(anaph({ treatments: ["epiAuto"] }), "anaph-epinephrine") === "met" && anaph({ treatments: ["epiAuto"] }).passed);
  check("anaph: no epinephrine and alive is missed, not failed", statusOf(anaph({}), "anaph-epinephrine") === "missed");
  check("anaph: no epinephrine and dead is failed", statusOf(anaph({ died: true }), "anaph-epinephrine") === "failed" && !anaph({ died: true }).passed);
  check("anaph: a wrong impression is missed", statusOf(anaph({ treatments: ["epiAuto"], impression: "ALRX" }), "anaph-impression") === "missed");

  const fbao = (over) => evaluateObjectives("fbao", goodCall("fbao", { impression: "CHOK", correct: true, ...over }));
  check("fbao: chest compressions meet the core objective", statusOf(fbao({ treatments: ["cpr"] }), "fbao-cpr") === "met" && fbao({ treatments: ["cpr"] }).passed);
  check("fbao: no compressions and dead is failed; alive is missed", statusOf(fbao({ died: true }), "fbao-cpr") === "failed" && statusOf(fbao({}), "fbao-cpr") === "missed");
  check("choking40: the same rule under its own key", statusOf(evaluateObjectives("choking40", goodCall("choking40", { impression: "CHOK", treatments: ["cpr"] })), "choking40-cpr") === "met"
    && statusOf(evaluateObjectives("choking40", goodCall("choking40", { impression: "CHOK", died: true })), "choking40-cpr") === "failed");

  const chest = (over) => evaluateObjectives("chest", goodCall("chest", { impression: "CPSC", correct: true, ...over }));
  check("chest: withholding nitro is met", statusOf(chest({}), "chest-no-nitro") === "met" && chest({}).passed);
  check("chest: giving nitro is failed (by spray or by hand)", ["nitro", "nitroOwn"].every((id) =>
    statusOf(chest({ treatments: [id] }), "chest-no-nitro") === "failed" && !chest({ treatments: [id] }).passed));
  check("chest: calling it a STEMI misses the impression objective", statusOf(chest({ impression: "CPMI" }), "chest-impression") === "missed");

  const pe = (over) => evaluateObjectives("pe", goodCall("pe", { impression: "RDOT", correct: true, ...over }));
  check("pe: nitro is failed, none is met", statusOf(pe({ treatments: ["nitro"] }), "pe-no-nitro") === "failed" && pe({}).passed);
  check("pe: STEMI misses the RDOT objective", statusOf(pe({ impression: "CPMI" }), "pe-impression") === "missed");

  const ami = (over) => evaluateObjectives("ami", goodCall("ami", { impression: "CPMI", correct: true, ...over }));
  check("ami: aspirin is a core objective; the tablets bucket does not count", statusOf(ami({ treatments: ["aspirin"] }), "ami-aspirin") === "met"
    && statusOf(ami({ treatments: ["tablets"] }), "ami-aspirin") === "missed");
  check("ami: nitroglycerin is optional and never fails the call", statusOf(ami({ treatments: ["aspirin"] }), "ami-nitro") === "missed"
    && ami({ treatments: ["aspirin"] }).passed && statusOf(ami({ treatments: ["aspirin", "nitro"] }), "ami-nitro") === "met");

  const septic = (over) => evaluateObjectives("septicShock", goodCall("septicShock", { impression: "SEPS", ...over }));
  check("septicShock: saline or Plasma-Lyte meets the fluid objective", ["saline", "plasmalyte"].every((id) => statusOf(septic({ treatments: [id] }), "septic-fluids") === "met"));
  check("septicShock: no fluid misses the core objective; a pressor is optional", statusOf(septic({ treatments: ["norepi"] }), "septic-fluids") === "missed"
    && statusOf(septic({ treatments: ["norepi"] }), "septic-pressor") === "met" && !septic({ treatments: ["norepi"] }).passed);

  const as = evaluateObjectives("aorticStenosis", goodCall("aorticStenosis", { impression: "CPMI" }));
  check("aorticStenosis: nitro is failed, none is met", statusOf(as, "as-no-nitro") === "met" && as.passed
    && statusOf(evaluateObjectives("aorticStenosis", goodCall("aorticStenosis", { impression: "CPMI", treatments: ["nitro"] })), "as-no-nitro") === "failed");
  const pvc = (t) => evaluateObjectives("prematureVentricularContractions", goodCall("prematureVentricularContractions", { impression: "DYSR", treatments: t }));
  check("PVCs: amiodarone or lidocaine is failed, none is met", statusOf(pvc([]), "pvc-no-antiarrhythmic") === "met"
    && statusOf(pvc(["amiodarone"]), "pvc-no-antiarrhythmic") === "failed" && statusOf(pvc(["lidocaine"]), "pvc-no-antiarrhythmic") === "failed");
  const hypo = (t) => evaluateObjectives("hyponatremia", goodCall("hyponatremia", { impression: "ALOC", treatments: t }));
  check("hyponatremia: IV fluid is failed, none is met", statusOf(hypo([]), "hyponatremia-no-fluids") === "met"
    && statusOf(hypo(["saline"]), "hyponatremia-no-fluids") === "failed" && statusOf(hypo(["plasmalyte"]), "hyponatremia-no-fluids") === "failed");
  // A conditional fail only fires when its whole rule holds: epinephrine given after a death is not a failure of that objective.
  check("a failure rule with two conditions needs both", objectiveStatus(objectivesFor("anaph").find((o) => o.id === "anaph-epinephrine"), normalizeRecord({ scen: "anaph", treatments: ["epiIM"], died: true })) === "met");
}

// -- Learning points (education/learningPoints.js) -----------------------------------------
{
  const missing = reviewCall(odGood({ treatments: [], measured: ["pr"] }));
  check("a missed objective becomes a learning point", missing.learning.length === 2
    && missing.learning.some((l) => l.id === "od-naloxone") && missing.learning.some((l) => l.id === "vitals"));
  check("learning points carry the objective's own learning text",
    missing.learning.find((l) => l.id === "od-naloxone").text === objectivesFor("od").find((o) => o.id === "od-naloxone").learning);
  check("met objectives are listed as strengths, optional ones first",
    reviewCall(odGood()).strengths[0] === "Call the hospital ahead with a full patch" && reviewCall(odGood()).strengths.includes("Give naloxone"));

  const deadAnaph = reviewCall(goodCall("anaph", { impression: "ANPH", died: true, measured: [], handoff: false }));
  check("a failed objective is the first learning point", deadAnaph.learning[0].id === "anaph-epinephrine" && deadAnaph.learning[0].status === "failed",
    deadAnaph.learning.map((l) => `${l.id}:${l.status}`).join(","));
  check("learning points are capped", learningPoints(evaluateObjectives("od", {})).length === MAX_POINTS);

  const lines = reviewLines(odGood());
  check("a clean call's review lines still name the objectives and say so",
    lines.some((l) => l.startsWith("Objectives: 5 of 5 core met, 3 of 3 optional")) && lines.includes("- Every objective was met on this call. Keep the same standard on the next one."));
  const bad = reviewLines(odGood({ treatments: [] }));
  check("a call with a gap lists it under learning points", bad.includes("Learning points:")
    && bad.some((l) => l.startsWith("- Ventilate first if breathing is inadequate.")));

  const shift = [odGood({ treatments: [] }), odGood({ treatments: [] }), goodCall("benignFaint", { impression: "ALOC" })];
  const pts = shiftLearningPoints(shift);
  check("the shift's recurring learning point counts the calls that raised it", pts[0]?.count === 2
    && pts[0].text.startsWith("Ventilate first if breathing is inadequate."), JSON.stringify(pts[0]));
  const shiftLines = shiftLearningLines(shift);
  check("the end-of-shift lines name the count", shiftLines.includes("- Ventilate first if breathing is inadequate. Naloxone is titrated to breathing, not to the pupils. (2 of 3 calls)"),
    shiftLines.join(" | "));
  check("no calls, no shift learning lines", shiftLearningLines([]).length === 0);
  check("a clean shift says every objective was met", shiftLearningLines([odGood()]).at(-1) === "- Every objective was met this shift.");

  const panel = readFileSync(new URL("../sim3d/shift/shiftPanel.js", import.meta.url), "utf8");
  check("the between-call panel draws the objectives and learning points", panel.includes("reviewLines(result)") && panel.includes("shiftLearningLines(results)"));
  check("a story review stays free of grades and objective tallies", /result\.review !== "story"[\s\S]{0,900}reviewLines\(result\)/.test(panel));
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
