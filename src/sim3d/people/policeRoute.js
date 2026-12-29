// policeRoute.js: the way two officers walk from their car to the flat in the walk-up: street
// door, hall, both flights and the landing. Points only, no Babylon; people/policeView.js walks
// them, src/scripts/verifyPolice.mjs checks them.
import { FLIGHT_RUN, FLOOR_TO_FLOOR, RISE, RISERS_PER_FLIGHT, freeSpotIn } from "../world/walkUpPlan.js";

/**
 * In the building's own frame, each { x, y, z } with y the height of the feet. Returns one list
 * per officer, both starting just outside the street door: the first stays on the landing by the
 * flat's door, the second goes just inside it.
 */
export function officerRoutes(plan) {
  const flight = (floor, which) => plan.flights.find((f) => f.floor === floor && f.which === which);
  const mid = (f) => (f.z0 + f.z1) / 2;
  const up = [{ x: plan.X + 0.6, y: 0, z: 0 }, { x: plan.X - 0.6, y: 0, z: 0 }];
  for (let f = 0; f < plan.unitFloor; f++) {
    const a = flight(f, "a"), b = flight(f, "b");
    const y = f * FLOOR_TO_FLOOR, turn = y + RISE * RISERS_PER_FLIGHT;
    up.push({ x: a.xFoot + 0.3, y, z: mid(a) });
    up.push({ x: a.xFoot, y, z: mid(a) });
    up.push({ x: a.xFoot - FLIGHT_RUN, y: turn, z: mid(a) });
    up.push({ x: (plan.half.x0 + plan.half.x1) / 2, y: turn, z: mid(a) });
    up.push({ x: (plan.half.x0 + plan.half.x1) / 2, y: turn, z: mid(b) });
    up.push({ x: b.xFoot, y: turn, z: mid(b) });
    up.push({ x: b.xFoot + FLIGHT_RUN, y: y + FLOOR_TO_FLOOR, z: mid(b) });
  }
  const top = plan.unitFloor * FLOOR_TO_FLOOR;
  const door = plan.doors.find((d) => d.id === "apt2a");
  const landing = door.fixed - 0.4;
  const inside = freeSpotIn(plan, plan.unitFloor, { x0: door.fixed + 0.15, x1: door.fixed + 1.4, z0: door.at - 1.2, z1: door.at + 0.3 });
  return [
    [...up, { x: landing, y: top, z: 0.55 }],
    [...up, { x: landing, y: top, z: door.at }, { x: door.fixed + 0.3, y: top, z: door.at }, { x: inside.x, y: top, z: inside.z }],
  ];
}

/**
 * A second ambulance's or an engine's crew: in at the street door to stand by along one side of
 * the entry hall (side +1 or -1), clear of the police upstairs and of the way through.
 */
export function hallRoutes(plan, side) {
  const hall = plan.rects.hall;
  const z0 = side > 0 ? 0.3 : hall.z0, z1 = side > 0 ? hall.z1 : -0.3;
  const mid = (hall.x0 + hall.x1) / 2;
  return [[hall.x0, mid], [mid, hall.x1]].map(([x0, x1]) => {
    const spot = freeSpotIn(plan, 0, { x0, x1, z0, z1 }) ?? { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
    return [{ x: plan.X + 0.6, y: 0, z: 0 }, { x: plan.X - 0.6, y: 0, z: 0 }, { x: spot.x, y: 0, z: spot.z }];
  });
}
