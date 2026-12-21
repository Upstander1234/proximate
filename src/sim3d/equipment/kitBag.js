// kitBag.js: the crew's jump bag. It rides in the ambulance, is carried to the
// patient, and what is in it can only be used where it is. Stowed, carried or down.
import { MeshBuilder, TransformNode, Color3, Vector3, Ray } from "@babylonjs/core";
import { toonMaterial } from "../render/toon.js";

const STOWED = { x: -0.7, y: 0.86, z: -0.15 }; // inside the curb-side door, in the model's frame

export function createKitBag(scene, host) {
  const root = new TransformNode("kitBag", scene);
  const part = (name, size, y, color) => {
    const m = MeshBuilder.CreateBox(`kit_${name}`, size, scene);
    m.parent = root; m.position.y = y; m.material = toonMaterial(scene, `kit_${name}`, color);
    return m;
  };
  // [A] a trauma jump bag is about 55 x 30 x 30 cm.
  part("body", { width: 0.55, height: 0.3, depth: 0.3 }, 0.15, Color3.FromHexString("#A32B25"));
  part("handle", { width: 0.22, height: 0.05, depth: 0.04 }, 0.33, Color3.FromHexString("#1E1E1E"));
  part("band", { width: 0.56, height: 0.05, depth: 0.31 }, 0.18, Color3.FromHexString("#D9D9D4"));
  let where = "stowed";
  function stow() { where = "stowed"; root.parent = host; root.position.set(STOWED.x, STOWED.y, STOWED.z); root.setEnabled(true); }
  stow();
  return {
    root,
    get where() { return where; },
    stow,
    carry() { where = "carried"; root.parent = null; root.setEnabled(false); },
    setDown(x, z, y = 0) { where = "down"; root.parent = null; root.position.set(x, y, z); root.setEnabled(true); },
    /** World position; a carried bag is wherever its carrier is. */
    position() { root.computeWorldMatrix(true); return root.getAbsolutePosition(); },
  };
}

// Half the bag's footprint diagonal (0.55 x 0.3 m), plus a finger's width.
const CLEAR_M = 0.33;

/**
 * Where the bag comes to rest when put down toward (x, z) by somebody at `from` (their chest):
 * short of any solid thing between, and pushed clear of anything solid beside it.
 */
export function clearSpot(scene, from, x, z, floorY) {
  const solid = (m) => m.checkCollisions && m.isEnabled();
  const cast = (o, dir, len) => scene.pickWithRay(new Ray(o, dir, len), solid);
  const start = new Vector3(from.x, floorY + 0.15, from.z);
  let p = new Vector3(x, start.y, z);
  const reach = p.subtract(start), len = reach.length();
  if (len > 1e-3) {
    const dir = reach.scale(1 / len), hit = cast(start, dir, len + CLEAR_M);
    if (hit?.hit) p = start.add(dir.scale(Math.max(0, hit.distance - CLEAR_M)));
  }
  // Twice round, so that leaving one wall of a corner does not push into the other.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, dir = new Vector3(Math.sin(a), 0, Math.cos(a));
      const hit = cast(p, dir, CLEAR_M);
      if (hit?.hit) p.subtractInPlace(dir.scale(CLEAR_M - hit.distance));
    }
  }
  return { x: p.x, z: p.z };
}
