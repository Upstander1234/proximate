// crowd.js: where the passers-by are. Each walks the sidewalk of a street near whoever is
// looking, turns round at the corner, and once left far behind is moved to a street ahead.
// Pure logic, no Babylon (call3d.js poses the people), so it checks in Node.

import { WALK_CYCLE_M } from "./clipPose.js";
import { isOnStreet } from "./npcLives.js";

const WALKABLE = new Set(["arterial", "local", "lane", "shoppingStreet"]);
export const WALK_IN = 1.75;      // m in from the curb: clear of the lamps, trees and benches (world/streetscape.js)
const REACH = 100;                // [G] m: streets this near are walked
const FAR = 140;                  // [G] m: past this a walker is moved
const UNSEEN = 45;                // [G] m: nobody is put down closer than this to the eye
const AHEAD = 90;                 // [G] m: nor closer than this where the eye is looking, so nobody appears in view
const REFRESH = 30;               // m the eye moves before the nearby streets are listed again
const BODY = 0.25;                // [A] m: half a person's width, kept clear of walls
const CURB_IN = 0.3;              // m in from the curb: as near the road as anyone goes to get past a building
const LOOK_AHEAD = 2;             // m: a walker starts to move over this far before a building
const SHIFT = 1;                  // m/s sideways
const HURRY = 1.5;                // [G] times their own pace, walking away from something
const STEP_BACK = 0.8;            // [G] m further from the road, jumping out of a truck's way
const ROOM = 3;                   // m clear each way where someone is put down, so nobody paces on the spot

/**
 * createCrowd({ roads, rng, count, focus, inBuilding }) -> { walkers, step(dt, focus) }.
 * roads: buildWorld's ({ a, b, width, e: { type, bridge } }); focus: { x, z }.
 * inBuilding(x, z, pad): buildWorld's. Where a building stands on the sidewalk a walker passes nearer
 * the curb, and turns round where it leaves no way past.
 * A walker is { x, z, yaw, phase, v }, on the sidewalk (height 0.15 m).
 */
export function createCrowd({ roads, rng, count, focus, inBuilding = () => false, lives = null, hour = 12 }) {
  const usable = roads.filter((r) => WALKABLE.has(r.e.type) && !r.e.bridge && Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y) > 30);
  let near = [], at = null;
  function list(f) {
    if (at && Math.hypot(f.x - at.x, f.z - at.z) < REFRESH) return;
    at = { x: f.x, z: f.z };
    near = usable.filter((r) => segDist(f.x, f.z, r) < REACH);
  }
  function place(w, f, unseen, look) {
    // A walker's own routine decides whether they are on the street at this hour.
    if (w.life && !isOnStreet(w.life, hour)) { w.road = null; return false; }
    for (let tries = 0; tries < 24 && near.length; tries++) {
      const r = near[Math.floor(rng() * near.length)];
      const dx = r.b.x - r.a.x, dy = r.b.y - r.a.y, L = Math.hypot(dx, dy);
      w.road = r; w.ux = dx / L; w.uz = dy / L; w.L = L;
      w.margin = Math.min(L / 3, 12);
      w.s = w.margin + rng() * (L - 2 * w.margin);
      w.side = rng() < 0.5 ? 1 : -1;
      w.lane = WALK_IN + (rng() - 0.5) * 0.4;
      w.in = fit(w, w.s);
      w.afraid = false; w.startled = 0; w.stance = "walk"; // somebody new
      if (w.in === null || fit(w, w.s - ROOM) === null || fit(w, w.s + ROOM) === null) continue;
      position(w);
      const d = Math.hypot(w.x - f.x, w.z - f.z);
      const ahead = look && (w.x - f.x) * look.x + (w.z - f.z) * look.z > 0;
      if (d < FAR - 20 && (!unseen || d > (ahead ? AHEAD : UNSEEN))) return true;
    }
    w.road = null; // nowhere to stand: out of sight until the next try
    return false;
  }
  function spot(w, s, inset) {
    const off = (w.road.width / 2 + inset) * w.side;
    return { x: w.road.a.x + w.ux * s + w.uz * off, z: w.road.a.y + w.uz * s - w.ux * off };
  }
  /** How far in from the curb to walk at s: the walker's own lane or nearer the road, null if a building leaves no room. */
  function fit(w, s) {
    for (let inset = w.lane; ; inset = Math.max(CURB_IN, inset - 0.25)) {
      const p = spot(w, s, inset);
      if (!inBuilding(p.x, p.z, BODY)) return inset;
      if (inset <= CURB_IN) return null;
    }
  }
  function position(w) {
    ({ x: w.x, z: w.z } = spot(w, w.s, w.in));
    w.yaw = Math.atan2(w.ux * w.dir, w.uz * w.dir);
  }
  list(focus);
  const walkers = [];
  for (let i = 0; i < count; i++) {
    const life = lives ? (Array.isArray(lives) ? lives[i] : lives instanceof Map ? lives.get(i) : lives[i]) ?? null : null;
    const w = { v: 1.1 + rng() * 0.4, dir: rng() < 0.5 ? 1 : -1, phase: rng(), road: null, life };
    place(w, focus, false);
    walkers.push(w);
  }
  /**
   * focus: the eye; look: the way it faces ({ x, z }), when known. react(walker, index, dt), when
   * given, is what each makes of what is going on (reactions.js).
   */
  function step(dt, f, look, react) {
    list(f);
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      if (w.life && !isOnStreet(w.life, hour)) { w.road = null; continue; }
      if (!w.road) { place(w, f, true, look); continue; }
      const r = react?.(w, i, dt);
      w.stance = r?.stance ?? "walk";
      if (w.stance !== "walk") {
        // Stopped, turned to what they are looking at; somebody startled also steps back from the road.
        if (w.stance === "startled") {
          const back = w.lane + STEP_BACK, p = spot(w, w.s, back);
          if (!inBuilding(p.x, p.z, BODY)) w.in = Math.min(back, w.in + SHIFT * 2 * dt);
        }
        position(w);
        if (r.face) w.yaw = Math.atan2(r.face.x - w.x, r.face.z - w.z);
        if (Math.hypot(w.x - f.x, w.z - f.z) > FAR) place(w, f, true, look);
        continue;
      }
      // Walking away: turn whichever way along the street leads off from it. Gathering (r.gather):
      // walk whichever way along the street leads toward the scene (reactTo's face).
      if (r?.from) w.dir = (w.x - r.from.x) * w.ux + (w.z - r.from.z) * w.uz >= 0 ? 1 : -1;
      else if (r?.gather && r.face) {
        const along = (r.face.x - w.x) * w.ux + (r.face.z - w.z) * w.uz;
        if (Math.abs(along) > 0.2) w.dir = along >= 0 ? 1 : -1;
      }
      const pace = w.v * (r?.from ? HURRY : 1);
      const from = w.s;
      w.s += w.dir * pace * dt;
      if (w.s < w.margin || w.s > w.L - w.margin) { w.dir = -w.dir; w.s = Math.min(Math.max(w.s, w.margin), w.L - w.margin); }
      let here = fit(w, w.s);
      if (here === null) { w.dir = -w.dir; w.s = from; here = fit(w, from) ?? w.in; }
      const want = Math.min(here, fit(w, w.s + w.dir * LOOK_AHEAD) ?? here);
      // Ease across; never stay further in than there is room for.
      w.in = Math.min(here, w.in + Math.max(-SHIFT * dt, Math.min(SHIFT * dt, want - w.in)));
      w.phase += (pace * dt) / WALK_CYCLE_M; // one gait cycle per WALK_CYCLE_M (two steps)
      position(w);
      if (Math.hypot(w.x - f.x, w.z - f.z) > FAR) place(w, f, true, look);
    }
  }
  return { walkers, step };
}

function segDist(x, z, r) {
  const dx = r.b.x - r.a.x, dy = r.b.y - r.a.y, t = Math.max(0, Math.min(1, ((x - r.a.x) * dx + (z - r.a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - r.a.x - dx * t, z - r.a.y - dy * t);
}
