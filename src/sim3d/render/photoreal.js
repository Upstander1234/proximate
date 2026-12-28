// photoreal.js: how the 3D world is lit and filmed: image-based light from a real sky (CC0, see
// src/assets/world/pbr_textures.md), one sun with soft shadows, filmic tone mapping and, by the
// quality setting, bloom, ambient occlusion and antialiasing. Sun and exposure values were set by eye.
import { HDRCubeTexture, HemisphericLight, DirectionalLight, Vector3, Color3, CascadedShadowGenerator, DefaultRenderingPipeline,
  SSAO2RenderingPipeline, ImageProcessingConfiguration, MeshBuilder, StandardMaterial, Texture, Scene } from "@babylonjs/core";
import { cullShadowCasters } from "./shadowCull.js";

const SUN = new Vector3(-0.4, -1, 0.3);

export function installPhotoreal(scene, { quality = "medium" } = {}) {
  const base = import.meta.env?.BASE_URL ?? "/";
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

  let made = [], watch = [];
  function clear() {
    for (const [observable, o] of watch) observable.remove(o);
    for (const d of made) d.dispose();
    made = []; watch = [];
  }
  function set(level) {
    clear();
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
      // The ground only receives; see-through things neither cast nor need to.
      if (m === sky || !m.getTotalVertices?.() || (m.material?.alpha ?? 1) < 1) return;
      m.receiveShadows = true;
      if (!/ground|asphalt|sidewalk|apron|intersection/i.test(m.name)) shadows.addShadowCaster(m, false);
    };
    scene.meshes.forEach(cast);
    // Interiors and people stream in later; their material is set just after they are made.
    let late = [];
    watch.push([scene.onNewMeshAddedObservable, scene.onNewMeshAddedObservable.add((m) => late.push(m))]);
    watch.push([scene.onBeforeRenderObservable, scene.onBeforeRenderObservable.add(() => { if (late.length) { late.forEach((m) => { if (!m.isDisposed()) cast(m); }); late = []; } })]);
    const post = new DefaultRenderingPipeline("photo", true, scene, scene.cameras);
    post.fxaaEnabled = true; post.samples = high ? 4 : 1;
    post.bloomEnabled = true; post.bloomThreshold = 0.95; post.bloomWeight = 0.2; post.bloomScale = 0.5;
    post.sharpenEnabled = high;
    watch.push([scene.onNewCameraAddedObservable, scene.onNewCameraAddedObservable.add((c) => post.addCamera(c))]);
    made = [post, shadows];
    if (high && SSAO2RenderingPipeline.IsSupported) {
      const ao = new SSAO2RenderingPipeline("ao", scene, { ssaoRatio: 0.5, blurRatio: 1 }, scene.cameras);
      ao.radius = 0.6; ao.totalStrength = 1; ao.samples = 16; ao.maxZ = 60;
      made.unshift(ao);
    }
  }
  set(quality);
  return { setQuality: set, sun, bounce, sky: paint, dispose() { clear(); sky.dispose(false, true); } };
}
