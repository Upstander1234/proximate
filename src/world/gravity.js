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
  // Extrication equipment (ems/extrication/devices.js): sizes match sim3d/equipment/extricationView.js.
  scoopStretcher: { w: 0.45, h: 0.16, d: 2.0, mass: 9 },
  longBoard: { w: 0.45, h: 0.07, d: 1.85, mass: 8 },
  vacuumMattress: { w: 0.55, h: 0.14, d: 1.95, mass: 12 },
  ked: { w: 0.42, h: 0.6, d: 0.16, mass: 7 },
  headBlocks: { w: 0.36, h: 0.16, d: 0.2, mass: 1.5 },
  strapsPouch: { w: 0.26, h: 0.14, d: 0.18, mass: 2.5 },
  // IV fluid line (ems/fluids/devices.js): sizes match sim3d/equipment/fluidsView.js.
  ivBag: { w: 0.17, h: 0.3, d: 0.08, mass: 1.06 },
  ivTubing: { w: 0.06, h: 0.6, d: 0.06, mass: 0.12 },
  ivPressureBag: { w: 0.21, h: 0.35, d: 0.11, mass: 0.45 },
};

/** What the hands are finished with, at real size (world/spentItems.js). [A] */
export const SPENT = {
  gloves: { w: 0.09, h: 0.035, d: 0.07, mass: 0.015 },  // a pair peeled off inside out, balled up
  carton: { w: 0.084, h: 0.13, d: 0.03, mass: 0.04 },  // the naloxone carton (interact/session.js)
  sprayer: { w: 0.05, h: 0.07, d: 0.02, mass: 0.02 },  // the fired nasal spray
  sharps: { w: 0.18, h: 0.2, d: 0.1, mass: 0.4 },      // a portable sharps container, about 1.4 quarts
  swab: { w: 0.03, h: 0.008, d: 0.03, mass: 0.002 },    // an alcohol prep pad or gauze square, crumpled
  strip: { w: 0.006, h: 0.001, d: 0.038, mass: 0.0003 },  // a glucose test strip
  wrapper: { w: 0.045, h: 0.006, d: 0.11, mass: 0.004 },  // an empty peel pack or backing card
  pouch: { w: 0.13, h: 0.008, d: 0.17, mass: 0.012 },     // the torn foil pouch of a seal or gauze roll
};

/**
 * Light things on the sidewalk that a vehicle knocks over where they stand: size [w, h, d], mass,
 * and how far the middle of that box sits along x from the prop's own origin (streetscape.js). [A]
 * Lamps, poles, trees, hydrants, mail boxes, benches and planters are fixed or too heavy and stay.
 */
export const KNOCKABLE = {
  aframe: { w: 0.6, h: 0.85, d: 0.45, mass: 6, cx: 0 },
  nobori: { w: 0.72, h: 2.5, d: 0.34, mass: 9, cx: -0.09 }, // a banner flag on its weighted foot
  bin: { w: 0.66, h: 1.04, d: 0.66, mass: 18, cx: 0 },
  carts: { w: 1.44, h: 1.09, d: 0.76, mass: 30, cx: 0 },
  news: { w: 1.62, h: 1.08, d: 0.42, mass: 60, cx: 0 },
};

/**
 * Is (x, z), with radius r, in the way of a moving thing? m: { x, z, yaw (0 faces +z), vx, vz,
 * halfLen, halfWid, y (middle of its body, optional) }. It looks `lead` seconds ahead, so a knock
 * happens as the bumper arrives. y: the thing's base, so a floor upstairs is out of its way.
 */
export function inPath(m, x, z, r = 0, y = null, lead = 0.12) {
  const speed = Math.hypot(m.vx, m.vz);
  if (speed < KNOCK_MPS) return false;
  if (y !== null && m.y !== undefined && Math.abs(y - m.y) > 2) return false;
  const s = Math.sin(m.yaw), c = Math.cos(m.yaw), dx = x - m.x, dz = z - m.z;
  return Math.abs(dx * c - dz * s) <= m.halfWid + r && Math.abs(dx * s + dz * c) <= m.halfLen + r + speed * lead;
}
/** Below this a vehicle only leans on a thing (m/s). [A] */
export const KNOCK_MPS = 0.8;

/**
 * The velocity a struck thing leaves with: momentum shared by weight, so a 6 t ambulance sends a
 * sign off at nearly its own speed and barely notices, with a little lift off the bumper. [A]
 */
export function struckVelocity(m, mass) {
  const k = (1.1 * (m.mass ?? 1500)) / ((m.mass ?? 1500) + mass);
  return { x: m.vx * k, y: Math.min(2, 0.15 * Math.hypot(m.vx, m.vz)), z: m.vz * k };
}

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
