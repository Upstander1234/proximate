// verifyPeoplePose.mjs: the pure pose rules of the 3D people, with no browser.
import { bodyState, patientPose, bystanderPose, kneelPose, kneelSpot, reach, armPoints, STAND_HIP, KNEEL_S, KNEEL_UP_S, KNEEL_LUNGE_M, KNEEL_AT } from "../sim3d/people/pose.js";
import { cprPush, CPR_RATE_PER_MIN, CPR_DEPTH_M } from "../sim3d/people/cprStroke.js";
import { WALK, WALK_CYCLE_M, SIT_IDLE, SIT_TALK, clipPose } from "../sim3d/people/clipPose.js";
import { basePose } from "../sim3d/people/pose.js";
import { legPoints } from "../sim3d/people/legs.js";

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

for (const posture of ["supine", "bed", "bedSit", "floorSit"]) {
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
check("pain with a site: a hand goes there", hands(patientPose({ posture: "bedSit", levels: sore, painAt: "chest" }))[1][1] > 0.12);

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

console.log(`verifyPeoplePose: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
