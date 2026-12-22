// pose.js: the pure half of people animation. No Babylon: joint angles as plain numbers, so the
// rules can be checked in node (scripts/verifyPeoplePose.mjs). A pose is { a: {Joint: [x, y, z]},
// hips: [dx, dy, dz], lift } in the rig frame of person.js (+z forward, +y up, left side at +x;
// negative x swings a hanging limb forward). Animation reads physiology and never writes it.

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const TAU = Math.PI * 2;
// Rig lengths in m, from person_a.glb. The forearm includes the palm.
const UPPER = 0.26, FORE = 0.3, THIGH = 0.4, SHIN = 0.415, KNEE_PAD = 0.085, FOOT = 0.085;
export const SHOULDER = [0.195, 0.33, 0];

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
    const a = phase * TAU, s = Math.sin(a);
    put(p, "Thigh_L", -0.45 * s); put(p, "Thigh_R", 0.45 * s);
    // Knee flexes during swing: about 60 degrees peak in a normal gait.
    put(p, "Shin_L", 0.9 * Math.max(0, Math.sin(a + 0.9)) + 0.08);
    put(p, "Shin_R", 0.9 * Math.max(0, Math.sin(a + Math.PI + 0.9)) + 0.08);
    put(p, "UpperArm_L", 0.35 * s); put(p, "UpperArm_R", -0.35 * s);
    put(p, "LowerArm_L", -0.25); put(p, "LowerArm_R", -0.25);
    put(p, "Spine", 0.04, 0.08 * s);
    p.hips[1] = 0.025 * Math.abs(Math.cos(a));
  } else if (pose === "sit" || pose === "floorSit") {
    const floor = pose === "floorSit";
    put(p, "Thigh_L", -Math.PI / 2, 0, floor ? 0.08 : 0.05); put(p, "Thigh_R", -Math.PI / 2, 0, floor ? -0.08 : -0.05);
    put(p, "Shin_L", floor ? 0.1 : Math.PI / 2); put(p, "Shin_R", floor ? 0.1 : Math.PI / 2);
    if (floor) { put(p, "Spine", -0.2); put(p, "Head", 0.15); }
    put(p, "UpperArm_L", -0.45, 0, 0.1); put(p, "UpperArm_R", -0.45, 0, -0.1);
    put(p, "LowerArm_L", -0.75); put(p, "LowerArm_R", -0.75);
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

/** Height of the hip joint above the floor that keeps the lowest leg on it, never through it. */
export function hipHeight(p) {
  return Math.max(...["L", "R"].map((s) => {
    const t = p.a[`Thigh_${s}`]?.[0] ?? 0, k = t + (p.a[`Shin_${s}`]?.[0] ?? 0);
    const knee = THIGH * Math.cos(t);
    return knee + Math.max(SHIN * Math.cos(k) + FOOT, KNEE_PAD);
  }));
}
export const STAND_HIP = THIGH + SHIN + FOOT;

/**
 * s 0..1: standing, down through a half kneel (left foot planted, right knee down) to both knees.
 * `t` is seconds of hand work; `high` is true when the patient is up on a bed.
 */
export function kneelPose(s, t = 0, high = false) {
  const stand = basePose("stand");
  const half = { Thigh_L: -1.5, Shin_L: 1.5, Thigh_R: 0.08, Shin_R: 1.5 };
  const both = { Thigh_L: 0.03, Shin_L: 1.54, Thigh_R: -0.03, Shin_R: 1.6 };
  const p = emptyPose();
  const u = clamp(s) * 2, ease = (x) => x * x * (3 - 2 * x);
  for (const j of Object.keys(half)) put(p, j, u < 1 ? half[j] * ease(u) : half[j] + (both[j] - half[j]) * ease(u - 1));
  // The left foot lifts as it is drawn back, or the hips would have to rise over it.
  if (u > 1) p.a.Shin_L[0] += 0.7 * Math.sin(Math.PI * clamp(u - 1));
  for (const j of ["Foot_L", "Foot_R"]) put(p, j, 0.9 * ease(clamp(u - 1)));
  p.hips[1] = hipHeight(p) - STAND_HIP;
  const w = ease(clamp(s));
  put(p, "Spine", 0.45 * w); put(p, "Head", 0.1 * w);
  for (const j of ["UpperArm_L", "UpperArm_R", "LowerArm_L", "LowerArm_R"]) put(p, j, ...stand.a[j]);
  const k = Math.sin(t * TAU * 0.6), l = Math.sin(t * TAU * 0.37 + 1);
  hand(p, "L", [0.11 + 0.02 * l, (high ? 0.2 : 0.02) + 0.03 * k, 0.4 + 0.02 * k], w);
  hand(p, "R", [0.09 - 0.02 * k, (high ? 0.18 : 0.04) - 0.03 * l, 0.38 - 0.03 * k], w);
  return p;
}

/**
 * How far the trunk leans so both hands can get to their targets. Targets are in the frame of
 * the body's feet (x left, y up, z forward); spineY is the height of the spine joint.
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

/** Put both hands on targets given in the spine frame: the further left one takes the left hand. */
export function handsTo(p, targets, w = 1) {
  const [l, r] = targets[0][0] >= targets[1][0] ? targets : [targets[1], targets[0]];
  const grid = (v) => Math.round(v * 50) / 50; // 2 cm, so solved arms are reused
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

const PAIN_AT = { chest: [0.02, 0.2, 0.15], abdomen: [0.03, 0.04, 0.15], head: [0.1, 0.55, 0.1] };

// A6: coming up off the floor. Angles for a trunk folded from supine to sitting, and for the legs
// drawing up under it. All four are modeling choices with no anchor: a fully flexed lumbar spine is
// about 60 degrees and the model splits the trunk between Hips, Spine and Chest, so this is what
// reads as sitting up on this rig, not a measured range of motion.
const UP_SPINE = 0.95, UP_HEAD = -0.35, UP_THIGH = 0.55, UP_SHIN = 0.75;
// Retching: the head goes to one side and the trunk curls over. Modeling choices.
const RETCH_SPINE = 0.35, RETCH_HEAD_Y = 0.9, RETCH_HEAD_X = 0.25;

/**
 * posture: supine | bed | bedSit | floorSit. levels: bodyState() values, already smoothed, plus
 * `up` (0-1, how far off the floor the trunk is: patientSigns.sitUp) and `retch` (0-1, a pulse the
 * caller decays while the patient is vomiting). t seconds, breath -1..1 (chest), painAt only where
 * the scenario says where it hurts.
 */
export function patientPose({ posture, levels: L, t = 0, breath = 0, painAt = null }) {
  const lying = posture === "supine" || posture === "bed", edge = posture === "bedSit";
  const p = basePose(lying ? "stand" : edge ? "sit" : "floorSit");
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
  const at = PAIN_AT[painAt];
  if (at && pain) { hand(p, "R", [-at[0], at[1], at[2]], pain); if (!lying) add(p, "Spine", 0.12 * pain); }
  // Coming up off the floor. Only means anything for somebody who is lying down; a patient already
  // sitting on the edge of a bed has nowhere to come up from. The legs draw up under the trunk and
  // one arm goes back to prop on, which is how a man actually gets off a bathroom floor.
  const up = lying ? clamp(L.up ?? 0) : 0;
  if (up > 0.001) {
    add(p, "Spine", UP_SPINE * up);
    add(p, "Head", UP_HEAD * up);
    for (const s of ["L", "R"]) { add(p, `Thigh_${s}`, UP_THIGH * up); add(p, `Shin_${s}`, UP_SHIN * up); }
    hand(p, "R", [-0.22, -0.26, -0.12], up * 0.8);
  }
  // Retching: head to one side (which is the only thing between him and his own airway) and the
  // trunk curling over it.
  const retch = clamp(L.retch ?? 0);
  if (retch > 0.001) {
    add(p, "Spine", RETCH_SPINE * retch);
    add(p, "Head", RETCH_HEAD_X * retch, RETCH_HEAD_Y * retch);
  }
  return p;
}

// ---- the bystander -------------------------------------------------------------------------

/** worry 0..1 raises the hands to the face; speaking 0..1 gestures; turning steps in place. */
export function bystanderPose({ t = 0, worry = 0, speaking = 0 }) {
  const p = basePose("stand");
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
