// furnish.js: furniture for an enterable house (buildWorld `rooms`), from the CC0
// Kenney Furniture Kit in public/models/library/furniture (see its README). Each
// model is scaled so one named dimension matches a typical US size [A], then
// placed in the house's local frame (x across the width, front door at +x).
import { LoadAssetContainerAsync, TransformNode, Vector3 } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { FLOOR_TOP } from "./interiors.js";
import { publicUrl } from "../../publicUrl.js";

// [file, local x, local z, yaw (rad, in the house frame), size: {y | long (m), lift (m above floor)}]
// Sizes: toilet 0.76 m tall, bathtub 1.52 m long (60 in), vanity sink 0.86 m tall,
// sofa 2.1 m long, armchair 0.85 m wide, coffee table 1.2 m, TV stand 1.5 m, fridge 1.75 m tall,
// base cabinet / stove 0.9 m tall, single bed 1.9 m long. [A]
function layout(L) {
  const { X, Z, bx, bz } = L;
  return [
    ["toilet", -X + 0.45, Z - 0.45, Math.PI, { y: 0.76 }],
    ["bathtub", -X + 0.42, bz + 1.0, Math.PI / 2, { long: 1.52 }],
    ["bathroomSink", bx - 0.35, Z - 0.35, Math.PI, { y: 0.86 }],
    ["bathroomMirror", bx - 0.35, Z - 0.1, Math.PI, { long: 0.6, lift: 1.1 }],
    ["loungeSofa", X - 4.6, -Z + 0.6, 0, { long: 2.1 }],
    ["loungeChair", X - 2.4, -Z + 0.6, 0, { long: 0.85 }],
    ["tableCoffee", X - 4.6, -Z + 2.0, 0, { long: 1.2 }],
    ["cabinetTelevision", X - 4.6, -0.6, Math.PI, { long: 1.5 }],
    ["televisionModern", X - 4.6, -0.6, Math.PI, { long: 1.1, lift: 0.5 }],
    ["rugRectangle", X - 4.6, -Z + 1.9, 0, { long: 2.4 }],
    ["kitchenFridge", X - 0.45, Z - 0.45, Math.PI, { y: 1.75 }],
    ["kitchenCabinet", X - 1.15, Z - 0.35, Math.PI, { y: 0.9 }],
    ["kitchenStove", X - 1.85, Z - 0.35, Math.PI, { y: 0.9 }],
    ["kitchenSink", X - 2.55, Z - 0.35, Math.PI, { y: 0.9 }],
    ["bedSingle", -X + 1.1, -Z + 1.2, Math.PI / 2, { long: 1.9 }],
    ["sideTable", -X + 0.35, -Z + 2.5, Math.PI / 2, { y: 0.6 }],
    ["rugDoormat", X - 0.5, 0, Math.PI / 2, { long: 0.9 }],
    ["trashcan", bx - 0.3, bz + 0.3, 0, { y: 0.4 }],
  ];
}

export async function furnishHouse(scene, room) {
  const root = new TransformNode("furniture", scene);
  const cache = new Map();
  const load = async (f) => {
    if (!cache.has(f)) cache.set(f, await LoadAssetContainerAsync(publicUrl(`/models/library/furniture/${f}.glb`), scene));
    return cache.get(f);
  };
  const items = layout(room.local);
  for (const [file, lx, lz, yaw, size] of items) {
    const c = await load(file);
    // One set of materials per furniture model, shared by every copy of it.
    const inst = c.instantiateModelsToScene((n) => `${n}_${file}`, false);
    const holder = new TransformNode(`f_${file}`, scene);
    holder.parent = root;
    const m = inst.rootNodes[0];
    m.parent = holder;
    const { min, max } = m.getHierarchyBoundingVectors(true);
    const ext = max.subtract(min);
    const k = size.y ? size.y / ext.y : size.long / Math.max(ext.x, ext.z);
    m.scaling.scaleInPlace(k);
    // Center the footprint on the anchor and stand it on the floor.
    const b = m.getHierarchyBoundingVectors(true);
    const mid = b.min.add(b.max).scale(0.5);
    m.position.subtractInPlace(new Vector3(mid.x, b.min.y - FLOOR_TOP, mid.z));
    const w = room.toW(lx, lz);
    holder.position.set(w.x, size.lift ?? 0, w.y);
    holder.rotation.y = room.rotY + yaw;
    for (const mesh of holder.getChildMeshes()) mesh.isPickable = false;
  }
  return root;
}
