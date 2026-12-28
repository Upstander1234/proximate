// carModels.js: the Kenney Car Kit models (public/models/vehicles, see its README) as ONE merged
// mesh per kind, scaled to real sizes (../world/streetRules.js), for thin instancing. The
// moving cars (trafficView.js) and the parked ones (../world/parkedCars.js) share it.
import { LoadAssetContainerAsync, Matrix, Mesh } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { CAR_SIZE } from "../world/streetRules.js";
import { publicUrl } from "../../publicUrl.js";
import { finishModel } from "../render/finishes.js";

export async function loadCarMesh(scene, kind, name, parent, size = CAR_SIZE[kind]) {
  const url = `/models/vehicles/${kind}.glb`;
  const container = finishModel(await LoadAssetContainerAsync(publicUrl(url), scene), url);
  const inst = container.instantiateModelsToScene((n) => `${n}_${name}`, false, { doNotInstantiate: true });
  const model = inst.rootNodes[0];
  model.computeWorldMatrix(true);
  const { min, max } = model.getHierarchyBoundingVectors(true);
  const alongX = max.x - min.x > max.z - min.z;
  const sx = size.w / (alongX ? max.z - min.z : max.x - min.x);
  const sy = size.h / (max.y - min.y);
  const sz = size.len / (alongX ? max.x - min.x : max.z - min.z);
  const meshes = model.getChildMeshes(false).filter((m) => m.getTotalVertices() > 0);
  // Bake the scale and lift into each mesh, then detach it from the glTF root (which carries a handedness flip).
  for (const m of meshes) {
    m.computeWorldMatrix(true);
    m.bakeTransformIntoVertices(m.getWorldMatrix().multiply(Matrix.Scaling(sx, sy, sz)).multiply(Matrix.Translation(0, -min.y * sy, 0)));
    m.parent = null;
    m.position.setAll(0); m.rotationQuaternion = null; m.rotation.setAll(0); m.scaling.setAll(1);
  }
  // Keep each part's own material where a model has several (suv2 is flat colors, not the atlas).
  const many = new Set(meshes.map((m) => m.material)).size > 1;
  const merged = Mesh.MergeMeshes(meshes, true, true, undefined, false, many);
  model.dispose();
  merged.name = name;
  merged.parent = parent;
  merged.isPickable = false;
  merged.alwaysSelectAsActiveMesh = true; // instances span the map; the GPU culls what is off screen
  return merged;
}
