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
 * cot slowly and cannot run with it; with somebody on the other end it turns and rolls faster.
 */
export function cotPace({ loaded = false, helper = false } = {}) {
  if (helper) return loaded ? { turn: 2.2, mps: 1.4 } : { turn: 3.0, mps: 2.5 };
  return loaded ? { turn: 1.2, mps: 1.0 } : { turn: 2.0, mps: 1.4 };
}

/** How far past the end of the cot a second person stands, m. */
const STAND_OFF = 0.3;

/**
 * Where a second person can take hold, best first: square behind the end away from `from` (the
 * one holding it, or whoever asked), then either side of that end, for when the cot is nosed up to
 * something. Each spot carries the two hand places on the cot, across its end.
 */
export function helperSpots(cot, from) {
  const along = dirOf(cot.yaw);
  const sign = along.x * (cot.x - from.x) + along.z * (cot.z - from.z) >= 0 ? 1 : -1;
  const f = { x: along.x * sign, z: along.z * sign }, r = { x: f.z, z: -f.x };
  const at = (l, w) => ({ x: cot.x + f.x * l + r.x * w, z: cot.z + f.z * l + r.z * w });
  const end = COT_LEN / 2, side = COT_WID / 2 + STAND_OFF;
  const hands = (l, w, along) => (along ? [at(l - 0.2, w), at(l + 0.2, w)] : [at(l, w - 0.2), at(l, w + 0.2)]);
  return [
    { ...at(end + STAND_OFF, 0), hands: hands(end, 0, false) },
    { ...at(end - 0.35, side), hands: hands(end - 0.35, COT_WID / 2, true) },
    { ...at(end - 0.35, -side), hands: hands(end - 0.35, -COT_WID / 2, true) },
  ];
}

/** Walking from `a` to `b` without going through the cot: `b`, or a point beside the cot first. */
export function roundCot(cot, a, b) {
  const box = { x: cot.x, z: cot.z, yaw: cot.yaw, halfLen: COT_LEN / 2 + 0.05, halfWid: COT_WID / 2 + 0.05 };
  const crosses = (p, q) => [0.2, 0.35, 0.5, 0.65, 0.8].some((k) =>
    overlapsBox({ x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, yaw: cot.yaw }, box, 0.05, 0.05));
  if (!crosses(a, b)) return b;
  const f = dirOf(cot.yaw), r = { x: f.z, z: -f.x };
  const side = r.x * (a.x - cot.x) + r.z * (a.z - cot.z) >= 0 ? 1 : -1;
  const along = f.x * (b.x - cot.x) + f.z * (b.z - cot.z) >= 0 ? 1 : -1;
  // Beside the cot, level with where someone stands past an end: the target's end if the way there
  // is clear, else the near end first.
  const beside = (end) => {
    const l = end * (COT_LEN / 2 + STAND_OFF);
    return { x: cot.x + r.x * side * 0.85 + f.x * l, z: cot.z + r.z * side * 0.85 + f.z * l };
  };
  const first = beside(along);
  return crosses(a, first) ? beside(-along) : first;
}

const HAND_APART = 0.2; // from the middle of a two-handed grip to each hand, m
const clamp = (v, max) => Math.max(-max, Math.min(max, v));
/** A world point in the cot's frame (l along it, w across), and back. */
const inCot = (cot, p) => { const f = dirOf(cot.yaw); return { l: (p.x - cot.x) * f.x + (p.z - cot.z) * f.z, w: (p.x - cot.x) * f.z - (p.z - cot.z) * f.x }; };
const fromCot = (cot, l, w) => { const f = dirOf(cot.yaw); return { x: cot.x + f.x * l + f.z * w, z: cot.z + f.z * l - f.x * w }; };

/**
 * Where the player's two hands take hold: on the end or the side of the frame nearest them, worked
 * in the cot's own frame so a turned cot keeps the hands on it. `hands` is left then right as they
 * face it, so the arms never cross. `rail` is "L" or "R" on a long side. Null with the grip behind them.
 */
export function gripSpots(cot, player) {
  const { l, w } = inCot(cot, player), end = COT_LEN / 2, side = COT_WID / 2;
  const onSide = Math.abs(w) - side > Math.abs(l) - end;
  const mid = onSide ? [clamp(l, end - 0.6), Math.sign(w || 1) * side] : [Math.sign(l || 1) * end, clamp(w, side - HAND_APART)];
  const c = fromCot(cot, ...mid), d = { x: c.x - player.x, z: c.z - player.z };
  if (Math.hypot(d.x, d.z) > 0.15 && d.x * Math.sin(player.yaw) + d.z * Math.cos(player.yaw) < 0) return null;
  const hands = [-HAND_APART, HAND_APART].map((k) => fromCot(cot, mid[0] + (onSide ? k : 0), mid[1] + (onSide ? 0 : k)));
  const rightOf = (p) => (p.x - player.x) * d.z - (p.z - player.z) * d.x;
  if (rightOf(hands[0]) > rightOf(hands[1])) hands.reverse();
  return { hands, rail: onSide ? (w >= 0 ? "L" : "R") : null };
}

/** `spot`, or beside the cot on `from`'s side when something `r` across put there would sit inside it. */
export function offCot(cot, spot, from, r = 0.33) {
  const at = inCot(cot, spot);
  if (Math.abs(at.l) >= COT_LEN / 2 + r || Math.abs(at.w) >= COT_WID / 2 + r) return spot;
  return fromCot(cot, at.l, Math.sign(inCot(cot, from).w || 1) * (COT_WID / 2 + r));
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

/**
 * Does the cot (or a box of another size) at `pose` overlap a flat box
 * { x, z, yaw, halfLen, halfWid }? (Separating axes.)
 */
export function overlapsBox(pose, box, halfLen, halfWid) {
  const a = corners(pose, halfLen, halfWid), b = corners(box, box.halfLen, box.halfWid);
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
