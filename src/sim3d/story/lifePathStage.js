// lifePathStage.js: your bedroom at your family's house the week after graduation, where Zero-To-Hero
// starts (scenes/LifePath.jsx). Three papers lie on the desk; a click picks one up to read it. The room
// shell, the view out of the window and the papers are built here; the furniture is
// public/models/story/family_bedroom.glb (tools/blender/story_family_bedroom.py). Meters, +y up, the
// desk at +z, the camera looking toward it.
import { Engine, Scene, ArcRotateCamera, HemisphericLight, DirectionalLight, PointLight, ShadowGenerator,
  Vector3, Color3, Color4, Quaternion, Matrix, MeshBuilder, PBRMaterial, StandardMaterial, DynamicTexture,
  HDRCubeTexture, TransformNode, PointerEventTypes, LoadAssetContainerAsync, DefaultRenderingPipeline } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { surfaceFor, worldUVs } from "../render/surfaces.js";
import { publicUrl } from "../../publicUrl.js";
import { PAPERS } from "./lifePathPapers.js";

const W = 3.4, D = 3.6, H = 2.44;
const WIN = { x: 0.65, lo: 1.0, hi: 2.05 };
const DESK_TOP = 0.75;
// US letter, 216 x 279 mm; the catalog is a thin booklet.
const PAGE = { w: 0.216, h: 0.279 };
const PX = 4000; // texture pixels per meter of paper
// Where each paper lies (PAPERS order): [x, z, turn].
const SPOTS = [[-0.3, 3.17, -0.09], [0.0, 3.2, 0.03], [0.3, 3.16, 0.11]];
// The camera: from the doorway, then sitting down at the desk. [position, target]
const DOOR_VIEW = [new Vector3(0.75, 1.62, 0.25), new Vector3(-0.25, 0.85, 2.8)];
const DESK_VIEW = [new Vector3(0, 1.4, 2.46), new Vector3(0, 0.86, 3.2)];
const WALK_S = 2.4;

const linear = (hex) => Color3.FromHexString(hex).toLinearSpace();

function wrap(ctx, text, x, y, width, line) {
  let row = "";
  for (const word of text.split(" ")) {
    const next = row ? `${row} ${word}` : word;
    if (row && ctx.measureText(next).width > width) { ctx.fillText(row, x, y); y += line; row = word; }
    else row = next;
  }
  if (row) { ctx.fillText(row, x, y); y += line; }
  return y;
}

const SANS = "'Barlow', 'Segoe UI', Helvetica, Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";
const STYLES = {
  letter: { paper: "#fbfaf5", band: "#1f2f57", on: "#ffffff", ink: "#1c2130", accent: "#1f2f57", font: SERIF },
  catalog: { paper: "#f4f2ea", band: "#2e6a4a", on: "#ffffff", ink: "#1d2620", accent: "#2e6a4a", font: SANS },
  flyer: { paper: "#f7e27a", band: "#1b1b1b", on: "#f7e27a", ink: "#1b1b1b", accent: "#1b1b1b", font: SANS },
};

/** One paper's face, drawn on a canvas w x h. */
function drawPaper(ctx, w, h, p) {
  const s = STYLES[p.style], pad = 56, width = w - pad * 2;
  ctx.fillStyle = s.paper; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = s.band; ctx.fillRect(0, 0, w, 178);
  ctx.textAlign = "center";
  ctx.fillStyle = s.on;
  let size = 66;
  do { ctx.font = `700 ${size}px ${s.font}`; size -= 2; } while (ctx.measureText(p.head).width > width && size > 34);
  ctx.fillText(p.head, w / 2, 92);
  ctx.font = `400 36px ${s.font}`;
  ctx.fillText(p.sub, w / 2, 146);
  ctx.fillStyle = s.accent;
  ctx.font = `700 62px ${s.font}`;
  ctx.fillText(p.title, w / 2, 260);
  ctx.textAlign = "left";
  ctx.fillStyle = s.ink;
  ctx.font = `400 36px ${s.font}`;
  let y = wrap(ctx, p.body, pad, 322, width, 46) + 24;
  for (const [head, list, mark, color] of [["What you get", p.pros, "+", "#1c6b3c"], ["The catch", p.cons, "-", "#9a3b12"]]) {
    ctx.fillStyle = s.accent; ctx.fillRect(pad, y - 8, width, 3);
    ctx.font = `700 40px ${SANS}`; ctx.fillStyle = color;
    y += 40;
    ctx.fillText(head, pad, y);
    y += 50;
    ctx.font = `400 36px ${SANS}`;
    for (const item of list) {
      ctx.fillStyle = color; ctx.fillText(mark, pad, y);
      ctx.fillStyle = s.ink;
      y = wrap(ctx, item, pad + 36, y, width - 36, 44) + 8;
    }
    y += 10;
  }
}

/** The street outside: sky, a line of roofs and two trees. */
function drawOutside(ctx, w, h) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#8fbbe0"); sky.addColorStop(0.75, "#e3edf2");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  const roofs = [[0, 0.34, "#9d7b68"], [0.2, 0.42, "#8a8f94"], [0.43, 0.3, "#b59b7c"], [0.62, 0.45, "#7d6a70"], [0.84, 0.36, "#8f9a8a"]];
  for (const [x, tall, color] of roofs) {
    const x0 = x * w, bw = 0.2 * w, top = h * (1 - tall);
    ctx.fillStyle = color; ctx.fillRect(x0, top, bw, h - top);
    ctx.fillStyle = "#5b4a44";
    ctx.beginPath(); ctx.moveTo(x0 - 6, top); ctx.lineTo(x0 + bw / 2, top - h * 0.09); ctx.lineTo(x0 + bw + 6, top); ctx.fill();
    ctx.fillStyle = "#dbe6ee";
    for (let i = 0; i < 2; i++) ctx.fillRect(x0 + bw * (0.18 + i * 0.44), top + h * 0.08, bw * 0.2, h * 0.1);
  }
  for (const [x, r] of [[0.14, 0.16], [0.74, 0.21]]) {
    ctx.fillStyle = "#5e4632"; ctx.fillRect(x * w - 6, h * 0.68, 12, h * 0.32);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, d = r * h * Math.sqrt((i + 1) / 27);
      ctx.fillStyle = ["#4f7a44", "#628f4e", "#476a3d"][i % 3];
      ctx.beginPath(); ctx.arc(x * w + Math.cos(a) * d, h * 0.62 + Math.sin(a) * d * 0.8, r * h * 0.36, 0, 7); ctx.fill();
    }
  }
}

function drawDiploma(ctx, w, h) {
  ctx.fillStyle = "#f6f0dc"; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#a88a3c"; ctx.lineWidth = 10; ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.textAlign = "center"; ctx.fillStyle = "#2a2318";
  ctx.font = `700 96px ${SERIF}`; ctx.fillText("Diploma", w / 2, h * 0.34);
  ctx.font = `400 44px ${SERIF}`;
  ctx.fillText("has completed the course of study", w / 2, h * 0.52);
  ctx.fillText("of high school", w / 2, h * 0.61);
  ctx.fillStyle = "#a32e2e"; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.78, 58, 0, 7); ctx.fill();
}

/**
 * onPick(id) when a paper is clicked (null for a click elsewhere), onHover(id | null).
 * Returns { ready, hold(id | null), dispose() }.
 */
export function createLifePathStage(canvas, { onPick = () => {}, onHover = () => {} } = {}) {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: !!navigator.webdriver });
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.09, 0.1, 0.11, 1);
  scene.environmentTexture = new HDRCubeTexture(publicUrl("/env/kloofendal_48d_partly_cloudy_puresky_1k.hdr"), scene, 128, false, true, false, true);
  scene.environmentIntensity = 0.35;

  const camera = new ArcRotateCamera("desk", -Math.PI / 2, 1.2, 1, DESK_VIEW[1].clone(), scene);
  camera.fov = 0.9; camera.minZ = 0.03; camera.maxZ = 60;
  camera.setPosition(DESK_VIEW[0].clone());

  const sky = new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
  sky.intensity = 0.55; sky.groundColor = new Color3(0.5, 0.45, 0.4); sky.specular = Color3.Black();
  // Morning sun in through the window.
  const sun = new DirectionalLight("sun", new Vector3(-0.28, -0.72, -0.64), scene);
  sun.position = new Vector3(1.2, 4, 6); sun.intensity = 1.3;
  const lamp = new PointLight("lamp", new Vector3(0.47, 1.08, 3.33), scene);
  lamp.diffuse = Color3.FromHexString("#ffd39a"); lamp.intensity = 0.25; lamp.range = 1.4;
  const shadows = new ShadowGenerator(1024, sun);
  shadows.usePercentageCloserFiltering = true; shadows.bias = 0.002; shadows.normalBias = 0.01; shadows.darkness = 0.5;
  const post = new DefaultRenderingPipeline("lifePath", false, scene, [camera]);
  post.fxaaEnabled = true; post.samples = 4;

  // ── The room shell ──────────────────────────────────────────────────────
  const mats = new Map();
  function paint(hex, { rough = 0.85, metal = 0, surface = null, glow = 0 } = {}) {
    const key = `${hex}_${rough}_${metal}_${surface}_${glow}`;
    let m = mats.get(key);
    if (!m) {
      m = new PBRMaterial(surface ?? `lp_${key}`, scene);
      m.albedoColor = linear(hex); m.roughness = rough; m.metallic = metal;
      if (glow) m.emissiveColor = linear(hex).scale(glow);
      if (surface) surfaceFor(scene, surface)?.(m);
      mats.set(key, m);
    }
    return m;
  }
  function box(w, h, d, x, y, z, material) {
    const mesh = MeshBuilder.CreateBox("shell", { width: w, height: h, depth: d }, scene);
    mesh.position.set(x, y, z); mesh.material = material; mesh.isPickable = false; mesh.receiveShadows = true;
    if (material.name.startsWith("w_")) worldUVs(mesh);
    return mesh;
  }
  const floor = paint("#ffffff", { surface: "w_floor_wood" });
  const wall = paint("#c3ccbf", { surface: "w_interiorWall" });
  const trim = paint("#ecebe4", { rough: 0.5 });
  box(W, 0.1, D, 0, -0.05, D / 2, floor);
  box(W, 0.1, D, 0, H + 0.05, D / 2, paint("#eeece4", { glow: 0.12 }));
  for (const s of [-1, 1]) {
    box(0.1, H, D, s * (W / 2 + 0.05), H / 2, D / 2, wall);
    box(0.014, 0.09, D, s * (W / 2 - 0.007), 0.045, D / 2, trim);
  }
  box(W, H, 0.1, 0, H / 2, -0.05, wall);
  // The window wall, in four pieces round the opening.
  const side = W / 2 - WIN.x;
  for (const s of [-1, 1]) box(side, H, 0.12, s * (WIN.x + side / 2), H / 2, D + 0.06, wall);
  box(WIN.x * 2, WIN.lo, 0.12, 0, WIN.lo / 2, D + 0.06, wall);
  box(WIN.x * 2, H - WIN.hi, 0.12, 0, (H + WIN.hi) / 2, D + 0.06, wall);
  box(W, 0.09, 0.014, 0, 0.045, D - 0.007, trim);
  // The door, on the right wall by the way in (0.81 x 2.03 m).
  box(0.02, 2.03, 0.81, W / 2 - 0.012, 1.015, 0.75, paint("#d9d6cc", { rough: 0.55 }));
  for (const z of [0.31, 1.19]) box(0.035, 2.1, 0.06, W / 2 - 0.018, 1.05, z, trim);
  box(0.035, 0.06, 0.94, W / 2 - 0.018, 2.07, 0.75, trim);
  box(0.06, 0.05, 0.05, W / 2 - 0.05, 1.0, 1.05, paint("#b59455", { rough: 0.3, metal: 0.9 }));

  /** A flat printed face, unlit so the print stays readable. */
  function printed(name, w, h, pixelsPerMeter, draw) {
    const tw = Math.round(w * pixelsPerMeter), th = Math.round(h * pixelsPerMeter);
    const texture = new DynamicTexture(name, { width: tw, height: th }, scene, true);
    texture.anisotropicFilteringLevel = 16;
    draw(texture.getContext(), tw, th);
    texture.update();
    const m = new StandardMaterial(name, scene);
    m.emissiveTexture = texture; m.disableLighting = true;
    m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black();
    const mesh = MeshBuilder.CreatePlane(name, { width: w, height: h }, scene);
    mesh.material = m;
    return mesh;
  }
  const outside = printed("outside", 2.4, 1.7, 400, drawOutside);
  outside.position.set(0, 1.55, D + 0.4); outside.isPickable = false;
  const glass = box(WIN.x * 2, WIN.hi - WIN.lo, 0.006, 0, (WIN.lo + WIN.hi) / 2, D + 0.07, paint("#cfe3ee", { rough: 0.05 }));
  glass.material.alpha = 0.14; glass.receiveShadows = false;
  const diploma = printed("diploma", 0.34, 0.26, 2200, drawDiploma);
  diploma.position.set(-1.13, 1.53, D - 0.021); diploma.isPickable = false;

  // ── The papers on the desk ──────────────────────────────────────────────
  const papers = PAPERS.map((p, i) => {
    const [x, z, turn] = SPOTS[i];
    const node = new TransformNode(`paper_${p.id}`, scene);
    const thick = p.style === "catalog" ? 0.008 : 0.0016;
    // Flat on the desk, the top of the page away from the chair.
    const rest = { pos: new Vector3(x, DESK_TOP + thick / 2 + 0.0008, z), rot: Quaternion.RotationYawPitchRoll(turn, Math.PI / 2, 0) };
    node.position.copyFrom(rest.pos);
    node.rotationQuaternion = rest.rot.clone();
    const slab = MeshBuilder.CreateBox(`slab_${p.id}`, { width: PAGE.w, height: PAGE.h, depth: thick }, scene);
    slab.material = paint(STYLES[p.style].paper, { rough: 0.9 });
    slab.parent = node; slab.receiveShadows = true;
    shadows.addShadowCaster(slab);
    const face = printed(`face_${p.id}`, PAGE.w - 0.002, PAGE.h - 0.002, PX, (ctx, w, h) => drawPaper(ctx, w, h, p));
    face.parent = node; face.position.z = -thick / 2 - 0.0004;
    for (const m of [slab, face]) m.metadata = { paper: p.id };
    return { id: p.id, node, slab, face, rest, up: 0, hover: 0 };
  });

  // ── Furniture ───────────────────────────────────────────────────────────
  let gone = false;
  const ready = LoadAssetContainerAsync(publicUrl("/models/story/family_bedroom.glb"), scene).then((c) => {
    if (gone) return;
    c.addAllToScene();
    const holder = new TransformNode("furniture", scene);
    holder.rotation.y = Math.PI; // the loader's flip undone, so Blender's x and y are this room's x and z
    c.meshes[0].parent = holder;
    for (const m of c.meshes) {
      if (!m.getTotalVertices()) continue;
      m.isPickable = false; m.receiveShadows = true;
      shadows.addShadowCaster(m);
    }
  }).finally(() => { furnished = true; });

  // ── Picking up and looking about ────────────────────────────────────────
  let held = null, hover = null, walk = 0, furnished = false, lookX = 0, lookY = 0;
  const under = () => {
    const hit = scene.pick(scene.pointerX, scene.pointerY, (m) => !!m.metadata?.paper);
    return hit?.hit ? hit.pickedMesh.metadata.paper : null;
  };
  scene.onPointerObservable.add((info) => {
    if (info.type === PointerEventTypes.POINTERMOVE) {
      const id = under();
      if (id !== hover) { hover = id; canvas.style.cursor = id ? "pointer" : "default"; onHover(id); }
    }
    if (info.type === PointerEventTypes.POINTERTAP) {
      if (walk < 1) { walk = 1; return; } // a first click sits you down
      onPick(under());
    }
  });

  const ease = (t) => t * t * (3 - 2 * t);
  const eye = new Vector3(), aim = new Vector3();
  function tick() {
    const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
    if (!scene.isReady()) return;
    if (furnished) walk = Math.min(1, walk + dt / WALK_S); // not before there is a room to walk into
    const t = ease(Math.max(0, walk)), k = 1 - Math.exp(-dt / 0.12);
    // A small look toward the pointer, none while reading.
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    const looking = !held && (scene.pointerX || scene.pointerY);
    lookX += ((looking ? scene.pointerX / w - 0.5 : 0) - lookX) * k;
    lookY += ((looking ? scene.pointerY / h - 0.5 : 0) - lookY) * k;
    Vector3.LerpToRef(DOOR_VIEW[0], DESK_VIEW[0], t, eye);
    Vector3.LerpToRef(DOOR_VIEW[1], DESK_VIEW[1], t, aim);
    aim.x += lookX * 0.5 * t; aim.y -= lookY * 0.3 * t;
    camera.setTarget(aim);
    camera.setPosition(eye);
    // Held upright, keep the whole desk in the width instead of the height.
    const aspect = w / h, upright = aspect < 1;
    camera.fovMode = upright ? ArcRotateCamera.FOVMODE_HORIZONTAL_FIXED : ArcRotateCamera.FOVMODE_VERTICAL_FIXED;

    // Where a held paper goes: square to the view, near enough that the page fills most of it.
    const forward = aim.subtract(eye).normalize();
    const right = Vector3.Cross(Vector3.Up(), forward).normalize();
    const up = Vector3.Cross(forward, right);
    const half = Math.tan(camera.fov / 2) / (upright ? aspect : 1); // tangent of half the view's height
    const away = Math.max(PAGE.h / (0.76 * 2 * half), PAGE.w / (0.92 * 2 * half * aspect));
    const at = eye.add(forward.scale(away)).addInPlace(up.scale(away * half * 0.12));
    const facing = Quaternion.FromRotationMatrix(Matrix.FromValues(
      right.x, right.y, right.z, 0, up.x, up.y, up.z, 0, forward.x, forward.y, forward.z, 0, 0, 0, 0, 1));
    for (const p of papers) {
      p.up += ((held === p.id ? 1 : 0) - p.up) * (1 - Math.exp(-dt / 0.13));
      p.hover += ((hover === p.id && !held ? 1 : 0) - p.hover) * k;
      const e = p.up;
      Vector3.LerpToRef(p.rest.pos, at, e, p.node.position);
      p.node.position.y += p.hover * 0.02 * (1 - e) + Math.sin(e * Math.PI) * 0.08;
      Quaternion.SlerpToRef(p.rest.rot, facing, e, p.node.rotationQuaternion);
      // Held paper draws over the desk and the lamp.
      p.slab.renderingGroupId = p.face.renderingGroupId = e > 0.5 ? 1 : 0;
    }
  }
  scene.onBeforeRenderObservable.add(tick);
  engine.runRenderLoop(() => scene.render());
  const resize = new ResizeObserver(() => engine.resize());
  resize.observe(canvas);

  const stage = {
    scene, camera, ready,
    hold(id) { held = id; if (id) walk = 1; },
    sit() { walk = 1; },
    rewind() { walk = -0.6; }, // browser checks: back to the doorway for a moment
    dispose() { gone = true; resize.disconnect(); engine.stopRenderLoop(); scene.dispose(); engine.dispose(); },
  };
  if (navigator.webdriver) window.__proximateLifePath = stage; // browser checks
  return stage;
}
