// onScene.js: the test shortcut. `?3d&onscene` on the web address opens a 3D call that is
// already on scene: the truck at the curb, the crew in the flat with their bags, so the on-scene
// features can be tried on a phone or a computer without the drive and the stairs.
// `?3d&onscene=<scenario key>` picks the call; the default is the overdose.
//
// No Babylon here: this only says which call was asked for, where the truck parks and where
// people and bags stand. game/call3d.js puts them there.
import { curbStop } from "./patrolCall.js";
import { freeAt, reachable } from "../world/walkUpPlan.js";

const LANE_M = 1.8; // the right-hand lane, as call3d.js spawns the truck

/** The scenario the address asks to start on scene, or null when it does not ask. */
export function onSceneRequest(search, playable) {
  const q = new URLSearchParams(search);
  if (!q.has("onscene")) return null;
  const asked = q.get("onscene");
  return playable.includes(asked) ? asked : "od";
}

/** The truck parked in the street in front of the address: { position: {x, z}, yaw }. */
export function parkedPose(map, addressId) {
  const stop = curbStop(map, addressId);
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const n = nodes.get(stop.node);
  // The road of this junction that the stop lies on.
  let best = null, bd = Infinity;
  for (const e of map.edges) {
    if (e.from !== n.id && e.to !== n.id) continue;
    const o = nodes.get(e.from === n.id ? e.to : e.from);
    const len = Math.hypot(o.x - n.x, o.y - n.y) || 1, ux = (o.x - n.x) / len, uz = (o.y - n.y) / len;
    const along = Math.max(0, Math.min(len, (stop.x - n.x) * ux + (stop.y - n.y) * uz));
    const d = Math.hypot(stop.x - n.x - ux * along, stop.y - n.y - uz * along);
    if (d < bd) { bd = d; best = { ux, uz }; }
  }
  const { ux, uz } = best ?? { ux: 0, uz: 1 };
  return { position: { x: stop.x + uz * LANE_M, z: stop.y - ux * LANE_M }, yaw: Math.atan2(ux, uz) };
}

/**
 * Where everybody and everything goes, in the walk-up's own frame. `patient` is {x, z} on `floor`,
 * `room` the plan's name for the room they are in. Every place is free floor that can be walked
 * to from the flat's front door. The player and the monitor get the patient's room when it has
 * space, and what does not fit goes just outside it, still within reach.
 * Returns { player, monitor, partner, bags: [three] }, each {x, z}, or null if there is no floor.
 */
export function onSceneSpots(plan, floor, patient, room) {
  const reach = reachable(plan, floor, { x: plan.rects.landing.x1 - 0.35, z: -0.52 });
  const cells = [...reach.cells].map((k) => { const [i, j] = k.split(",").map(Number); return { x: i * reach.cell, z: j * reach.cell }; });
  if (!cells.length) return null;
  const rect = plan.rects[room];
  const inRoom = (p) => !!rect && p.x > rect.x0 && p.x < rect.x1 && p.z > rect.z0 && p.z < rect.z1;
  /** No wall between the two points (furniture is no wall). */
  const sees = (p) => {
    for (let s = 0.1; s < 1; s += 0.1) if (!freeAt(plan, floor, p.x + (patient.x - p.x) * s, p.z + (patient.z - p.z) * s, 0.01, [])) return false;
    return true;
  };
  const taken = [];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  /** The best free cell for something that wants to be `want` m from the patient. */
  const place = (want, apart, beside = null) => {
    let best = null, bs = Infinity;
    for (const p of cells) {
      if (taken.some((t) => dist(t, p) < apart)) continue;
      const d = dist(p, patient);
      // `beside`: stays this close to that point, so it has no walking to do (partnerMover.js).
      const far = beside && dist(p, beside) > 1.4 ? 20 : 0;
      const score = Math.abs(d - want) + (d < 0.8 ? 10 : 0) + (inRoom(p) ? 0 : 0.6) + (sees(p) ? 0 : 5) + far;
      if (score < bs) { bs = score; best = p; }
    }
    best ??= cells[0];
    taken.push(best);
    return best;
  };
  const player = place(1.3, 0);
  const monitor = place(1.2, 0.55);
  const partner = place(1.6, 0.65, player);
  const bags = [place(1.8, 0.45), place(1.8, 0.45), place(1.8, 0.45)];
  return { player, monitor, partner, bags };
}
