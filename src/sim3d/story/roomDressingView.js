// roomDressingView.js: builds the plain-color story-room dressing from roomDressing.js in Babylon.
// The room GLB is the shell and first-pass furniture; these meshes sit in the same local frame
// (relative to the StoryCam's floor position and view direction) and use flat StandardMaterials,
// the same visual language as the story-scene GLBs. One warm PointLight per room gives the
// practical interior light the bare shells were missing. Everything here is disposable when the
// room changes.
import { MeshBuilder, StandardMaterial, Color3, PointLight, TransformNode, Vector3 } from "@babylonjs/core";
import { ROOM_DRESSING } from "./roomDressing.js";

const colorCache = new Map();
function colorOf(hex) {
  if (!colorCache.has(hex)) colorCache.set(hex, Color3.FromHexString(hex));
  return colorCache.get(hex).clone();
}

/** Does this room have dressing data? */
export const hasRoomDressing = (roomId) => Object.prototype.hasOwnProperty.call(ROOM_DRESSING, roomId);

/**
 * Add the dressing for `roomId` to `scene`.
 * @param {Scene} scene
 * @param {string} roomId
 * @param {{ eye: Vector3, flat: Vector3, right: Vector3 }} view  the stage's current camera frame
 * @param {number} floorY  world y of the room floor
 * @returns {{ meshes: Mesh[], dispose: () => void } | null}
 */
export function applyRoomDressing(scene, roomId, view, floorY = 0) {
  const plan = ROOM_DRESSING[roomId];
  if (!plan || !view) return null;
  const root = new TransformNode(`storyDress_${roomId}`, scene);
  const origin = new Vector3(view.eye.x, floorY, view.eye.z);
  const right = new Vector3(view.right.x, 0, view.right.z).normalize();
  const forward = new Vector3(view.flat.x, 0, view.flat.z).normalize();
  const meshes = [], mats = [], lights = [];

  for (const p of plan.props) {
    const [w, h, d] = p.size;
    const mesh = p.shape === "cyl"
      ? MeshBuilder.CreateCylinder(`dress_${roomId}_${p.id}`, { diameter: w, height: h, tessellation: 12 }, scene)
      : MeshBuilder.CreateBox(`dress_${roomId}_${p.id}`, { width: w, height: h, depth: d }, scene);
    const pos = origin.add(right.scale(p.at[0])).add(forward.scale(p.at[2]));
    mesh.position.set(pos.x, floorY + p.at[1] + h / 2, pos.z);
    mesh.parent = root;
    const mat = new StandardMaterial(`dressMat_${roomId}_${p.id}`, scene);
    mat.diffuseColor = colorOf(p.color);
    mat.specularColor = new Color3(0.08, 0.08, 0.08);
    if (p.category === "fixture" && /(lamp|light|glow)/i.test(p.id)) mat.emissiveColor = colorOf(p.color).scale(0.65);
    mesh.material = mat;
    mesh.isPickable = true;
    mesh.metadata = { storyDressing: true, category: p.category };
    meshes.push(mesh);
    mats.push(mat);
  }

  if (plan.light) {
    const L = plan.light, at = L.at;
    const lp = origin.add(right.scale(at[0])).add(forward.scale(at[2]));
    const light = new PointLight(`dressLight_${roomId}`, new Vector3(lp.x, floorY + at[1], lp.z), scene);
    light.diffuse = colorOf(L.color);
    light.specular = colorOf(L.color).scale(0.4);
    light.intensity = L.intensity;
    light.range = L.range;
    light.parent = root;
    light.metadata = { storyDressingLight: true };
    lights.push(light);
  }

  return {
    meshes,
    dispose() {
      for (const l of lights) l.dispose();
      for (const m of mats) m.dispose();
      for (const mesh of meshes) mesh.dispose();
      root.dispose();
    },
  };
}
