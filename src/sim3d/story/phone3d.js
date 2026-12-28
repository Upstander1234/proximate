// phone3d.js: the player's handset as a 3D object in their right hand, on its own transparent
// canvas over the city. The screen itself is the 2D game's phone (campaign/PhoneUI.jsx) as real DOM,
// laid onto the 3D screen face every frame with quadMatrix, so it tilts with the phone and takes
// clicks. Presentation only: no game state here.
import { Engine, Scene, FreeCamera, TransformNode, Mesh, MeshBuilder, VertexData, StandardMaterial, HemisphericLight,
  DirectionalLight, Vector3, Color3, Color4, Matrix, Quaternion, Viewport } from "@babylonjs/core";
import { loadGlove, createGlove } from "../people/gloveHand.js";

// A real handset, in meters.
export const BODY = { w: 0.0725, h: 0.147, d: 0.0078, r: 0.0115 };
export const SCREEN = { w: 0.068, h: 0.142 };
/** The DOM screen's size in CSS pixels, the same shape as the 3D screen face. */
export const SCREEN_PX = { w: 340, h: Math.round(340 * SCREEN.h / SCREEN.w) };

/** The CSS matrix3d that lays a w by h box (transform-origin 0 0) onto four points: top left,
 * top right, bottom right, bottom left. */
export function quadMatrix(w, h, [p0, p1, p2, p3]) {
  const dx1 = p1.x - p2.x, dy1 = p1.y - p2.y, dx2 = p3.x - p2.x, dy2 = p3.y - p2.y;
  const sx = p0.x - p1.x + p2.x - p3.x, sy = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den, k = (dx1 * sy - sx * dy1) / den;
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + k * p3.x;
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + k * p3.y;
  const m = [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, p0.x, p0.y, 0, 1];
  return `matrix3d(${m.map((v) => +v.toFixed(9)).join(",")})`;
}

/** A rounded slab, front face toward -z. */
function slab(scene, { w, h, d, r }, steps = 8) {
  const ring = [];
  for (const [cx, cy, from] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]]) {
    for (let i = 0; i <= steps; i++) { const t = (from + i / steps) * Math.PI / 2; ring.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); }
  }
  const n = ring.length, positions = [], indices = [];
  for (const z of [-d / 2, d / 2]) { for (const [x, y] of ring) positions.push(x, y, z); }
  for (const z of [-d / 2, d / 2]) { for (const [x, y] of ring) positions.push(x, y, z); } // the sides keep their own normals
  positions.push(0, 0, -d / 2, 0, 0, d / 2);
  const front = 4 * n, back = front + 1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    indices.push(front, i, j, back, n + j, n + i);
    indices.push(2 * n + i, 3 * n + i, 3 * n + j, 2 * n + i, 3 * n + j, 2 * n + j);
  }
  const mesh = new Mesh("handset", scene), vd = new VertexData();
  vd.positions = positions; vd.indices = indices; vd.normals = [];
  VertexData.ComputeNormals(positions, indices, vd.normals);
  vd.applyToMesh(mesh);
  return mesh;
}

// Where the hand sits, in the phone's frame (+x right, +y up, +z away from the player): the palm
// behind the phone, the fingers round its left edge and the thumb up the right one.
const WRIST = new Vector3(0.048, -0.1, 0.036);
const FINGERS_UP = new Vector3(-0.66, 0.75, 0); // wrist toward the middle knuckle
const BACK_OF_HAND = new Vector3(0, 0, 1);
// How far each finger has curled toward the palm at its three joints, in degrees, index to little.
const CURL = [[4, 26, 82], [8, 55, 105], [10, 66, 112], [12, 70, 112]];
// What the thumb's three joints reach for, up the right edge.
const THUMB = [[BODY.w / 2 + 0.014, -0.05, 0.018], [BODY.w / 2 + 0.01, -0.024, 0.004], [BODY.w / 2 + 0.005, -0.001, -0.006]];

/** The hand's rotation and origin in the phone's frame (the mesh has its wrist at z = -0.06). */
function handFrame() {
  const z = FINGERS_UP.normalizeToNew();
  const y = BACK_OF_HAND.subtract(z.scale(Vector3.Dot(BACK_OF_HAND, z))).normalize();
  const x = Vector3.Cross(y, z);
  const turn = Quaternion.RotationQuaternionFromAxis(x, y, z);
  const origin = WRIST.add(z.scale(0.06));
  return { turn, origin };
}

/** The 20 bone directions, in the hand's own frame, that wrap the hand round the phone. */
export function gripDirs(bones) {
  const { turn, origin } = handFrame();
  const into = new Matrix(); turn.toRotationMatrix(into); into.setTranslation(origin); into.invert();
  const along = ([a, b]) => new Vector3(...b).subtract(new Vector3(...a));
  const dirs = [];
  // The thumb: the joint in the palm keeps its place, the two past it aim at their marks.
  const at = new Vector3(...bones[0][0]);
  for (let i = 0; i < 4; i++) {
    const dir = i === 0 ? along(bones[0]).normalize() : Vector3.TransformCoordinates(new Vector3(...THUMB[i - 1]), into).subtract(at).normalize();
    dirs.push(dir);
    at.addInPlace(dir.scale(along(bones[i]).length()));
  }
  for (let f = 1; f < 5; f++) {
    const palm = along(bones[f * 4]).normalize();
    const flat = new Vector3(palm.x * 0.5, 0, palm.z).normalize(); // the fingers close up a little
    dirs.push(palm);
    for (const deg of CURL[f - 1]) {
      const bend = deg * Math.PI / 180;
      dirs.push(new Vector3(flat.x * Math.cos(bend), -Math.sin(bend), flat.z * Math.cos(bend)));
    }
  }
  return dirs;
}

function paint(scene, name, hex, shine = 0.05) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(hex);
  m.specularColor = new Color3(shine, shine, shine);
  return m;
}

/** The hand data with the wrist stub left where it is: the asset ties some of its skin to the
 * thumb, which a thumb bent this far would drag out of line with the forearm. */
function stillWrist(data) {
  const skin = data.skin.map((weights, k) => {
    const t = Math.max(0, Math.min(1, (data.pos[3 * k + 2] + 0.072) / 0.03)); // 0 below the wrist, 1 in the palm
    return t === 1 ? weights : [...weights.map(([j, w]) => [j, w * t]), [20, 1 - t]]; // bone 20 is the forearm
  });
  return { ...data, skin };
}

/** A tapered tube from a to b. */
function limb(scene, name, a, b, fromW, toW) {
  const span = b.subtract(a), len = span.length();
  const c = MeshBuilder.CreateCylinder(name, { height: len, diameterBottom: fromW, diameterTop: toW, tessellation: 20 }, scene);
  c.position = a.add(b).scale(0.5);
  c.rotationQuaternion = Quaternion.FromUnitVectorsToRef(new Vector3(0, 1, 0), span.scale(1 / len), new Quaternion());
  return c;
}

const RAISE_S = 0.32;
const FOV = 0.6;
// Held a little off square, so it reads as a thing in the hand and the text stays easy to read.
const HELD = { x: 0.06, y: -0.11, z: 0.015 };

/**
 * The handset on `canvas`. onScreen(matrix3d, box) is called whenever the screen face moves, with
 * the transform for a SCREEN_PX box and the phone's bounds in CSS pixels.
 */
export function createHandset(canvas, { skin = "#D9A47E", sleeve = "#3a4a6b", onScreen }) {
  const engine = new Engine(canvas, true, { alpha: true, premultipliedAlpha: true });
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0);
  const camera = new FreeCamera("eye", Vector3.Zero(), scene);
  camera.fov = FOV; camera.minZ = 0.02; camera.maxZ = 5;
  camera.setTarget(new Vector3(0, 0, 1));
  const sky = new HemisphericLight("sky", new Vector3(-0.3, 1, -0.6), scene);
  sky.intensity = 0.8; sky.groundColor = new Color3(0.35, 0.32, 0.3);
  const sun = new DirectionalLight("sun", new Vector3(0.4, -0.7, 0.6), scene);
  sun.intensity = 0.6;

  const root = new TransformNode("held", scene);
  const body = slab(scene, BODY);
  body.material = paint(scene, "frame", "#2a333c", 0.35);
  body.parent = root;
  const glass = slab(scene, { w: BODY.w - 0.0018, h: BODY.h - 0.0018, d: 0.0006, r: BODY.r - 0.0009 });
  glass.material = paint(scene, "glass", "#05080b", 0.2);
  glass.parent = root; glass.position.z = -BODY.d / 2 - 0.0001;
  const metal = paint(scene, "buttons", "#414b55", 0.4);
  for (const [x, y, h] of [[1, 0.028, 0.02], [-1, 0.036, 0.011], [-1, 0.022, 0.011]]) {
    const b = MeshBuilder.CreateBox("button", { width: 0.0014, height: h, depth: 0.0032 }, scene);
    b.material = metal; b.parent = root; b.position.set(x * (BODY.w / 2 + 0.0004), y, 0);
  }

  const skinMat = paint(scene, "skin", skin);
  skinMat.backFaceCulling = false;
  const cloth = paint(scene, "sleeve", sleeve);
  // The forearm carries straight on from the stub of the hand mesh, into a sleeve.
  const { turn, origin } = handFrame();
  const matrix = new Matrix(); turn.toRotationMatrix(matrix); matrix.setTranslation(origin);
  const down = (z) => Vector3.TransformCoordinates(new Vector3(0, -0.014, z), matrix);
  const fore = limb(scene, "forearm", down(-0.088), down(-0.27), 0.047, 0.066);
  fore.material = skinMat; fore.parent = root;
  const arm = limb(scene, "arm", down(-0.21), down(-0.55), 0.074, 0.1);
  arm.material = cloth; arm.parent = root;

  let t = 0, last = performance.now(), disposed = false;
  function place() {
    const h = canvas.clientHeight || 1, w = canvas.clientWidth || 1;
    const tall = Math.min(h * 0.8, 760, (w * 0.84) * (SCREEN.h / SCREEN.w));
    const away = SCREEN.h * (h / 2) / Math.tan(FOV / 2) / tall;
    const u = Math.min(1, t / RAISE_S), left = (1 - u) ** 3; // eases out
    root.position.set(0.05 * left, 0.004 - 0.2 * left, away + 0.03 * left);
    root.rotation.set(HELD.x + 0.8 * left, HELD.y, HELD.z - 0.3 * left);
  }
  function report() {
    const view = new Viewport(0, 0, canvas.clientWidth, canvas.clientHeight);
    const toClip = camera.getViewMatrix(true).multiply(camera.getProjectionMatrix(true));
    const world = root.computeWorldMatrix(true);
    const at = (x, y, z) => Vector3.Project(new Vector3(x, y, z), world, toClip, view);
    const z = -BODY.d / 2 - 0.0005, sw = SCREEN.w / 2, sh = SCREEN.h / 2, bw = BODY.w / 2, bh = BODY.h / 2;
    const face = [at(-sw, sh, z), at(sw, sh, z), at(sw, -sh, z), at(-sw, -sh, z)];
    const rim = [at(-bw, bh, z), at(bw, bh, z), at(bw, -bh, z), at(-bw, -bh, z)];
    const xs = rim.map((p) => p.x), ys = rim.map((p) => p.y);
    onScreen?.(quadMatrix(SCREEN_PX.w, SCREEN_PX.h, face), { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) });
  }
  function draw() { place(); report(); scene.render(); }
  // Drawn only while it is being raised; a held phone is a still picture.
  function frame() {
    const now = performance.now();
    t += Math.min(0.05, (now - last) / 1000); last = now;
    draw();
    if (t >= RAISE_S && scene.isReady()) engine.stopRenderLoop();
  }
  engine.runRenderLoop(frame);
  const resize = () => { engine.resize(); draw(); };
  addEventListener("resize", resize);

  loadGlove().then((data) => {
    if (disposed) return;
    const hand = createGlove(scene, stillWrist(data), 1);
    hand.pose(gripDirs(data.bones));
    hand.mesh.material = skinMat;
    hand.mesh.parent = root;
    hand.mesh.rotationQuaternion = turn;
    hand.mesh.position.copyFrom(origin);
    scene.executeWhenReady(() => { if (!disposed) draw(); });
  }).catch(() => { /* the phone is still usable without the hand */ });

  return {
    scene,
    dispose() {
      disposed = true;
      removeEventListener("resize", resize);
      engine.stopRenderLoop();
      scene.dispose();
      engine.dispose();
    },
  };
}
