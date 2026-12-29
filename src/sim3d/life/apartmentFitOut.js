// apartmentFitOut.js: the player's apartment, furnished. The residence furniture
// comes from ../world/furnish.js; this adds the wardrobe in the bedroom. A home
// with its own plan (./homePlans.js) brings its own list, and the studio and dorm
// also the story's room models, opened on the street door side.
import { LoadAssetContainerAsync, TransformNode, Vector3 } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { blockWalker, furnishHouse } from "../world/furnish.js";
import { FLOOR_TOP } from "../world/interiors.js";
import { apartmentStations } from "./apartmentPlan.js";
import { dressHome } from "./homeDressing.js";
import { publicUrl } from "../../publicUrl.js";
import { finishModel } from "../render/finishes.js";

const WARDROBE_H = 1.9; // [A] freestanding wardrobe, about 75 in
const FRONT_WALL_T = 0.12; // story_common.py shell()

// A story room is a closed box seen from inside (tools/blender/story_common.py shell()).
// Walked into, it needs its door side open: drop the triangles of the front wall slab,
// which in the file runs from the room's near edge out 0.12 m along +z.
function openFrontWall(meshes) {
  let edge = -Infinity;
  const each = meshes.map((m) => [m, m.getVerticesData("position"), m.getIndices()]).filter(([, p, i]) => p && i);
  for (const [, p] of each) for (let i = 2; i < p.length; i += 3) edge = Math.max(edge, p[i]);
  const front = edge - FRONT_WALL_T - 0.001;
  for (const [m, p, ind] of each) {
    const keep = [];
    for (let t = 0; t < ind.length; t += 3) {
      if (![0, 1, 2].every((k) => p[ind[t + k] * 3 + 2] >= front)) keep.push(ind[t], ind[t + 1], ind[t + 2]);
    }
    if (keep.length !== ind.length) m.setIndices(keep);
  }
}

export async function furnishApartment(scene, room) {
  const { furniture, model } = room.local;
  const root = await furnishHouse(scene, room, furniture);
  const dressing = dressHome(scene, room);
  dressing.root.parent = root;
  root.metadata = { showBoxes: dressing.showBoxes };
  if (model) {
    const c = await LoadAssetContainerAsync(publicUrl(`/models/story/${model.file}.glb`), scene);
    const inst = c.instantiateModelsToScene((n) => `${n}_home`, false, { doNotInstantiate: true });
    const holder = new TransformNode("f_storyRoom", scene);
    holder.parent = root;
    inst.rootNodes[0].parent = holder;
    openFrontWall(holder.getChildMeshes());
    const w = room.toW(model.x, model.z);
    holder.position.set(w.x, FLOOR_TOP * 2, w.y);
    holder.rotation.y = room.rotY + model.yaw;
    for (const mesh of holder.getChildMeshes()) mesh.isPickable = false;
    for (const [name, x, z, size] of model.solids) blockWalker(scene, root, name, size, room.toW(x, z), holder.rotation.y);
  }
  if (furniture) return root;
  const url = "/models/library/furniture/bookcaseClosedDoors.glb";
  const c = finishModel(await LoadAssetContainerAsync(publicUrl(url), scene), url);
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
  const size = max.subtract(min).scale(WARDROBE_H / (max.y - min.y)); // as scaled above
  blockWalker(scene, root, "wardrobe", [size.x, WARDROBE_H, size.z], w, holder.rotation.y);
  return root;
}
