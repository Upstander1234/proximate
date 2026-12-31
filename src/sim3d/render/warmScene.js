// warmScene.js: draw a newly built scene a group at a time before the call becomes playable.
//
// The first draw of a big scene is where Babylon compiles every shader a material needs and
// uploads its textures to the GPU. Done in one scene.render() that is one long task, and on a
// real GPU driver it can be several seconds. Here the drawable meshes are split into groups by
// material (spread round-robin so the shader work is shared out), the camera draws one group
// per frame with a layer mask, and the event loop gets a turn between groups. The canvas is
// kept tiny during those preview draws so the software path and the real GPU spend their time
// on the shaders and uploads, not on full-screen passes for a frame nobody sees; the last draw
// runs at the real size once the programs exist.
const DEFAULT_MASK = 0x0FFFFFFF;
const MAX_GROUPS = 30;
const WARM_WIDTH = 32; // px of the temporary preview draws
const nextTurn = () => new Promise((resolve) => setTimeout(resolve, 0));
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

export async function warmScene(scene, { beforeFull } = {}) {
  const camera = scene?.activeCamera;
  if (!scene || scene.isDisposed || !camera) {
    if (scene && !scene.isDisposed) scene._blockMaterialDirtyMechanism = false;
    return;
  }
  // Drawable meshes on the default layer, grouped by their material. Meshes on another layer
  // belong to a private view (the 12-lead camera, for example) and are not part of this draw.
  const byMaterial = new Map();
  for (const mesh of scene.meshes) {
    if (!mesh.isEnabled() || !mesh.isVisible || !mesh.material) continue;
    if (mesh.layerMask !== DEFAULT_MASK) continue;
    if (mesh.getTotalVertices() === 0) continue;
    const mat = mesh.material;
    let list = byMaterial.get(mat);
    if (!list) byMaterial.set(mat, (list = []));
    list.push(mesh);
  }
  if (!byMaterial.size) {
    scene._blockMaterialDirtyMechanism = false;
    return;
  }
  const groupCount = Math.max(1, Math.min(MAX_GROUPS, byMaterial.size));
  const groups = Array.from({ length: groupCount }, () => []);
  let gi = 0;
  for (const meshes of byMaterial.values()) {
    groups[gi].push(...meshes);
    gi = (gi + 1) % groupCount;
  }
  const saved = [];
  for (let i = 0; i < groups.length; i++) {
    for (const mesh of groups[i]) {
      saved.push([mesh, mesh.layerMask]);
      mesh.layerMask = 1 << i;
    }
  }
  const cameraMask = camera.layerMask;
  const engine = scene.getEngine();
  const scale = engine.getHardwareScalingLevel();
  const small = scale * Math.max(1, engine.getRenderWidth() / WARM_WIDTH);
  const restore = () => {
    for (const [mesh, mask] of saved) mesh.layerMask = mask;
    if (scene.activeCamera) scene.activeCamera.layerMask = cameraMask;
    if (engine.getHardwareScalingLevel() !== scale) engine.setHardwareScalingLevel(scale);
    scene._blockMaterialDirtyMechanism = false;
  };
  try {
    engine.setHardwareScalingLevel(small);
    for (let i = 0; i < groups.length; i++) {
      if (scene.isDisposed || !scene.activeCamera) return;
      camera.layerMask = 1 << i;
      // Restore the material dirty mechanism for this group's draw only; the public setter
      // would walk every material and mesh at once, which is the cost this whole change avoids.
      scene._blockMaterialDirtyMechanism = false;
      scene.render();
      await nextFrame();
    }
    if (scene.isDisposed || !scene.activeCamera) return;
    beforeFull?.();
    restore();
    // One draw at the real size with every group before the loading screen leaves. The chest
    // camera pass is off for it so software fill does not pay for it twice; its shaders were
    // compiled in the group draws and it attaches again on the first game frame.
    scene.render();
    await nextFrame();
    await nextTurn();
  } finally {
    restore();
  }
}
