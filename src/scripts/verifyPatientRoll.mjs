// verifyPatientRoll.mjs: a lying patient turns about the spine the way the code decides (W077).
// Run: node src/scripts/verifyPatientRoll.mjs
import { readFileSync } from "node:fs";
import {
  ROLL_RAD, rollSign, rollTarget, approach, quatAxis, quatMul, bodyRollQuat,
  lyingQuat, rotateVec, rollLift,
} from "../sim3d/people/rollPose.js";

let pass = 0, fail = 0;
const failures = [];
const ok = (cond, name, detail = "") => {
  cond ? pass++ : fail++;
  if (!cond) { failures.push(`${name}${detail ? ` -- ${detail}` : ""}`); console.log(`  FAIL ${name} ${detail}`); }
  else console.log(`  PASS ${name}`);
};
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const near = (a, b, tol = 1e-5) => Math.abs(a - b) <= tol;
const arrNear = (a, b, tol = 1e-5) => a.every((v, i) => near(v, b[i], tol));

console.log("[WHICH WAY THE CODE DECIDES]");
ok(rollSign("left") === 1 && rollSign("right") === -1 && rollSign("supine") === 0, "left roll is positive, right roll is negative, flat is zero");
ok(rollTarget(1, "left") === 1 && rollTarget(1, "right") === -1 && rollTarget(0.4, "left") === 0.4, "target roll follows the chosen side and lean");
ok(near(ROLL_RAD, Math.PI / 2), "a full roll is a quarter turn");
ok(arrNear(bodyRollQuat(ROLL_RAD), quatAxis(0, 1, 0, -ROLL_RAD)), "the roll is about the body's own long axis, before the lying pitch");

console.log("\n[AXIS AND DIRECTION]");
const yaw = 0.7;
// The patient's head-to-toe axis is local +Y; the face and left side are local -Z and +X.
const head0 = rotateVec(lyingQuat(yaw, 0), [0, 1, 0]);
const face0 = rotateVec(lyingQuat(yaw, 0), [0, 0, -1]);
const left0 = rotateVec(lyingQuat(yaw, 0), [1, 0, 0]);
ok(face0[1] > 0.99, "flat on the back, the face points up", JSON.stringify(face0));
const headL = rotateVec(lyingQuat(yaw, ROLL_RAD), [0, 1, 0]);
const headR = rotateVec(lyingQuat(yaw, -ROLL_RAD), [0, 1, 0]);
ok(arrNear(headL, head0) && arrNear(headR, head0), "rolling about the spine does not swing the head-to-toe axis", `${headL} / ${headR}`);
ok(near(head0[1], 0, 1e-6) && head0[0] > 0.5 && head0[2] > 0.5, "the spine stays horizontal and keeps the chosen heading");
const faceL = rotateVec(lyingQuat(0, ROLL_RAD), [0, 0, -1]);
const faceR = rotateVec(lyingQuat(0, -ROLL_RAD), [0, 0, -1]);
ok(faceL[0] > 0.99 && faceR[0] < -0.99, "left and right rolls turn the face opposite ways", `${faceL} / ${faceR}`);
const sideL = rotateVec(lyingQuat(0, ROLL_RAD), [1, 0, 0]);
const sideR = rotateVec(lyingQuat(0, -ROLL_RAD), [1, 0, 0]);
ok(sideL[1] < -0.99 && sideR[1] > 0.99, "a left roll puts the left shoulder down; a right roll puts the right shoulder down");
// Head and limbs are children of the root, so they follow the same rigid rotation.
const limb0 = rotateVec(lyingQuat(yaw, 0), [0.2, 0.4, 0]);
const limbL = rotateVec(lyingQuat(yaw, ROLL_RAD), [0.2, 0.4, 0]);
ok(near(Math.hypot(...limbL), Math.hypot(...limb0), 1e-6) && !arrNear(limbL, limb0), "a limb point turns with the body, not on its own");
ok(arrNear(rotateVec(quatMul(lyingQuat(0, 0), bodyRollQuat(ROLL_RAD)), [0, 0, -1]), faceL), "the root quaternion is base lying pose times the local roll");
ok(near(rollLift(0, 0.09, 0.2), 0) && rollLift(ROLL_RAD, 0.09, 0.2) > 0.1, "a side-lying body sits a little higher than flat");

console.log("\n[SMOOTH, NOT A SNAP]");
ok(approach(0, 1, 6, 1 / 60) > 0 && approach(0, 1, 6, 1 / 60) < 0.2, "one frame of a roll moves only part of the way");
let k = 0;
for (let i = 0; i < 180; i++) k = approach(k, 1, 6, 1 / 60);
ok(near(k, 1, 0.01) && k < 1, "the body settles smoothly to the side");
let mid = 0;
for (let i = 0; i < 18; i++) mid = approach(mid, -1, 6, 1 / 60);
ok(mid < 0 && mid > -0.95, "changing sides passes smoothly through the middle");

console.log("\n[WIRING]");
const animSrc = read("../sim3d/people/peopleAnim.js");
const callSrc = read("../sim3d/game/call3d.js");
const examSrc = read("../sim3d/call/exam.js");
const uiSrc = read("../sim3d/call/sceneUi.js");
const placeSrc = read("../sim3d/world/places/placeScene.js");
ok(animSrc.includes("roll.baseQ.multiply(new Quaternion(q[0], q[1], q[2], q[3]))") && animSrc.includes("approach(roll.k, want, 6, dt)"),
  "peopleAnim applies the smoothed local roll to the root quaternion");
ok(!animSrc.includes("patient.root.rotation.y = roll.base"), "peopleAnim no longer yaws the lying body sideways");
ok(callSrc.includes("lyingQuat(walkUp.rotY + at.yaw, rollAngle)") && callSrc.includes("root.position.y += rollLift") && !callSrc.includes("rotation.set(q.lying ? Math.PI / 2 : 0"),
  "walk-up placement uses the same local roll quaternion and height");
ok(callSrc.includes("setOnCot") && callSrc.includes("lyingQuat(0, rollAngle)"), "cot placement uses the same roll equation");
ok(examSrc.includes("get rollSide()") && examSrc.includes("rollSide = posture === \"bedRight\" ? \"right\" : \"left\""),
  "the two-rescuer logroll records the side it turns the patient onto");
ok(uiSrc.includes("const examSide = exam.rolled ? exam.rollSide : null") && uiSrc.includes("lean = roll ? from + (to - from) * roll.done : (examSide ? 1 : from)"),
  "sceneUi publishes the exam's held roll side and lean to the body animation");
ok(placeSrc.includes("Quaternion.RotationAxis(Vector3.Up(), -roll)") && placeSrc.includes("SIDE_HALF - BODY_HALF"),
  "placeScene's known-good lying roll formula is unchanged");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log(failures.map((f) => `  - ${f}`).join("\n")); process.exit(1); }
