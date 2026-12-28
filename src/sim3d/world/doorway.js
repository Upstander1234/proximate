// doorway.js: whether the player is standing where a shut door would be. Shutting a door there puts
// its collider round them, and they can then walk neither in nor out. Pure, so it can be checked in Node.
const BODY_R = 0.25; // the on-foot ellipsoid's radius (../player/onFoot.js)

/** box: the shut leaf's collider { x, y, z (center), w, d (local x and z sizes), rotY }. at: the eye. */
export function inDoorway(box, at) {
  if (!at || Math.abs(at.y - box.y) > 1.5) return false; // another storey
  const c = Math.cos(box.rotY), s = Math.sin(box.rotY), dx = at.x - box.x, dz = at.z - box.z;
  return Math.abs(dx * c - dz * s) < box.w / 2 + BODY_R && Math.abs(dx * s + dz * c) < box.d / 2 + BODY_R;
}
