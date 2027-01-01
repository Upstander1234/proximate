// looseKit.js: loose things in the patient box and cab slide under hard braking and sharp turns,
// and a light item lifts and lands. Strapped items stay put. Pure local-frame motion, built on the
// existing sizes, masses and gravity in ../../world/gravity.js, so a moving prop root can be moved
// inside the ambulance body without fighting the world's static box colliders. No Babylon, no DOM,
// no physiology writes. No em dashes in text.
import { GRAVITY } from "../../world/units.js";

/** Loose things break away at this share of their weight; below it they stay where they are. [G] */
export const SLIDE_G = 0.35;
/** Light things hop off the shelf or console above this sideways or fore-and-aft load. [G] */
export const LIFT_G = 0.55;
export const LIFT_SPEED_MPS = 0.4;
export const HIT_SPEED_MPS = 0.2;
export const HIT_COOLDOWN_S = 2;

/** Box and cab bounds in the vehicle model frame, meters. */
export const ZONES = {
  box: { xMin: -1.0, xMax: 0.88, zMin: -3.2, zMax: 0.62, floor: 0.86 },
  cab: { xMin: -0.82, xMax: 0.82, zMin: 0.9, zMax: 2.35, floor: 0.55 },
};

/**
 * The main things that ride loose. Locations match the existing prop stows: kit bags in
 * kitBagShape.js, monitor.js STOWED, and a half-liter bottle on the cab console.
 */
export const LOOSE_ITEMS = [
  { id: "trauma", name: "trauma bag", zone: "box", light: false, home: { x: -0.70, y: 0.86, z: -0.15 }, size: { w: 0.55, h: 0.3, d: 0.3 }, mass: 10 },
  { id: "airway", name: "airway bag", zone: "box", light: false, home: { x: -0.70, y: 1.20, z: -0.15 }, size: { w: 0.52, h: 0.28, d: 0.28 }, mass: 9 },
  { id: "drug", name: "drug box", zone: "box", light: false, home: { x: -0.70, y: 0.86, z: -0.52 }, size: { w: 0.45, h: 0.26, d: 0.28 }, mass: 6 },
  { id: "monitor", name: "monitor", zone: "box", light: false, home: { x: -0.72, y: 0.86, z: 0.32 }, size: { w: 0.44, h: 0.3, d: 0.25 }, mass: 7 },
  { id: "bottle", name: "water bottle", zone: "cab", light: true, home: { x: 0.12, y: 0.55, z: 1.15 }, size: { w: 0.07, h: 0.21, d: 0.07 }, mass: 0.5 },
];

/** The loose-kit rules. `items` defaults to the main props above. */
export function createLooseKit({ items = LOOSE_ITEMS } = {}) {
  const state = new Map();
  let clock = 0;
  const reset = (s, d) => {
    s.pos = { ...d.home }; s.vel = { x: 0, z: 0 }; s.vy = 0; s.air = false; s.hitAt = -Infinity;
  };
  for (const d of items) {
    const s = { def: d, strapped: false, present: true, moved: false };
    reset(s, d);
    state.set(d.id, s);
  }

  const get = (id) => state.get(id);
  function setStrapped(id, on) {
    const s = get(id); if (!s) return false;
    const next = !!on;
    if (s.strapped === next) return false;
    s.strapped = next;
    if (next) { reset(s, s.def); s.moved = false; }
    return true;
  }
  function toggleStrap(id) { const s = get(id); return s ? setStrapped(id, !s.strapped) : false; }
  function setPresent(id, on) {
    const s = get(id); if (!s) return false;
    const next = !!on;
    if (s.present === next) return false;
    s.present = next;
    if (next) { reset(s, s.def); s.moved = false; }
    return true;
  }
  function position(id) { return get(id)?.pos ?? null; }
  function syncRoot(root, id) {
    const s = get(id); if (!s || !root) return;
    root.position.set(s.pos.x, s.pos.y, s.pos.z);
  }

  /**
   * One frame. ax, az, ay are the vehicle's own acceleration in the model frame (x right, z
   * forward, y up), m/s^2. obstacles: [{ id: "patient" | "player", x, z, r }] inside the vehicle.
   * Returns { hits, lifted, landed }.
   */
  function step(dt, { ax = 0, az = 0, ay = 0, obstacles = [] } = {}) {
    clock += Math.max(0, dt);
    const hits = [], lifted = [], landed = [];
    if (!(dt > 0)) return { hits, lifted, landed };
    for (const s of state.values()) {
      const d = s.def;
      if (!s.present || s.strapped) {
        if (s.strapped && s.present) reset(s, d);
        continue;
      }
      const zone = ZONES[d.zone] ?? ZONES.box;
      // In the vehicle frame the loose item feels the opposite of the truck's acceleration.
      const px = -ax, pz = -az;
      const force = Math.hypot(px, pz);
      const slip = SLIDE_G * GRAVITY;
      if (force > slip) {
        const a = (force - slip) * dt;
        s.vel.x += (px / force) * a; s.vel.z += (pz / force) * a;
      } else {
        const speed = Math.hypot(s.vel.x, s.vel.z), dec = slip * dt;
        if (speed <= dec) { s.vel.x = 0; s.vel.z = 0; }
        else { s.vel.x -= (s.vel.x / speed) * dec; s.vel.z -= (s.vel.z / speed) * dec; }
      }
      s.pos.x += s.vel.x * dt; s.pos.z += s.vel.z * dt;
      if (s.pos.x < zone.xMin) { s.pos.x = zone.xMin; s.vel.x = 0; }
      if (s.pos.x > zone.xMax) { s.pos.x = zone.xMax; s.vel.x = 0; }
      if (s.pos.z < zone.zMin) { s.pos.z = zone.zMin; s.vel.z = 0; }
      if (s.pos.z > zone.zMax) { s.pos.z = zone.zMax; s.vel.z = 0; }

      if (d.light) {
        const down = GRAVITY + ay;
        if (!s.air && force > LIFT_G * GRAVITY) {
          s.air = true; s.vy = LIFT_SPEED_MPS; lifted.push(d.id);
        }
        if (s.air) {
          s.vy -= down * dt;
          s.pos.y += s.vy * dt;
          if (s.pos.y <= d.home.y && s.vy <= 0) {
            s.pos.y = d.home.y; s.vy = 0; s.air = false; landed.push(d.id);
          }
        }
      } else {
        s.pos.y = d.home.y;
      }

      const moving = Math.hypot(s.vel.x, s.vel.z) + Math.abs(s.vy) > HIT_SPEED_MPS;
      if (moving && clock >= s.hitAt + HIT_COOLDOWN_S) {
        for (const ob of obstacles) {
          if (!ob || !ob.id) continue;
          const reach = (Math.max(d.size.w, d.size.d) / 2) + (ob.r ?? 0.3);
          if (Math.hypot(s.pos.x - ob.x, s.pos.z - ob.z) > reach) continue;
          s.hitAt = clock;
          s.vel.x *= -0.2; s.vel.z *= -0.2;
          hits.push({ item: d.id, name: d.name, zone: d.zone, who: ob.id });
          break;
        }
      }
      s.moved = s.moved || Math.hypot(s.pos.x - d.home.x, s.pos.z - d.home.z) > 0.02 || s.air;
    }
    return { hits, lifted, landed };
  }

  return {
    step, get, position, setStrapped, toggleStrap, setPresent, syncRoot,
    items: () => [...state.values()].map(({ def, strapped, present, pos }) => ({ ...def, strapped, present, pos: { ...pos } })),
    isStrapped: (id) => !!get(id)?.strapped,
    isPresent: (id) => !!get(id)?.present,
    isMoved: (id) => !!get(id)?.moved,
    reset: () => { clock = 0; for (const s of state.values()) { s.strapped = false; s.present = true; reset(s, s.def); s.moved = false; } },
  };
}

/** A plain sentence for the call log when a sliding item meets a person. */
export function looseHitText(hit) {
  const where = hit.who === "player" ? "you" : "the patient";
  return `The loose ${hit.name} slid into ${where}.`;
}
