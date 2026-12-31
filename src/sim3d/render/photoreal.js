// photoreal.js: how the 3D world is lit and filmed: image-based light from a real sky (CC0, see
// src/assets/world/pbr_textures.md), one sun with soft shadows, filmic tone mapping and, by the
// quality setting, bloom, ambient occlusion (desktop) and antialiasing. Sun, fill and exposure
// values were set by eye.
import { HDRCubeTexture, HemisphericLight, DirectionalLight, Vector3, Color3, CascadedShadowGenerator, DefaultRenderingPipeline,
  SSAO2RenderingPipeline, ImageProcessingConfiguration, MeshBuilder, StandardMaterial, Texture, Scene, Ray } from "@babylonjs/core";
import { cullShadowCasters } from "./shadowCull.js";
import { createQualityGovernor, isQuality } from "./qualityGovernor.js";
import { isTouchDevice } from "../ui/touchControls.js";
import { quietMaterial } from "./materialQuiet.js";

const SUN = new Vector3(-0.4, -1, 0.3);
// With shadows on, the sun is stronger and the fill light outdoors weaker than the levels the
// time of day gives, or shadows wash out. Under a ceiling the fill stays at those levels, the way
// an eye adapts, so rooms do not go dark. Without shadows (low quality) nothing is scaled, because
// a stronger sun would light rooms through their walls. Set by eye.
const SHADOWED = { sun: 1.55, bounce: 0.55, env: 0.8 };
const CEILINGS = /ceiling|slab|roof/i;
// Babylon lights each material with four lights unless told otherwise: the sun, the fill and the
// first two room lamps, so the other lamps never lit anything. Lamps that are off are disabled
// (interiorLight.js) and cost nothing.
const MAX_LIGHTS = 8;

// A rebuild drops the old tone mapping pass and makes a new one, and each half tells every material
// to check every mesh again, although nothing they read has changed. In the city that was the
// longest freeze of a call starting. The first build, which does change what materials read, is
// left alone. The private field is cleared directly because Babylon's setter would redo all of them.
function rebuildQuietly(scene, pipeline) {
  const quiet = scene.imageProcessingConfiguration.applyByPostProcess && !scene.blockMaterialDirtyMechanism;
  if (quiet) scene.blockMaterialDirtyMechanism = true;
  try {
    pipeline.prepare();
  } finally {
    if (quiet) scene._blockMaterialDirtyMechanism = false;
  }
}

export function installPhotoreal(scene, { quality = "medium" } = {}) {
  const base = import.meta.env?.BASE_URL ?? "/";
  // A new material has no submeshes yet, and the scene is set up before any frame is drawn, so
  // the light limit can be set without each material walking every mesh in the scene.
  scene.materials.forEach((m) => quietMaterial(scene, () => { m.maxSimultaneousLights = MAX_LIGHTS; }));
  scene.onNewMaterialAddedObservable.add((m) => quietMaterial(scene, () => { m.maxSimultaneousLights = MAX_LIGHTS; }));
  scene.environmentTexture = new HDRCubeTexture(`${base}env/kloofendal_48d_partly_cloudy_puresky_1k.hdr`, scene, 256, false, true, false, true);
  scene.environmentIntensity = 0.85;
  const sun = new DirectionalLight("sun", SUN.clone(), scene);
  sun.intensity = 2.2; sun.diffuse = new Color3(1, 0.96, 0.9);
  // Bounce light: without it a room lit only by the sky map reads near black. Set by eye.
  const bounce = new HemisphericLight("bounce", new Vector3(0, 1, 0), scene);
  bounce.intensity = 1.0; bounce.diffuse = new Color3(0.95, 0.96, 1); bounce.groundColor = new Color3(0.75, 0.68, 0.58); bounce.specular = Color3.Black();

  const sky = MeshBuilder.CreateSphere("sky", { diameter: 1800, segments: 24, sideOrientation: 1 }, scene);
  const paint = new StandardMaterial("sky", scene);
  paint.disableLighting = true; paint.fogEnabled = false;
  // The dome used to flip v (vScale -1, vOffset 1), which turned the sky upside down and put the
  // quarry floor of the panorama overhead: the call read as dark and overcast at half past ten in
  // the morning. Traced rather than eyeballed. CreateSphere gives the zenith v = 0 (Babylon's own
  // UV convention, Compat/compatibilityOptions useOpenGLOrientationForUV is false and nothing here
  // changes it), and invertY false uploads the image unflipped, so v = 0 is its top row. That row
  // is the sky: measured on the file, the top eighth means 174 of 255 with the sun at 255, and the
  // bottom eighth means 110 and tops out at 145, which is the ground. So v needs no flip at all.
  paint.emissiveTexture = new Texture(`${base}textures/sky_kloofendal_4k.jpg`, scene, false, false);
  sky.material = paint; sky.infiniteDistance = true; sky.isPickable = false; sky.alwaysSelectAsActiveMesh = true;

  // Keep the dome inside whichever camera sees least far, or the far plane cuts a hole in it.
  scene.onBeforeCameraRenderObservable.add((c) => sky.scaling.setAll((c.maxZ || 1e4) * 0.9 / 900));

  scene.fogMode = Scene.FOGMODE_EXP2; scene.fogDensity = 0.0012; scene.fogColor = new Color3(0.62, 0.69, 0.76);
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true; ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  ip.exposure = 1; ip.contrast = 1.1; ip.vignetteEnabled = true; ip.vignetteWeight = 1.2;

  // The levels before shadows and the ceiling are taken into account; daylight.js sets them.
  let levels = { sun: 2.2, bounce: 1, env: 0.85 };
  let shadowed = false, indoor = 0, under = false, frame = 0, wx = { sun: 1, env: 1 };
  function light() {
    const k = shadowed ? SHADOWED : { sun: 1, bounce: 1, env: 1 };
    const fill = (v) => v + (1 - v) * indoor;
    sun.intensity = levels.sun * k.sun * wx.sun;
    bounce.intensity = levels.bounce * fill(k.bounce);
    scene.environmentIntensity = levels.env * fill(k.env) * wx.env;
    // The sky photograph is a daytime one, so it dims with the light it stands for.
    if (paint.emissiveTexture) paint.emissiveTexture.level = Math.max(0.08, Math.min(1, levels.env / 0.85));
  }
  const up = new Ray(Vector3.Zero(), Vector3.Up(), 6);
  scene.onBeforeRenderObservable.add(() => {
    const cam = scene.activeCamera;
    if (!cam) return;
    if (frame++ % 20 === 0) {
      up.origin.copyFrom(cam.globalPosition);
      under = !!scene.pickWithRay(up, (m) => CEILINGS.test(m.name) && m.isEnabled(), true)?.hit;
    }
    const want = under ? 1 : 0;
    if (indoor === want) return;
    const step = Math.min(0.1, scene.getEngine().getDeltaTime() / 400);
    indoor += Math.max(-step, Math.min(step, want - indoor));
    light();
  });

  let made = [], watch = [];
  function clear() {
    for (const [observable, o] of watch) observable.remove(o);
    for (const d of made) d.dispose();
    made = []; watch = [];
  }
  function set(level) {
    // Dropping the old picture and making the new one toggles tone mapping and the pre-pass,
    // which tells every material to check every mesh again although the pixel shading is the
    // same. A new call's first frame builds its defines from whatever is set when it draws, so
    // both the first build and later quality steps can hold the walk back.
    quietMaterial(scene, () => {
      clear();
      shadowed = level !== "low";
      light();
      if (level === "low") return;
      const high = level === "high";
      const shadows = new CascadedShadowGenerator(high ? 2048 : 1024, sun);
      shadows.shadowMaxZ = high ? 90 : 45; shadows.lambda = 0.8; shadows.bias = 0.008; shadows.normalBias = 0.02;
      shadows.usePercentageCloserFiltering = true;
      shadows.filteringQuality = high ? CascadedShadowGenerator.QUALITY_HIGH : CascadedShadowGenerator.QUALITY_LOW;
      // Three cascades reach medium's 45 m as sharply as needed; each one is another draw of the street.
      if (!high) shadows.numCascades = 3;
      cullShadowCasters(scene, shadows);
      const cast = (m) => {
        // The ground only receives; see-through things neither cast nor need to, and the invisible
        // collider boxes (thousands across the city) are never drawn.
        if (m === sky || !m.getTotalVertices?.() || (m.material?.alpha ?? 1) < 1 || (m.checkCollisions && !m.isVisible)) return;
        m.receiveShadows = true;
        if (!/ground|asphalt|sidewalk|apron|intersection/i.test(m.name)) shadows.addShadowCaster(m, false);
      };
      scene.meshes.forEach(cast);
      // Interiors and people stream in later; their material is set just after they are made.
      let late = [];
      watch.push([scene.onNewMeshAddedObservable, scene.onNewMeshAddedObservable.add((m) => late.push(m))]);
      watch.push([scene.onBeforeRenderObservable, scene.onBeforeRenderObservable.add(() => { if (late.length) { late.forEach((m) => { if (!m.isDisposed()) cast(m); }); late = []; } })]);
      // Contact shading where surfaces meet: on desktop at medium and high. Attached before the
      // other effects so bloom and tone mapping work on the shaded picture.
      let ao = null;
      if ((high || !isTouchDevice()) && SSAO2RenderingPipeline.IsSupported) {
        ao = new SSAO2RenderingPipeline("ao", scene, { ssaoRatio: 0.5, blurRatio: 1 }, scene.cameras);
        ao.radius = 0.8; ao.totalStrength = 1.5; ao.samples = 16; ao.maxZ = 60; ao.minZAspect = 0.5; ao.expensiveBlur = true;
        if (high) ao.textureSamples = 4;
        watch.push([scene.onNewCameraAddedObservable, scene.onNewCameraAddedObservable.add((c) => scene.postProcessRenderPipelineManager.attachCamerasToRenderPipeline("ao", c))]);
      }
      // Built by prepare() alone, not on every setting and camera: a call makes a dozen cameras.
      const post = new DefaultRenderingPipeline("photo", true, scene, scene.cameras, false);
      post.fxaaEnabled = true; post.samples = high ? 4 : 1;
      post.bloomEnabled = true; post.bloomThreshold = 0.95; post.bloomWeight = 0.2; post.bloomScale = 0.5;
      post.sharpenEnabled = high;
      post.prepare();
      let joining = false, gone = false;
      watch.push([scene.onNewCameraAddedObservable, scene.onNewCameraAddedObservable.add((c) => {
        post.addCamera(c);
        if (joining) return;
        joining = true;
        queueMicrotask(() => { joining = false; if (!gone) rebuildQuietly(scene, post); });
      })]);
      made = [ao, post, shadows, { dispose: () => { gone = true; } }].filter(Boolean);
    });
  }
  // The quality setting is the ceiling. A governor watches the frame time and steps the picture
  // down when the frame rate stays low (render/qualityGovernor.js); it never raises the quality.
  let requested = isQuality(quality) ? quality : "medium", applied = requested;
  const governor = createQualityGovernor({ start: requested });
  set(applied);
  scene.onBeforeRenderObservable.add(() => {
    const next = governor.sample(scene.getEngine().getDeltaTime());
    if (!next || next === applied) return;
    const from = applied;
    applied = next;
    set(next);
    try { globalThis.dispatchEvent?.(new CustomEvent("px-quality-step", { detail: { from, to: next, why: "frame rate" } })); } catch { /* no DOM events here */ }
  });
  return { sun, bounce, sky: paint,
    /** The quality drawn now; lower than the setting after the governor steps it down. */
    get quality() { return applied; },
    get governor() { return governor; },
    /** The player's graphics quality setting changed. The same value again is ignored, so an
     *  unrelated settings change never undoes a step down or rebuilds the picture. */
    setQuality(level) {
      const lv = isQuality(level) ? level : "medium";
      if (lv === requested) return;
      requested = lv;
      governor.request(lv);
      if (lv !== applied) { applied = lv; set(lv); }
    },
    setLevels(next) { levels = next; light(); },
    setWeather(next) { wx = next; light(); },
    dispose() { clear(); sky.dispose(false, true); } };
}
