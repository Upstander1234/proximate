// lifePathStage.js: your bedroom at your family's house the week after graduation, where Zero-To-Hero
// starts (scenes/LifePath.jsx). Three papers lie on the desk; a click picks one up to read it. The room
// is bedroom.js. Meters, +y up, the desk at +z, the camera looking toward it.
import { Engine, Scene, ArcRotateCamera, Vector3, Color4, Quaternion, Matrix, MeshBuilder, TransformNode,
  PointerEventTypes, DefaultRenderingPipeline } from "@babylonjs/core";
import { buildBedroom } from "./bedroom.js";
import { PAPERS } from "./lifePathPapers.js";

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
/**
 * onPick(id) when a paper is clicked (null for a click elsewhere), onHover(id | null).
 * Returns { ready, hold(id | null), dispose() }.
 */
export function createLifePathStage(canvas, { onPick = () => {}, onHover = () => {} } = {}) {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: !!navigator.webdriver });
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.09, 0.1, 0.11, 1);
  const camera = new ArcRotateCamera("desk", -Math.PI / 2, 1.2, 1, DESK_VIEW[1].clone(), scene);
  camera.fov = 0.9; camera.minZ = 0.03; camera.maxZ = 60;
  camera.setPosition(DESK_VIEW[0].clone());

  const { ready: furniture, shadows, paint, printed } = buildBedroom(scene);
  const post = new DefaultRenderingPipeline("lifePath", false, scene, [camera]);
  post.fxaaEnabled = true; post.samples = 4;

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

  // ── Picking up and looking about ────────────────────────────────────────
  let held = null, hover = null, walk = 0, furnished = false, lookX = 0, lookY = 0;
  const ready = furniture.then(() => { furnished = true; });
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
    dispose() { resize.disconnect(); engine.stopRenderLoop(); scene.dispose(); engine.dispose(); },
  };
  if (navigator.webdriver) window.__proximateLifePath = stage; // browser checks
  return stage;
}
