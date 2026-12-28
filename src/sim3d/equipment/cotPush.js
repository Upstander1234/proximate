// cotPush.js: how the cot follows the hands on it. Engine-free: poses in, poses out, and the scene
// says what is solid through blocked(). The cot is a rigid 2 m trolley held by one end, so it comes
// round at a limited rate instead of snapping to wherever the eyes point, and it stops at a wall or
// the ambulance with every corner, not just along its middle.
//
// Angles are headings in radians with forward = (sin, cos), the same as the on-foot yaw.

/** Overall size, from the reference cot in stretcher.js. */
export const COT_LEN = 2.03, COT_WID = 0.58;
/** From the person holding it to the middle of the cot. */
export const HOLD_M = 1.4;
// m/s the cot may close on the hands: above a hurried walk plus the swing of a turn, so it keeps up
// in normal pushing and only eases in when it is first taken hold of. [G]
const CATCH_MPS = 6;

/**
 * How fast it turns (rad/s) and how fast it can be walked (m/s). [G] One person steers a loaded
 * cot slowly and cannot run with it.
 */
export function cotPace({ loaded = false } = {}) {
  return loaded ? { turn: 1.2, mps: 1.0 } : { turn: 2.0, mps: 1.4 };
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const dirOf = (a) => ({ x: Math.sin(a), z: Math.cos(a) });

/** The four corners of a cot (or any box) at { x, z, yaw }, in order round it. */
export function corners({ x, z, yaw }, halfLen = COT_LEN / 2, halfWid = COT_WID / 2) {
  const f = dirOf(yaw), r = { x: f.z, z: -f.x };
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([l, w]) => ({
    x: x + f.x * halfLen * l + r.x * halfWid * w, z: z + f.z * halfLen * l + r.z * halfWid * w }));
}

/** The edges and both diagonals: what a scene casts rays along to find anything in the footprint. */
export function footprintSegments(pose) {
  const c = corners(pose);
  return [[c[0], c[1]], [c[1], c[2]], [c[2], c[3]], [c[3], c[0]], [c[0], c[2]], [c[1], c[3]]];
}

/** Does the cot at `pose` overlap a flat box { x, z, yaw, halfLen, halfWid }? (Separating axes.) */
export function overlapsBox(pose, box) {
  const a = corners(pose), b = corners(box, box.halfLen, box.halfWid);
  for (const yaw of [pose.yaw, pose.yaw + Math.PI / 2, box.yaw, box.yaw + Math.PI / 2]) {
    const n = dirOf(yaw), span = (pts) => pts.map((p) => p.x * n.x + p.z * n.z);
    const pa = span(a), pb = span(b);
    if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
  }
  return true;
}

/**
 * @param {object} o
 * @param {(pose: {x: number, z: number, yaw: number}) => boolean} o.blocked  is anything solid there?
 */
export function createCotPush({ blocked }) {
  let at = null;       // the cot's middle
  let axis = 0;        // heading from the hands to the far end
  let flip = false;    // true when the model's head end is the one in the hands

  /** Take hold where it stands: nothing jumps, the hands take whichever end is nearer. */
  function grab(cot, player) {
    at = { x: cot.x, z: cot.z };
    const dx = cot.x - player.x, dz = cot.z - player.z;
    axis = Math.hypot(dx, dz) > 0.1 ? Math.atan2(dx, dz) : player.yaw;
    flip = Math.cos(cot.yaw - axis) < 0;
  }

  /** Where the cot would be, easing toward the hands of someone at `p` with the cot along `a`. */
  function towards(p, a, dt) {
    const f = dirOf(a), dx = p.x + f.x * HOLD_M - at.x, dz = p.z + f.z * HOLD_M - at.z;
    const d = Math.hypot(dx, dz), k = d > 0 ? Math.min(1, (CATCH_MPS * dt) / d) : 0;
    return { x: at.x + dx * k, z: at.z + dz * k, yaw: a };
  }

  /**
   * One frame. `player` is where they are now ({ x, z, yaw }), `from` where they were. Returns the
   * cot's pose and where the player may stand: a cot against a wall holds them too, though they
   * can slide along it, and can always walk back and pull it.
   */
  function step(dt, player, from, pace = cotPace()) {
    const turn = Math.max(-pace.turn * dt, Math.min(pace.turn * dt, wrap(player.yaw - axis)));
    const want = axis + turn;
    const stands = [{ x: player.x, z: player.z }, { x: player.x, z: from.z }, { x: from.x, z: player.z }, { x: from.x, z: from.z }];
    let got = null;
    for (const p of stands) {
      for (const a of turn ? [want, axis] : [axis]) {
        const pose = towards(p, a, dt);
        if (!blocked(pose)) { got = { p, pose }; break; }
      }
      if (got) break;
    }
    if (!got) {
      // Already inside something (taken hold of where it was left, say): let it be dragged out
      // rather than holding the player there for good.
      const stuck = blocked({ x: at.x, z: at.z, yaw: axis });
      got = stuck ? { p: stands[0], pose: towards(stands[0], want, dt) } : { p: stands[3], pose: { x: at.x, z: at.z, yaw: axis } };
    }
    at = { x: got.pose.x, z: got.pose.z }; axis = got.pose.yaw;
    return { player: got.p, cot: { x: at.x, z: at.z, yaw: wrap(flip ? axis + Math.PI : axis) } };
  }

  return { grab, step };
}
