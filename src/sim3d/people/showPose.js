// showPose.js: what the patient does with their arms and mouth when asked to (call/strokeCheck.js),
// as plain numbers. No Babylon, so node can check it. `show` is { kind, t (s), side, drift, droop }.

const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (u) => { const k = clamp(u); return k * k * (3 - 2 * k); };

// Arms straight out in front of the chest (negative x swings a hanging limb forward, pose.js).
export const ARMS_OUT = -1.5;
// The Cincinnati screen holds them for 10 s; the weak one has visibly moved well before then. [G]
export const ARMS_S = 10, SMILE_S = 5;

/** How far up each arm is (rotation about x), t seconds into being asked. */
export function armsAt(show) {
  const up = smooth(show.t / 1.5) * (1 - smooth((show.t - ARMS_S) / 1.2));
  const sink = show.drift * smooth((show.t - 2) / 6);
  const weak = show.side === "left" ? "L" : "R";
  return Object.fromEntries(["L", "R"].map((s) => [s, { up, x: ARMS_OUT * (s === weak ? 1 - sink : 1) }]));
}

/** Put the asked-for arms over the patient's own pose. */
export function showArms(pose, show) {
  if (show?.kind !== "arms") return pose;
  const arms = armsAt(show);
  for (const s of ["L", "R"]) {
    const { up, x } = arms[s];
    for (const [joint, to] of [[`UpperArm_${s}`, [x, 0, s === "L" ? 0.08 : -0.08]], [`LowerArm_${s}`, [-0.08, 0, 0]], [`Hand_${s}`, [0, 0, 0]]]) {
      const a = (pose.a[joint] ??= [0, 0, 0]);
      for (let i = 0; i < 3; i++) a[i] += (to[i] - a[i]) * up;
    }
  }
  return pose;
}

// A drooping corner shows a little even at rest, and fully when the other side lifts. [G]
const REST_DROOP = 0.45;

// Expression shapes from the existing mouth corners. [G] by eye, presentation only.
const FACE_MOUTH = {
  pain: { L: -0.9, R: -0.9 },
  fear: { L: -0.3, R: -0.3 },
  confusion: { L: 0.45, R: -0.35 },
  relief: { L: 0.55, R: 0.55 },
};

/** Each mouth corner, -1 (fully drooped) to 1 (fully lifted). */
export function mouthAt(show, stroke, face = null) {
  const asked = show?.kind === "smile" ? smooth(show.t) * (1 - smooth(show.t - SMILE_S + 1)) : 0;
  const smile = show?.kind === "smile" && show.locked ? 0 : asked;
  const out = { L: smile, R: smile };
  const shape = FACE_MOUTH[face];
  if (shape) {
    if (asked === 0) { out.L = shape.L; out.R = shape.R; }
    else { out.L += shape.L * 0.35; out.R += shape.R * 0.35; }
  }
  if (stroke?.droop) out[stroke.side === "left" ? "L" : "R"] = -(REST_DROOP + (1 - REST_DROOP) * asked);
  return out;
}
