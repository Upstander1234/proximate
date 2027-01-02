// verifyPatientComfort.mjs: positions a patient takes and holds on their own, from existing state
// and case data (call/patientComfort.js), the 3D pose layer, the ring wiring, and the care-point
// rule. Pure and source text only, no protected imports.
import { readFileSync } from "node:fs";
import { COMFORT_POSITIONS, LIE_FLAT_AT, selfPosition, askLieFlat, workWithPosition, positionLine, positionStart, hurtAreas, createPatientComfort } from "../sim3d/call/patientComfort.js";
import { patientPose, bodyState, LYING_POSES } from "../sim3d/people/pose.js";
import { rateCall, PATIENT_ACTION_COST } from "../sim3d/shift/shiftScore.js";

let pass = 0, fail = 0;
const ok = (cond, what, detail = "") => { if (cond) pass++; else { fail++; console.log("FAIL", what, detail); } };
const noDash = (s) => !String(s).includes("\u2014");

// ---- which position, from case data and state -------------------------------
ok(selfPosition({ complaint: "belly pain and vomiting", posture: "sofaLie", conscious: "awake" }) === "kneesUp", "sore belly takes knees drawn up");
ok(selfPosition({ painAt: "abdomen", complaint: "abdominal pain, will not say why", posture: "chairSit" }) === "kneesUp", "abdominal pain from staging takes knees drawn up");
ok(selfPosition({ complaint: "fell, right arm hurts", posture: "supine" }) === "cradleArmR", "hurt right arm is cradled");
ok(selfPosition({ complaint: "left wrist injury", posture: "floorSit" }) === "cradleArmL", "hurt left wrist is cradled");
ok(selfPosition({ complaint: "long-standing low back pain, worse today", posture: "sofaSit" }) === "refuseFlat", "back pain while sitting refuses to lie flat");
ok(selfPosition({ complaint: "back pain", posture: "supine" }) === "curledSide", "back pain while lying curls on the side");
ok(selfPosition({ complaint: "short of breath, cannot lie flat", posture: "bedSit" }) === "refuseFlat", "cannot lie flat while sitting");
ok(selfPosition({ complaint: "belly pain", posture: "bed", conscious: "coma" }) === null, "unresponsive patient does not hold a position");
ok(selfPosition({ complaint: "routine check", posture: "bedSit" }) === null, "no pain and no case data gives no position");
ok(selfPosition({ complaint: "fell, arm hurts", posture: "supine", conscious: "confused" }) === "cradleArmR", "confused patient can still hold a position");
ok(COMFORT_POSITIONS.curledSide.posture === "curledLeft" && COMFORT_POSITIONS.curledSide.position === "left", "curled on the side uses the existing side posture and position");
ok(LYING_POSES.has("curledLeft"), "curled side is a lying posture");
for (const id of Object.keys(COMFORT_POSITIONS)) {
  ok(noDash(COMFORT_POSITIONS[id].start) && noDash(COMFORT_POSITIONS[id].askOk) && noDash(COMFORT_POSITIONS[id].askNo)
    && noDash(COMFORT_POSITIONS[id].askNoLine) && noDash(COMFORT_POSITIONS[id].work), `${id}: player-facing text has no em dash`);
}

// ---- asking them to lie flat -------------------------------------------------
ok(askLieFlat({ position: "refuseFlat", cooperation: 1, relationship: 1, reassured: 5 }).ok === false, "refusing to lie flat keeps refusing");
const low = askLieFlat({ position: "kneesUp", cooperation: 0.4, relationship: 0 });
const high = askLieFlat({ position: "kneesUp", cooperation: 0.9, relationship: 0 });
ok(!low.ok && high.ok, "knees drawn up: low cooperation refused, high cooperation lies flat");
ok(askLieFlat({ position: "kneesUp", cooperation: 0.55, relationship: 0 }).ok === false
  && askLieFlat({ position: "kneesUp", cooperation: 0.55, relationship: 0, reassured: 1 }).ok === true, "reassurance and relationship move the same cooperation score");
ok(askLieFlat({ position: null }).ok === true, "no position, nothing to refuse");
ok(noDash(low.action) && noDash(low.line) && noDash(high.action) && noDash(high.line), "lie-flat lines have no em dash");
ok(LIE_FLAT_AT > 0.5 && LIE_FLAT_AT < 0.9, "lie-flat threshold is a gameplay number");
const ww = workWithPosition("kneesUp");
ok(/work around/i.test(ww.action) && ww.cooperation > 0 && noDash(ww.action), "working around the position is an action and raises cooperation");

// ---- running record and care points -----------------------------------------
{
  const c = createPatientComfort();
  ok(!c.active && c.summary.unresolved === 0, "nothing on record before the patient takes a position");
  ok(c.apply("refuseFlat", 10) && c.apply("kneesUp", 11) === false, "the position applies once");
  ok(c.active && c.summary.unresolved === 1, "an unaddressed position stays unresolved on the record");
  const refused = c.askFlat({ cooperation: 0.9, relationship: 1 }, 12);
  ok(refused && !refused.ok && c.summary.refusedAsks === 1 && c.summary.unresolved === 1, "asking and being refused keeps it unresolved");
  const worked = c.workWith(13);
  ok(worked && c.workedWith && !c.active && c.summary.unresolved === 0 && c.summary.cooperation > 0, "working with it clears the unresolved count");
}
{
  const c = createPatientComfort();
  c.apply("cradleArmR", 10);
  const r = c.askFlat({ cooperation: 0.95, relationship: 0 }, 12);
  ok(r.ok && c.complied && !c.active && c.summary.unresolved === 0, "a patient who lies flat clears the unresolved count");
}
{
  const base = { hr: 88, sbp: 128, spo2: 97, rr: 16, rhythm: "sinus" };
  const call = (o = {}) => ({ scen: "x", title: "x", complaint: "x", kind: "ems", impression: "x", correct: true, died: false,
    vitals: base, measured: ["pr", "bp", "spo2"], handoff: true, findings: 4, radio: { score: 100 }, chart: { score: 100 }, ...o });
  const clean = rateCall(call());
  const ignored = rateCall(call({ patientComfort: { unresolved: 1 } }));
  ok(ignored.practice === clean.practice - PATIENT_ACTION_COST, "an ignored position costs the existing care points");
  ok(ignored.gaps.includes("the patient's own position was not worked with"), "the debrief names the ignored position");
  ok(rateCall(call({ patientComfort: { unresolved: 0 } })).practice === clean.practice, "a worked-with position costs nothing");
}

// ---- the 3D pose -------------------------------------------------------------
{
  const lvl = { out: 0, drowsy: 0, up: 0, retch: 0 };
  const flat = patientPose({ posture: "bed", levels: lvl });
  const knees = patientPose({ posture: "bed", levels: lvl, comfort: "kneesUp" });
  ok(knees.a.Thigh_R[0] < -1.2 && knees.a.Shin_R[0] > 1 && knees.a.Thigh_L[0] < -1.2, "knees drawn up: both hips and knees flexed");
  ok(Math.abs(flat.a.Thigh_R?.[0] ?? 0) < 0.05, "plain bed keeps the legs flat (two-sided)");
  ok(JSON.stringify(knees) !== JSON.stringify(flat), "the position is a real pose in the rig");
  const arm = patientPose({ posture: "bedSit", levels: lvl, comfort: "cradleArmR" });
  ok(JSON.stringify(arm.a.UpperArm_R) !== JSON.stringify(flat.a.UpperArm_R ?? arm.a.UpperArm_R) && Number.isFinite(arm.a.UpperArm_R[0]), "cradling arm moves the arm joints");
  const curled = patientPose({ posture: "curledLeft", levels: lvl });
  ok(curled.a.Thigh_R[0] < -1 && curled.a.Thigh_R[0] !== knees.a.Thigh_R[0] || curled.a.Shin_R[0] > 1, "curled side uses the existing curled pose");
  const coma = bodyState({ cons: "coma", pain: 9 });
  ok(JSON.stringify(patientPose({ posture: "bed", levels: { ...coma, out: 1 }, comfort: "kneesUp" })) === JSON.stringify(patientPose({ posture: "bed", levels: { ...coma, out: 1 }, comfort: "kneesUp" })), "pose is deterministic");
}

// ---- wiring -------------------------------------------------------------------
const call3d = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const sceneUi = readFileSync(new URL("../sim3d/call/sceneUi.js", import.meta.url), "utf8");
const peopleAnim = readFileSync(new URL("../sim3d/people/peopleAnim.js", import.meta.url), "utf8");
const runtimeSrc = readFileSync(new URL("../sim3d/call/patientRuntime.js", import.meta.url), "utf8");
ok(/selfPosition\(comfortInput\(\)\)/.test(call3d) && /applyComfortPosition\(\)/.test(call3d), "call3d works out and applies the position from case data");
ok(/Work around their position/.test(call3d) && /Ask \$\{pr\.obj\} to lie flat/.test(call3d), "ring offers working around it and asking them to lie flat");
ok(/patientComfort\.askFlat\(/.test(call3d) && /patientComfort\.workWith\(/.test(call3d) && /refusal\?\.reassure/.test(call3d), "asking and working around run through the rule and the existing reassure path");
ok(/patientComfort: patientComfort\?\.summary/.test(call3d) && /kind: "patientPosition"/.test(call3d), "the position goes on the call record and the call result");
ok(/pres\.comfort/.test(peopleAnim) && /comfort: pres\.comfort/.test(peopleAnim), "peopleAnim passes the held position to the pose");
ok(/comfort === "kneesUp"/.test(readFileSync(new URL("../sim3d/people/pose.js", import.meta.url), "utf8")), "pose knows the knees-up position");
ok(/setPosition\?\.\(pos\.position/.test(call3d) && /get patientOpen\(\)/.test(runtimeSrc), "curled side uses the existing position and the relationship standing is readable");
ok(/cooperationScore/.test(sceneUi) && /cooperation: sceneUi\?\.cooperationScore/.test(call3d), "asking to lie flat uses the existing patient cooperation score");
ok(hurtAreas({ complaint: "right arm injured" }).includes("armR") && hurtAreas({ complaint: "nothing" }).length === 0, "hurtAreas reads case text both ways");
ok(positionStart("kneesUp") && positionLine("refuseFlat") && noDash(positionStart("kneesUp")) && noDash(positionLine("refuseFlat")), "position text is plain and has no em dash");

console.log(`verifyPatientComfort: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
