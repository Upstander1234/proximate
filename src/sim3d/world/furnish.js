// furnish.js: furniture for an enterable house (buildWorld `rooms`), from the CC0
// Kenney Furniture Kit in public/models/library/furniture (see its README). The kit
// is drawn at about half scale and squat, so each model is stretched to the real
// size in the table, axis by axis, then placed in the house's local frame (x across
// the width, front door at +x).
import { LoadAssetContainerAsync, MeshBuilder, TransformNode, Vector3 } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { FLOOR_TOP } from "./interiors.js";
import { publicUrl } from "../../publicUrl.js";
import { finishModel } from "../render/finishes.js";

// [file, local x, local z, yaw (rad, in the house frame), size [width, height, depth] in meters
// before the turn, lift (m above the floor)]. Sizes are [A] ordinary US fixtures and furniture.
export function layout(L) {
  const { X, Z, bx, bz } = L;
  return [
    ["toilet", -X + 0.45, Z - 0.45, Math.PI, [0.4, 0.76, 0.7]],
    ["bathtub", -X + 0.48, bz + 1.0, Math.PI / 2, [1.52, 0.55, 0.76]],
    ["bathroomSink", bx - 0.35, Z - 0.35, Math.PI, [0.55, 0.86, 0.45]],
    ["bathroomMirror", bx - 0.35, Z - 0.15, Math.PI, [0.6, 0.75, 0.1], 1.1],
    ["loungeSofa", X - 4.6, -Z + 0.6, 0, [2.1, 0.85, 0.9]],
    ["loungeChair", X - 2.4, -Z + 0.6, 0, [0.85, 0.8, 0.8]],
    ["tableCoffee", X - 4.6, -Z + 2.0, 0, [1.1, 0.42, 0.6]],
    ["cabinetTelevision", X - 4.6, -0.6, Math.PI, [1.5, 0.5, 0.45]],
    ["televisionModern", X - 4.6, -0.6, Math.PI, [1.1, 0.68, 0.22], 0.5],
    ["rugRectangle", X - 4.6, -Z + 1.9, 0, [2.4, 0.015, 1.6]],
    ["kitchenFridge", X - 0.45, Z - 0.46, Math.PI, [0.76, 1.75, 0.7]],
    ["kitchenCabinet", X - 1.15, Z - 0.41, Math.PI, [0.6, 0.9, 0.6]],
    ["kitchenStove", X - 1.85, Z - 0.41, Math.PI, [0.76, 0.91, 0.65]],
    ["kitchenSink", X - 2.55, Z - 0.41, Math.PI, [0.6, 0.98, 0.6]],
    ["bedSingle", -X + 1.1, -Z + 1.2, Math.PI / 2, [0.97, 0.6, 1.95]],
    ["sideTable", -X + 0.35, -Z + 2.5, Math.PI / 2, [0.55, 0.6, 0.4]],
    ["rugDoormat", X - 0.5, 0, Math.PI / 2, [0.9, 0.012, 0.6]],
    ["trashcan", bx - 0.3, bz + 0.3, 0, [0.3, 0.4, 0.3]],
  ];
}

/** Whether a piece stops the walker: it stands on the floor and is more than a mat or a bin. */
export const blocksWalker = ([file, , , , [, h], lift = 0]) => lift === 0 && h >= 0.2 && file !== "trashcan";

/** An unseen box the size of a piece, for the on-foot camera's collider; it goes when root does. */
export function blockWalker(scene, root, file, [w, h, d], at, yaw) {
  const box = MeshBuilder.CreateBox(`fcol_${file}`, { width: w, height: h, depth: d }, scene);
  box.parent = root;
  box.position.set(at.x, FLOOR_TOP + h / 2, at.y);
  box.rotation.y = yaw;
  box.isVisible = false; box.isPickable = false; box.checkCollisions = true;
  box.computeWorldMatrix(true);
}

/** items: the pieces to place, in layout()'s shape; the house's own by default. */
export async function furnishHouse(scene, room, items = layout(room.local)) {
  const root = new TransformNode("furniture", scene);
  const cache = new Map();
  const load = async (f) => {
    const url = `/models/library/furniture/${f}.glb`;
    if (!cache.has(f)) cache.set(f, finishModel(await LoadAssetContainerAsync(publicUrl(url), scene), url));
    return cache.get(f);
  };
  for (const item of items) {
    const [file, lx, lz, yaw, [w3, h3, d3], lift = 0] = item;
    const c = await load(file);
    // One set of materials per furniture model, shared by every copy of it.
    const inst = c.instantiateModelsToScene((n) => `${n}_${file}`, false);
    const holder = new TransformNode(`f_${file}`, scene);
    holder.parent = root;
    const m = inst.rootNodes[0];
    m.parent = holder;
    const { min, max } = m.getHierarchyBoundingVectors(true);
    const ext = max.subtract(min);
    m.scaling.multiplyInPlace(new Vector3(w3 / ext.x, h3 / ext.y, d3 / ext.z));
    // Center the footprint on the anchor and stand it on the floor.
    const b = m.getHierarchyBoundingVectors(true);
    const mid = b.min.add(b.max).scale(0.5);
    m.position.subtractInPlace(new Vector3(mid.x, b.min.y - FLOOR_TOP, mid.z));
    const w = room.toW(lx, lz);
    holder.position.set(w.x, lift, w.y);
    holder.rotation.y = room.rotY + yaw;
    for (const mesh of holder.getChildMeshes()) mesh.isPickable = false;
    if (blocksWalker(item)) blockWalker(scene, root, file, [w3, h3, d3], w, holder.rotation.y);
  }
  return root;
}
