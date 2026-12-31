// patrolCall.js: a PATROL call in 3D. PATROL is Zero-To-Hero's campus volunteer team (the
// 2D game's Chapter 1): a first-aid certificate, a backpack, and no ambulance. In 2D the
// volunteer works the patient on foot until the first EMR-or-higher unit arrives, one to three
// minutes in (chapter1.js ch1EmsArrivalSeconds), takes over and sends them back to managing
// bystanders; the call ends there, unscored. This is the same call in the 3D city:
//
//   - the radio call comes in while the team is out on foot a short walk away, so the player
//     starts on the sidewalk and walks in (patrolStart);
//   - what is in their hands is the 2D patrol backpack, nothing from the ambulance (PATROL_KIT);
//   - the county ambulance in quarters is that first unit. It rolls lights and siren so that it
//     pulls up the drawn number of seconds after the volunteer reached the patient, the crew
//     takes over, and the call is over (createPatrolResponse).
//
// No Babylon here: the call module feeds it positions and runs the drive.
import { ch1EmsArrivalSeconds } from "../../campaign/chapter1.js";
import { sampleAt } from "../traffic/traffic.js";
import { extendToBay } from "./transport.js";

/**
 * The scene actions (call/sceneUi.js ids) a PATROL volunteer can do. The 2D backpack is
 * "gloves, dressings, CPR mask, a tourniquet" (gear.js BAGS.backpack); of the 3D actions that
 * leaves gloves and the hands-only ones. No pulse oximeter, cuff, stethoscope, penlight,
 * bag-valve-mask or naloxone: none of them is in the backpack.
 */
export const PATROL_KIT = new Set(["rouse", "gloves", "airway", "cpr"]);

// [G] The radio sends the foot team nearest the call: a walk of one or two blocks.
const WALK_MIN_M = 60, WALK_MAX_M = 180;
// [G] Average speed of the county unit over a short urban run with lights and siren, used only
// to decide when it leaves so that it arrives on the drawn time.
const EMS_AVG_MPS = 11;
// [G] Seconds between the crew pulling up and the volunteer being released.
const TAKEOVER_S = 6;
const SIDEWALK_M = 1.25; // [A] the middle of a sidewalk past the curb, as the pedestrians walk it

/**
 * Where the volunteer is when the call comes: on the sidewalk of a road one or two blocks from
 * the call address, 8 m out from the junction, facing the address. Deterministic for a map.
 * Returns { x, z, yaw, walkM } in world coordinates (map y is world z).
 */
export function patrolStart(map, addressId) {
  const bld = map.buildings.find((b) => b.id === addressId);
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const ground = !bld && map.callGround ? map.callGround : null;
  const goal = ground ? nodes.get(ground.node) : nodes.get(bld.node);
  const target = ground ? { ...ground.center } : { x: goal.x + (bld.offset?.dx ?? 0), y: goal.y - (bld.offset?.dy ?? 0) };
  const adj = new Map();
  for (const e of map.edges) {
    if (!nodes.has(e.from) || !nodes.has(e.to)) continue;
    const a = nodes.get(e.from), b = nodes.get(e.to), len = Math.hypot(a.x - b.x, a.y - b.y);
    (adj.get(e.from) ?? adj.set(e.from, []).get(e.from)).push({ to: e.to, len, e });
    (adj.get(e.to) ?? adj.set(e.to, []).get(e.to)).push({ to: e.from, len, e });
  }
  // Road distance from the call's own junction (Dijkstra), with the edge each node was reached by.
  const dist = new Map([[goal.id, 0]]), via = new Map(), open = [goal.id], done = new Set();
  while (open.length) {
    open.sort((p, q) => dist.get(p) - dist.get(q));
    const id = open.shift();
    if (done.has(id)) continue;
    done.add(id);
    if (dist.get(id) > WALK_MAX_M) continue;
    for (const r of adj.get(id) ?? []) {
      const d = dist.get(id) + r.len;
      if (d < (dist.get(r.to) ?? Infinity)) { dist.set(r.to, d); via.set(r.to, { from: id, e: r.e, len: r.len }); open.push(r.to); }
    }
  }
  const mid = (WALK_MIN_M + WALK_MAX_M) / 2;
  let best = null;
  for (const [id, d] of dist) {
    if (d < WALK_MIN_M || d > WALK_MAX_M || !via.has(id)) continue;
    if (!best || Math.abs(d - mid) < Math.abs(best.d - mid) || (Math.abs(d - mid) === Math.abs(best.d - mid) && id < best.id)) best = { id, d };
  }
  // A dead-end map: start on the call's own road instead.
  if (!best) {
    const r = adj.get(goal.id)?.[0];
    if (!r) return { x: target.x, z: target.y - 20, yaw: 0, walkM: 20 };
    best = { id: r.to, d: r.len };
    via.set(r.to, { from: goal.id, e: r.e, len: r.len });
  }
  const at = nodes.get(best.id), next = nodes.get(via.get(best.id).from), e = via.get(best.id).e;
  const L = Math.hypot(next.x - at.x, next.y - at.y) || 1, ux = (next.x - at.x) / L, uy = (next.y - at.y) / L;
  const along = Math.min(8, L / 2), side = (e.widthM ?? 8) / 2 + SIDEWALK_M;
  // The sidewalk on one side of that road: (ux, uy) turned a quarter, past the half width.
  const x = at.x + ux * along + uy * side, y = at.y + uy * along - ux * side;
  const walkM = best.d + (ground ? ground.walkM : 0);
  return { x, z: y, yaw: Math.atan2(target.x - x, target.y - y), walkM };
}

// [G] A unit that has stopped moving for this long has got as far as it is going to: at once if it
// is this close to the address, and after the longer wait wherever it is. A street tree or a parked
// car can hold the truck short, and without this the volunteer would never be relieved.
const STUCK_NEAR_S = 8, STUCK_NEAR_M = 60, STUCK_ANY_S = 30;

/**
 * Whether a unit on its way has stopped for good, short of its stop. Call it every frame with the
 * sim time, the truck's speed (m/s) and how far it is from the stop (m).
 */
export function createStuckWatch() {
  let since = null;
  return (t, speed, awayM) => {
    if (Math.abs(speed) > 0.3) since = null; else since ??= t;
    return since != null && t - since >= (awayM <= STUCK_NEAR_M ? STUCK_NEAR_S : STUCK_ANY_S);
  };
}

/**
 * The county unit's side of a PATROL call. Call update(t, hooks) every frame with:
 *   onScene()    true once the volunteer has reached the address
 *   etaS()       the unit's drive time from quarters, in seconds, or null if it has no route
 *   roll()       start the unit toward the address (lights, siren, the driver)
 *   arrived()    true once the unit is parked at the address
 * The state's phase runs walking, waiting, rolling, takeover, over.
 */
/** Chapter 1's senior crew member takes over with this line, at the moment the unit is on scene. */
export const PATROL_SENIOR = "Pat";
export const patrolTakeoverLine = (name = PATROL_SENIOR) =>
  `${name} arrives from County EMS, takes over the patient, and tells you to manage bystanders. "I've got the patient. Keep an eye on the family." Thanks for the good work. Call over.`;

export function createPatrolResponse({ log = [], emsDelayS = ch1EmsArrivalSeconds(), senior = PATROL_SENIOR } = {}) {
  const state = { phase: "walking", emsDelayS, senior, dueAt: null, rollAt: null, rolledAt: null, takeoverAt: null };
  const note = (t, text) => log.push({ t, text });
  function update(t, { onScene, etaS, roll, arrived }) {
    if (state.phase === "walking" && onScene()) {
      state.dueAt = t + state.emsDelayS;
      const eta = etaS();
      // With no route the unit cannot come; the volunteer keeps the patient until they leave.
      state.rollAt = eta == null ? Infinity : Math.max(t, state.dueAt - eta);
      state.phase = "waiting";
      note(t, "Dispatch: County EMS is responding to your location.");
    }
    if (state.phase === "waiting" && t >= state.rollAt) {
      roll();
      state.rolledAt = t;
      state.phase = "rolling";
    }
    if (state.phase === "rolling" && arrived()) {
      state.takeoverAt = t;
      state.phase = "takeover";
      note(t, patrolTakeoverLine(state.senior));
    }
    if (state.phase === "takeover" && t - state.takeoverAt >= TAKEOVER_S) state.phase = "over";
  }
  return { state, update };
}

/**
 * Where the county unit parks: on the street the address is on (a road at its junction), at
 * the point of it nearest the house. A call address is a building, and its point is the middle
 * of the house, so the truck stops in the street in front of it, not on the way into it.
 */
export function curbStop(map, addressId) {
  const bld = map.buildings.find((b) => b.id === addressId);
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  if (!bld && map.callGround) return { node: map.callGround.node, x: map.callGround.roadPoint.x, y: map.callGround.roadPoint.y };
  const n = nodes.get(bld.node);
  const c = bld.pos ?? { x: n.x + (bld.offset?.dx ?? 0), y: n.y - (bld.offset?.dy ?? 0) };
  let best = { x: n.x, y: n.y, d: Math.hypot(c.x - n.x, c.y - n.y) };
  for (const e of map.edges) {
    if (e.from !== n.id && e.to !== n.id) continue;
    const o = nodes.get(e.from === n.id ? e.to : e.from);
    if (!o) continue;
    const L2 = (o.x - n.x) ** 2 + (o.y - n.y) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((c.x - n.x) * (o.x - n.x) + (c.y - n.y) * (o.y - n.y)) / L2));
    const x = n.x + t * (o.x - n.x), y = n.y + t * (o.y - n.y), d = Math.hypot(c.x - x, c.y - y);
    if (d < best.d) best = { x, y, d };
  }
  return { node: n.id, x: best.x, y: best.y };
}

/**
 * A route that ends at the address's junction, made to end at the curb stop instead: cut where
 * it passes the stop on its way in, or carried on from the junction along the street to it.
 */
export function endAtCurb(poly, stop) {
  let cut = null, best = 8; // [G] m: closer than this, the route already passes the stop
  for (let s = 0; s <= poly.len; s += 0.5) {
    const p = sampleAt(poly, s), d = Math.hypot(p.x - stop.x, p.y - stop.y);
    if (d < best) { best = d; cut = s; }
  }
  if (cut == null) return extendToBay(poly, stop.x, stop.y, { stopShort: 0 });
  const at = sampleAt(poly, cut);
  const pts = [...poly.pts.filter((p) => p.s < cut).map((p) => ({ ...p })), { x: at.x, y: at.y, s: cut }];
  return { ...poly, pts, len: cut };
}

/** Seconds the unit needs for a route of this length (see EMS_AVG_MPS). */
export const emsEtaS = (lenM) => lenM / EMS_AVG_MPS;
