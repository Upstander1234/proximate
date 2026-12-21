// acoustics.js: listens to the space round the player. A few times a second it casts a
// ray up, eight across and one down from the listener, and turns what they meet into a
// room kind (rooms.js) for the mixer's reverb and a surface (footing.js) for footsteps.
// It reads the scene as it is, so a new building or a new kind of room needs no table here.
import { Ray, Vector3 } from "@babylonjs/core";
import { classifyRoom } from "./rooms.js";
import { surfaceOf } from "./footing.js";

const EVERY_S = 0.25;        // probe rate [G]
const UP_M = 12, ACROSS_M = 30, DOWN_M = 2.2, CHEST_M = 0.4; // below the eye: clear of door heads [G]

/**
 * createAcoustics(scene, { groundAt, ignore }) -> { update(dt, at, { vehicle }), lineBlocked(a, b), room, surface, stairs }
 * at: the listener's eye position. groundAt(x, z, feet): the world's stair surface, or null.
 * ignore(mesh): true for meshes that are not walls (people, the player's own body, props in hand).
 */
export function createAcoustics(scene, { groundAt = null, ignore = () => false } = {}) {
  const solid = (m) => m.isEnabled() && (m.checkCollisions || (m.isVisible && m.isPickable)) && !ignore(m);
  const seen = (m) => m.isEnabled() && m.isVisible && !!m.material && !ignore(m);
  const dirs = Array.from({ length: 8 }, (_, i) => new Vector3(Math.sin((i * Math.PI) / 4), 0, Math.cos((i * Math.PI) / 4)));
  const state = { room: "open", surface: "hard", stairs: false };
  let wait = 0;

  function cast(from, dir, len, pred) {
    const hit = scene.pickWithRay(new Ray(from, dir, len), pred);
    return hit?.hit ? hit : null;
  }

  function update(dt, at, { vehicle = null, feet = null } = {}) {
    wait -= dt;
    if (wait > 0 || !at) return state;
    wait = EVERY_S;
    const feetY = feet ?? at.y - 1.63;
    state.stairs = !!(groundAt && groundAt(at.x, at.z, feetY) !== null);
    const down = cast(new Vector3(at.x, feetY + 0.3, at.z), Vector3.Down(), DOWN_M, seen);
    state.surface = state.stairs ? "stairs" : surfaceOf(down?.pickedMesh?.material?.name ?? down?.pickedMesh?.name ?? "");
    if (vehicle) { state.room = classifyRoom({ vehicle }); return state; }
    const up = cast(at, Vector3.Up(), UP_M, solid);
    const chest = new Vector3(at.x, at.y - CHEST_M, at.z);
    const spans = dirs.map((d) => cast(chest, d, ACROSS_M, solid)?.distance ?? Infinity);
    state.room = classifyRoom({ up: up?.distance ?? Infinity, spans, floor: state.surface, stairs: state.stairs });
    return state;
  }

  /** True when something solid stands between two points (a wall, a shut door). */
  function lineBlocked(a, b) {
    const from = new Vector3(a.x, a.y, a.z), d = new Vector3(b.x - a.x, b.y - a.y, b.z - a.z), len = d.length();
    if (len < 0.3) return false;
    return !!cast(from, d.normalize(), len - 0.3, solid);
  }

  return { update, lineBlocked, get room() { return state.room; }, get surface() { return state.surface; }, get stairs() { return state.stairs; } };
}
