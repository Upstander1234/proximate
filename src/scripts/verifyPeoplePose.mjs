// verifyPeoplePose.mjs: the pure pose rules of the 3D people, with no browser.
import { bodyState, patientPose, bystanderPose, kneelPose, kneelSpot, reach, armPoints, leanFor, lockedLean, inLeanedSpine, ARM_REACH_M, SHOULDER, STAND_HIP, KNEEL_S, KNEEL_UP_S, KNEEL_LUNGE_M, KNEEL_AT } from "../sim3d/people/pose.js";
import { cprPush, CPR_RATE_PER_MIN, CPR_DEPTH_M, CPR_ARM_STRAIGHT, CPR_MAX_LEAN } from "../sim3d/people/cprStroke.js";
import { WALK, WALK_CYCLE_M, SIT_IDLE, SIT_TALK, clipPose } from "../sim3d/people/clipPose.js";
import { basePose } from "../sim3d/people/pose.js";
import { legPoints, ANKLE_H, THIGH, LINK, legIK } from "../sim3d/people/legs.js";
import { CARRIED, HANDLE_Y, CASE_BACK, THIGH_OUT } from "../sim3d/people/holdCase.js";
import { standIdle, CLASP, BREATH_PER_MIN, BREATH_M, SHIFT_M, SHIFT_PERIOD_S, STANCE_M } from "../sim3d/people/standIdle.js";
import { descent, stairCarryPose, stairBackPose, carryHands, carryWrist, footHands, FOOT_LEAN, FOOT_TRUNK, FOOT_SPAN, trunkLine, spineBendFor, STEP_S, HIP_ABOVE_TREAD, TORSO_M, HAND_DROP_TORSO, CARRY_ARM_STRAIGHT, PALM_M, FOOT_CLEAR } from "../sim3d/people/stairCarry.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const hands = (p) => ["L", "R"].map((s) => {
  const u = p.a[`UpperArm_${s}`], m = s === "L" ? 1 : -1;
  const h = armPoints([u[0], u[1] * m, u[2] * m], p.a[`LowerArm_${s}`][0]).hand;
  return [h[0] * m, h[1], h[2]];
});
const finite = (p) => [...Object.values(p.a).flat(), ...p.hips, p.lift].every((v) => Number.isFinite(v) && Math.abs(v) < 3.2);

for (const [name, t] of [["chest", [0.07, 0.2, 0.19]], ["face", [0.05, 0.45, 0.17]], ["knee", [0.14, 0.07, 0.42]], ["front", [0.04, -0.02, 0.16]]]) {
  const r = reach("L", t), h = armPoints(r.upper, r.lower[0]).hand, d = Math.hypot(h[0] - t[0], h[1] - t[1], h[2] - t[2]);
  check(`hand reaches the ${name}`, d < 0.07, d.toFixed(3));
}

const well = bodyState({ cons: "awake", rr: 14, spo2: 98, etco2: 38 });
check("well: no distress", !well.dyspnea && !well.panic && !well.cramp && !well.pain);
const panic = bodyState({ cons: "awake", rr: 30, spo2: 99, etco2: 26 });
check("hyperventilating: panic and cramp", panic.panic > 0.9 && panic.cramp > 0.9);
const hypoxic = bodyState({ cons: "awake", rr: 30, spo2: 85, etco2: 45 });
check("hypoxic: short of breath, not panic", hypoxic.dyspnea === 1 && hypoxic.panic === 0);
const coma = bodyState({ cons: "coma", rr: 37, spo2: 4, etco2: 108, pain: 8 });
check("coma: nothing but stillness", coma.out && !coma.dyspnea && !coma.panic && !coma.pain);

for (const posture of ["supine", "bed", "bedSit", "floorSit", "stand"]) {
  const still = (t) => JSON.stringify(patientPose({ posture, levels: coma, t, breath: 1 }));
  check(`${posture}: unresponsive does not move`, still(0) === still(3.7));
  for (const levels of [well, panic, hypoxic, coma]) check(`${posture}: angles sane`, finite(patientPose({ posture, levels, t: 2, breath: 1, painAt: "chest" })));
}
const rest = patientPose({ posture: "bedSit", levels: well }), tri = patientPose({ posture: "bedSit", levels: hypoxic });
check("tripod leans forward", tri.a.Spine[0] > (rest.a.Spine?.[0] ?? 0) + 0.3);
check("shoulders heave only when short of breath", patientPose({ posture: "bedSit", levels: hypoxic, breath: 1 }).lift > 0.02
  && patientPose({ posture: "bedSit", levels: well, breath: 1 }).lift === 0);
check("panic brings the hands to the chest", hands(patientPose({ posture: "bedSit", levels: panic })).every((h) => h[1] > 0.12 && Math.abs(h[0]) < 0.17 && h[2] > 0.08));
const sore = { ...well, pain: 1 };
check("pain with no site: hands stay put", JSON.stringify(patientPose({ posture: "bedSit", levels: sore })) === JSON.stringify(rest));
check("a standing patient stands: both legs straight", ["Thigh_L", "Shin_L", "Thigh_R", "Shin_R"].every((j) => !(patientPose({ posture: "stand", levels: well, t: 2 }).a[j]?.[0])));
check("holding an ankle: that knee is drawn up and the other leg is out, pain or no pain",
  (({ a }) => a.Shin_R[0] > 1 && a.Shin_L[0] < 0.2 && a.Spine[0] > 0.5)(patientPose({ posture: "floorSit", levels: well, holds: "ankle" })));
check("a hand kept on the chest stays there without pain", hands(patientPose({ posture: "bedSit", levels: well, holds: "chest" }))[1][1] > 0.12);
check("pain with a site: a hand goes there", hands(patientPose({ posture: "bedSit", levels: sore, painAt: "chest" }))[1][1] > 0.12);
{ // a snakebite: both hands on the right shin, bent well forward to get there
  const q = patientPose({ posture: "bedSit", levels: sore, painAt: "lowerLeg" });
  check("pain in the lower leg: bent forward with both arms reaching down", q.a.Spine[0] > 0.8 && q.a.Spine[1] < 0 && finite(q));
  check("standing: on straight legs, still when nothing is wrong", !patientPose({ posture: "stand", levels: well }).a.Thigh_L && finite(patientPose({ posture: "stand", levels: panic, t: 2, breath: 1 })));
}

check("worried bystander raises hands to face at times", Array.from({ length: 160 }, (_, i) => hands(bystanderPose({ t: i / 4, worry: 1 }))[0][1]).some((y) => y > 0.38));
check("calm bystander does not", Array.from({ length: 160 }, (_, i) => hands(bystanderPose({ t: i / 4, worry: 0 }))[0][1]).every((y) => y < 0.15));
for (let t = 0; t < 30; t += 1.3) check("bystander angles sane", finite(bystanderPose({ t, worry: 1, speaking: t % 2 < 1 ? 1 : 0 })));

// ---- the way down to a half kneel ----
// Legs in the sagittal plane, from the pose's own joint angles: where each knee, ankle and sole is.
const legsOf = (p) => {
  const hy = STAND_HIP + p.hips[1], hz = p.hips[2];
  const one = (s) => legPoints(hy, hz, p.a[`Thigh_${s}`][0], p.a[`Shin_${s}`][0], p.a[`Foot_${s}`][0]);
  return { lead: one("L"), rear: one("R"), hy, hz };
};
const near = (a, b) => Math.hypot(a.y - b.y, a.z - b.z);
const stand = kneelPose(0), sit = kneelPose(1);
check("kneel 0 is standing height and stands where it is", Math.abs(stand.hips[1]) < 1e-6 && Math.abs(stand.hips[2]) < 1e-6);
check("kneel 0 stands on both feet", legsOf(stand).lead.sole > -0.002 && Math.abs(legsOf(stand).lead.sole) < 0.002 && Math.abs(legsOf(stand).rear.sole) < 0.002);
const N = 400, frames = Array.from({ length: N + 1 }, (_, i) => { const s = i / N; return { s, p: kneelPose(s), g: legsOf(kneelPose(s)) }; });
check("kneel poses are all finite", frames.every(({ p }) => finite(p)));
check("no sole or knee goes through the floor on the way down", frames.every(({ g }) => g.lead.sole > -0.004 && g.rear.sole > -0.004 && g.lead.knee.y > 0.07 && g.rear.knee.y > 0.07),
  `${Math.min(...frames.map(({ g }) => Math.min(g.lead.sole, g.rear.sole))).toFixed(4)}`);
// A snap detector, not an anchor: the fastest joint is the swinging knee at about 0.04 rad between two
// frames 5 ms apart (450 degrees a second), so a jump of three times that is a discontinuity.
let jump = 0;
for (let i = 1; i <= N; i++) for (const j of Object.keys(frames[i].p.a)) for (let k = 0; k < 3; k++) jump = Math.max(jump, Math.abs(frames[i].p.a[j][k] - (frames[i - 1].p.a[j]?.[k] ?? 0)));
check("kneel has no snap in any joint", jump < 0.06, jump.toFixed(4));
let hipJump = 0;
for (let i = 1; i <= N; i++) hipJump = Math.max(hipJump, ...[1, 2].map((k) => Math.abs(frames[i].p.hips[k] - frames[i - 1].p.hips[k])));
check("kneel has no snap in the hips", hipJump < 0.012, hipJump.toFixed(4));
// A planted foot does not slide: the lead sole from where it lands, the rear toe until the knee is down, the knee once it is.
const spread = (list, f) => { const ys = list.map(f); return Math.max(...ys.map((v) => v.z)) - Math.min(...ys.map((v) => v.z)); };
const flatLead = frames.filter(({ s }) => s >= KNEEL_AT.land + 0.15);
check("lead foot stays where it lands", spread(flatLead, ({ g }) => g.lead.ankle) < 0.006 && Math.max(...flatLead.map(({ g }) => Math.abs(g.lead.ankle.y - 0.085))) < 0.003,
  spread(flatLead, ({ g }) => g.lead.ankle).toFixed(4));
const rearOn = frames.filter(({ s }) => s <= KNEEL_AT.down);
check("rear toe stays planted until the knee is down", spread(rearOn, ({ g }) => g.rear.toe) < 0.006 && Math.max(...rearOn.map(({ g }) => Math.abs(g.rear.sole))) < 0.004);
const kneeOn = frames.filter(({ s }) => s >= KNEEL_AT.down);
check("rear knee stays where it lands", spread(kneeOn, ({ g }) => g.rear.knee) < 0.006 && Math.max(...kneeOn.map(({ g }) => Math.abs(g.rear.knee.y - 0.085))) < 0.003);
const landed = frames.find(({ s }) => s >= KNEEL_AT.land + 0.12).g.lead.ankle.z;
check("lead foot lands about half a metre ahead", Math.abs(landed - 0.5) < 0.02, landed.toFixed(3));
// The numbers read off the reference clip (docs/design/animation_reference.md), within the reading's error.
const sg = legsOf(sit), thigh = sit.a.Thigh_L[0], rearThigh = sit.a.Thigh_R[0];
check("settled: hips at about 0.46 m", Math.abs(sg.hy - 0.46) < 0.03, sg.hy.toFixed(3));
check("settled: lead thigh a little above horizontal", -thigh > 1.35 && -thigh < 1.75, thigh.toFixed(2));
check("settled: lead shin leans forward 25 to 40 degrees", (() => { const lean = Math.atan2(sg.lead.knee.z - sg.lead.ankle.z, sg.lead.knee.y - sg.lead.ankle.y); return lean > 0.43 && lean < 0.7; })());
check("settled: rear thigh tipped forward 15 to 35 degrees", Math.abs(rearThigh) > 0.26 && Math.abs(rearThigh) < 0.61, rearThigh.toFixed(2));
check("settled: rear shin lies along the floor", Math.abs(sg.rear.ankle.y - sg.rear.knee.y) < 0.05 && sg.rear.ankle.z < sg.rear.knee.z - 0.38);
check("settled: rear knee and toe are both on the floor", Math.abs(sg.rear.knee.y - 0.085) < 0.003 && Math.abs(sg.rear.sole) < 0.004);
check("the hips end KNEEL_LUNGE_M ahead of where they stood", Math.abs(sit.hips[2] - KNEEL_LUNGE_M) < 1e-9 && KNEEL_LUNGE_M > 0.25 && KNEEL_LUNGE_M < 0.4, KNEEL_LUNGE_M.toFixed(3));
check("the way up is quicker than the way down", KNEEL_UP_S < KNEEL_S && KNEEL_S > 1.5 && KNEEL_S < 2.6);
check("hips drop first and rise a little after the knee lands", (() => {
  const hy = frames.map(({ g }) => g.hy), low = Math.min(...hy), at = hy.indexOf(low) / N;
  return Math.abs(at - KNEEL_AT.down) < 0.02 && hy[N] > low + 0.02 && hy[N] < low + 0.12;
})());
check("the trunk leans in on the way down and comes up after the knee lands", (() => {
  const lean = frames.map(({ p }) => p.a.Spine[0]), top = Math.max(...lean);
  return top > 0.6 && top < 0.85 && lean[N] < 0.3 && lean[N] > 0.1;
})());
const twisted = kneelPose(1, 0, false, 0.9);
check("a turned kneel twists the torso toward the patient, and only the torso", Math.abs(twisted.a.Spine[1] - 0.9) < 1e-9 && kneelPose(0, 0, false, 0.9).a.Spine[1] === 0
  && JSON.stringify(twisted.hips) === JSON.stringify(sit.hips) && twisted.a.Thigh_L[0] === sit.a.Thigh_L[0]);

const at = { x: 0, z: 0 }, along = { x: 0, z: 1 };
for (const [px, pz] of [[0.55, 0], [-0.55, 0], [0, 0.3], [0.1, -0.2], [0.55, 0.45]]) {
  const s = kneelSpot(at, along, { x: px, z: pz });
  check(`partner not stacked with player at ${px},${pz}`, s.gap >= 0.55, s.gap.toFixed(2));
}
check("partner avoids a wall side", kneelSpot(at, along, null, 0.55, (x) => x > 0.2).x < 0);

{ // Compressions: rate, depth, recoil (AHA adult: 100 to 120 per minute, 5 to 6 cm, full recoil).
  const dt = 0.002; let max = 0, min = Infinity, peaks = 0, prev = 0, rising = false;
  for (let t = 0; t < 60; t += dt) {
    const v = cprPush(t); max = Math.max(max, v); min = Math.min(min, v);
    if (v < prev && rising) peaks++;
    rising = v > prev; prev = v;
  }
  check("cpr: depth is 5 to 6 cm", max >= 0.05 && max <= 0.06, max.toFixed(4));
  check("cpr: full recoil between compressions", min < 1e-6, String(min));
  check("cpr: 100 to 120 compressions in a minute", peaks >= 100 && peaks <= 120 && Math.abs(peaks - CPR_RATE_PER_MIN) <= 1, String(peaks));
  check("cpr: still at the start", cprPush(0) === 0);
  check("cpr: a different rate is honored", Math.abs(Math.max(...Array.from({ length: 3000 }, (_, i) => cprPush(i * 0.002, 100))) - CPR_DEPTH_M) < 1e-3);
  const half = 60 / CPR_RATE_PER_MIN / 2;
  check("cpr: half the cycle down, half up", Math.abs(cprPush(half) - CPR_DEPTH_M) < 1e-9 && cprPush(half * 0.5) > 0 && cprPush(half * 0.5) < CPR_DEPTH_M);
}
{ // The compressor's body: arms locked, shoulders over the hands, the trunk carries the push.
  // The settled kneel's spine joint is 0.568 m up, the hands (torso frame, from the spine joint) sit 0.37 m
  // forward at CPR_KNEEL_OFF_M and 0.18 m up at the top of the stroke (measured in the work lab, /sim3d-work.html).
  const spineY = 0.568, len = CPR_ARM_STRAIGHT * ARM_REACH_M;
  const hands = (push) => [[0.012, 0.18 - push, 0.37], [-0.012, 0.205 - push, 0.37]];
  const shoulderY = (lean) => spineY + SHOULDER[1] * Math.cos(lean);
  // The hand with the larger x takes the left shoulder, as handsTo does; the arms are locked on average.
  const awayFar = (lean, push) => { const sy = shoulderY(lean), sz = SHOULDER[1] * Math.sin(lean), [l, r] = hands(push); return (Math.hypot(l[0] - SHOULDER[0], l[1] - sy, l[2] - sz) + Math.hypot(r[0] + SHOULDER[0], r[1] - sy, r[2] - sz)) / 2; };
  const pushes = Array.from({ length: 56 }, (_, i) => i * 0.001);
  const leans = pushes.map((p) => lockedLean(hands(p), spineY, len, CPR_MAX_LEAN));
  check("cpr body: the arms stay locked (on average) through the whole push", pushes.every((p, i) => Math.abs(awayFar(leans[i], p) - len) < 1e-3), String(Math.max(...pushes.map((p, i) => Math.abs(awayFar(leans[i], p) - len)))));
  check("cpr body: the trunk leans further as the hands go down", leans.every((l, i) => i === 0 || l > leans[i - 1]));
  const swing = leans[55] - leans[0];
  check("cpr body: the trunk rocks 7 to 14 degrees over a 5.5 cm push", swing > 7 * Math.PI / 180 && swing < 14 * Math.PI / 180, `${(swing * 180 / Math.PI).toFixed(1)} deg`);
  const drop = shoulderY(leans[0]) - shoulderY(leans[55]);
  check("cpr body: the shoulders come down with the hands (90 to 110 percent of the push)", drop > 0.9 * 0.055 && drop < 1.1 * 0.055, `${(drop * 100).toFixed(1)} cm`);
  const stiff = [0, 55].map((i) => leanFor(hands(pushes[i]), spineY));
  check("cpr body: without the lock the shoulders barely move (the defect this replaced)", shoulderY(stiff[0]) - shoulderY(stiff[1]) < 0.5 * 0.055, `${((shoulderY(stiff[0]) - shoulderY(stiff[1])) * 100).toFixed(1)} cm`);
  check("cpr body: the lean stays under the cap", Math.max(...leans) <= CPR_MAX_LEAN + 1e-9, Math.max(...leans).toFixed(3));
  let worstErr = 0, worstElbow = 180;
  for (const i of [0, 14, 28, 42, 55]) {
    const t = inLeanedSpine(hands(pushes[i]), spineY, leans[i]).map((v) => v.map((n) => Math.round(n / 0.005) * 0.005));
    const lower = t[0][0] >= t[1][0] ? t[0] : t[1], r = reach("L", lower), { elbow, hand } = armPoints(r.upper, r.lower[0]);
    worstErr = Math.max(worstErr, Math.hypot(hand[0] - lower[0], hand[1] - lower[1], hand[2] - lower[2]));
    const up = [SHOULDER[0] - elbow[0], SHOULDER[1] - elbow[1], -elbow[2]], fo = [hand[0] - elbow[0], hand[1] - elbow[1], hand[2] - elbow[2]];
    const cos = (up[0] * fo[0] + up[1] * fo[1] + up[2] * fo[2]) / (Math.hypot(...up) * Math.hypot(...fo));
    worstElbow = Math.min(worstElbow, Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI);
  }
  check("cpr body: the arm solution reaches the lower hand within 1.5 cm at both ends of the push", worstErr < 0.015, worstErr.toFixed(4));
  check("cpr body: the lower hand's arm is near straight (elbow interior over 150 degrees; the reference reads 168 to 173 in the image plane)", worstElbow > 150, worstElbow.toFixed(0));
  const far = lockedLean([[0, 0.1, 2], [0, 0.1, 2]], spineY, len, CPR_MAX_LEAN);
  check("cpr body: hands out of reach give the nearest lean, not a NaN", Number.isFinite(far) && far <= CPR_MAX_LEAN, String(far));
  const bed = [[0.012, 0.45, 0.2], [-0.012, 0.475, 0.2]];
  check("cpr body: hands already within reach (a high bed) fall back to the ordinary lean", lockedLean(bed, spineY, len, CPR_MAX_LEAN) === leanFor(bed, spineY));
}
{ // The walk is the CC0 Quaternius clip, retargeted offline: it loops, plants its feet and keeps its ground speed.
  const n = WALK.frames, dtc = WALK.seconds / n, sole = (p, s) => legPoints(0.9 + p.hips[1], 0, p.a[`Thigh_${s}`][0], p.a[`Shin_${s}`][0], p.a[`Foot_${s}`][0]);
  let lowest = Infinity, jump = 0, planted = { L: 0, R: 0 }; const speeds = [];
  for (let i = 0; i < n; i++) {
    const a = clipPose(WALK, i / n), b = clipPose(WALK, ((i + 1) % n) / n);
    check(`walk frame ${i} is finite`, finite(a));
    for (const s of ["L", "R"]) {
      const la = sole(a, s), lb = sole(b, s);
      lowest = Math.min(lowest, la.sole);
      if (la.sole < 0.004) planted[s]++;
      if (la.sole < 0.004 && lb.sole < 0.004) speeds.push(-(lb.ankle.z - la.ankle.z) / dtc);
    }
    for (const j of Object.keys(a.a)) for (let k = 0; k < 3; k++) jump = Math.max(jump, Math.abs(b.a[j][k] - a.a[j][k]));
  }
  speeds.sort((x, y) => x - y);
  const med = speeds[Math.floor(speeds.length / 2)], ground = WALK.cycleM / WALK.seconds;
  check("walk: no foot goes through the floor", lowest > -0.004, lowest.toFixed(4));
  check("walk: each foot is planted for a good part of the cycle", planted.L >= n / 4 && planted.R >= n / 4, JSON.stringify(planted));
  check("walk: the planted foot slides back at the ground speed (no skating)", Math.abs(med - ground) / ground < 0.25, `${med.toFixed(2)} vs ${ground.toFixed(2)}`);
  check("walk: a gait cycle is 1.1 to 1.6 m", WALK_CYCLE_M > 1.1 && WALK_CYCLE_M < 1.6, String(WALK_CYCLE_M));
  check("walk: it loops without a jump", jump < 0.5, jump.toFixed(3));
  const q = clipPose(WALK, 0.1), r = clipPose(WALK, 0.6);
  check("walk: the right leg is the left half a cycle later", Math.abs(q.a.Thigh_L[0] - r.a.Thigh_R[0]) < 0.12 && Math.abs(q.a.Shin_L[0] - r.a.Shin_R[0]) < 0.12);
  check("walk: basePose walk is the clip", JSON.stringify(basePose("walk", 0.37)) === JSON.stringify(clipPose(WALK, 0.37)));
  check("walk: any phase wraps", JSON.stringify(clipPose(WALK, 1.25)) === JSON.stringify(clipPose(WALK, 0.25)) && finite(clipPose(WALK, -0.3)));
}
{ // The seated partner's idle is the CC0 Sitting_Idle_Loop. The cab seat is placed for the old static "sit"
  // pose (hips offset 0), so the clip must keep the hips at 0 and the feet and knees where that pose has them.
  const still = basePose("sit"), n = SIT_IDLE.frames;
  const at = (p, s) => legPoints(0.9 + p.hips[1], 0, p.a[`Thigh_${s}`][0], p.a[`Shin_${s}`][0], (p.a[`Foot_${s}`] ?? [0])[0]);
  let drift = 0, kneeDrift = 0, jump = 0;
  for (let i = 0; i < n; i++) {
    const a = clipPose(SIT_IDLE, i / n), b = clipPose(SIT_IDLE, ((i + 1) % n) / n);
    check(`sit idle frame ${i} is finite`, finite(a));
    check(`sit idle frame ${i}: hips stay where the seat put them`, a.hips[1] === 0 && Math.abs(a.hips[0]) < 0.05, JSON.stringify(a.hips));
    for (const s of ["L", "R"]) {
      drift = Math.max(drift, Math.abs(at(a, s).sole - at(still, s).sole));
      kneeDrift = Math.max(kneeDrift, Math.hypot(at(a, s).knee.y - at(still, s).knee.y, at(a, s).knee.z - at(still, s).knee.z));
    }
    for (const j of Object.keys(a.a)) for (let k = 0; k < 3; k++) jump = Math.max(jump, Math.abs(b.a[j][k] - a.a[j][k]));
  }
  check("sit idle: feet stay within 6 cm of the old seated pose (the cab seat was placed for it)", drift < 0.06, drift.toFixed(3));
  check("sit idle: knees stay within 6 cm of the old seated pose", kneeDrift < 0.06, kneeDrift.toFixed(3));
  check("sit idle: it loops without a jump", jump < 0.3, jump.toFixed(3));
  check("sit idle: basePose sitIdle is the clip", JSON.stringify(basePose("sitIdle", 0.4)) === JSON.stringify(clipPose(SIT_IDLE, 0.4)));
}

{ // Seated and speaking: the CC0 Sitting_Talking_Loop, held to the same seat as the idle.
  const still = basePose("sit"), n = SIT_TALK.frames;
  const at = (p, s) => legPoints(0.9 + p.hips[1], 0, p.a[`Thigh_${s}`][0], p.a[`Shin_${s}`][0], (p.a[`Foot_${s}`] ?? [0])[0]);
  let drift = 0, kneeDrift = 0, jump = 0, hipsOk = true;
  for (let i = 0; i < n; i++) {
    const a = clipPose(SIT_TALK, i / n), b = clipPose(SIT_TALK, ((i + 1) % n) / n);
    check(`sit talk frame ${i} is finite`, finite(a));
    hipsOk = hipsOk && a.hips[1] === 0 && Math.abs(a.hips[0]) < 0.05;
    for (const s of ["L", "R"]) {
      drift = Math.max(drift, Math.abs(at(a, s).sole - at(still, s).sole));
      kneeDrift = Math.max(kneeDrift, Math.hypot(at(a, s).knee.y - at(still, s).knee.y, at(a, s).knee.z - at(still, s).knee.z));
    }
    for (const j of Object.keys(a.a)) for (let k = 0; k < 3; k++) jump = Math.max(jump, Math.abs(b.a[j][k] - a.a[j][k]));
  }
  check("sit talk: hips stay where the seat put them", hipsOk);
  check("sit talk: feet stay within 6 cm of the old seated pose", drift < 0.06, drift.toFixed(3));
  check("sit talk: knees stay within 6 cm of the old seated pose", kneeDrift < 0.06, kneeDrift.toFixed(3));
  check("sit talk: it loops without a jump", jump < 0.3, jump.toFixed(3));
  check("sit talk: basePose sitTalk is the clip", JSON.stringify(basePose("sitTalk", 0.4)) === JSON.stringify(clipPose(SIT_TALK, 0.4)));
  // it must differ from the idle: the speaker moves hands and head more than the listener
  const range = (clip) => { let m = 0; for (let i = 0; i < clip.frames; i++) { const a = clipPose(clip, i / clip.frames), z = clipPose(clip, 0); m = Math.max(m, Math.abs(a.a.Head[0] - z.a.Head[0]) + Math.abs(a.a.Head[1] - z.a.Head[1]) + Math.abs(a.a.LowerArm_R[0] - z.a.LowerArm_R[0]) + Math.abs(a.a.LowerArm_L[0] - z.a.LowerArm_L[0])); } return m; };
  check("sit talk: speaking moves head and forearms more than idling", range(SIT_TALK) > 1.5 * range(SIT_IDLE), `${range(SIT_TALK).toFixed(2)} vs ${range(SIT_IDLE).toFixed(2)}`);
}

{ // Propped in bed and lying on a side (pose.js): the poses a staged patient can start in beyond flat and sitting.
  const lvl = { out: 0, drowsy: 0, up: 0, retch: 0 };
  const flat = patientPose({ posture: "bed", levels: lvl }), prop = patientPose({ posture: "bedProp", levels: lvl });
  check("propped: trunk raised off the mattress, flat bed is not", prop.a.Spine[0] > 0.5 && !(flat.a.Spine?.[0] > 0.1));
  check("propped: head back against the pillow", prop.a.Head[0] < -0.2);
  check("propped: legs stay out, knees only soft", Math.abs(prop.a.Thigh_L[0]) < 0.3 && prop.a.Shin_L[0] < 0.4);
  for (const [posture, top, under] of [["bedLeft", "R", "L"], ["bedRight", "L", "R"]]) {
    const q = patientPose({ posture, levels: lvl });
    check(`${posture}: the top leg is drawn up, the under leg is straight`, q.a[`Thigh_${top}`][0] < -0.7 && q.a[`Shin_${top}`][0] > 0.8 && Math.abs(q.a[`Thigh_${under}`]?.[0] ?? 0) < 0.1);
    check(`${posture}: top arm across the chest`, q.a[`UpperArm_${top}`][0] < -0.5 && q.a[`LowerArm_${top}`][0] < -0.8);
    check(`${posture}: still when unresponsive`, JSON.stringify(patientPose({ posture, levels: coma, t: 0 })) === JSON.stringify(patientPose({ posture, levels: coma, t: 3.7 })));
    check(`${posture}: angles sane`, finite(patientPose({ posture, levels: panic, t: 2, breath: 1 })));
  }
  const L = patientPose({ posture: "bedLeft", levels: lvl }), R = patientPose({ posture: "bedRight", levels: lvl });
  check("left and right side lies are mirror images in which leg is up", L.a.Thigh_R[0] === R.a.Thigh_L[0] && L.a.Thigh_R[0] < -0.7);
}

{ // A raised leg: flat on the back, the right leg up on pillows.
  const lvl = { out: 0, drowsy: 0, up: 0, retch: 0 };
  const q = patientPose({ posture: "bedLegUp", levels: lvl }), flat = patientPose({ posture: "bed", levels: lvl });
  check("raised leg: the right hip is flexed, the left leg stays flat", q.a.Thigh_R[0] < -0.4 && Math.abs(q.a.Thigh_L?.[0] ?? 0) < 0.05);
  check("raised leg: knee nearly straight", Math.abs(q.a.Shin_R[0]) < 0.3);
  check("raised leg: trunk stays flat like a bed", Math.abs((q.a.Spine?.[0] ?? 0) - (flat.a.Spine?.[0] ?? 0)) < 0.01);
  check("raised leg: still when unresponsive", JSON.stringify(patientPose({ posture: "bedLegUp", levels: coma, t: 0 })) === JSON.stringify(patientPose({ posture: "bedLegUp", levels: coma, t: 3.7 })));
  check("raised leg: angles sane", finite(patientPose({ posture: "bedLegUp", levels: panic, t: 2, breath: 1 })));
}

{ // A person carrying a stair chair down a flight (stairCarry.js). Reference: docs/design/animation_reference/stair_carry.md
  const flight = { rise: 0.19, run: 0.25 }, steps = [];
  for (let s = 0; s <= 12; s += 0.005) steps.push(s);
  // Feet: every foot is either on a tread (its sole at the tread's height, its middle at the tread's middle) or in the air above the nosing line.
  let rest = 0, restOff = 0, worstReach = 0, belowTread = 0, still = true, lands = 0;
  for (const side of ["L", "R"]) {
    let prev = null, was = null;
    for (const st of steps) {
      const d = descent(st, flight), f = d[side], k = Math.round(f.fwd / flight.run - 0.5);
      const onTread = d.swing !== side, tread = { fwd: (k + 0.5) * flight.run, up: -k * flight.rise };
      if (onTread) { rest++; restOff = Math.max(restOff, Math.abs(f.fwd - tread.fwd) + Math.abs(f.up - tread.up)); if (prev && prev.onTread && Math.hypot(f.fwd - prev.f.fwd, f.up - prev.f.up) > 1e-9) still = false; }
      else belowTread = Math.max(belowTread, (-flight.rise * (f.fwd / flight.run - 0.5) - f.up));   // how far under the pitch line it dips
      if (was === false && onTread) lands++;
      const ankle = { y: f.up - d.root.up + ANKLE_H, z: f.fwd - d.root.fwd };
      worstReach = Math.max(worstReach, Math.hypot(ankle.y - HIP_ABOVE_TREAD, ankle.z));
      prev = { onTread, f }; was = onTread;
    }
  }
  check("stair carry: a foot on a tread sits on it (middle and height)", rest > 1000 && restOff < 1e-9, restOff);
  check("stair carry: a planted foot does not move until it is lifted", still);
  check("stair carry: the swing foot never dips below the pitch line (it clears the nosings)", belowTread <= 1e-9, belowTread.toFixed(3));
  check("stair carry: every foot target is within the leg's reach", worstReach < THIGH + LINK, `${worstReach.toFixed(3)} against ${(THIGH + LINK).toFixed(3)}`);
  check("stair carry: about 45 steps a minute (the measured 44 to 46)", Math.abs(60 / STEP_S - 45) < 1e-9 && lands >= 11 && lands <= 12, `${lands} landings in 12 steps`);
  const a = descent(5, flight), b = descent(6, flight);
  check("stair carry: the hips come down one riser and go on one tread a step", Math.abs(a.root.up - b.root.up - flight.rise) < 1e-9 && Math.abs(b.root.fwd - a.root.fwd - flight.run) < 1e-9);
  check("stair carry: the feet swap each step (the one in the air goes to the other side)", descent(4.5, flight).swing !== descent(5.5, flight).swing);
  // The legs the pose shows are the legs that reach the feet (forward kinematics against the target).
  let legErr = 0;
  for (const st of steps.filter((_, i) => i % 7 === 0)) {
    const { pose, descent: d } = stairCarryPose(st, flight);
    for (const side of ["L", "R"]) {
      const t = pose.a[`Thigh_${side}`][0], sh = pose.a[`Shin_${side}`][0], f = d[side];
      const want = { y: f.up - d.root.up + ANKLE_H, z: f.fwd - d.root.fwd }, got = legPoints(HIP_ABOVE_TREAD, 0, t, sh, 0).ankle;
      legErr = Math.max(legErr, Math.hypot(got.y - want.y, got.z - want.z));
    }
  }
  check("stair carry: the posed legs put each ankle on its target", legErr < 1e-6, legErr);
  // Arms: the wrist where the video puts it. FK of the solved arm, the wrist being the end of the upper arm plus the forearm without the palm.
  const [palmL, palmR] = carryHands(), wrist = carryWrist(), hipY = HIP_ABOVE_TREAD;
  const { pose } = stairCarryPose(3, { hands: [palmL, palmR], ...flight });
  const sh = [SHOULDER[0], hipY + TORSO_M, 0], spineY = 1.08 + (hipY - STAND_HIP);
  const arm = (side) => {
    const u = pose.a[`UpperArm_${side}`], m = side === "L" ? 1 : -1, ap = armPoints([u[0], u[1] * m, u[2] * m], pose.a[`LowerArm_${side}`][0]);
    const toWrist = (v) => [v[0] * m, v[1] + spineY, v[2]];   // armPoints is in the spine frame, left arm; back to the root frame
    return { elbow: toWrist(ap.elbow), hand: toWrist(ap.hand) };
  };
  for (const side of ["L", "R"]) {
    const { elbow, hand: palm } = arm(side), want = side === "L" ? palmL : palmR;
    const dir = [palm[0] - elbow[0], palm[1] - elbow[1], palm[2] - elbow[2]], n = Math.hypot(...dir);
    const wr = elbow.map((v, i) => v + (dir[i] / n) * (n - PALM_M));            // the wrist: the palm brought back along the forearm
    const shoulder = [(side === "L" ? 1 : -1) * SHOULDER[0], sh[1], 0];
    const straight = Math.hypot(...wr.map((v, i) => v - shoulder[i])) / (0.26 + Math.hypot(...wr.map((v, i) => v - elbow[i])));
    check(`stair carry: the ${side} palm reaches the handle`, Math.hypot(...palm.map((v, i) => v - want[i])) < 0.015, Math.hypot(...palm.map((v, i) => v - want[i])).toFixed(3));
    check(`stair carry: the ${side} arm is as straight as the video (0.90 to 0.97)`, straight >= 0.9 && straight <= 0.97, straight.toFixed(3));
    check(`stair carry: the ${side} wrist hangs 0.94 torso lengths below the shoulder (0.85 to 1.0)`, (shoulder[1] - wr[1]) / TORSO_M >= 0.85 && (shoulder[1] - wr[1]) / TORSO_M <= 1.0, ((shoulder[1] - wr[1]) / TORSO_M).toFixed(3));
  }
  check("stair carry: both hands hang from the handle at one height and one distance", Math.abs(palmL[1] - palmR[1]) < 1e-9 && Math.abs(palmL[2] - palmR[2]) < 1e-9 && palmL[0] > 0 && palmR[0] < 0);
  check("stair carry: the trunk stays upright and the angles are sane", pose.a.Spine[0] === 0 && finite(pose));
  check("stair carry: the swing foot lifts off by at least the clearance", Math.max(...steps.map((st) => { const d = descent(st, flight), f = d[d.swing]; return f.up + flight.rise * (f.fwd / flight.run - 0.5); })) >= FOOT_CLEAR - 1e-9);
  check("stair carry: a flight of other proportions still reaches (a 7 inch riser on a 11 inch tread)", (() => { let w = 0; const fl = { rise: 0.178, run: 0.279 }; for (let st = 0; st < 10; st += 0.01) { const d = descent(st, fl); for (const side of ["L", "R"]) { const f = d[side]; w = Math.max(w, Math.hypot(f.up - d.root.up + ANKLE_H - HIP_ABOVE_TREAD, f.fwd - d.root.fwd)); } } return w < THIGH + LINK; })());
  check("stair carry: a flight too steep for the legs is caught by the reach check (the helper is two-sided)", (() => { const fl = { rise: 0.3, run: 0.2 }; let w = 0; for (let st = 0; st < 6; st += 0.01) { const d = descent(st, fl); for (const side of ["L", "R"]) { const f = d[side]; w = Math.max(w, Math.hypot(f.up - d.root.up + ANKLE_H - HIP_ABOVE_TREAD, f.fwd - d.root.fwd)); } } return w > THIGH + LINK; })());
}

{ // A case carried by its handle in the right hand (holdCase.js). The grip has to be somewhere the arm hangs to.
  const g = CARRIED, spineStand = 1.08;
  const hang = (x, y, z, bob) => {
    const t = [x, y - (spineStand + bob), z], r = reach("L", t), a = armPoints(r.upper, r.lower[0]);
    return { err: Math.hypot(a.hand[0] - t[0], a.hand[1] - t[1], a.hand[2] - t[2]), straight: Math.hypot(a.hand[0] - SHOULDER[0], a.hand[1] - SHOULDER[1], a.hand[2]) / ARM_REACH_M };
  };
  let err = 0, lo = 9, hi = 0;   // over the walk clip's own hip bob, every frame (-4.5 to +0.4 cm)
  for (const bob of WALK.hips.map((h) => h[1])) { const h = hang(g.x, g.gripY, g.z, bob); err = Math.max(err, h.err); lo = Math.min(lo, h.straight); hi = Math.max(hi, h.straight); }
  check("carry case: the hand reaches the grip through the walk clip's whole hip bob", err < 0.015, `${(err * 100).toFixed(1)} cm`);
  check("carry case: the arm hangs nearly straight to it (0.85 to 1.0 of its reach)", lo >= 0.85 && hi <= 1.0, `${lo.toFixed(2)} to ${hi.toFixed(2)}`);
  check("carry case: the case's inner face clears the thigh at the extreme of the pelvis sway by at least 1 cm", g.x - CASE_BACK - THIGH_OUT >= 0.01, `${((g.x - CASE_BACK - THIGH_OUT) * 100).toFixed(1)} cm`);
  check("carry case: the case's base is clear of the floor by more than a step's knee lift (0.4 m)", g.gripY - HANDLE_Y > 0.4, (g.gripY - HANDLE_Y).toFixed(3));
  // Two-sided: the handle where the monitor used to hang (0.755 m) was out of reach, and the check says so.
  check("carry case: the old handle height (0.755 m) is out of the arm's reach (the check bites)", hang(0.28, 0.755, 0.05, 0).err > 0.05, hang(0.28, 0.755, 0.05, 0).err.toFixed(3));}

{ // standIdle with the arms at the side (the player's own body waiting): arms as basePose("stand") has them, the rest the same.
  const side = standIdle(3, { arms: "side" }), clasp = standIdle(3), base = basePose("stand");
  const same = ["UpperArm_L", "UpperArm_R", "LowerArm_L", "LowerArm_R"].every((j) => side.a[j].every((v, k) => Math.abs(v - base.a[j][k]) < 1e-12));
  check("stand idle (arms at the side): the arms hang as the plain stand has them", same);
  check("stand idle (arms at the side): the breath, the stance and the weight shift are unchanged", side.lift === clasp.lift && side.hips[0] === clasp.hips[0] && side.a.Thigh_L.every((v, k) => v === clasp.a.Thigh_L[k]));
  check("stand idle (arms at the side): speaking does not bring a hand out (nothing to gesture with)", standIdle(3, { arms: "side", speaking: 1 }).a.UpperArm_L.every((v, k) => Math.abs(v - base.a.UpperArm_L[k]) < 1e-12));
  check("stand idle (clasp): the default still clasps (the arms differ from the plain stand)", clasp.a.UpperArm_L.some((v, k) => Math.abs(v - base.a.UpperArm_L[k]) > 0.05));
}

{ // The rescuer at the foot end, facing up the flight and backing down it (stairBackPose). Reference: ceLw5yTkG8g, same document.
  const flight = { rise: 0.19, run: 0.25 }, hipY = HIP_ABOVE_TREAD, spineY = 1.08 + (hipY - STAND_HIP);
  // Legs: the same feet on the same treads, seen from the other side, so a foot that is behind the hips down the flight is ahead of the body.
  let legErr = 0, worstReach = 0, early = 0, late = 0, seen = 0;
  for (let st = 0; st <= 12; st += 0.035) {
    const { pose, descent: d } = stairBackPose(st, flight);
    for (const side of ["L", "R"]) {
      const f = d[side], want = { y: f.up - d.root.up + ANKLE_H, z: -(f.fwd - d.root.fwd) };
      const got = legPoints(hipY, 0, pose.a[`Thigh_${side}`][0], pose.a[`Shin_${side}`][0], 0).ankle;
      legErr = Math.max(legErr, Math.hypot(got.y - want.y, got.z - want.z));
      worstReach = Math.max(worstReach, Math.hypot(want.y - hipY, want.z));
    }
    const sw = d[d.swing], u = (st - Math.floor(st)) / 0.8;
    if (u > 0 && u < 0.3) early = Math.max(early, sw.pitch);
    if (u > 0.7 && u < 1) { late = Math.max(late, sw.pitch); seen++; }
  }
  check("stair back: the posed legs put each ankle on its target (z toward the chair)", legErr < 1e-6, legErr);
  check("stair back: every foot target is within the leg's reach", worstReach < THIGH + LINK, worstReach.toFixed(3));
  check("stair back: the swing foot reaches behind and lands toe first (toe down late in the step, little early)", late > 0.1 && late > 2 * early && seen > 10, `${early.toFixed(2)} early, ${late.toFixed(2)} late`);
  check("stair back: the same pace as the carrier (the steps a minute are the descent's)", Math.abs(descent(2, { ...flight, back: true }).root.fwd - descent(2, flight).root.fwd) < 1e-12);
  // Hands: on the foot bar at hip height, the trunk bent as the video's shoulders say.
  const [pl, pr] = footHands(), { pose, lean } = stairBackPose(3, { hands: [pl, pr], ...flight });
  const cs = Math.cos(lean), sn = Math.sin(lean);
  const arm = (side) => {
    const u = pose.a[`UpperArm_${side}`], m = side === "L" ? 1 : -1, ap = armPoints([u[0], u[1] * m, u[2] * m], pose.a[`LowerArm_${side}`][0]);
    const back = (v) => [v[0] * m, v[1] * cs - v[2] * sn + spineY, v[1] * sn + v[2] * cs];   // the leaned spine frame, left arm, to the root frame
    return { elbow: back(ap.elbow), hand: back(ap.hand) };
  };
  for (const side of ["L", "R"]) {
    const { elbow, hand: palm } = arm(side), want = side === "L" ? pl : pr, shoulder = [(side === "L" ? 1 : -1) * SHOULDER[0], spineY + SHOULDER[1] * cs, SHOULDER[1] * sn];
    const dir = palm.map((v, i) => v - elbow[i]), n = Math.hypot(...dir), wr = elbow.map((v, i) => v + (dir[i] / n) * (n - PALM_M));
    const straight = Math.hypot(...wr.map((v, i) => v - shoulder[i])) / (0.26 + Math.hypot(...wr.map((v, i) => v - elbow[i])));
    check(`stair back: the ${side} palm reaches the foot bar`, Math.hypot(...palm.map((v, i) => v - want[i])) < 0.015, Math.hypot(...palm.map((v, i) => v - want[i])).toFixed(3));
    check(`stair back: the ${side} arm is as straight as the carrier's (0.90 to 0.97)`, straight >= 0.9 && straight <= 0.97, straight.toFixed(3));
  }
  check("stair back: the hands are on the bar a hand's breadth either side (0.36 to 0.48 m apart) at hip height", Math.abs(pl[0] - pr[0] - FOOT_SPAN) < 0.02 && FOOT_SPAN >= 0.36 && FOOT_SPAN <= 0.48 && Math.abs(pl[1] - hipY) < 0.05 && pl[2] > 0.3, `${(pl[0] - pr[0]).toFixed(3)} apart, ${(pl[1] - hipY).toFixed(3)} from hip height, ${pl[2].toFixed(2)} ahead`);
  const line = trunkLine(lean) * 57.2958;
  check("stair back: the hips-to-shoulders line is the measured 23 degrees from vertical (11 to 33 over the clip)", Math.abs(FOOT_TRUNK * 180 / Math.PI - 23) < 1e-9 && line > 11 && line < 33 && Math.abs(line - 23) < 1.5, `${line.toFixed(1)} deg`);
  check("stair back: the spine bend that gives a line is the inverse of the line a bend gives (10 to 40 degrees, both ways)", [10, 20, 30, 40].every((deg) => Math.abs(trunkLine(spineBendFor(deg / 57.2958)) * 57.2958 - deg) < 1e-6) && trunkLine(0.3) < trunkLine(0.6));
  check("stair back: the solved bend is the measured one for the hold made from it (the two agree)", Math.abs(lean - FOOT_LEAN) < 0.03 && stairBackPose(3, flight).lean === FOOT_LEAN, lean.toFixed(3));
  // Two-sided: a bar further away takes more bend, a bar nearer takes less, and one out of reach stops at the cap without breaking.
  const shift = (dz) => [[pl[0], pl[1], pl[2] + dz], [pr[0], pr[1], pr[2] + dz]];
  const far = stairBackPose(3, { hands: shift(0.1), ...flight }).lean, near = stairBackPose(3, { hands: shift(-0.12), ...flight }).lean, out = stairBackPose(3, { hands: shift(1.5), ...flight });
  check("stair back: a bar 10 cm further out takes more bend, 12 cm nearer takes less", far > lean + 0.03 && near < lean - 0.03, `${near.toFixed(2)} ${lean.toFixed(2)} ${far.toFixed(2)}`);
  check("stair back: a bar out of reach stops at the bend cap and the pose stays finite", Math.abs(out.lean - 0.75) < 1e-9 && finite(out.pose), out.lean.toFixed(2));
  check("stair back: the angles are sane and the trunk is bent forward", pose.a.Spine[0] > 0 && finite(pose));
}

{ // A clinician standing by (standIdle.js). Reference: docs/design/animation_reference/stand_idle.md
  const ts = []; for (let t = 0; t < 56; t += 0.02) ts.push(t);
  const lifts = ts.map((t) => standIdle(t).lift), hipX = ts.map((t) => standIdle(t).hips[0]);
  let crossings = 0; for (let i = 1; i < lifts.length; i++) if (lifts[i - 1] < 0 && lifts[i] >= 0) crossings++;
  check("stand idle: breathes 19 a minute (19 breaths in 60 s)", Math.abs(crossings - (BREATH_PER_MIN * 56) / 60) <= 1, `${crossings} in 56 s`);
  check("stand idle: the shoulder line travels 1.5 cm a breath", Math.abs(Math.max(...lifts) - Math.min(...lifts) - BREATH_M) < 1e-3, ((Math.max(...lifts) - Math.min(...lifts)) * 100).toFixed(2));
  const travel = Math.max(...hipX) - Math.min(...hipX), lo = Math.min(...hipX), hi = Math.max(...hipX);
  check("stand idle: the weight goes over by the measured 5.7 cm", Math.abs(travel - SHIFT_M) < 1e-3, (travel * 100).toFixed(2));
  const still = hipX.filter((x) => x < lo + 0.1 * travel || x > hi - 0.1 * travel).length / hipX.length;
  check("stand idle: the hips are still most of the time (one move in a measured 13 s), not a sway", still > 0.6, still.toFixed(2));
  check("stand idle: the move takes about 2 s", (() => { const k = ts.findIndex((t, i) => i && hipX[i - 1] < lo + 0.05 * travel && hipX[i] >= lo + 0.05 * travel); let n = 0; for (let i = k; i < ts.length && hipX[i] < hi - 0.05 * travel; i++) n++; return n * 0.02 > 1.4 && n * 0.02 < 2.6; })());
  check("stand idle: both stances are inside the period", SHIFT_PERIOD_S > 8 && SHIFT_PERIOD_S < 20);
  // Feet stay where they are through the shift: each ankle's sideways place is the hips' travel plus the thigh's own swing.
  let ankleErr = 0;
  for (const t of ts.filter((_, i) => i % 5 === 0)) {
    const p = standIdle(t);
    for (const [side, sgn] of [["L", 1], ["R", -1]]) ankleErr = Math.max(ankleErr, Math.abs(p.hips[0] + sgn * 0.088 + 0.815 * Math.sin(p.a[`Thigh_${side}`][2]) - sgn * STANCE_M / 2));
  }
  check("stand idle: the ankles stay 0.31 m apart and planted through the shift (within 3 mm)", ankleErr < 0.003, (ankleErr * 1000).toFixed(1));
  check("stand idle: the soles stay flat (foot roll undoes the thigh's)", ts.every((t) => { const p = standIdle(t); return Math.abs(p.a.Foot_L[2] + p.a.Thigh_L[2]) < 1e-9 && Math.abs(p.a.Foot_R[2] + p.a.Thigh_R[2]) < 1e-9; }));
  // The clasp: forward kinematics of the solved arms against the measured hands.
  const q = standIdle(3), palms = hands(q), spineY = 1.08, want = CLASP;
  for (const [i, side] of ["L", "R"].entries()) {
    const m = side === "L" ? 1 : -1, u = q.a[`UpperArm_${side}`], ap = armPoints([u[0], u[1] * m, u[2] * m], q.a[`LowerArm_${side}`][0]);
    const palm = [ap.hand[0] * m, ap.hand[1], ap.hand[2]], tgt = want[i], err = Math.hypot(palm[0] - tgt[0], palm[1] - tgt[1], palm[2] - tgt[2]);
    check(`stand idle: the ${side} palm is on the clasp`, err < 0.02, err.toFixed(3));
    const elbow = Math.PI + q.a[`LowerArm_${side}`][0], bend = (elbow * 180) / Math.PI;   // interior angle: a straight arm is 180
    check(`stand idle: the ${side} elbow is bent 106 to 124 degrees (measured), within 10`, bend > 96 && bend < 134, bend.toFixed(0));
  }
  check("stand idle: the palms are 0.18 m or less apart (the wrists measured 0.41 shoulder widths)", Math.abs(palms[0][0] - palms[1][0]) < 0.3 && palms[0][0] > 0 && palms[1][0] < 0);
  // Speaking: a hand comes out, the other stays; silent is the clasp.
  const quiet = standIdle(2, { speaking: 0 }), talk = standIdle(2, { speaking: 1 });
  const moved = (side) => Math.hypot(...hands(talk)[side === "L" ? 0 : 1].map((v, i) => v - hands(quiet)[side === "L" ? 0 : 1][i]));
  check("stand idle: speaking brings one hand out by at least 15 cm and leaves the other", Math.max(moved("L"), moved("R")) > 0.15 && Math.min(moved("L"), moved("R")) < 0.01, `${moved("L").toFixed(2)} / ${moved("R").toFixed(2)}`);
  check("stand idle: not speaking is the clasp whatever the time", [0, 1.3, 7.7].every((t) => Math.abs(hands(standIdle(t))[0][1] - hands(standIdle(0))[0][1]) < 1e-9));
  check("stand idle: the head turns by the look it is given and no more", (() => { const a = standIdle(2).a.Head ?? [0, 0, 0], b = standIdle(2, { look: [0.1, 0.4] }).a.Head; return Math.abs(b[0] - a[0] - 0.1) < 1e-9 && Math.abs(b[1] - a[1] - 0.4) < 1e-9; })());
  check("stand idle: every angle is sane", ts.filter((_, i) => i % 50 === 0).every((t) => finite(standIdle(t, { speaking: t % 2 < 1 ? 1 : 0, look: [0.1, -0.3] }))));
}

console.log(`verifyPeoplePose: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
