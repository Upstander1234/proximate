// kitBag.js: one of the crew's bags. It rides in the ambulance, is carried to the patient, and what
// is in it can only be used where it is. Stowed, carried or down.
//
// There used to be exactly one of these, holding everything (game/call3d.js gated every scene action
// but "rouse" and "look" on whether it was handy). gear.js has described four real bags all along,
// each with its own contents and its own carry slot, so this now builds any one of them and
// call/loadCarry.js decides what fits on one person and which bag a piece of gear is in.
//
// The shape of each bag (a rounded body, lid, straps, handle and medical cross) is
// ./kitBagShape.js, plain data the Node check reads; this file only turns its parts into meshes.
import { MeshBuilder, TransformNode, Color3, Vector3, Ray } from "@babylonjs/core";
import { toonMaterial } from "../render/toon.js";
import { LOOSE, RELEASE_M } from "../../world/gravity.js";
import { BAG_LOOK, bagParts } from "./kitBagShape.js";

export { BAG_LOOK };

const ALONG_X = new Vector3(1, 0, 0);

export function createKitBag(scene, host, kind = "trauma", { physics = null } = {}) {
  const look = BAG_LOOK[kind] ?? BAG_LOOK.trauma;
  const root = new TransformNode(`kitBag_${kind}`, scene);
  for (const p of bagParts(kind)) {
    const meshName = `kit_${kind}_${p.name}`;
    const m = p.shape === "capsule"
      ? MeshBuilder.CreateCapsule(meshName, { radius: p.radius, height: p.height, orientation: ALONG_X, tessellation: 14, subdivisions: 4 }, scene)
      : MeshBuilder.CreateBox(meshName, p.size, scene);
    m.parent = root;
    m.position.set(p.at[0], p.at[1], p.at[2]);
    m.material = toonMaterial(scene, meshName, Color3.FromHexString(p.color));
  }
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
