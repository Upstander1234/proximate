// carModels.js: the street vehicles (public/models/vehicles/nw_*.glb, built by
// tools/blender/street_vehicles.py) as ONE mesh per kind for thin instancing. Built to real size
// (../world/streetRules.js), one material each, so a kind costs one draw call (two with see-through
// glass). The moving cars
// (trafficView.js), the parked ones (../world/parkedCars.js) and the patrol car share it.
import { LoadAssetContainerAsync, Mesh } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { publicUrl } from "../../publicUrl.js";
import { finishModel } from "../render/finishes.js";

export async function loadCarMesh(scene, kind, name, parent) {
  const url = `/models/vehicles/nw_${kind}.glb`;
  const container = finishModel(await LoadAssetContainerAsync(publicUrl(url), scene), url);
  const inst = container.instantiateModelsToScene((n) => `${n}_${name}`, false, { doNotInstantiate: true });
  const model = inst.rootNodes[0];
  const meshes = model.getChildMeshes(false).filter((m) => m.getTotalVertices() > 0);
  // Bake the glTF root's handedness flip into each mesh, then detach it.
  for (const m of meshes) {
    m.computeWorldMatrix(true);
    m.bakeTransformIntoVertices(m.getWorldMatrix());
    m.parent = null;
    m.position.setAll(0); m.rotationQuaternion = null; m.rotation.setAll(0); m.scaling.setAll(1);
  }
  // A car modeled inside (the patrol car) brings its glass as a second material.
  const merged = Mesh.MergeMeshes(meshes, true, true, undefined, false, meshes.length > 1);
  model.dispose();
  merged.name = name;
  merged.parent = parent;
  merged.isPickable = false;
  merged.alwaysSelectAsActiveMesh = true; // instances span the map; the GPU culls what is off screen
  return merged;
}
