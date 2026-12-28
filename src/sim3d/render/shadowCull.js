// shadowCull.js: which meshes each shadow cascade has to draw.
//
// Babylon draws a shadow generator's whole render list into every cascade, wherever the meshes are.
// With the city's thousands of casters that was about nine of every ten draw calls in a frame. A
// cascade is a box looking down the sun: only what overlaps it sideways can mark its map (anything
// nearer the sun is clamped onto the near plane, so depth is not tested). So each cascade gets the
// casters inside its four sides, less those too small to cover a texel or two of it.
import { BoundingInfo, Frustum, Plane, Vector3 } from "@babylonjs/core";

// A posed skeleton reaches outside the bounds of its rest pose (a standing model laid on a floor).
const SKINNED_MARGIN = 2;
// A caster whose bounding radius is under this many texels leaves no shadow the filter keeps.
const MIN_TEXELS = 1;
// Half the width of a box that holds any map, m.
const WORLD = 20000;

/**
 * Whether a caster with this bounding sphere belongs in the cascade with these frustum planes
 * (Babylon's order: near, far, left, right, top, bottom).
 */
export function castsInto(planes, center, radius, minRadius = 0) {
  if (radius < minRadius) return false;
  for (let p = 2; p < 6; p++) if (planes[p].dotCoordinate(center) <= -radius) return false;
  return true;
}

export function cullShadowCasters(scene, shadows) {
  const map = shadows.getShadowMap();
  const planes = Array.from({ length: 6 }, () => new Plane(0, 0, 0, 0));
  const cascades = [];
  // The casters that are switched on, found once a frame for all the cascades.
  const live = [];
  let liveFrame = -1;
  map.getCustomRenderList = (layer, list, length) => {
    const frame = scene.getFrameId();
    const c = (cascades[layer] ??= { frame: -1, meshes: [] });
    if (c.frame === frame) return c.meshes; // Babylon asks twice per cascade per frame
    const m = shadows.getCascadeTransformMatrix(layer);
    if (!list || !m) return null;
    if (liveFrame !== frame) {
      liveFrame = frame;
      live.length = 0;
      for (let i = 0; i < length; i++) {
        const mesh = list[i];
        if (mesh && mesh.isVisible && mesh.isEnabled()) live.push(mesh);
      }
    }
    c.frame = frame;
    c.meshes.length = 0;
    Frustum.GetPlanesToRef(m, planes);
    // The light's matrix maps the box's width to two clip units.
    const e = m.m, texel = 2 / Math.hypot(e[0], e[4], e[8]) / map.getSize().width;
    for (let i = 0; i < live.length; i++) {
      const mesh = live[i];
      // Thin instances are spread over the map and their shared bounds are not kept up to date.
      if (mesh.hasThinInstances || mesh.alwaysSelectAsActiveMesh) { c.meshes.push(mesh); continue; }
      const s = mesh.getBoundingInfo().boundingSphere;
      const radius = mesh.skeleton ? s.radiusWorld + SKINNED_MARGIN : s.radiusWorld;
      if (castsInto(planes, s.centerWorld, radius, texel * MIN_TEXELS)) c.meshes.push(mesh);
    }
    return c.meshes;
  };
  // Babylon also measures every caster every frame, only to set each cascade's far plane. A box
  // round the whole map does that once.
  shadows.freezeShadowCastersBoundingInfo = true;
  shadows.shadowCastersBoundingInfo = new BoundingInfo(new Vector3(-WORLD, -50, -WORLD), new Vector3(WORLD, 200, WORLD));
}
