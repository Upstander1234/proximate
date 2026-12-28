// placeSpots.js: who is at a place and where they stand: a clerk behind a shop counter, the staff at
// a hospital's triage desk, the crews at a station, somebody at home. Pure numbers in the building's local frame
// (world/interiors.js), no Babylon, so it checks in Node (src/scripts/verifyPlacePeople.mjs).

import { storeCounter, COUNTER } from "../world/storeLayout.js";
import { crewRoomSpots } from "../world/crewRoom.js";

const HOME_ROOMS = /living|sales|counter|dayRoom|lobby|triage|room1a|corridor/;

const SEAT = 0.45; // m: a couch seat (world/furniture.js). A sitter is near its front, so the shins clear it.

/**
 * The people of one building: [{ x, z, dx, dz, role, seat? }], with (dx, dz) the way each one faces
 * and seat the height of what a sitter is on.
 * layout: interiorLayout's. rng: 0..1, seeded per building so the same person is there next time.
 */
export function placeSpots(layout, rng) {
  const at = (x, z, dx, dz, role, seat) => ({ x, z, dx, dz, role, ...(seat && { seat }) });
  if (layout.plan === "station") {
    // One on the day room couch, one at the kitchen counter, one checking the gear lockers.
    const { X, Z } = layout, q = X - 8;
    return [at(X - 4.5, Z - 0.68, 0, -1, "crew", SEAT), at(q + 1.15, Z - 2, -1, 0, "crew"), at(-X + 2.3, -Z + 1.15, 0, -1, "crew")];
  }
  if (layout.plan === "quarters") {
    // The player's own station: another crew on the couch in front of the TV and at the kitchen.
    const { X, Z } = layout, q = X - 8;
    return [at(X - 2.5, 11.5, 1, 0, "crew", SEAT), at(q + 1.15, Z - 4, -1, 0, "crew")];
  }
  if (layout.plan === "crewRoom") return crewRoomSpots(layout).map((p) => at(p.x, p.z, p.dx, p.dz, "crew", p.seat));
  if (["store", "counter", "market"].includes(layout.plan)) {
    const c = storeCounter(layout);
    if (!c) return [];
    const back = COUNTER.depth / 2 + 0.32, front = COUNTER.depth / 2 + 0.45;
    const out = [at(c.x - c.nx * back, c.z - c.nz * back, c.nx, c.nz, "clerk")];
    // Half the time somebody is being served.
    if (rng() < 0.5) out.push(at(c.x + c.nx * front, c.z + c.nz * front, -c.nx, -c.nz, "customer"));
    return out;
  }
  if (layout.plan === "hospital") {
    const { X, Z } = layout;
    // Behind the triage desk (world/furniture.js), and a nurse where the corridor meets the lobby.
    return [at(X - 7, Z - 1.7, 0, -1, "triage"), at(X - 13, 0.5, 1, 0, "nurse")];
  }
  return Object.entries(layout.rooms).filter(([name]) => HOME_ROOMS.test(name)).slice(0, 2)
    .map(([, p]) => { const a = rng() * Math.PI * 2; return at(p.x, p.z, Math.sin(a), Math.cos(a), "resident"); });
}

/** A building's local spot on the map: { x, z, heading } (heading: 0 faces +z, a quarter turn +x). */
export function toMap(spot, pos, rotY) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  return {
    x: pos.x + spot.x * c + spot.z * s, z: pos.y - spot.x * s + spot.z * c,
    heading: Math.atan2(spot.dx * c + spot.dz * s, -spot.dx * s + spot.dz * c),
  };
}
