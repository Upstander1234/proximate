// kitBag.js: one of the crew's bags. It rides in the ambulance, is carried to the patient, and what
// is in it can only be used where it is. Stowed, carried or down.
//
// There used to be exactly one of these, holding everything (game/call3d.js gated every scene action
// but "rouse" and "look" on whether it was handy). gear.js has described four real bags all along,
// each with its own contents and its own carry slot, so this now builds any one of them and
// call/loadCarry.js decides what fits on one person and which bag a piece of gear is in.
import { MeshBuilder, TransformNode, Color3, Vector3, Ray } from "@babylonjs/core";
import { toonMaterial } from "../render/toon.js";
import { LOOSE, RELEASE_M } from "../../world/gravity.js";

/**
 * Each bag's own size, color and stowed spot in the model's frame. Sizes are [A], from the real
 * article: a trauma jump bag is about 55 x 30 x 30 cm, an airway bag a little shallower, a drug box
 * a hard case rather than a soft bag. The spots sit on and above the curb-side shelf the single
 * jump bag already used, within half a metre of it, because that one spot is the only one anybody
 * has seen in a browser.
 */
export const BAG_LOOK = {
  trauma: { body: { width: 0.55, height: 0.3, depth: 0.3 }, color: "#A32B25", stow: { x: -0.70, y: 0.86, z: -0.15 } },
  airway: { body: { width: 0.52, height: 0.28, depth: 0.28 }, color: "#1F5F3A", stow: { x: -0.70, y: 1.20, z: -0.15 } },
  drug: { body: { width: 0.45, height: 0.26, depth: 0.28 }, color: "#C96A1B", stow: { x: -0.70, y: 0.86, z: -0.52 } },
};

export function createKitBag(scene, host, kind = "trauma", { physics = null } = {}) {
  const look = BAG_LOOK[kind] ?? BAG_LOOK.trauma;
  const root = new TransformNode(`kitBag_${kind}`, scene);
  const part = (name, size, y, color) => {
    const m = MeshBuilder.CreateBox(`kit_${kind}_${name}`, size, scene);
    m.parent = root; m.position.y = y; m.material = toonMaterial(scene, `kit_${kind}_${name}`, color);
    return m;
  };
  const b = look.body, half = b.height / 2;
  part("body", b, half, Color3.FromHexString(look.color));
  part("handle", { width: 0.22, height: 0.05, depth: 0.04 }, b.height + 0.03, Color3.FromHexString("#1E1E1E"));
  part("band", { width: b.width + 0.01, height: 0.05, depth: b.depth + 0.01 }, half + 0.03, Color3.FromHexString("#D9D9D4"));
  let where = "stowed";
  // Put down, it has weight: it drops the last bit and rests on whatever is there (world/physics.js).
  const weight = physics?.item(root, LOOSE[`${kind === "drug" ? "drugBox" : `${kind}Bag`}`] ?? LOOSE.traumaBag) ?? null;
  function stow() { weight?.take(); where = "stowed"; root.parent = host; root.position.set(look.stow.x, look.stow.y, look.stow.z); root.setEnabled(true); }
  stow();
  return {
    root,
    kind,
    get where() { return where; },
    stow,
    carry() { weight?.take(); where = "carried"; root.parent = null; root.setEnabled(false); },
    /** y: the floor under the hands. yaw: which way the one setting it down faces. */
    setDown(x, z, y = 0, yaw = 0) {
      weight?.take(); where = "down"; root.parent = null;
      root.position.set(x, y + (weight ? RELEASE_M : 0), z); root.rotation.set(0, yaw, 0); root.setEnabled(true);
      weight?.drop();
    },
    /** World position; a carried bag is wherever its carrier is. */
    position() { root.computeWorldMatrix(true); return root.getAbsolutePosition(); },
  };
}

// Half the largest bag's footprint diagonal (0.55 x 0.3 m), plus a finger's width.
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
