// rideStage.js: the small Babylon stage the vehicle screens share (dealer.jsx, garage.jsx): a lit
// room with an orbit camera, clickable things, signs, and cars and bikes at real sizes. Units are
// meters. It is its own engine on its own canvas, so the city behind the story screen is untouched.
import {
  ArcRotateCamera, Color3, Color4, DefaultRenderingPipeline, DirectionalLight, DynamicTexture, Engine,
  HDRCubeTexture, HemisphericLight, ImageProcessingConfiguration, LoadAssetContainerAsync, MeshBuilder,
  PBRMaterial, PointerEventTypes, Quaternion, Scene, ShadowGenerator, TransformNode, Vector3,
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { surfaceFor, worldUVs } from "../../render/surfaces.js";
import { finishModel } from "../../render/finishes.js";
import { publicUrl } from "../../../publicUrl.js";

export const linear = (hex) => Color3.FromHexString(hex).toLinearSpace();

export function createStage(canvas, { background = "#aebfcd" } = {}) {
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  const bg = Color3.FromHexString(background);
  scene.clearColor = new Color4(bg.r, bg.g, bg.b, 1);
  scene.environmentTexture = new HDRCubeTexture(publicUrl("/env/kloofendal_48d_partly_cloudy_puresky_1k.hdr"), scene, 128, false, true, false, true);
  scene.environmentIntensity = 0.55;

  const camera = new ArcRotateCamera("cam", -Math.PI / 2, 1.3, 8, new Vector3(0, 1, 0), scene);
  camera.fovMode = ArcRotateCamera.FOVMODE_HORIZONTAL_FIXED; // the width of the room stays in shot
  camera.fov = 1.25; camera.minZ = 0.05; camera.maxZ = 200;
  camera.attachControl(canvas, true);
  camera.panningSensibility = 0; camera.wheelDeltaPercentage = 0.02;
  camera.inputs.removeByType("ArcRotateCameraKeyboardMoveInput"); // the arrow keys pick vehicles

  const hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.7; hemi.groundColor = new Color3(0.55, 0.5, 0.45); hemi.specular = Color3.Black();
  const sun = new DirectionalLight("sun", new Vector3(0.35, -1, 0.25), scene);
  sun.position = new Vector3(-5, 14, -4); sun.intensity = 1.1;
  const shadows = new ShadowGenerator(2048, sun);
  shadows.usePercentageCloserFiltering = true; shadows.bias = 0.002; shadows.normalBias = 0.02;
  shadows.darkness = 0.45;

  const image = scene.imageProcessingConfiguration;
  image.toneMappingEnabled = true; image.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  image.exposure = 1; image.contrast = 1.1;
  const post = new DefaultRenderingPipeline("ride", true, scene, [camera]);
  post.fxaaEnabled = true; post.samples = 4;

  const mats = new Map();
  /** A flat PBR color, shared by name. */
  function paint(name, hex, { rough = 0.8, metal = 0, glow = 0, alpha = 1 } = {}) {
    let m = mats.get(name);
    if (m) return m;
    m = new PBRMaterial(name, scene);
    m.albedoColor = linear(hex); m.roughness = rough; m.metallic = metal; m.alpha = alpha;
    if (glow) m.emissiveColor = linear(hex).scale(glow);
    mats.set(name, m);
    return m;
  }
  /** A tiling world surface (render/surfaces.js names, "w_floor_wood" and the like). */
  function surface(name, hex = "#ffffff") {
    const key = `${name}${hex}`;
    let m = mats.get(key);
    if (m) return m;
    m = new PBRMaterial(name, scene);
    m.albedoColor = linear(hex); m.roughness = 0.85; m.metallic = 0;
    surfaceFor(scene, name)?.(m);
    m.userSurface = true;
    mats.set(key, m);
    return m;
  }

  function add(mesh, material, parent, { cast = true, receive = true } = {}) {
    mesh.material = material;
    if (parent) mesh.parent = parent;
    if (material?.userSurface) worldUVs(mesh);
    if (cast) shadows.addShadowCaster(mesh);
    mesh.receiveShadows = receive;
    return mesh;
  }
  function box(name, [w, h, d], [x, y, z], material, opts = {}) {
    const mesh = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    mesh.position.set(x, y, z);
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    return add(mesh, material, opts.parent, opts);
  }
  function cylinder(name, options, [x, y, z], material) {
    const mesh = MeshBuilder.CreateCylinder(name, { tessellation: 24, ...options }, scene);
    mesh.position.set(x, y, z);
    return add(mesh, material, null, { cast: false });
  }
  /** A round bar from a to b. */
  function tube(a, b, radius, material, parent) {
    const from = new Vector3(...a), to = new Vector3(...b), dir = to.subtract(from);
    const mesh = MeshBuilder.CreateCylinder("tube", { height: dir.length(), diameter: radius * 2, tessellation: 10 }, scene);
    mesh.position = from.add(to).scale(0.5);
    mesh.rotationQuaternion = Quaternion.FromUnitVectorsToRef(Vector3.Up(), dir.normalize(), new Quaternion());
    return add(mesh, material, parent, { receive: false });
  }
  function group(name, [x, y, z] = [0, 0, 0], rotY = 0, parent = null) {
    const node = new TransformNode(name, scene);
    node.position.set(x, y, z); node.rotation.y = rotY;
    if (parent) node.parent = parent;
    return node;
  }

  /** A printed card or wall sign. `draw(ctx, w, h)` paints it; returns redraw(draw). Faces -z at rotY 0. */
  function sign(name, [w, h], [x, y, z], draw, { rotY = 0, parent = null, pixels = 320, glow = 0.55 } = {}) {
    const tw = Math.round(w * pixels), th = Math.round(h * pixels);
    const texture = new DynamicTexture(name, { width: tw, height: th }, scene, true);
    texture.anisotropicFilteringLevel = 8;
    const m = new PBRMaterial(name, scene);
    m.albedoTexture = texture; m.roughness = 0.9; m.metallic = 0;
    m.emissiveTexture = texture; m.emissiveColor = new Color3(glow, glow, glow);
    const mesh = MeshBuilder.CreatePlane(name, { width: w, height: h }, scene);
    mesh.position.set(x, y, z); mesh.rotation.y = rotY;
    add(mesh, m, parent, { cast: false, receive: false });
    const redraw = (paintIt) => { const ctx = texture.getContext(); paintIt(ctx, tw, th); texture.update(); };
    redraw(draw);
    return { mesh, redraw };
  }

  const models = new Map();
  /**
   * A glTF model standing on the floor at `at`, sized to `size` = [width, height, length] in
   * meters (a null keeps that axis in proportion to the height; no size keeps the file's own). Length runs along z.
   */
  async function model(url, at, size, { rotY = 0, turn = 0, parent = null, recolor = {} } = {}) {
    if (!models.has(url)) models.set(url, LoadAssetContainerAsync(publicUrl(url), scene).then((c) => finishModel(c, url)));
    const container = await models.get(url);
    if (scene.isDisposed) return null;
    const inst = container.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true });
    const root = inst.rootNodes[0];
    const inner = group("inner");
    root.parent = inner; inner.rotation.y = turn; // turn the model so its length runs along z
    const holder = group(url, at, rotY, parent);
    const bounds = inner.getHierarchyBoundingVectors(true), ext = bounds.max.subtract(bounds.min);
    const mid = bounds.min.add(bounds.max).scale(0.5);
    inner.position.set(-mid.x, -bounds.min.y, -mid.z);
    const scaled = group("scaled");
    inner.parent = scaled; scaled.parent = holder;
    const [w, h, len] = size ?? [], k = h ? h / ext.y : 1; // no size: the file is built to real size
    scaled.scaling.set(w ? w / ext.x : k, k, len ? len / ext.z : k);
    for (const mesh of holder.getChildMeshes()) {
      if (!mesh.getTotalVertices()) continue;
      shadows.addShadowCaster(mesh); mesh.receiveShadows = true;
      const hex = recolor[mesh.material?.name];
      if (hex) { mesh.material = paint(`${url}_${mesh.material.name}`, hex, { rough: 0.3, metal: 0.4 }); }
    }
    return holder;
  }

  /** A bicycle, built to a 700c road-going size: 1.05 m wheelbase, 0.68 m wheels, side on to -z. */
  function bike(name, at, { color, rotY = 0, parent = null, electric = false, rack = false, fenders = false, lock = null } = {}) {
    const g = group(name, at, rotY, parent);
    const frame = paint(`bikeframe_${color}`, color, { rough: 0.35, metal: 0.3 });
    const black = paint("rubber", "#15171a", { rough: 0.9 });
    const steel = paint("bikesteel", "#b9bfc5", { rough: 0.3, metal: 0.9 });
    const R = 0.34, rear = [-0.52, R, 0], front = [0.53, R, 0], bb = [-0.09, 0.29, 0];
    const seat = [-0.24, 0.8, 0], headLow = [0.39, 0.7, 0], headTop = [0.34, 0.86, 0];
    for (const hub of [rear, front]) {
      const tyre = MeshBuilder.CreateTorus("tyre", { diameter: R * 2 - 0.035, thickness: 0.035, tessellation: 40 }, scene);
      const rim = MeshBuilder.CreateTorus("rim", { diameter: R * 2 - 0.085, thickness: 0.016, tessellation: 40 }, scene);
      for (const [ring, mat] of [[tyre, black], [rim, steel]]) { ring.rotation.x = Math.PI / 2; ring.position.set(...hub); add(ring, mat, g); }
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 8, dx = Math.cos(a) * (R - 0.045), dy = Math.sin(a) * (R - 0.045);
        tube([hub[0] - dx, hub[1] - dy, 0], [hub[0] + dx, hub[1] + dy, 0], 0.0016, steel, g);
      }
      tube([hub[0], hub[1], -0.05], [hub[0], hub[1], 0.05], electric && hub === rear ? 0.09 : 0.02, electric && hub === rear ? black : steel, g);
      if (fenders) {
        const arc = Array.from({ length: 13 }, (_, i) => { const a = 0.25 + (i / 12) * 2.3; return new Vector3(hub[0] + Math.cos(a) * (R + 0.025), hub[1] + Math.sin(a) * (R + 0.025), 0); });
        add(MeshBuilder.CreateTube("fender", { path: arc, radius: 0.018, tessellation: 6 }, scene), frame, g);
      }
    }
    for (const [a, b, r] of [[bb, seat, 0.017], [seat, headTop, 0.016], [bb, headLow, 0.019], [headLow, headTop, 0.022],
      [rear, bb, 0.011], [rear, seat, 0.01], [headLow, front, 0.014]]) tube(a, b, r, frame, g);
    tube(seat, [-0.28, 0.93, 0], 0.012, steel, g);
    box("saddle", [0.26, 0.04, 0.12], [-0.29, 0.945, 0], black, { parent: g });
    tube(headTop, [0.31, 1.0, 0], 0.012, steel, g);
    tube([0.31, 1.0, -0.3], [0.31, 1.0, 0.3], 0.011, steel, g);
    for (const z of [-0.27, 0.27]) tube([0.31, 1.0, z - 0.05], [0.31, 1.0, z + 0.05], 0.018, black, g);
    tube([bb[0], bb[1], 0.035], [bb[0], bb[1], 0.045], 0.095, steel, g); // chainring
    tube([bb[0] - 0.11, bb[1] - 0.13, 0.09], [bb[0] + 0.11, bb[1] + 0.13, -0.09], 0.009, steel, g); // cranks
    box("pedal", [0.09, 0.025, 0.08], [bb[0] - 0.11, bb[1] - 0.13, 0.11], black, { parent: g });
    box("pedal", [0.09, 0.025, 0.08], [bb[0] + 0.11, bb[1] + 0.13, -0.11], black, { parent: g });
    if (electric) {
      const battery = box("battery", [0.36, 0.09, 0.08], [0.17, 0.52, 0], black, { parent: g });
      battery.rotation.z = Math.atan2(headLow[1] - bb[1], headLow[0] - bb[0]);
      box("lamp", [0.05, 0.05, 0.06], [0.42, 0.82, 0], paint("lamp", "#fff4d0", { glow: 0.8 }), { parent: g });
    }
    if (rack) {
      box("rack", [0.36, 0.015, 0.14], [-0.6, 0.72, 0], black, { parent: g });
      for (const z of [-0.06, 0.06]) tube([-0.52, R, z], [-0.66, 0.72, z], 0.006, black, g);
    }
    if (lock === "cable") {
      const coil = MeshBuilder.CreateTorus("cable", { diameter: 0.17, thickness: 0.014, tessellation: 24 }, scene);
      coil.rotation.x = Math.PI / 2; coil.position.set(-0.2, 0.66, 0.035); add(coil, black, g);
    } else if (lock === "ulock") {
      const yellow = paint("ulock", "#e6b325", { rough: 0.4, metal: 0.5 });
      tube([-0.14, 0.47, 0.04], [-0.19, 0.64, 0.04], 0.011, yellow, g); tube([-0.07, 0.49, 0.04], [-0.12, 0.66, 0.04], 0.011, yellow, g);
      tube([-0.19, 0.64, 0.04], [-0.12, 0.66, 0.04], 0.011, yellow, g); tube([-0.15, 0.46, 0.04], [-0.05, 0.49, 0.04], 0.018, black, g);
    }
    return g;
  }

  // Clicking anything under a node tagged with pickable(node, id) calls onPick(id).
  let onPick = null;
  const pickable = (node, id) => { node.metadata = { ...node.metadata, pick: id }; return node; };
  scene.onPointerObservable.add((info) => {
    if (info.type !== PointerEventTypes.POINTERTAP || !onPick) return;
    for (let n = info.pickInfo?.pickedMesh; n; n = n.parent) if (n.metadata?.pick) { onPick(n.metadata.pick); return; }
  });

  // The camera eases to a view { target: [x, y, z], alpha, beta, radius }, and may be dragged a little round it.
  let goal = null;
  function view({ target, alpha = -Math.PI / 2, beta = 1.3, radius = 6 }, { swing = 0.6, snap = false } = {}) {
    goal = { target: new Vector3(...target), alpha, beta, radius, swing };
    camera.lowerAlphaLimit = camera.upperAlphaLimit = camera.lowerBetaLimit = camera.upperBetaLimit = null;
    camera.lowerRadiusLimit = camera.upperRadiusLimit = null;
    if (snap) { camera.target.copyFrom(goal.target); camera.alpha = alpha; camera.beta = beta; camera.radius = radius; settle(); }
  }
  function settle() {
    camera.lowerAlphaLimit = goal.alpha - goal.swing; camera.upperAlphaLimit = goal.alpha + goal.swing;
    camera.lowerBetaLimit = Math.max(0.6, goal.beta - 0.35); camera.upperBetaLimit = Math.min(1.5, goal.beta + 0.2);
    camera.lowerRadiusLimit = goal.radius * 0.6; camera.upperRadiusLimit = goal.radius * 1.2;
    goal = null;
  }
  scene.onPointerObservable.add((info) => { if (goal && info.type === PointerEventTypes.POINTERDOWN) settle(); });
  scene.onBeforeRenderObservable.add(() => {
    if (!goal) return;
    const k = 1 - Math.exp(-engine.getDeltaTime() / 140);
    camera.target = Vector3.Lerp(camera.target, goal.target, k);
    camera.alpha += (goal.alpha - camera.alpha) * k; camera.beta += (goal.beta - camera.beta) * k;
    camera.radius += (goal.radius - camera.radius) * k;
    if (Math.abs(camera.radius - goal.radius) < 0.01 && Math.abs(camera.alpha - goal.alpha) < 0.002
      && Vector3.Distance(camera.target, goal.target) < 0.01) settle();
  });

  const resize = new ResizeObserver(() => engine.resize());
  resize.observe(canvas);
  engine.runRenderLoop(() => scene.render());

  return {
    scene, camera, shadows, paint, surface, add, box, cylinder, tube, group, sign, model, bike, pickable, view,
    set onPick(fn) { onPick = fn; },
    dispose() { resize.disconnect(); engine.stopRenderLoop(); scene.dispose(); engine.dispose(); },
  };
}
