// petView.js: the call's pet in the 3D scene (call/petScene.js owns the rules). Simple shapes,
// no GPU work of its own, nothing here decides behaviour: it reads the pet's state each frame.
import { MeshBuilder, StandardMaterial, Color3, TransformNode } from "@babylonjs/core";

const COLORS = { dog: "#8A6A48", cat: "#5A5650", bird: "#D9B44A" };

export function createPetView(scene, pet, { at = { x: 0, y: 0, z: 0 } } = {}) {
  const root = new TransformNode("call_pet", scene);
  const mat = new StandardMaterial("call_pet_mat", scene);
  mat.diffuseColor = Color3.FromHexString(COLORS[pet.kind] ?? "#8A6A48");
  const dark = new StandardMaterial("call_pet_dark", scene);
  dark.diffuseColor = Color3.FromHexString("#2A2724");
  const parts = [];
  const add = (mesh, y = 0, matUse = mat) => { mesh.material = matUse; mesh.parent = root; mesh.position.y = y; parts.push(mesh); return mesh; };
  let body = null;
  if (pet.kind === "dog") {
    body = add(MeshBuilder.CreateBox("pet_body", { width: 0.28, height: 0.28, depth: 0.62 }, scene), 0.36);
    add(MeshBuilder.CreateBox("pet_head", { width: 0.22, height: 0.22, depth: 0.24 }, scene), 0.5).position.z = 0.4;
    add(MeshBuilder.CreateBox("pet_tail", { width: 0.06, height: 0.06, depth: 0.32 }, scene), 0.42).position.z = -0.42;
    for (const [x, z] of [[-0.09, 0.22], [0.09, 0.22], [-0.09, -0.22], [0.09, -0.22]])
      add(MeshBuilder.CreateBox("pet_leg", { width: 0.07, height: 0.24, depth: 0.07 }, scene), 0.12, dark).position.x = x, parts[parts.length - 1].position.z = z;
  } else if (pet.kind === "cat") {
    body = add(MeshBuilder.CreateBox("pet_body", { width: 0.16, height: 0.16, depth: 0.42 }, scene), 0.2);
    add(MeshBuilder.CreateBox("pet_head", { width: 0.14, height: 0.14, depth: 0.14 }, scene), 0.27).position.z = 0.27;
    add(MeshBuilder.CreateBox("pet_tail", { width: 0.04, height: 0.04, depth: 0.3 }, scene), 0.26).position.z = -0.34;
    for (const [x, z] of [[-0.05, 0.14], [0.05, 0.14], [-0.05, -0.14], [0.05, -0.14]])
      add(MeshBuilder.CreateBox("pet_leg", { width: 0.04, height: 0.14, depth: 0.04 }, scene), 0.07, dark).position.x = x, parts[parts.length - 1].position.z = z;
  } else {
    // A caged bird: a cage frame and the bird sitting inside it.
    add(MeshBuilder.CreateCylinder("pet_cage", { diameter: 0.42, height: 0.56, tessellation: 10 }, scene), 0.28, dark);
    body = add(MeshBuilder.CreateSphere("pet_bird", { diameter: 0.14 }, scene), 0.34);
  }
  root.position.set(at.x, at.y ?? 0, at.z);

  /** Show the pet's state. `floorY` is the floor under it. */
  function sync(state, floorY = 0) {
    if (!state) return;
    root.setEnabled(!!state.present && !state.moved);
    const x = state.at?.x ?? root.position.x, z = state.at?.z ?? root.position.z;
    root.position.x = x; root.position.z = z; root.position.y = floorY;
    if (body && pet.kind !== "bird") {
      // A bark or a bolt tips the body up a little; wandering stays level.
      const hop = state.phase === "alert" ? 0.4 : state.phase === "bolt" ? 0.25 : 0;
      body.rotation.x = -hop * 0.4;
    }
    if (body && pet.kind === "bird") {
      const flutter = state.phase === "flutter" ? 1 : 0;
      body.scaling.setScalar(flutter ? 1.25 : 1);
      body.position.y = flutter ? 0.38 : 0.34;
    }
  }
  function dispose() {
    for (const m of parts) m.dispose();
    root.dispose();
    mat.dispose(); dark.dispose();
  }
  return { root, sync, dispose };
}
