// gravity.js: how things fall and what they weigh, with no renderer and no physics engine, so the
// 3D game, the checks and a port elsewhere share one set of rules. Meters, seconds, kilograms
// (./units.js). The rigid-body side (../sim3d/world/physics.js) builds on these numbers.
import { GRAVITY } from "./units.js";

/** Friction and bounce of soft cases and furniture on floors. [A] */
export const FRICTION = 0.85, BOUNCE = 0.05; // rubber feet and ballistic nylon on flooring
/** A thing set down leaves the hands this far above the floor and drops the rest. [A] */
export const RELEASE_M = 0.25;
/** At rest: slower than this (m/s, rad/s) for REST_S seconds. */
export const REST_SPEED = 0.05, REST_SPIN = 0.2, REST_S = 0.4;
/** A resting thing falls again once what was under it is this much lower. */
export const SUPPORT_GAP_M = 0.04;

/** Outside sizes [w, h, d] and masses of what gets put down. Sizes match the drawn models. [A] */
export const LOOSE = {
  traumaBag: { w: 0.55, h: 0.3, d: 0.3, mass: 10 },
  airwayBag: { w: 0.52, h: 0.28, d: 0.28, mass: 9 }, // with its oxygen cylinder
  drugBox: { w: 0.45, h: 0.26, d: 0.28, mass: 6 },
  monitor: { w: 0.44, h: 0.3, d: 0.25, mass: 7 },
};

/**
 * One step of a thing that only moves up and down: a cot, a chair, anything that keeps its wheels
 * or feet under it. `s` is { y, vy }; `support` is the height under it, or null when unknown (then
 * it stays where it is). Going up is immediate (it was carried or rolled up a step); going down is
 * a fall. Returns the speed it landed at, or 0.
 */
export function fallStep(s, support, dt) {
  if (support === null || support === undefined) { s.vy = 0; return 0; }
  if (support >= s.y) { s.y = support; s.vy = 0; return 0; }
  s.vy -= GRAVITY * dt;
  s.y += s.vy * dt;
  if (s.y > support) return 0;
  const hit = -s.vy;
  s.y = support; s.vy = 0;
  return hit;
}
