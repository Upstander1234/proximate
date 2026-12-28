// keepOut.js: flat things on the floor that the walker cannot walk through: the cot, and kit left
// lying about. Engine-free: positions in, positions out. The walls and furniture are the camera
// collider's job (onFoot.js); these move or are stepped over, so they are tested as flat boxes.
//
// It never traps anyone. A box they are already inside (a bag set down at their feet, a cot swung
// onto them) lets them walk out, and a low one (step) is stepped over by walking on into it, so a
// bag in a doorway or beside a patient holds nobody back for long.

/** The walker's radius, the same as the camera collider's (onFoot.js). */
export const WALKER_R = 0.25;
/** Seconds of walking into something low before stepping over it. [G] */
export const STEP_OVER_S = 0.6;

const EPS = 1e-6; // standing on a face is outside it
const local = (b, p) => { const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), dx = p.x - b.x, dz = p.z - b.z; return { l: dx * fx + dz * fz, w: dx * fz - dz * fx }; };
const world = (b, { l, w }) => { const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw); return { x: b.x + fx * l + fz * w, z: b.z + fz * l - fx * w }; };
const inside = (b, at, r) => Math.abs(at.l) < b.halfLen + r - EPS && Math.abs(at.w) < b.halfWid + r - EPS;

export function createKeepOut(r = WALKER_R) {
  let leaning = new Map(); // key of a low box -> seconds spent walking into it
  /**
   * One step from `from` toward `to`. boxes: [{ key, x, z, yaw, halfLen, halfWid, step }], yaw the
   * heading of the long (halfLen) axis. Returns where the walker ends up, sliding along a face.
   */
  return function keepOut(from, to, boxes, dt) {
    const want = { x: to.x, z: to.z };
    if (!(dt > 0)) return want;
    let p = want;
    const next = new Map(), solid = [];
    for (const b of boxes) {
      const a = local(b, from);
      if (inside(b, a, r)) continue;
      const c = local(b, p);
      if (inside(b, c, r)) {
        if (b.step) {
          const t = (leaning.get(b.key) ?? 0) + dt;
          next.set(b.key, t);
          if (t >= STEP_OVER_S) continue;
        }
        if (Math.abs(a.w) >= b.halfWid + r - EPS) c.w = Math.sign(a.w) * (b.halfWid + r);
        else c.l = Math.sign(a.l) * (b.halfLen + r);
        p = world(b, c);
      }
      solid.push(b);
    }
    leaning = next;
    // Sliding off one box can carry the walker into another (a corner between two): stand still then.
    return solid.some((b) => inside(b, local(b, p), r)) ? { x: from.x, z: from.z } : p;
  };
}
