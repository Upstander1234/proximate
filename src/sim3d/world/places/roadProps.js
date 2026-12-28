// roadProps.js: the vehicles at a road call: a stopped car, and a motorcycle or bicycle down on
// its side. PROPS as ./placeScene.js draws them; each faces local +z.
import { LoadAssetContainerAsync, TransformNode, Vector3 } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { publicUrl } from "../../../publicUrl.js";
import { loadCarMesh } from "../../traffic/carModels.js";

let n = 0;

/** A street vehicle at real size. q.kind: "sedan", "suv", "truck". */
async function stoppedCar(scene, mat, parent, q) {
  const root = new TransformNode("stoppedCar", scene);
  root.parent = parent;
  await loadCarMesh(scene, q.kind ?? "sedan", `placeCar${n++}`, root);
  return root;
}

/** A two-wheeler scaled to `long` m, painted one color, lying on its side. */
function down(file, long, color) {
  return async (scene, mat, parent) => {
    const root = new TransformNode("downed", scene), tip = new TransformNode("tip", scene), fit = new TransformNode("fit", scene), turn = new TransformNode("turn", scene);
    root.parent = parent; tip.parent = root; fit.parent = tip; turn.parent = fit;
    const url = `/models/vehicles/${file}.glb`;
    const container = await LoadAssetContainerAsync(publicUrl(url), scene);
    const model = container.instantiateModelsToScene((name) => `${name}_${file}${n++}`, false, { doNotInstantiate: true }).rootNodes[0];
    model.parent = turn;
    // Turn its length onto z, then size it and stand its wheels on the origin.
    let b = model.getHierarchyBoundingVectors(true);
    if (b.max.x - b.min.x > b.max.z - b.min.z) turn.rotation.y = Math.PI / 2;
    turn.computeWorldMatrix(true);
    b = turn.getHierarchyBoundingVectors(true);
    const ext = b.max.subtract(b.min), mid = b.min.add(b.max).scale(0.5);
    turn.position.subtractInPlace(new Vector3(mid.x, b.min.y, mid.z));
    const k = long / ext.z;
    fit.scaling.setAll(k);
    tip.rotation.z = 1.4; // on its side, resting on a bar end
    tip.position.y = (ext.x * k) / 2;
    for (const m of model.getChildMeshes(false)) { m.material = mat(color); m.isPickable = false; }
    return root;
  };
}

export const ROAD_PROPS = {
  stoppedCar,
  downedMotorcycle: down("motorcycle", 2.1, "#7A1F1F"),
  downedBicycle: down("bicycle", 1.75, "#1F4F7A"),
};
