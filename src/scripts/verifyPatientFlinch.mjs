// verifyPatientFlinch.mjs: flinching, groaning and pulling away when a hurt part is touched or
// moved (call/patientFlinch.js), the 3D pose, the exam-timer slowdown and the scene wiring.
// Pure and source text only, no protected imports.
import { readFileSync } from "node:fs";
import { flinchFor, hurtAreas, areaForAction, slowFactor, FLINCH_SLOW, PAIN_WINCE, PAIN_FLINCH, PAIN_PULL, FLINCH_LINE } from "../sim3d/call/patientFlinch.js";
import { patientPose } from "../sim3d/people/pose.js";

let pass = 0, fail = 0;
const ok = (cond, what, detail = "") => { if (cond) pass++; else { fail++; console.log("FAIL", what, detail); } };
const noDash = (s) => !String(s).includes("\u2014");

// ---- hurt areas from existing injury and pain data ---------------------------
ok(hurtAreas({ painAt: "abdomen" }).includes("abdo"), "staging abdomen pain is a hurt belly");
ok(hurtAreas({ complaint: "sudden severe groin pain" }).includes("abdo"), "groin pain is a hurt belly");
ok(hurtAreas({ complaint: "fell, right arm is swollen" }).join() === "armR", "right arm injury is only the right arm");
ok(hurtAreas({ complaint: "left leg burn" }).join() === "legL", "left leg burn is only the left leg");
ok(hurtAreas({ complaint: "generic arm injury" }).sort().join() === "armL,armR", "an unsided arm injury marks both arms");
ok(hurtAreas({ wounds: { legL: 0.4 } }).includes("legL"), "a wound location is a hurt area");
ok(hurtAreas({ complaint: "nausea", painAt: null }).length === 0, "no injury data means no hurt areas");

// ---- the reaction rule -------------------------------------------------------
const armHurt = ["armR"], belly = ["abdo"], back = ["back"];
const none = flinchFor({ area: "legL", hurt: armHurt, pain: 9 });
ok(none.react === "none" && !none.interrupt && none.slow === 0, "touching a part that does not hurt gives no reaction");
ok(flinchFor({ area: "armR", hurt: armHurt, pain: 9, awake: false }).react === "none", "an unresponsive patient does not flinch");
const wince = flinchFor({ area: "armR", hurt: armHurt, pain: PAIN_WINCE, sensitivity: 1 });
ok(wince.react === "wince" && wince.strength > 0 && wince.strength < 0.5 && !wince.interrupt && wince.slow === 0, "low pain is a wince with no slowdown");
const flinch = flinchFor({ area: "armR", hurt: armHurt, pain: PAIN_FLINCH, sensitivity: 1 });
ok(flinch.react === "flinch" && flinch.slow === FLINCH_SLOW && !flinch.interrupt, "moderate pain on the arm flinches and slows the act");
const groan = flinchFor({ area: "abdo", hurt: belly, pain: 5, sensitivity: 1 });
ok(groan.react === "groan" && groan.slow > 0 && !groan.interrupt, "moderate belly pain is a groan and a slowdown");
const pull = flinchFor({ area: "armR", hurt: armHurt, pain: PAIN_PULL, sensitivity: 1 });
ok(pull.react === "pullAway" && pull.interrupt && pull.strength === 1, "high pain pulls the arm away and interrupts");
ok(flinchFor({ area: "back", hurt: back, pain: 8 }).interrupt, "high back pain interrupts too");
ok(flinchFor({ area: "armR", hurt: armHurt, pain: 3, sensitivity: 1 }).react === "wince"
  && flinchFor({ area: "armR", hurt: armHurt, pain: 3, sensitivity: 1.4 }).react === "flinch", "higher pain sensitivity raises the reaction");
ok(flinchFor({ area: "armR", hurt: armHurt, pain: 0 }).react === "wince", "a case-declared hurt area counts even at a low pain score");
ok(slowFactor(flinch) === 1 + FLINCH_SLOW && slowFactor(none) === 1 && slowFactor(null) === 1, "slow factor is one plus the rule's slowdown");
for (const [react, line] of Object.entries(FLINCH_LINE)) {
  ok(noDash(line), `${react}: short line has no em dash`);
  ok(noDash(flinchFor({ area: "abdo", hurt: belly, pain: react === "wince" ? 2 : react === "groan" ? 5 : 8 }).action), `${react}: action text has no em dash`);
}
ok(flinchFor({ area: "armR", hurt: armHurt, pain: 8 }).line === FLINCH_LINE.pullAway, "pull away carries its short line");

// ---- which area an act works on ----------------------------------------------
ok(areaForAction("sweep_abdo") === "abdo" && areaForAction("sweep_armR") === "armR" && areaForAction("sweep_legL") === "legL", "survey steps map to their body area");
ok(areaForAction("lung_RLA") === "chest" && areaForAction("heart_left") === "chest" && areaForAction("fast_arms") === "armR", "chest and stroke steps map to their area");
ok(areaForAction("iv_armR_20") === "armR" && areaForAction("io_legL") === "legL" && areaForAction("im") === "legR" && areaForAction("gluc") === "armR", "limb procedures map to their limb");
ok(areaForAction("pupils") === null && areaForAction("bvm") === null, "steps on no hurt area map to nothing");

// ---- the 3D pose -------------------------------------------------------------
{
  const lvl = { out: 0, drowsy: 0, up: 0, retch: 0 };
  const rest = patientPose({ posture: "bedSit", levels: lvl });
  const arm = patientPose({ posture: "bedSit", levels: lvl, flinch: { part: "armR", k: 1, react: "flinch" } });
  const belly = patientPose({ posture: "bedSit", levels: lvl, flinch: { part: "abdo", k: 1, react: "groan" } });
  ok(JSON.stringify(arm) !== JSON.stringify(rest) && JSON.stringify(belly) !== JSON.stringify(rest), "flinch and groan are real poses");
  ok(belly.a.Spine[0] > (rest.a.Spine?.[0] ?? 0) + 0.2, "belly flinch curls the trunk over the belly");
  ok(arm.a.UpperArm_R.some((v, i) => Math.abs(v - rest.a.UpperArm_R[i]) > 0.1), "arm flinch moves the hurt arm");
  const leg = patientPose({ posture: "bed", levels: lvl, flinch: { part: "legR", k: 1, react: "flinch" } });
  const legRest = patientPose({ posture: "bed", levels: lvl });
  ok(leg.a.Thigh_R[0] < (legRest.a.Thigh_R?.[0] ?? 0) - 0.3, "leg flinch withdraws the leg");
  ok(JSON.stringify(patientPose({ posture: "bedSit", levels: lvl, flinch: { part: "head", k: 0.5, react: "wince" } })) !== JSON.stringify(rest), "head wince moves the head");
}

// ---- wiring -------------------------------------------------------------------
const sceneUi = readFileSync(new URL("../sim3d/call/sceneUi.js", import.meta.url), "utf8");
const call3d = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const peopleAnim = readFileSync(new URL("../sim3d/people/peopleAnim.js", import.meta.url), "utf8");
const runtimeSrc = readFileSync(new URL("../sim3d/call/patientRuntime.js", import.meta.url), "utf8");
const examTime = readFileSync(new URL("../sim3d/call/examTime.js", import.meta.url), "utf8");
ok(/flinchFor\(\{ area, hurt: caseHurt\(\)/.test(sceneUi) && /runtime\.pres\.flinch = r\.strength/.test(sceneUi), "sceneUi reads the rule and drives the body's flinch");
ok(/record\("patientFlinch"/.test(sceneUi), "the flinch goes on the call record");
ok(/if \(!fearGate\("needle"\)\) return; if \(!flinchAllows\("armR"\)\) return;/.test(sceneUi) && /flinchAllows\("legR"\)/.test(sceneUi), "needle procedures stop when the patient pulls the part away");
ok(/flinchAt\("armR"\); putCuff/.test(sceneUi), "the partner putting a cuff on the arm can make the patient flinch");
ok(/const f = sceneUi\?\.flinchArea\?\.\(id\)/.test(call3d) && /if \(f\?\.interrupt\) return "refused"/.test(call3d) && /slowFactor\(f\)/.test(call3d), "the exam timer interrupts or slows the act through the flinch rule");
ok(/takes\(id, fn, onDone = null, slow = 1\)/.test(examTime) && /s \* k/.test(examTime), "exam timer supports an act that takes longer");
ok(/pres\.flinch = Math\.max\(0, \(pres\.flinch \?\? 0\) - dt \* 2\.2\)/.test(runtimeSrc), "the flinch fades over a short time");
ok(/pres\.flinch > 0\.001/.test(peopleAnim) && /flinch, fear/.test(peopleAnim), "peopleAnim passes the flinch and fear to the pose");
ok(/flinch && flinch\.k > 0\.001/.test(readFileSync(new URL("../sim3d/people/pose.js", import.meta.url), "utf8")), "pose implements the flinch layer");

console.log(`verifyPatientFlinch: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
