// pose.js: the pure half of people animation. No Babylon: joint angles as plain numbers, so the
// rules can be checked in node (scripts/verifyPeoplePose.mjs). A pose is { a: {Joint: [x, y, z]},
// hips: [dx, dy, dz], lift } in the rig frame of person.js (+z forward, +y up, left side at +x;
// negative x swings a hanging limb forward). Animation reads physiology and never writes it.

import { clipPose, WALK, SIT_IDLE, SIT_TALK } from "./clipPose.js";
import { legIK, ankleOnToe, ANKLE_H, HEEL, TOE, LINK, EPS } from "./legs.js";

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const TAU = Math.PI * 2;
// Rig lengths in m, from person_a.glb. The forearm includes the palm.
const UPPER = 0.26, FORE = 0.3, THIGH = 0.4, SHIN = 0.415, KNEE_PAD = 0.085, FOOT = 0.085;
export const SHOULDER = [0.195, 0.33, 0];
/** Shoulder joint to the palm with the arm straight, m (the rig's upper arm plus its forearm, palm included). */
export const ARM_REACH_M = UPPER + FORE;

export const emptyPose = () => ({ a: {}, hips: [0, 0, 0], lift: 0 });
const add = (p, j, x, y = 0, z = 0) => { const a = (p.a[j] ??= [0, 0, 0]); a[0] += x; a[1] += y; a[2] += z; };
const put = (p, j, x, y = 0, z = 0) => { p.a[j] = [x, y, z]; };
/** Move a joint from where the pose has it toward `to` by weight w. */
const toward = (p, j, to, w) => {
  const a = (p.a[j] ??= [0, 0, 0]);
  for (let i = 0; i < 3; i++) a[i] += ((to[i] ?? 0) - a[i]) * w;
};

export function basePose(pose, phase = 0) {
  const p = emptyPose();
  if (pose === "walk") {
    // The CC0 Quaternius Walk_Loop, retargeted offline (docs/design/animation_reference/walk.md).
    return clipPose(WALK, phase);
  } else if (pose === "sitIdle") {
    // The CC0 Quaternius Sitting_Idle_Loop, hips left where the seat put them. `phase` is in cycles.
    return clipPose(SIT_IDLE, phase);
  } else if (pose === "sitTalk") {
    // The CC0 Quaternius Sitting_Talking_Loop: a seated person speaking, hips left where the seat put them.
    return clipPose(SIT_TALK, phase);
  } else if (pose === "sit" || pose === "floorSit") {
    const floor = pose === "floorSit";
    put(p, "Thigh_L", -Math.PI / 2, 0, floor ? 0.08 : 0.05); put(p, "Thigh_R", -Math.PI / 2, 0, floor ? -0.08 : -0.05);
    put(p, "Shin_L", floor ? 0.1 : Math.PI / 2); put(p, "Shin_R", floor ? 0.1 : Math.PI / 2);
    if (floor) { put(p, "Spine", -0.2); put(p, "Head", 0.15); }
    put(p, "UpperArm_L", -0.45, 0, 0.1); put(p, "UpperArm_R", -0.45, 0, -0.1);
    put(p, "LowerArm_L", -0.75); put(p, "LowerArm_R", -0.75);
  } else if (pose === "curbSit") {
    // Low on a curb: knees up, feet flat on the road, forearms resting on the knees.
    const leg = legIK(CURB_HIP_Y, 0, ANKLE_H, CURB_FOOT_Z);
    for (const s of ["L", "R"]) {
      const out = s === "L" ? 0.1 : -0.1;
      put(p, `Thigh_${s}`, leg.thigh, 0, out); put(p, `Shin_${s}`, leg.shin); put(p, `Foot_${s}`, -(leg.thigh + leg.shin));
      hand(p, s, [0.13, 0.06, 0.4], 1);
    }
    put(p, "Spine", 0.3); put(p, "Head", -0.15);
  } else if (pose === "work") {
    return kneelPose(1, phase);
  } else {
    put(p, "UpperArm_L", 0, 0, 0.04); put(p, "UpperArm_R", 0, 0, -0.04);
    put(p, "LowerArm_L", -0.12); put(p, "LowerArm_R", -0.12);
  }
  return p;
}

// ---- arms ----------------------------------------------------------------------------------

const rx = ([x, y, z], t) => [x, y * Math.cos(t) - z * Math.sin(t), y * Math.sin(t) + z * Math.cos(t)];
const ry = ([x, y, z], t) => [x * Math.cos(t) + z * Math.sin(t), y, -x * Math.sin(t) + z * Math.cos(t)];
const rz = ([x, y, z], t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t), z];

/** Left arm forward kinematics in the spine frame: where the elbow and hand end up. */
export function armPoints(upper, elbow) {
  const turn = (v) => ry(rx(rz(v, upper[2]), upper[0]), upper[1]);
  const e = turn([0, -UPPER, 0]), h = turn(rx([0, -FORE, 0], elbow));
  const E = [SHOULDER[0] + e[0], SHOULDER[1] + e[1], e[2]];
  return { elbow: E, hand: [E[0] + h[0], E[1] + h[1], E[2] + h[2]] };
}

const cache = new Map();
/** Angles that put a hand on `target` (spine frame, given for the left side; "R" mirrors it). */
export function reach(side, target) {
  const key = target.map((v) => v.toFixed(3)).join();
  let sol = cache.get(key);
  if (!sol) {
    const lo = [-2.8, -1.4, -0.2, -2.5], hi = [0.6, 1.4, 1.1, 0];
    const cost = (q) => {
      const { elbow, hand } = armPoints(q, q[3]);
      let c = (hand[0] - target[0]) ** 2 + (hand[1] - target[1]) ** 2 + (hand[2] - target[2]) ** 2;
      // keep the elbow out of the trunk, and prefer the less twisted of equal answers
      if (Math.abs(elbow[0]) < 0.19 && elbow[2] < 0.1) c += (0.19 - Math.abs(elbow[0])) ** 2 * 2;
      return c + 0.0008 * (q[1] ** 2 + (q[2] - 0.15) ** 2);
    };
    let best = null;
    for (const start of [[-0.5, -0.5, 0.3, -1.8], [-1.2, 0, 0.3, -1], [-0.2, -1, 0.5, -2.2]]) {
      const q = start.slice();
      let c = cost(q);
      for (let step = 0.4; step > 0.004; step *= 0.6) {
        for (let moved = true, n = 0; moved && n < 30; n++) {
          moved = false;
          for (let i = 0; i < 4; i++) for (const d of [step, -step]) {
            const was = q[i];
            q[i] = clamp(was + d, lo[i], hi[i]);
            const next = cost(q);
            if (next < c - 1e-9) { c = next; moved = true; } else q[i] = was;
          }
        }
      }
      if (!best || c < best.c) best = { q, c };
    }
    if (cache.size > 3000) cache.clear();
    cache.set(key, (sol = best.q));
  }
  const [x, y, z, e] = sol, s = side === "L" ? 1 : -1;
  return { upper: [x, y * s, z * s], lower: [e, 0, 0] };
}
function hand(p, side, target, w) {
  if (w <= 0.001) return;
  const r = reach(side, target);
  toward(p, `UpperArm_${side}`, r.upper, w);
  toward(p, `LowerArm_${side}`, r.lower, w);
}

// ---- kneeling ------------------------------------------------------------------------------

export const STAND_HIP = THIGH + SHIN + FOOT;

// The way down is one lunge, timed and shaped from a reference clip (ceLw5yTkG8g 1:16 to 1:20, an
// EMT dropping to a half kneel beside a seated patient; tracked frame by frame, see
// docs/design/animation_reference/kneel.md). What the clip shows, and the numbers taken from it:
// - The lead foot steps out about 0.5 m, lands on its heel and takes the weight. The trailing foot
//   stays where it was, on its toes with the heel rising, for the whole drop.
// - The pelvis does not fall straight down. It travels forward over the lead foot as it lowers, the
//   trunk leaning 35 to 45 degrees while the hands reach out, and the rear knee meets the floor about
//   1.1 s after the lead foot lands.
// - After the knee is down the trunk comes upright (about 30 degrees to about 10 over 0.9 s) and the
//   hips come up and forward over the knee.
// - Settled: lead thigh a little above horizontal, lead shin leaning forward about 30 degrees, rear
//   thigh tipped forward about 23 degrees from vertical, rear shin lying along the floor behind it
//   and the rear foot pointing down and back on its toes, hip height about 0.46 m.
// Where the clip leaves a choice, the leg lengths decide it: the rear knee lands where a shin's
// length back from the planted rear ankle puts it, and the hips are then wherever a thigh's length
// from that knee puts them, so nothing stretches and no planted foot slides.
// The clip shows the way down only; the way up is the same path run backward.
export const KNEEL_S = 2.4;      // seconds, standing to settled: 0.35 s of weight shift, then 2.05 s from the lead foot leaving (the clip: about 2 s)
export const KNEEL_UP_S = 1.5;   // seconds, settled to standing (an inference: faster than down, as a rise is)
const U_STEP = 0.35, U_LAND = 0.8, U_DOWN = 1.5;  // lead foot leaves the floor, lands, rear knee lands
export const KNEEL_AT = { step: U_STEP / KNEEL_S, land: U_LAND / KNEEL_S, down: U_DOWN / KNEEL_S };  // the same, as fractions of the way down
const LEAD_FOOT_Z = 0.5;         // where the lead foot lands, ahead of the standing ankle (clip: about 0.5 m)
const LEAD_HEEL_STRIKE = -0.12;  // lead foot pitch at landing, toes up: no anchor beyond "lands on the heel"
const LEAD_CLEAR = 0.09;         // how high the lead ankle rises while swinging: no anchor
const REST_TOE = -0.01 + TOE;    // z of the standing toe tip
const PSI_DOWN = 0.77;           // rear foot pitch when the knee lands: heel up, toe planted (about 44 degrees)
const REAR_FOOT_SETTLED = 2.1;   // rear foot pitch settled: down and a little back (the clip: 120 to 140 degrees from forward)
const HIP_SETTLED = 0.45;        // hip height settled (the clip: 0.46 m)
const KNEE_FLOOR = KNEE_PAD;     // the knee's pad rests on the floor, so the joint is this high

const smooth = (x) => x * x * (3 - 2 * x);
/**
 * C1 interpolation through [time, value] keys, flat before the first and after the last. Monotone
 * between keys (a rising run never dips below its start), so a value that is meant to stay at or
 * above zero does.
 */
function track(keys, u) {
  const n = keys.length - 1;
  if (u <= keys[0][0]) return keys[0][1];
  if (u >= keys[n][0]) return keys[n][1];
  let i = 0;
  while (keys[i + 1][0] < u) i++;
  const [t0, v0] = keys[i], [t1, v1] = keys[i + 1], h = t1 - t0, x = (u - t0) / h;
  const seg = (j) => (keys[j + 1][1] - keys[j][1]) / (keys[j + 1][0] - keys[j][0]);
  const slope = (j) => {
    if (j === 0 || j === n) return 0;
    const a = seg(j - 1), b = seg(j);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const m0 = slope(i) * h, m1 = slope(i + 1) * h;
  return (2 * x ** 3 - 3 * x ** 2 + 1) * v0 + (x ** 3 - 2 * x ** 2 + x) * m0 + (-2 * x ** 3 + 3 * x ** 2) * v1 + (x ** 3 - x ** 2) * m1;
}
/** Ankle height that rests a foot pitched psi (toes down) on the floor, whichever end touches. */
const ankleOnFloor = (psi) => ANKLE_H * Math.cos(psi) + Math.max(TOE * Math.sin(psi), -HEEL * Math.sin(psi));

// Where the rear knee lands: a shin's length back from the planted rear ankle.
const REAR_AT_DOWN = ankleOnToe(PSI_DOWN, REST_TOE);
const KNEE_Z = REAR_AT_DOWN.z + Math.sqrt(LINK ** 2 - (REAR_AT_DOWN.y - KNEE_FLOOR) ** 2);
const hipZAt = (hy) => KNEE_Z - Math.sqrt(THIGH ** 2 - (hy - KNEE_FLOOR) ** 2);   // hips a thigh's length from the knee
/** How far ahead of where the person stood the hips end up. Whoever places the body stands this far back. */
export const KNEEL_LUNGE_M = hipZAt(HIP_SETTLED);
const Z_DOWN = 0.26;             // hips' forward travel when the knee lands (a choice; the height follows from the leg lengths)
const Y_DOWN = KNEE_FLOOR + Math.sqrt(THIGH ** 2 - (KNEE_Z - Z_DOWN) ** 2);
const PELVIS_Y = [[0, STAND_HIP], [U_STEP, 0.885], [U_LAND, 0.78], [1.15, 0.6], [U_DOWN, Y_DOWN]];
const PELVIS_Z = [[0, 0], [U_STEP, 0], [U_LAND, 0.13], [1.15, 0.2], [U_DOWN, Z_DOWN]];
const REAR_PSI = [[0, 0], [0.7, 0], [1.1, 0.3], [U_DOWN, PSI_DOWN]];
const TRUNK = [[0, 0], [U_STEP, 0.05], [U_LAND, 0.25], [1.2, 0.72], [U_DOWN, 0.7], [1.95, 0.4], [KNEEL_S, 0.18]];

/** The joint angles of one leg from the thigh joint's position, the ankle's, and the foot's absolute pitch. */
function stanceLeg(hy, hz, ankle, psi) {
  const l = legIK(hy, hz, ankle.y, ankle.z);
  return { thigh: l.thigh, shin: l.shin, foot: psi - (l.thigh + l.shin) };
}

/**
 * s 0..1: standing, down through a lunge to a half kneel (lead foot planted, the other knee down).
 * `t` is seconds of hand work; `high` is true when the patient is up on a bed. The hips end
 * KNEEL_LUNGE_M ahead of where the person stood.
 * `turn` is how far the upper body ends up turned from the way the legs lunge, positive to the
 * person's left: the patient lies to the side, so the legs lunge along the patient and the chest
 * comes round to face them (a lead leg pointed straight at a person on the floor would be in them).
 */
export function kneelPose(s, t = 0, high = false, turn = 0) {
  const u = clamp(s) * KNEEL_S, p = emptyPose();
  let hy, hz, rear;
  if (u < U_DOWN) {
    hy = track(PELVIS_Y, u); hz = track(PELVIS_Z, u);
    const psi = track(REAR_PSI, u);
    rear = stanceLeg(hy, hz, ankleOnToe(psi, REST_TOE), psi);       // toe planted, heel rising
  } else {
    // Knee on the floor and staying there. The hips rise and come forward over it, the shin settles
    // along the floor, and the foot rolls from heel-up to pointing back with its toe dragging.
    const f = smooth((u - U_DOWN) / (KNEEL_S - U_DOWN));
    hy = Y_DOWN + (HIP_SETTLED - Y_DOWN) * f; hz = hipZAt(hy);
    const a = PSI_DOWN + (REAR_FOOT_SETTLED - PSI_DOWN) * smooth(clamp((u - U_DOWN) / 0.3));  // the foot rolls in the first 0.3 s
    const ay = Math.max(ankleOnFloor(a), KNEE_FLOOR + 1e-3);
    const link = Math.acos(clamp((KNEE_FLOOR - ay) / LINK, -1, 1));     // the knee-to-ankle line's pitch
    const thigh = Math.atan2(hz - KNEE_Z, hy - KNEE_FLOOR), k = link - EPS;
    rear = { thigh, shin: k - thigh, foot: a - k };
  }
  // The lead foot: still, then swings out and lands on its heel, then the sole comes down flat.
  let lead;
  if (u < U_STEP) lead = stanceLeg(hy, hz, { y: ANKLE_H, z: -0.01 }, 0);
  else {
    const heel = LEAD_FOOT_Z - HEEL;                                   // the heel's z once planted
    const pivot = (psi) => ({ y: ANKLE_H * Math.cos(psi) - HEEL * Math.sin(psi), z: heel + ANKLE_H * Math.sin(psi) + HEEL * Math.cos(psi) });
    if (u < U_LAND) {
      const e = smooth((u - U_STEP) / (U_LAND - U_STEP));
      const psi = 0.45 * Math.sin(Math.PI * e) + LEAD_HEEL_STRIKE * e ** 3;
      const land = pivot(LEAD_HEEL_STRIKE);
      lead = stanceLeg(hy, hz, { y: ankleOnFloor(psi) + (land.y - ankleOnFloor(LEAD_HEEL_STRIKE)) * e + LEAD_CLEAR * Math.sin(Math.PI * e), z: -0.01 + (land.z + 0.01) * e }, psi);
    } else {
      const psi = LEAD_HEEL_STRIKE * (1 - smooth(clamp((u - U_LAND) / 0.25)));
      lead = stanceLeg(hy, hz, pivot(psi), psi);
    }
  }
  put(p, "Thigh_R", rear.thigh); put(p, "Shin_R", rear.shin); put(p, "Foot_R", rear.foot);
  put(p, "Thigh_L", lead.thigh); put(p, "Shin_L", lead.shin); put(p, "Foot_L", lead.foot);
  p.hips[1] = hy - STAND_HIP; p.hips[2] = hz;
  const lean = track(TRUNK, u), w = smooth(clamp(s));
  put(p, "Spine", lean, turn * smooth(clamp((u - 0.2) / (U_DOWN - 0.2)))); put(p, "Head", 0.12 - 0.35 * lean * w);
  const stand = basePose("stand");
  for (const j of ["UpperArm_L", "UpperArm_R", "LowerArm_L", "LowerArm_R"]) put(p, j, ...stand.a[j]);
  const k = Math.sin(t * TAU * 0.6), l = Math.sin(t * TAU * 0.37 + 1), reachW = smooth(clamp((s - 0.4) / 0.35));
  hand(p, "L", [0.11 + 0.02 * l, (high ? 0.2 : 0.02) + 0.03 * k, 0.4 + 0.02 * k], reachW);
  hand(p, "R", [0.09 - 0.02 * k, (high ? 0.18 : 0.04) - 0.03 * l, 0.38 - 0.03 * k], reachW);
  return p;
}

/**
 * Points given in the body's frame, seen from the torso: relative to the spine joint on x and z,
 * with the torso's twist about the vertical undone. y stays a height above the feet.
 */
export function torsoFrame(points, spineAt, yaw = 0) {
  return points.map(([x, y, z]) => ry([x - spineAt[0], y, z - spineAt[2]], -yaw));
}

/**
 * How far the trunk leans so both hands can get to their targets. Targets are in the frame of
 * the torso (see torsoFrame: x left, y up, z forward, from the spine joint); spineY is the height of the spine joint.
 */
export function leanFor(targets, spineY) {
  let best = 0.45, cost = Infinity;
  for (let lean = 0.15; lean <= 1.25; lean += 0.05) {
    const sy = spineY + SHOULDER[1] * Math.cos(lean), sz = SHOULDER[1] * Math.sin(lean);
    let c = 0.03 * (lean - 0.45) ** 2;
    for (const [x, y, z] of targets) c += Math.max(0, Math.hypot(Math.abs(x) - SHOULDER[0], y - sy, z - sz) - 0.5) ** 2;
    if (c < cost - 1e-9) { cost = c; best = lean; }
  }
  return best;
}

/**
 * The trunk lean at which the arms are locked: the two hands sit `len` from their shoulders on
 * average (one hand rests on the other, so the arm to the top one is a little shorter and bends a
 * little, and the arm to the lower one is a little past straight, which it takes as fully
 * extended), so a hand that is pushed down can only follow if the shoulder comes down with it, and
 * the trunk rocks. Same frames as leanFor, and the further left hand takes the left shoulder as
 * handsTo does. The first lean, from upright, at which the hands are in reach of straight arms; if
 * they never are, the lean that gets nearest; if they already are (a high bed), leanFor's.
 */
export function lockedLean(targets, spineY, len, maxLean = 1.25) {
  const [l, r] = targets[0][0] >= targets[1][0] ? targets : [targets[1], targets[0]];
  const away = (lean) => {
    const sy = spineY + SHOULDER[1] * Math.cos(lean), sz = SHOULDER[1] * Math.sin(lean);
    return (Math.hypot(l[0] - SHOULDER[0], l[1] - sy, l[2] - sz) + Math.hypot(r[0] + SHOULDER[0], r[1] - sy, r[2] - sz)) / 2;
  };
  const LO = 0.15, HI = maxLean, STEP = 0.01;
  if (away(LO) <= len) return leanFor(targets, spineY);
  let best = LO, near = Infinity;
  for (let a = LO; a < HI; a += STEP) {
    const b = Math.min(HI, a + STEP), db = away(b);
    if (db <= len) {          // away(a) > len >= away(b): the crossing is in between
      let lo = a, hi = b;
      for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (away(m) > len) lo = m; else hi = m; }
      return hi;
    }
    if (db < near) { near = db; best = b; }
  }
  return best;
}

/** Hand targets from torsoFrame as the arms see them: in the spine frame once the trunk has leaned. */
export function inLeanedSpine(targets, spineY, lean) {
  const c = Math.cos(lean), s = Math.sin(lean);
  return targets.map(([x, y, z]) => { const dy = y - spineY; return [x, dy * c + z * s, z * c - dy * s]; });
}

/** Put one hand on a target in the spine frame (x positive on the rig's L side, as handsTo takes it): the arm goes there with weight w. */
export function handTo(p, side, target, w = 1) {
  hand(p, side, side === "L" ? target : [-target[0], target[1], target[2]], w);
  return p;
}

/** Put both hands on targets given in the spine frame: the further left one takes the left hand. */
export function handsTo(p, targets, w = 1, step = 0.02) {
  const [l, r] = targets[0][0] >= targets[1][0] ? targets : [targets[1], targets[0]];
  const grid = (v) => Math.round(v / step) * step; // 2 cm unless asked, so solved arms are reused
  hand(p, "L", [grid(l[0]), grid(l[1]), grid(l[2])], w);
  hand(p, "R", [grid(-r[0]), grid(r[1]), grid(r[2])], w);
  return p;
}

// ---- the patient ---------------------------------------------------------------------------

/**
 * What the body shows, read from vitals. Levels 0..1.
 * Cut points: a resting adult breathes 12 to 20; SpO2 under 94 is short of oxygen (the 2D game's
 * own line); EtCO2 under 35 is blowing off CO2, under 30 with a fast rate is where the hands
 * cramp (carpopedal spasm). The ramps between are animation choices.
 */
export function bodyState({ cons = "awake", rr = 14, spo2 = 98, etco2 = 38, pain = 0 } = {}) {
  const awake = cons === "awake", drowsy = cons === "drowsy" || cons === "confused";
  const out = !awake && !drowsy;
  const blowing = clamp((35 - etco2) / 7), fast = clamp((rr - 19) / 5);
  const panic = awake && spo2 >= 95 ? fast * blowing : 0;
  const dyspnea = out ? 0 : Math.max(clamp((94 - spo2) / 8), fast) * (awake ? 1 : 0.5);
  return { awake, drowsy, out, dyspnea, panic, cramp: panic * clamp((31 - etco2) / 4), pain: awake ? clamp((pain - 2) / 5) : 0 };
}

// Both hands round the right shin of someone sitting: just under the middle of it, which is as far
// down as this rig's arms reach, the trunk turned a little to that side. In the body's frame; the
// spine joint stands 1.08 m up (stairCarry.js). Seen in a browser on the patient's own body.
const SHIN_GRIP = [[-0.14, 0.75, 0.46], [-0.17, 0.7, 0.42]], SHIN_TURN = -0.3, SPINE_Y = 1.08;
const PAIN_AT = { chest: [0.02, 0.2, 0.15], abdomen: [0.03, 0.04, 0.15], head: [0.1, 0.55, 0.1] };

// A6: coming up off the floor. Angles for a trunk folded from supine to sitting, and for the legs
// drawing up under it. All four are modeling choices with no anchor: a fully flexed lumbar spine is
// about 60 degrees and the model splits the trunk between Hips, Spine and Chest, so this is what
// reads as sitting up on this rig, not a measured range of motion.
const UP_SPINE = 0.95, UP_HEAD = -0.35, UP_THIGH = -0.55, UP_SHIN = 0.75;   // the hips flex forward (negative thigh x), so the knees come up and the legs stay off the mattress
// Retching: the head goes to one side and the trunk curls over. Modeling choices.
/** The anim postures that are already lying down: laid flat from a seat means these are left alone, not reset to supine. */
export const LYING_POSES = new Set(["supine", "bed", "bedProp", "bedLegUp", "bedLeft", "bedRight", "curledLeft"]);
// Propped in bed: modeling choices with no anchor (a semi-Fowler head-of-bed angle is about 30 to 45 degrees).
const PROP_UP_LEFT = 0.3;
const PROP_SPINE = 0.75, PROP_HEAD = -0.3, PROP_THIGH = 0.1, PROP_SHIN = 0.2;
// Lying on a side (recovery position): which side is down for each posture, and the top leg's hip and knee flexion.
const SIDE_DOWN = { bedLeft: "left", bedRight: "right", curledLeft: "left" };
// Curled up on a side: hips, knees and trunk flexed, arms tucked to the chest. Modeling choices, no anchor.
const CURL_HIP = 1.45, CURL_KNEE = 1.7, CURL_SPINE = 0.45;
// A hip joint 0.09 m over a curb (callStage.js BODY_HALF) and feet flat on the road below it, 0.15 m lower
// (world/units.js CURB_HEIGHT_M). How far out the feet go is a modeling choice.
const CURB_HIP_Y = 0.24, CURB_FOOT_Z = 0.5;
const SIDE_HIP = 1.0, SIDE_KNEE = 1.1;
// A raised leg on pillows: hip and knee flexion, radians.
const LEG_HIP = 0.55, LEG_KNEE = 0.12;
const RETCH_SPINE = 0.35, RETCH_HEAD_Y = 0.9, RETCH_HEAD_X = 0.25;

/**
 * Sitting on the ground holding the right ankle: that knee drawn up with the foot flat, the trunk
 * leaned over it and both hands round it. The knee's angles follow from the leg lengths, so the
 * ankle rests just off the ground. Modeling choices, no anchor.
 */
const ANKLE_THIGH = 2.35, ANKLE_LEAN = 0.8, SPINE_UP = 0.18; // SPINE_UP: the spine joint over the hips, m (stairCarry.js)
function holdAnkle(p, w) {
  const kneeY = -THIGH * Math.cos(ANKLE_THIGH), kneeZ = THIGH * Math.sin(ANKLE_THIGH);
  const shin = -Math.acos(clamp(kneeY / SHIN, -1, 1)), ankleZ = kneeZ - SHIN * Math.sin(shin);
  toward(p, "Thigh_R", [-ANKLE_THIGH, 0, -0.08], w); toward(p, "Shin_R", [ANKLE_THIGH + shin], w); toward(p, "Foot_R", [0.2], w);
  toward(p, "Spine", [ANKLE_LEAN], w); toward(p, "Head", [-0.35], w);
  handsTo(p, inLeanedSpine([[-0.04, 0.11, ankleZ - 0.05], [-0.17, 0.08, ankleZ - 0.02]], SPINE_UP, ANKLE_LEAN), w);
}

/** On their feet, feeling their own left wrist for a pulse, letting go now and then. */
function checkWrist(p, t, w) {
  const on = w * clamp(0.5 + 3 * Math.sin(t * 0.7 + 0.6));
  hand(p, "L", [0.03, 0.1, 0.27], on);
  hand(p, "R", [-0.07, 0.13, 0.24], on);
  add(p, "Head", 0.3 * on);
  add(p, "Spine", 0.05 * on, 0.05 * w * Math.sin(t * 0.9));
}

/**
 * posture: supine | bed | bedProp | bedLegUp | bedLeft | bedRight | curledLeft | bedSit | floorSit | curbSit | stand. levels: bodyState() values, already smoothed, plus
 * `up` (0-1, how far off the floor the trunk is: patientSigns.sitUp) and `retch` (0-1, a pulse the
 * caller decays while the patient is vomiting). t seconds, breath -1..1 (chest), painAt only where
 * the scenario says where it hurts; holds is the same places, for a hand kept there pain or no pain.
 * `comfort` is a position the patient holds on their own (call/patientComfort.js): kneesUp,
 * cradleArmR, cradleArmL (curledSide is the curledLeft posture itself). `flinch` is { part, k, react }
 * from a hurt part being touched (call/patientFlinch.js); `fear` is { kind, k } with a needle or mask
 * coming near (call/patientFear.js). All three are layers over the posture and default to off.
 */
export function patientPose({ posture, levels: L, t = 0, breath = 0, painAt = null, legUp: seatedLegUp = false, holds = null, seatTop = null, comfort = null, flinch = null, fear = null }) {
  const side = SIDE_DOWN[posture] ?? null, propped = posture === "bedProp", legUp = posture === "bedLegUp";
  const lying = posture === "supine" || posture === "bed" || propped || legUp || !!side, edge = posture === "bedSit";
  const upright = posture === "stand";
  const p = basePose(lying || upright ? "stand" : edge ? "sit" : posture === "curbSit" ? "curbSit" : "floorSit");
  // Sitting on a real surface: solve both legs to keep the soles flat on the floor.
  // The host puts the root so the hip joint sits a thigh radius over the seat top.
  if (edge && seatTop != null) {
    const rootY = seatTop + 0.085 - STAND_HIP;
    const leg = legIK(STAND_HIP + p.hips[1], p.hips[2], ANKLE_H - rootY, 0.38);
    for (const s of ["L", "R"]) {
      const out = s === "L" ? 0.08 : -0.08;
      p.a[`Thigh_${s}`] = [leg.thigh, 0, out]; p.a[`Shin_${s}`] = [leg.shin, 0, 0];
      p.a[`Foot_${s}`] = [-(leg.thigh + leg.shin), 0, -out];
    }
  }
  if (propped) {
    // Propped on pillows, the semi-Fowler position taught for breathing trouble: trunk about 45 degrees up
    // off the mattress, head back against the pillow, legs out with the knees a little soft. Modeling choice, no anchor.
    add(p, "Spine", PROP_SPINE); add(p, "Head", PROP_HEAD);
    for (const s of ["L", "R"]) { add(p, `Thigh_${s}`, PROP_THIGH); add(p, `Shin_${s}`, PROP_SHIN); }
  }
  if (side) {
    // On one side, the recovery position: the top leg drawn up in front with the knee bent so it holds the body
    // from rolling onto its face, the top arm forward across the chest, the bottom arm forward under the head.
    // The body's roll itself is the root's (peopleAnim.js); these are the joints in the body's own frame.
    const top = side === "left" ? "R" : "L", under = side === "left" ? "L" : "R", k = top === "R" ? -1 : 1;
    put(p, `Thigh_${top}`, -SIDE_HIP, 0, 0.05 * k); put(p, `Shin_${top}`, SIDE_KNEE);
    put(p, `UpperArm_${top}`, -0.75, 0, 0.35 * k); put(p, `LowerArm_${top}`, -1.1);
    put(p, `UpperArm_${under}`, -0.5, 0, -0.25 * k); put(p, `LowerArm_${under}`, -0.9);
    add(p, "Head", 0, 0, 0.12 * (top === "R" ? 1 : -1));
  }
  if (posture === "curledLeft") {
    add(p, "Spine", CURL_SPINE); add(p, "Head", 0.35);
    put(p, "Thigh_R", -CURL_HIP, 0, -0.05); put(p, "Shin_R", CURL_KNEE);
    put(p, "Thigh_L", -CURL_HIP + 0.2); put(p, "Shin_L", CURL_KNEE - 0.1);
    for (const s of ["L", "R"]) hand(p, s, [0.05, 0.18, 0.2], 1);
  }
  // A position held on their own: knees drawn up over a sore belly, or an arm cradled across the
  // chest. The curled side is the curledLeft posture above; the scene rolls the body onto it.
  if (comfort === "kneesUp") {
    if (lying) {
      put(p, "Thigh_L", -1.85, 0, 0.08); put(p, "Thigh_R", -1.85, 0, -0.08);
      put(p, "Shin_L", 1.55); put(p, "Shin_R", 1.55);
      put(p, "Foot_L", 0.3); put(p, "Foot_R", 0.3);
      handsTo(p, [[0.09, 0.06, 0.16], [-0.09, 0.06, 0.16]], 1);
      add(p, "Spine", 0.06); add(p, "Head", 0.12);
    } else {
      add(p, "Spine", 0.32); add(p, "Head", 0.18);
      handsTo(p, [[0.08, 0.06, 0.17], [-0.08, 0.06, 0.17]], 1);
    }
  } else if (comfort === "cradleArmR") {
    hand(p, "R", [-0.05, 0.2, 0.17], 1); hand(p, "L", [-0.08, 0.16, 0.22], 1);
    add(p, "Head", 0.12, 0.15); add(p, "Spine", 0.05);
  } else if (comfort === "cradleArmL") {
    hand(p, "L", [0.05, 0.2, 0.17], 1); hand(p, "R", [0.08, 0.16, 0.22], 1);
    add(p, "Head", 0.12, -0.15); add(p, "Spine", 0.05);
  }
  const slump = L.out ?? 0, sleepy = L.drowsy ?? 0;
  // Unresponsive: still. The head falls to one side; a sitter folds.
  if (slump) {
    if (lying) add(p, "Head", -0.05 * slump, 0.5 * slump, 0.12 * slump);
    else {
      add(p, "Spine", (edge ? 0.35 : 0.1) * slump, 0, 0.2 * slump);
      add(p, "Head", 0.6 * slump, 0, 0.25 * slump);
      for (const s of ["L", "R"]) { toward(p, `UpperArm_${s}`, [-0.15, 0, s === "L" ? 0.18 : -0.18], slump); toward(p, `LowerArm_${s}`, [-0.3], slump); }
    }
  }
  // Drowsy: the head sinks, then catches.
  if (sleepy) {
    const u = (t % 6) / 6, nod = u < 0.8 ? u / 0.8 : 1 - (u - 0.8) / 0.2;
    if (lying) add(p, "Head", 0, 0.3 * sleepy * Math.sin(t * 0.6));
    else { add(p, "Head", (0.15 + 0.35 * nod) * sleepy, 0, 0.12 * sleepy); add(p, "Spine", (0.1 + 0.08 * nod) * sleepy, 0, 0.08 * sleepy); }
  }
  const { dyspnea: d = 0, panic = 0, cramp = 0, pain = 0 } = L;
  // Work of breathing: the shoulders heave and the head lifts with each breath in.
  const effort = Math.max(d, panic * 0.7);
  const b = clamp(breath, -0.2, 1);
  p.lift = 0.045 * effort * b;
  add(p, "Spine", -0.07 * effort * b);
  add(p, "Head", -0.08 * effort * b);
  // Tripod: someone awake, upright and short of breath leans on their knees.
  const tri = edge ? clamp((d - panic - 0.35) / 0.4) : 0;
  if (tri) {
    add(p, "Spine", 0.5 * tri); add(p, "Head", -0.4 * tri);
    for (const s of ["L", "R"]) hand(p, s, [0.14, 0.07, 0.42], tri);
  } else if (!lying && d) add(p, "Spine", 0.12 * d);
  if (panic) {
    // Hands drawn up to the chest, rocking (seated) or the head rolling side to side (lying).
    for (const s of ["L", "R"]) {
      hand(p, s, [0.07, 0.2 + 0.015 * Math.sin(t * 2.3 + (s === "L" ? 0 : 2)), 0.19], panic);
      add(p, `Hand_${s}`, -1.1 * cramp);
    }
    if (lying) add(p, "Head", 0, 0.25 * panic * Math.sin(t * 2.1));
    else { add(p, "Spine", (0.08 + 0.1 * Math.sin(t * TAU * 0.45)) * panic); add(p, "Head", 0.1 * panic); }
  }
  const at = PAIN_AT[holds ?? painAt], hold = holds ? 1 - slump : pain;
  if (at && hold) hand(p, "R", [-at[0], at[1], at[2]], hold);
  if (at && pain && !lying) add(p, "Spine", 0.12 * pain);
  if (painAt === "lowerLeg" && edge && pain) {
    const to = torsoFrame(SHIN_GRIP, [0, 0, 0], SHIN_TURN), lean = leanFor(to, SPINE_Y);
    toward(p, "Spine", [lean, SHIN_TURN, 0], pain); toward(p, "Head", [-0.5 * lean, 0, 0], pain);
    handsTo(p, inLeanedSpine(to, SPINE_Y, lean), pain);
  }
  if (holds === "ankle" && posture === "floorSit") holdAnkle(p, 1 - slump);
  if (upright && holds === "wrist") checkWrist(p, t, 1 - slump);
  // Coming up off the floor. Only means anything for somebody who is lying down; a patient already
  // sitting on the edge of a bed has nowhere to come up from. The legs draw up under the trunk and
  // one arm goes back to prop on, which is how a man actually gets off a bathroom floor.
  const up = lying ? clamp(L.up ?? 0) * (propped ? PROP_UP_LEFT : 1) : 0;   // someone propped up has already done most of the sitting up
  if (up > 0.001) {
    add(p, "Spine", UP_SPINE * up);
    add(p, "Head", UP_HEAD * up);
    for (const s of ["L", "R"]) { add(p, `Thigh_${s}`, UP_THIGH * up); add(p, `Shin_${s}`, UP_SHIN * up); }
    hand(p, "R", [-0.22, -0.26, -0.12], up * 0.8);
  }
  // Set after the sitting-up above, which draws both legs up for anyone awake: the raised leg stays where it is propped.
  if (legUp) {
    // Flat on the back with the right leg raised and resting on pillows, the way a swollen leg is elevated:
    // hip flexed about 30 degrees, knee almost straight, the foot relaxed. Modeling choice, no anchor.
    put(p, "Thigh_R", -LEG_HIP); put(p, "Shin_R", LEG_KNEE); put(p, "Foot_R", 0.25);
  }
  // Sitting with the right leg out straight, the heel up on whatever is in front. Modeling choice, no anchor.
  if (edge && seatedLegUp) { put(p, "Shin_R", LEG_KNEE); put(p, "Foot_R", 0.25); }
  // Retching: head to one side (which is the only thing between him and his own airway) and the
  // trunk curling over it.
  const retch = clamp(L.retch ?? 0);
  if (retch > 0.001) {
    add(p, "Spine", RETCH_SPINE * retch);
    add(p, "Head", RETCH_HEAD_X * retch, RETCH_HEAD_Y * retch);
  }
  // A shock: the muscles in the current's path fire at once, so the trunk arches and the arms jump.
  // Modeling choice, no anchor.
  const jerk = clamp(L.jerk ?? 0);
  if (jerk > 0.001) {
    add(p, "Spine", -0.22 * jerk); add(p, "Head", -0.2 * jerk);
    for (const s of ["L", "R"]) { add(p, `UpperArm_${s}`, -0.35 * jerk); add(p, `LowerArm_${s}`, -0.5 * jerk); }
    p.lift = (p.lift ?? 0) + 0.03 * jerk;
  }
  // A hurt part touched or moved: the part is drawn away and the body guards it. Modeling choices,
  // no anchor. The scene triggers it from call/patientFlinch.js and decays it over a second or two.
  const fl = flinch && flinch.k > 0.001 ? flinch : null;
  if (fl) {
    const w = clamp(fl.k), part = fl.part;
    if (part === "abdo") { add(p, "Spine", 0.32 * w); add(p, "Head", 0.22 * w); handsTo(p, [[0.07, 0.05, 0.16], [-0.07, 0.05, 0.16]], w); }
    else if (part === "chest") { add(p, "Spine", 0.2 * w); add(p, "Head", 0.15 * w); for (const s of ["L", "R"]) hand(p, s, [0.06, 0.19, 0.17], w); }
    else if (part === "head") { add(p, "Head", 0.1 * w, 0.45 * w); add(p, "Spine", -0.06 * w); }
    else if (part === "back") { add(p, "Spine", -0.28 * w); add(p, "Head", -0.16 * w); for (const s of ["L", "R"]) add(p, `UpperArm_${s}`, -0.25 * w); }
    else if (part === "armR" || part === "armL") {
      const s = part === "armR" ? "R" : "L", x = s === "R" ? -1 : 1;
      hand(p, s, [0.13 * x, 0.08, 0.16], w); add(p, "Spine", 0.08 * w); add(p, "Head", 0.06 * w);
    } else if (part === "legR" || part === "legL") {
      const s = part === "legR" ? "R" : "L";
      add(p, `Thigh_${s}`, -0.55 * w, 0, (s === "R" ? -0.1 : 0.1) * w); add(p, `Shin_${s}`, 0.8 * w); add(p, "Spine", -0.08 * w);
    }
    if (fl.react === "groan") add(p, "Head", 0.18 * w);
  }
  // A needle or a mask coming near a feared patient: the arm pulls back, or the face turns away and
  // a hand comes up to keep the mask off. Modeling choices, no anchor.
  const fe = fear && fear.k > 0.001 ? fear : null;
  if (fe) {
    const w = clamp(fe.k);
    if (fe.kind === "needle") {
      hand(p, "R", [-0.15, 0.1, 0.14], w); add(p, "Spine", -0.14 * w); add(p, "Head", -0.1 * w, 0.15 * w);
    } else if (fe.kind === "mask") {
      add(p, "Head", -0.12 * w, 0.5 * w); add(p, "Spine", -0.16 * w, 0, 0.08 * w);
      hand(p, "L", [0.08, 0.34, 0.2], 0.9 * w);
    }
  }
  return p;
}

// ---- the bystander -------------------------------------------------------------------------

/** worry 0..1 raises the hands to the face; speaking 0..1 gestures; turning steps in place. */
export function bystanderPose({ t = 0, worry = 0, speaking = 0, action = null }) {
  // W139: working the patient (compressions, pressure) is a kneeling action, not an idle stand.
  if (action === "compress" || action === "holdPressure") {
    const p = kneelPose(1, t);
    const push = action === "compress" ? 0.12 * Math.sin(t * 6.5) : 0.03 * Math.sin(t * 2.2);
    add(p, "Spine", 0.12 + push, 0, 0);
    for (const s of ["L", "R"]) hand(p, s, [0.08, 0.5, 0.35], 0.9);
    return p;
  }
  const p = basePose("stand");
  if (action === "hold") {
    // W301: holding a light or a fluid bag up where the crew need it.
    for (const s of ["L", "R"]) hand(p, s, [0.05, 0.62 + 0.02 * Math.sin(t * 1.8), 0.22], 0.95);
    add(p, "Spine", 0.04, 0, 0);
    return p;
  }
  // Weight from one foot to the other, with a settle every few seconds: the feet stay put.
  const shift = Math.tanh(3 * Math.sin(t * 0.55)) * 0.035;
  p.hips[0] = shift;
  put(p, "Thigh_L", 0, 0, -shift / 0.82); put(p, "Thigh_R", 0, 0, -shift / 0.82);
  put(p, "Foot_L", 0, 0, shift / 0.82); put(p, "Foot_R", 0, 0, shift / 0.82);
  add(p, "Spine", 0.03 * Math.sin(t * 0.8), 0, -shift * 0.6);
  // Idle hands: clasped in front, fingers working.
  const fidget = 0.02 * Math.sin(t * 2.6) * (0.4 + worry);
  for (const s of ["L", "R"]) hand(p, s, [0.04, -0.02 + (s === "L" ? fidget : -fidget), 0.16], 0.8);
  // Worried: hands to the mouth for a few seconds at a time.
  const up = worry * clamp(2.5 * Math.sin(t * 0.42 + 1.2));
  for (const s of ["L", "R"]) hand(p, s, [0.05, 0.45, 0.17], up);
  add(p, "Head", 0.1 * up);
  if (speaking) {
    hand(p, "R", [0.2 + 0.05 * Math.sin(t * 4.1), 0.17 + 0.06 * Math.sin(t * 5.3), 0.3], speaking);
    add(p, "Head", 0.05 * Math.sin(t * 6) * speaking);
  }
  return p;
}

// ---- where the partner kneels --------------------------------------------------------------

/**
 * A kneeling place beside the patient that is not the player's. at/along are {x,z}; the side the
 * player is not on is preferred, then a step toward the head or the hips.
 */
export function kneelSpot(at, along, player, off = 0.55, blocked = () => false, prefer = null) {
  const n = Math.hypot(along.x, along.z) || 1, ax = along.x / n, az = along.z / n;
  let best = null;
  for (const slide of [0, 0.45, -0.45, 0.8]) for (const side of [1, -1]) {
    const x = at.x + az * off * side + ax * slide, z = at.z - ax * off * side + az * slide;
    const gap = player ? Math.hypot(player.x - x, player.z - z) : 9;
    const mine = player ? (player.x - at.x) * az * side - (player.z - at.z) * ax * side : 0;
    const near = prefer && (prefer.x - at.x) * az * side - (prefer.z - at.z) * ax * side > 0.05 ? 0.8 : 0;
    const score = near + Math.min(gap, 0.9) * 10 - Math.abs(slide) - (mine > 0 ? 0.5 : 0) - (blocked(x, z) ? 20 : 0);
    if (!best || score > best.score) best = { x, z, gap, score };
  }
  return best;
}
