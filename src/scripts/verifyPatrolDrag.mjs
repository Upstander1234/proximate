// The heat stroke collapse: real PATROL officers walk up and kneel, and the drag
// grips with the hands and slides the patient loosely. Pure Node.
// Run: node src/scripts/verifyPatrolDrag.mjs
import { readFileSync } from "node:fs";
import { createBystander, PATROL_ETA_S } from "../sim3d/call/bystander.js";
import { patrolPlan, patrolOfficerState, patrolPlace, patrolOfficerPose, patrolApproachS, PATROL_KNEEL_OFFSET_M } from "../sim3d/call/patrolWalkUp.js";
import { dragHandSites, dragLimpWeight, dragPatientPose } from "../sim3d/call/dragPose.js";
import { createLimpState, observeLimp } from "../sim3d/people/limp.js";
import { basePose, KNEEL_S } from "../sim3d/people/pose.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };

const patient = { root: { position: { x: 0, z: 0 } } }, me = { x: 1, z: 0 }, notes = [];
const b = createBystander({ patient, shade: { x: 0, z: -2 }, you: () => me, pronouns: { obj: "him", subj: "he" }, note: (t) => notes.push(t), moved: () => {} });
b.update(0);
ok(!b.dragActive && b.calledAt == null && b.arrivedAt == null, "nothing moving before the actions");
b.entries(false, true).find((e) => e.id === "call911").run();
ok(b.calledAt === 0, "the call time is visible to the scene");
b.entries(false, true).find((e) => e.id === "moveToShade").run();
b.update(1);
ok(b.dragActive && b.dragEffort >= 0.65 && b.dragEffort <= 1, "the drag shows active grip effort while moving");
b.update(10);
ok(!b.dragActive, "the grip ends when the drag ends");
b.update(PATROL_ETA_S);
ok(b.arrivedAt === PATROL_ETA_S, "PATROL arrival time is recorded");

const plan = patrolPlan({ patient: { x: 0, z: 0 }, from: { x: 1, z: 0 } });
ok(plan.length === 2, "two PATROL officers walk up");
ok(plan.every((o) => Math.abs(o.start.x - 7) < 1e-9), "both start seven metres out");
ok(plan.some((o) => o.target.z > 0) && plan.some((o) => o.target.z < 0) && plan.every((o) => Math.abs(Math.abs(o.target.z) - PATROL_KNEEL_OFFSET_M) < 1e-9), "they kneel on the two sides of the patient");
ok(plan.every((o) => o.approachS === patrolApproachS() && o.approachS > 4 && o.approachS < 6), "the walk takes about five seconds at walking pace");

const approachS = plan[0].approachS;
const before = patrolOfficerState(PATROL_ETA_S - approachS - 0.1, 0, { eta: PATROL_ETA_S, approachS });
const walking = patrolOfficerState(PATROL_ETA_S - approachS / 2, 0, { eta: PATROL_ETA_S, approachS });
const arriving = patrolOfficerState(PATROL_ETA_S, 0, { eta: PATROL_ETA_S, approachS });
const kneeling = patrolOfficerState(PATROL_ETA_S + 1.2, 0, { eta: PATROL_ETA_S, approachS });
const handover = patrolOfficerState(PATROL_ETA_S + KNEEL_S + 0.1, 0, { eta: PATROL_ETA_S, approachS });
ok(!before.visible && before.phase === "waiting", "officers are hidden until they start walking");
ok(walking.visible && walking.phase === "walking" && walking.walk > 0 && walking.walk < 1, "officers are visibly walking in before arrival");
ok(arriving.phase === "kneeling" && arriving.kneel === 0, "officers start kneeling on arrival");
ok(kneeling.phase === "kneeling" && kneeling.kneel > 0 && kneeling.kneel < 1, "the kneel blends over time");
ok(handover.phase === "handover" && handover.kneel === 1, "officers are down beside the patient");
const p0 = patrolPlace(plan[0], walking), p1 = patrolPlace(plan[0], kneeling);
ok(p0.x > p1.x && Math.abs(p1.z - plan[0].target.z) < 1e-9, "walking place moves toward the patient, then stays beside them");

const walkPose = patrolOfficerPose(1, walking, plan[0]);
const kneelPose = patrolOfficerPose(1, kneeling, plan[0]);
ok(walkPose.a.Thigh_L && kneelPose.a.Thigh_L && JSON.stringify(walkPose.a.Thigh_L) !== JSON.stringify(kneelPose.a.Thigh_L), "walk and kneel use the existing pose shapes and differ");
ok(JSON.stringify(patrolOfficerPose(1, handover, plan[0]).a.Spine) !== JSON.stringify(patrolOfficerPose(1, before, plan[0]).a.Spine) || kneelPose.hips[2] > 0.2, "the kneel pose is a real half kneel");

const sites = { underL: { x: 0.1, y: 0.2, z: 0.3 }, underR: { x: 0.6, y: 0.2, z: 0.3 } };
const grip = dragHandSites(sites, { t: 0.4, effort: 1 });
ok(Math.abs(grip.L.x - 0.1) < 1e-9 && Math.abs(grip.R.x - 0.6) < 1e-9 && grip.grip > 0.85, "both hands grip under the arms");
ok(grip.pose === "wrap" && grip.poseL === "wrap" && grip.L.y !== sites.underL.y, "the grip pose is wrap with a working wobble");
ok(dragLimpWeight(0, { active: true, effort: 1 }) >= 0.99, "an awake patient still goes loose while dragged");
ok(dragLimpWeight(0.25, null) === 0.25, "outside a drag the patient's own limp level is unchanged");
const limp = createLimpState();
observeLimp(limp, { x: 0, y: 0.2, z: 0, yaw: 0, posture: "supine" }, 1 / 60);
observeLimp(limp, { x: 0, y: 0.2, z: 0.03, yaw: 0, posture: "supine" }, 1 / 60);
const restPose = basePose("stand");
const draggedPose = dragPatientPose(basePose("stand"), limp, { out: 0, drag: { active: true, effort: 1 }, posture: "supine" });
ok(JSON.stringify(restPose.a.UpperArm_L) !== JSON.stringify(draggedPose.a.UpperArm_L), "the limp module changes the patient pose while sliding");

const call3d = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const anim = readFileSync(new URL("../sim3d/people/peopleAnim.js", import.meta.url), "utf8");
ok(/name: `patrol\$\{plan\.index\}`/.test(call3d) && /scenePeople\.patrol/.test(call3d), "call3d spawns the real PATROL people");
ok(/patrolOfficerState/.test(call3d) && /patrolOfficerPose/.test(call3d), "call3d walks and kneels them each frame");
ok(/bystanding\.dragActive/.test(call3d) && /handsOn\.hold\(/.test(call3d) && /dragHandSites\(bodySites/.test(call3d), "the drag holds the player's hands on the patient");
ok(/dragLimpWeight/.test(anim) && /drag: bystanding\?\.dragActive/.test(call3d), "the patient's limp pose is driven by the drag");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
