// materialQuiet.js: make material setup cheap while a scene is being built.
//
// A Babylon material property setter (albedoColor, roughness, metallic, textures...) tells every
// submesh in the scene to re-check its defines. That check walks scene.meshes, so setting a
// property on a material while the world already has thousands of meshes costs a scan of all of
// them. For a brand-new material, or for any change made before the first frame is drawn, no
// submesh has a draw wrapper yet, so the scan can only waste time: the first draw builds the
// defines from the values the material has then.
//
// The scene flag is written directly on restore, like photoreal.js does, because the public
// setter marks every material dirty (the very scan being skipped).
export function quietMaterial(scene, fn) {
  if (!scene || scene._blockMaterialDirtyMechanism) return fn();
  scene._blockMaterialDirtyMechanism = true;
  try {
    return fn();
  } finally {
    scene._blockMaterialDirtyMechanism = false;
  }
}
