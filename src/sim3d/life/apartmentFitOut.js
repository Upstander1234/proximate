// apartmentFitOut.js: the player's apartment, furnished. The residence furniture
// comes from ../world/furnish.js; this adds the wardrobe in the bedroom.
import { LoadAssetContainerAsync, TransformNode, Vector3 } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { furnishHouse } from "../world/furnish.js";
import { FLOOR_TOP } from "../world/interiors.js";
import { apartmentStations } from "./apartmentPlan.js";
import { publicUrl } from "../../publicUrl.js";

const WARDROBE_H = 1.9; // [A] freestanding wardrobe, about 75 in

export async function furnishApartment(scene, room) {
  const root = await furnishHouse(scene, room);
  const c = await LoadAssetContainerAsync(publicUrl("/models/library/furniture/bookcaseClosedDoors.glb"), scene);
  const inst = c.instantiateModelsToScene((n) => `${n}_wardrobe`, false);
  const holder = new TransformNode("f_wardrobe", scene);
  holder.parent = root;
  const m = inst.rootNodes[0];
  m.parent = holder;
  const { min, max } = m.getHierarchyBoundingVectors(true);
  m.scaling.scaleInPlace(WARDROBE_H / (max.y - min.y));
  const b = m.getHierarchyBoundingVectors(true), mid = b.min.add(b.max).scale(0.5);
  m.position.subtractInPlace(new Vector3(mid.x, b.min.y - FLOOR_TOP, mid.z));
  const at = apartmentStations(room.local).wardrobe, w = room.toW(at.x, at.z);
  holder.position.set(w.x, 0, w.y);
  holder.rotation.y = room.rotY + Math.PI; // doors face into the bedroom
  for (const mesh of holder.getChildMeshes()) mesh.isPickable = false;
  return root;
}
