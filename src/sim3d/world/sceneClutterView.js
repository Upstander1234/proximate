// sceneClutterView.js: the visible clutter and shifted furniture for sceneClutter.js. Each piece
// is a simple solid block at its scene position; when the crew moves it, its mesh shifts aside
// and the blockage clears. No rules live here: the pure module decides what is blocked and what
// moved.
import { Color3, MeshBuilder, StandardMaterial } from "@babylonjs/core";

const LOOK = {
  boxes: { w: 0.62, h: 0.55, d: 0.55, hex: "#A98B5F" },
  chair: { w: 0.48, h: 0.9, d: 0.5, hex: "#7A5B3E" },
  sofa: { w: 1.9, h: 0.82, d: 0.9, hex: "#6D7A6B" },
  bed: { w: 1.4, h: 0.52, d: 1.9, hex: "#D6D2C6" },
};

export function createSceneClutterView(scene) {
  const meshes = new Map();
  const mats = new Map();
  const material = (hex) => {
    if (!mats.has(hex)) {
      const m = new StandardMaterial(`clutter_${hex}`, scene);
      m.diffuseColor = Color3.FromHexString(hex); m.specularColor = new Color3(0.08, 0.08, 0.08);
      mats.set(hex, m);
    }
    return mats.get(hex);
  };
  const keyOf = (state) => state.items.map((q) => `${q.id}:${q.cleared ? 1 : 0}:${q.x?.toFixed?.(2) ?? 0},${q.z?.toFixed?.(2) ?? 0}`).join("|");

  function add(q) {
    const look = LOOK[q.kind] ?? LOOK.boxes;
    if (meshes.has(q.id)) return meshes.get(q.id);
    const m = MeshBuilder.CreateBox(`clutter_${q.id}`, { width: q.w ?? look.w, height: look.h, depth: q.d ?? look.d }, scene);
    m.position.set(q.x ?? 0, (q.y ?? 0) + look.h / 2, q.z ?? 0);
    m.rotation.y = q.yaw ?? 0;
    m.material = material(look.hex);
    m.isPickable = false;
    m.checkCollisions = false;
    meshes.set(q.id, m);
    return m;
  }

  function sync(state) {
    if (!state?.items) return;
    for (const q of state.items) {
      const m = add(q);
      if (!m) continue;
      const look = LOOK[q.kind] ?? LOOK.boxes;
      if (q.cleared) {
        m.position.set(q.movedX ?? ((q.x ?? 0) + 1.3), (q.y ?? 0) + look.h / 2, q.movedZ ?? ((q.z ?? 0) + 0.5));
        m.rotation.y = (q.yaw ?? 0) + 0.55;
      } else {
        m.position.set(q.x ?? 0, (q.y ?? 0) + look.h / 2, q.z ?? 0);
        m.rotation.y = q.yaw ?? 0;
      }
    }
  }

  function dispose() {
    for (const m of meshes.values()) m.dispose();
    meshes.clear();
    for (const m of mats.values()) m.dispose();
    mats.clear();
  }

  return { meshes, sync, dispose, keyOf };
}
