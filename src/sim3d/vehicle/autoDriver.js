// autoDriver.js: the partner driving. It steers and paces the ambulance along a
// planned route by writing the same four inputs the player's keys write, so the
// truck it drives is the truck you drive: the same tires, mass and brakes.
//
// Used two ways: the partner drives to the hospital while the player works in the
// back, and the same controller is the accessibility option for a player who does
// not want to drive (proposal 6.3).
import { sampleAt } from "../traffic/traffic.js";

// Steering is pure pursuit: aim at a point on the path a little way ahead and
// turn along the arc that reaches it, which for a bicycle model is a wheel angle
// of atan(2 * wheelbase * sin(alpha) / L), alpha being the angle from the nose to
// that point (Coulter, Implementation of the Pure Pursuit Path Tracking
// Algorithm, CMU 1992). On top of it, one correction term pulls the truck back to
// the center line, with a gain and a low-speed floor that are a gameplay choice,
// tuned against this vehicle and not cited:
//   CROSS_GAIN   how hard it leans back toward the line when off it
//   CROSS_FLOOR  the speed the term is divided by at a standstill, so a stopped
//                truck does not saw the wheel to full lock
const CROSS_GAIN = 0.35, CROSS_FLOOR = 3;
// Service braking used to plan the stop at the end of the route. The vehicle can
// brake far harder than this; a ride with a patient in the back should not.
const SERVICE_DECEL = 2.0;
// The last stretch into a bay is taken at a crawl: the apron turn off a street is
// tighter than the truck's own turning circle (about 17 m across), so it has to be
// walked around, the way a driver does it.
// [G] m: how far ahead the partner watches, how close to the path a car counts, and the room
// left to it (nose to center: half a truck, half a car and a gap).
const AHEAD_M = 40, IN_PATH_M = 1.8, STANDOFF_M = 12;
// [G] stopped behind a car this long, the partner pulls out to the left round it, by about a lane.
const PASS_AFTER_S = 4, PASS_OFFSET_M = 3.5;
const APRON_M = 30, APRON_CRAWL = 2.5;
// Curvature is measured over an 8 m span, every 4 m along the braking horizon.
const CURVE_SPAN = 8, CURVE_STEP = 4;

const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The road under a parked or moving truck: the nearest one, preferring the side
 * that runs the way it is facing. Starting a route there keeps the truck on the
 * road; starting at the nearest junction sent it across the curbs to reach it.
 */
export function roadUnder(g, x, y, hx, hy) {
  let best = null, bestScore = Infinity;
  for (const list of g.out.values()) for (const r of list) {
    const dx = r.b.x - r.a.x, dy = r.b.y - r.a.y, L = Math.hypot(dx, dy) || 1;
    const t = Math.max(0, Math.min(1, ((x - r.a.x) * dx + (y - r.a.y) * dy) / (L * L)));
    const off = Math.hypot(x - r.a.x - dx * t, y - r.a.y - dy * t);
    const against = (dx * hx + dy * hy) / L < 0 ? 4 : 0; // [G] m: enough to pick the right direction of a street
    if (off + against < bestScore) { best = r; bestScore = off + against; }
  }
  return best;
}

/** The polyline from the point on its first `within` meters nearest (x, y). */
export function trimStart(poly, x, y, within = Infinity) {
  let cut = 0, best = Infinity;
  for (let s = 0; s <= Math.min(poly.len, within); s += 0.5) {
    const p = sampleAt(poly, s), d = Math.hypot(p.x - x, p.y - y);
    if (d < best) { best = d; cut = s; }
  }
  const at = sampleAt(poly, cut);
  const pts = [{ x: at.x, y: at.y, s: 0 }, ...poly.pts.filter((p) => p.s > cut).map((p) => ({ ...p, s: p.s - cut }))];
  return { ...poly, pts, len: pts[pts.length - 1].s };
}

export function createAutoDriver(veh, { poly, speedLimitMps = 15.6, lookaheadMin = 5, lookaheadPerMps = 0.6, maxLateralMps2 = 2.5, arriveDist = 6, wheelbase = 4.0 } = {}) {
  // Steering input is a fraction of full lock, so turning a known radius into an
  // input needs the vehicle's own lock. 4.0 m is the Type III wheelbase (158 in).
  const maxSteer = veh.params?.maxSteer ?? (32 * Math.PI) / 180;
  const state = { passing: 0, waited: 0, s: 0, done: false, stopped: false, speedTarget: 0, crossTrack: 0, headingErr: 0, remaining: poly?.len ?? 0 };
  const hold = () => { veh.input.analogSteer = true; veh.input.steer = 0; veh.input.throttle = 0; veh.input.brake = 1; };

  /** Direction of travel at an arc length, as a unit vector in map coordinates. */
  const dirAt = (s) => { const p = sampleAt(poly, Math.max(0, Math.min(poly.len, s))); return { x: p.ux, y: p.uy }; };

  function update(dt, pose, cars = []) {
    if (!poly || !poly.len) { hold(); return; }
    const speed = veh.forwardSpeed();

    // Where we are on the route. Only ever searched forward, so a route that
    // crosses itself cannot snap the driver back to the earlier crossing.
    let best = state.s, bestD2 = Infinity;
    for (let s = state.s; s <= Math.min(poly.len, state.s + 30); s += 0.5) {
      const p = sampleAt(poly, s);
      const dx = p.x - pose.x, dz = p.y - pose.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; best = s; }
    }
    state.s = best;
    state.remaining = poly.len - state.s;

    const here = sampleAt(poly, state.s);
    // Signed offset from the center line, positive when the truck is to the LEFT
    // of the direction of travel (the 2D cross product of the path direction with
    // the offset to the truck). Steering adds it directly, and positive steer is
    // right, so a truck to the left is pushed right and the sign works out.
    state.crossTrack = here.ux * (pose.z - here.y) - here.uy * (pose.x - here.x);

    // Lookahead: further ahead at speed, but never more than half the radius of
    // the curve it is entering. Pure pursuit cuts a corner by roughly L^2 / 2R,
    // so aiming a long way ahead through a tight turn walks the truck across the
    // inside of it.
    const nearAhead = dirAt(state.s + CURVE_SPAN);
    // Signed: positive turns the path to the right of its current direction.
    const nearTurn = wrapPi(Math.atan2(nearAhead.x, nearAhead.y) - Math.atan2(here.ux, here.uy));
    const nearRadius = CURVE_SPAN / Math.max(Math.abs(nearTurn), 1e-4);
    const L = Math.min(lookaheadMin + lookaheadPerMps * Math.max(0, speed),
      Math.max(3, 0.5 * nearRadius), Math.max(0, poly.len - state.s));
    const on = sampleAt(poly, Math.min(poly.len, state.s + L));
    const goal = { x: on.x - on.uy * state.passing, y: on.y + on.ux * state.passing };
    // Vehicle forward is (sin yaw, cos yaw) in (x, z), the same frame the map uses.
    state.headingErr = wrapPi(Math.atan2(goal.x - pose.x, goal.y - pose.z) - pose.yaw);

    if (state.stopped) { hold(); return; }
    if (state.done) { hold(); return; }

    const reach = Math.max(1, Math.hypot(goal.x - pose.x, goal.y - pose.z));
    const delta = Math.atan((2 * wheelbase * Math.sin(state.headingErr)) / reach);
    const steer = delta / maxSteer
      + Math.atan2(CROSS_GAIN * (state.crossTrack - state.passing), Math.max(CROSS_FLOOR, speed));
    veh.input.analogSteer = true;
    veh.input.steer = Math.max(-1, Math.min(1, steer));

    // Speed. Holding a radius R at speed v pulls v^2/R sideways, so a comfortable
    // lateral acceleration sets the cornering speed; 2.5 m/s^2 is a gameplay
    // choice for a loaded ambulance, not a cited limit. Every corner within
    // braking distance is checked, not just the one underfoot, because a truck
    // that waits until the curve begins is already going too fast for it: with
    // constant deceleration a, a speed v is reachable at distance d from the
    // corner's own limit u when v^2 <= u^2 + 2*a*d.
    let target = speedLimitMps;
    const horizon = Math.max(CURVE_SPAN, (speed * speed) / (2 * SERVICE_DECEL) + CURVE_SPAN);
    for (let d = 0; d <= horizon; d += CURVE_STEP) {
      const a0 = dirAt(state.s + d), a1 = dirAt(state.s + d + CURVE_SPAN);
      const turned = Math.abs(wrapPi(Math.atan2(a1.x, a1.y) - Math.atan2(a0.x, a0.y)));
      const curvature = Math.max(turned / CURVE_SPAN, 1e-4);
      const atCorner = Math.sqrt(maxLateralMps2 / curvature);
      target = Math.min(target, Math.sqrt(atCorner * atCorner + 2 * SERVICE_DECEL * d));
    }
    // Whatever is in the lane ahead: stop short of it, and after waiting, go round.
    const blockedAt = (offset, from) => {
      for (let d = from; d <= AHEAD_M; d += 2) {
        const p = sampleAt(poly, Math.min(poly.len, Math.max(0, state.s + d)));
        const px = p.x - p.uy * offset, py = p.y + p.ux * offset; // offset is to the left of travel
        if (cars.some((c) => Math.hypot(c.x - px, c.y - py) <= IN_PATH_M)) return d;
      }
      return null;
    };
    const ahead = blockedAt(state.passing, 2);
    if (ahead !== null) target = Math.min(target, Math.sqrt(2 * SERVICE_DECEL * Math.max(0, ahead - STANDOFF_M)));
    state.waited = ahead !== null && speed < 0.5 ? state.waited + dt : 0;
    if (state.waited > PASS_AFTER_S && blockedAt(PASS_OFFSET_M, 6) === null) { state.passing = PASS_OFFSET_M; state.waited = 0; }
    else if (state.passing && blockedAt(0, -8) === null) state.passing = 0;
    if (state.passing) target = Math.min(target, APRON_CRAWL);
    if (state.remaining < APRON_M) target = Math.min(target, APRON_CRAWL);
    const stopAllowance = (speed * speed) / (2 * SERVICE_DECEL) + 3;
    if (state.remaining <= stopAllowance) target = 0;
    state.speedTarget = target;

    const e = target - speed;
    // Stopped for something ahead is held on the brake, not left to creep up to it (a closed level crossing).
    if (ahead !== null && target === 0 && speed < 0.6) { veh.input.brake = 1; veh.input.throttle = 0; }
    else if (e > 0.5) { veh.input.throttle = Math.min(1, e / 4); veh.input.brake = 0; }
    else if (e < -0.5) { veh.input.brake = Math.min(1, -e / 4); veh.input.throttle = 0; }
    else { veh.input.throttle = 0.1; veh.input.brake = 0; }

    if (state.remaining < arriveDist && speed < 0.5) { state.done = true; hold(); }
  }

  return {
    state, update,
    isDone: () => state.done,
    stop() { state.stopped = true; },
    resume() { state.stopped = false; },
  };
}
