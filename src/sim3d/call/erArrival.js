// erArrival.js: the arrival at a hospital with a resuscitation room (world/edRoom.js). It finds the
// road lane in front of the ambulance doors for the drive there, says where in the room the bed and
// the staff stand, and works the automatic doors. No Babylon and no rules of the move itself
// (call/bayMove.js and call/edBay.js have those), so node can check it.
import { route } from "../traffic/traffic.js";
import { edCotSpot, edDoor, ED_SPOTS } from "../world/edRoom.js";

/** The automatic doors open with the player or the cot this close, meters. [no anchor] */
export const DOOR_SENSE = 3.5;
/** A road counts as running past the bay when its middle is this close to it, meters. */
const BY_THE_BAY = 6;

/**
 * The road (an edge record of buildRoadGraph) that passes the bay with the bay on the driver's
 * right, so the truck stops at the curb in front of the doors; null where no road does.
 */
export function curbEdge(g, bay) {
  let best = null, bd = BY_THE_BAY;
  for (const list of g.out.values()) for (const r of list) {
    const dx = r.b.x - r.a.x, dy = r.b.y - r.a.y, len = Math.hypot(dx, dy) || 1;
    const t = ((bay.x - r.a.x) * dx + (bay.y - r.a.y) * dy) / (len * len);
    if (t <= 0 || t >= 1) continue;
    // tripPolyline's right hand: (uy, -ux).
    const side = ((bay.x - r.a.x) * dy - (bay.y - r.a.y) * dx) / len;
    if (side >= 0 && side < bd) { best = r; bd = side; }
  }
  return best;
}

/** The roads from `here` that end by passing the bay along `curb`, or null. */
export function pathToCurb(g, here, curb, closed) {
  if (here.a.id === curb.a.id && here.b.id === curb.b.id) return [here];
  const rest = route(g, here.b.id, curb.a.id, closed);
  return rest ? [here, ...rest, curb] : null;
}

const toWorld = (anchors, p) => anchors.toW(p.x, p.z);

/** For bayScene.place: where the cot comes to rest in the room, the way it faces and where the team stands. */
export function edPlace(anchors) {
  const ed = anchors.local.ed, p = toWorld(anchors, edCotSpot(ed));
  return { x: p.x, z: p.y, yaw: anchors.rotY, spots: ED_SPOTS };
}

/** The middle of the ambulance doorway in the world, { x, z }. */
export function edDoorway(anchors) {
  const p = toWorld(anchors, edDoor(anchors.local.ed));
  return { x: p.x, z: p.y };
}

/**
 * The automatic doors: open while anyone or anything on `near` ([{ x, z }]) is by the doorway.
 * doors is buildWorld's ({ nearest, set, isOpen }).
 */
export function workDoors(doors, doorway, near) {
  const d = doors.nearest(doorway.x, doorway.z, 1.2);
  if (!d) return;
  const want = near.some((p) => p && Math.hypot(p.x - doorway.x, p.z - doorway.z) < DOOR_SENSE);
  if (want !== doors.isOpen(d.name)) doors.set(d.name, want);
}
