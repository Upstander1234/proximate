// clipPose.js: plays a baked clip (tools/anim/bakeClip.mjs) as a pose.js pose. Pure numbers, no
// Babylon, so node can check it. A clip is joint angles per frame in pose.js's own convention;
// nothing is skinned or retargeted at run time, so a clip costs a few hundred numbers and a lerp.
import { emptyPose } from "./pose.js";
import walkLoop from "./clips/walkLoop.js";
import sitIdleLoop from "./clips/sitIdleLoop.js";
import sitTalkLoop from "./clips/sitTalkLoop.js";

/** One gait cycle (two steps) covers this many metres: measured off the clip's planted foot. */
export const WALK_CYCLE_M = walkLoop.cycleM;

/** The pose of `clip` at `phase` cycles (wraps), with the joints that clip drives. */
export function clipPose(clip, phase) {
  const n = clip.frames, f = (((phase % 1) + 1) % 1) * n, i = Math.floor(f) % n, j = (i + 1) % n, u = f - Math.floor(f);
  const p = emptyPose();
  for (const [name, rows] of Object.entries(clip.joints)) {
    const a = rows[i], b = rows[j];
    p.a[name] = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  }
  const ha = clip.hips[i], hb = clip.hips[j];
  p.hips = [ha[0] + (hb[0] - ha[0]) * u, ha[1] + (hb[1] - ha[1]) * u, ha[2] + (hb[2] - ha[2]) * u];
  return p;
}

export const WALK = walkLoop;
export const SIT_IDLE = sitIdleLoop;
export const SIT_TALK = sitTalkLoop;
