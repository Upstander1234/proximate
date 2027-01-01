// sceneWorkView.js: the visible marks for scene work around the patient. A perimeter is a ring
// of orange cones and yellow tape; an access route is a line of yellow cones from the truck to
// the patient. Road closures use the existing barricade view and crowd orders move the crowd.
import { Color3, MeshBuilder, StandardMaterial, TransformNode } from "@babylonjs/core";

export function createSceneWorkView(scene) {
  const root = new TransformNode("sceneWorkMarks", scene);
  let shown = "";
  const materials = new Map();

  function material(name, hex) {
    if (!materials.has(name)) {
      const m = new StandardMaterial(name, scene);
      m.diffuseColor = Color3.FromHexString(hex);
      m.specularColor = new Color3(0.08, 0.08, 0.08);
      materials.set(name, m);
    }
    return materials.get(name);
  }
  function clear() {
    for (const mesh of root.getChildMeshes(false)) mesh.dispose();
  }
  function cone(x, y, z, mat) {
    const m = MeshBuilder.CreateCylinder("scene_work_cone", { diameterTop: 0.02, diameterBottom: 0.26, height: 0.5, tessellation: 8 }, scene);
    m.position.set(x, y + 0.25, z);
    m.material = mat; m.parent = root; m.isPickable = false;
    return m;
  }
  function tape(x, y, z, radius, mat) {
    const m = MeshBuilder.CreateTorus("scene_work_tape", { diameter: radius * 2, thickness: 0.045, tessellation: 36 }, scene);
    m.position.set(x, y + 0.55, z);
    m.material = mat; m.parent = root; m.isPickable = false;
    return m;
  }

  /** Sync the visible marks with the scene work state and the patient/street points. */
  function sync(state, point, from = null) {
    const key = [
      state?.perimeter ? 1 : 0, state?.accessRoute ? 1 : 0,
      point ? `${point.x.toFixed(1)},${point.y.toFixed(1)},${point.z.toFixed(1)}` : "",
      from ? `${from.x.toFixed(1)},${from.z.toFixed(1)}` : "",
    ].join("|");
    if (key === shown) return;
    shown = key;
    clear();
    if (!point) return;
    const orange = material("scene_work_orange", "#E8641A");
    const yellow = material("scene_work_yellow", "#F2C230");
    if (state?.perimeter) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        cone(point.x + Math.cos(a) * 6, point.y, point.z + Math.sin(a) * 6, orange);
      }
      tape(point.x, point.y, point.z, 6, yellow);
    }
    if (state?.accessRoute && from) {
      for (let i = 1; i <= 5; i++) {
        const k = i / 6;
        cone(point.x + (from.x - point.x) * k, point.y, point.z + (from.z - point.z) * k, yellow);
      }
    }
  }

  function dispose() {
    clear();
    for (const m of materials.values()) m.dispose();
    materials.clear();
    root.dispose();
  }

  return { root, sync, dispose };
}
