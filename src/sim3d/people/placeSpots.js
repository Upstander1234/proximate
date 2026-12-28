// placeSpots.js: who is at a place and where they stand: a clerk behind a shop counter, the staff at
// a hospital's triage desk, somebody at home. Pure numbers in the building's local frame
// (world/interiors.js), no Babylon, so it checks in Node (src/scripts/verifyPlacePeople.mjs).

import { storeCounter, COUNTER } from "../world/storeLayout.js";

const HOME_ROOMS = /living|sales|counter|dayRoom|lobby|triage|room1a|corridor/;

/**
 * The people of one building: [{ x, z, dx, dz, role }], with (dx, dz) the way each one faces.
 * layout: interiorLayout's. rng: 0..1, seeded per building so the same person is there next time.
 */
export function placeSpots(layout, rng) {
  const at = (x, z, dx, dz, role) => ({ x, z, dx, dz, role });
  if (layout.plan === "store") {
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
