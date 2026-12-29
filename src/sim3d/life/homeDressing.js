// homeDressing.js: the small things in a home that the furniture kit has no model for: curtains,
// kitchen and bathroom things, ceiling lights and the moving day boxes. Positions come from the
// home's plan (./homePlans.js `dress` and `boxes`, in the building's local frame) and the windows
// from the same rule the shell cuts them by (../world/facades.js). Sizes are meters and are [A]
// ordinary US household things. Built from Babylon primitives, then merged by material.
import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, TransformNode, Vector3, VertexBuffer, VertexData } from "@babylonjs/core";
import { wallWindows, sideOf, WIN_W, SILL, HEAD } from "../world/facades.js";
import { FLOOR_TOP, CEILING_H, STREET_DOOR_W } from "../world/interiors.js";
import { blockWalker } from "../world/furnish.js";

const SHELL_HALF = 0.1;   // half of the outside wall's thickness (buildWorld windowedWall)

const materials = new WeakMap(); // scene -> name -> material
function mat(scene, hex, roughness = 0.8, metallic = 0, emissive = null) {
  let m = materials.get(scene);
  if (!m) materials.set(scene, (m = new Map()));
  const key = `${hex}_${roughness}_${metallic}_${emissive}`;
  if (!m.has(key)) {
    const p = new PBRMaterial(`dress_${key}`, scene);
    p.albedoColor = Color3.FromHexString(hex).toLinearSpace();
    p.roughness = roughness; p.metallic = metallic;
    if (emissive) p.emissiveColor = Color3.FromHexString(emissive).toLinearSpace();
    m.set(key, p);
  }
  return m.get(key);
}

const WHITE = (s) => mat(s, "#E9E7E1", 0.25);
const STEEL = (s) => mat(s, "#B9BEC2", 0.32, 1);
const BLACK = (s) => mat(s, "#1F2124", 0.5);
const WOOD = (s) => mat(s, "#A9794B", 0.55);
const CARD = "#A87F52";

// ---- primitives, each placed in its piece's own frame: x across, y up, +z the way it faces ----
function kit(scene, parent) {
  const put = (mesh, m, x, y, z) => { mesh.material = m; mesh.parent = parent; mesh.position.set(x, y, z); return mesh; };
  return {
    box: (m, w, h, d, x, y, z) => put(MeshBuilder.CreateBox("d", { width: w, height: h, depth: d }, scene), m, x, y, z),
    cyl: (m, dTop, dBottom, h, x, y, z, sides = 24) => put(MeshBuilder.CreateCylinder("d", { diameterTop: dTop, diameterBottom: dBottom, height: h, tessellation: sides }, scene), m, x, y, z),
    ring: (m, diameter, thickness, x, y, z) => put(MeshBuilder.CreateTorus("d", { diameter, thickness, tessellation: 20 }, scene), m, x, y, z),
    ball: (m, w, h, d, x, y, z) => put(MeshBuilder.CreateSphere("d", { diameterX: w, diameterY: h, diameterZ: d, segments: 12 }, scene), m, x, y, z),
    // Cloth in folds: from y0 up to y1, `width` across around x, rippling `depth` either way.
    cloth: (m, width, y0, y1, x, z, folds, depth) => {
      const n = folds * 8, row = (y, pinch) => Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n;
        return new Vector3((t - 0.5) * width * pinch, y, Math.sin(t * folds * Math.PI * 2) * depth);
      });
      const paths = [row(y0, 1), row((y0 + y1) / 2, 0.94), row(y1, 0.9)];
      return put(MeshBuilder.CreateRibbon("d", { pathArray: paths, sideOrientation: Mesh.DOUBLESIDE }, scene), m, x, 0, z);
    },
  };
}

const PIECES = {
  pot(k, s, y) {
    k.cyl(STEEL(s), 0.22, 0.21, 0.12, 0, y + 0.06, 0);
    k.cyl(STEEL(s), 0.2, 0.225, 0.015, 0, y + 0.128, 0);
    k.ball(BLACK(s), 0.04, 0.025, 0.04, 0, y + 0.148, 0);
    for (const x of [-0.125, 0.125]) k.box(BLACK(s), 0.035, 0.015, 0.07, x, y + 0.1, 0);
  },
  kettle(k, s, y) {
    const red = mat(s, "#8E2F2B", 0.2, 0.3);
    k.cyl(red, 0.11, 0.19, 0.14, 0, y + 0.07, 0);
    k.ball(red, 0.11, 0.04, 0.11, 0, y + 0.14, 0);
    k.ball(BLACK(s), 0.03, 0.03, 0.03, 0, y + 0.17, 0);
    const spout = k.cyl(red, 0.018, 0.035, 0.11, 0.1, y + 0.1, 0); spout.rotation.z = -0.9;
    const handle = k.ring(BLACK(s), 0.13, 0.014, -0.02, y + 0.16, 0); handle.rotation.x = Math.PI / 2;
  },
  mug(k, s, y, { color = "#2F4B6E" } = {}) {
    const m = mat(s, color, 0.2);
    k.cyl(m, 0.084, 0.078, 0.095, 0, y + 0.0475, 0);
    k.cyl(mat(s, "#3A2417", 0.15), 0.07, 0.07, 0.002, 0, y + 0.096, 0);
    const h = k.ring(m, 0.05, 0.01, 0.048, y + 0.05, 0); h.rotation.x = Math.PI / 2;
  },
  plates(k, s, y) {
    for (let i = 0; i < 6; i++) k.cyl(WHITE(s), 0.26, 0.2, 0.011, 0, y + 0.007 + i * 0.014, 0);
  },
  board(k, s, y) { k.box(WOOD(s), 0.36, 0.022, 0.26, 0, y + 0.011, 0); },
  paperTowels(k, s, y) {
    k.cyl(WOOD(s), 0.16, 0.16, 0.015, 0, y + 0.0075, 0);
    k.cyl(WHITE(s), 0.125, 0.125, 0.28, 0, y + 0.155, 0);
    k.cyl(WOOD(s), 0.02, 0.02, 0.34, 0, y + 0.17, 0);
  },
  // Over the oven door's handle: a short fall behind and a long one in front.
  dishTowel(k, s, y) {
    const m = mat(s, "#C9B7A0", 0.95);
    k.cyl(STEEL(s), 0.018, 0.018, 0.46, 0, y, 0.025).rotation.z = Math.PI / 2;
    k.cloth(m, 0.22, y - 0.38, y + 0.012, 0.06, 0.04, 2, 0.006);
  },
  textbooks(k, s, y) {
    k.box(mat(s, "#1F4E6B", 0.6), 0.22, 0.045, 0.28, 0, y + 0.0225, 0);
    k.box(WHITE(s), 0.215, 0.037, 0.005, 0, y + 0.0225, 0.139);
    const top = k.box(mat(s, "#7A2E2E", 0.6), 0.2, 0.03, 0.25, 0.01, y + 0.06, -0.005); top.rotation.y = 0.22;
  },
  remote(k, s, y) { k.box(BLACK(s), 0.05, 0.018, 0.18, 0, y + 0.009, 0).rotation.y = 0.5; },
  ceilingLight(k, s) {
    k.cyl(STEEL(s), 0.36, 0.36, 0.02, 0, CEILING_H - 0.01, 0);
    k.ball(mat(s, "#F4EFE2", 0.4, 0, "#8C836C"), 0.31, 0.09, 0.31, 0, CEILING_H - 0.025, 0);
  },
  towelRail(k, s, y, { color = "#4F7A78" } = {}) {
    k.cyl(STEEL(s), 0.018, 0.018, 0.6, 0, y, 0.07).rotation.z = Math.PI / 2;
    for (const x of [-0.29, 0.29]) k.box(STEEL(s), 0.02, 0.02, 0.08, x, y, 0.035);
    k.cloth(mat(s, color, 0.98), 0.42, y - 0.55, y + 0.012, 0, 0.085, 2, 0.007);
    k.cloth(mat(s, color, 0.98), 0.42, y - 0.3, y + 0.012, 0, 0.055, 2, 0.005);
  },
  toiletRoll(k, s, y) {
    k.cyl(WHITE(s), 0.11, 0.11, 0.1, 0, y, 0.065).rotation.z = Math.PI / 2;
    k.box(STEEL(s), 0.13, 0.012, 0.012, 0, y, 0.065);
    k.box(STEEL(s), 0.012, 0.012, 0.075, 0.07, y, 0.035);
  },
  toiletries(k, s, y) {
    k.cyl(mat(s, "#8FB8C9", 0.15), 0.065, 0.07, 0.085, -0.17, y + 0.0425, -0.08);
    for (const [x, c] of [[-0.185, "#C0453F"], [-0.155, "#3F6FB0"]]) k.box(mat(s, c, 0.3), 0.012, 0.17, 0.008, x, y + 0.11, -0.08).rotation.z = x < -0.17 ? 0.14 : -0.14;
    k.cyl(mat(s, "#D9D2B8", 0.2), 0.06, 0.065, 0.14, 0.18, y + 0.07, -0.08);
    k.cyl(BLACK(s), 0.02, 0.02, 0.035, 0.18, y + 0.155, -0.08);
  },
  // A rod along the open side of the tub, the curtain drawn back to one end.
  showerCurtain(k, s, y, { length = 1.9 } = {}) {
    k.cyl(STEEL(s), 0.025, 0.025, length, 0, y, 0).rotation.z = Math.PI / 2;
    k.cloth(mat(s, "#B9CBD1", 0.45), 0.55, 0.2, y - 0.03, -length / 2 + 0.3, 0, 6, 0.045);
  },
  suitcase(k, s, y) {
    const shell = mat(s, "#2E3A47", 0.35);
    k.box(shell, 0.44, 0.62, 0.24, 0, y + 0.35, 0);
    for (const x of [-0.13, 0, 0.13]) k.box(shell, 0.03, 0.58, 0.252, x, y + 0.35, 0);
    for (const x of [-0.17, 0.17]) { k.ball(BLACK(s), 0.05, 0.05, 0.05, x, y + 0.025, 0.07); k.ball(BLACK(s), 0.05, 0.05, 0.05, x, y + 0.025, -0.07); }
    for (const x of [-0.09, 0.09]) k.box(STEEL(s), 0.02, 0.2, 0.02, x, y + 0.74, -0.06);
    k.box(BLACK(s), 0.2, 0.035, 0.035, 0, y + 0.85, -0.06);
  },
};

// A marker label on the side of a box.
function label(scene, parent, text, w, h, y, z) {
  let m = materials.get(scene);
  if (!m) materials.set(scene, (m = new Map()));
  if (!m.has(`label_${text}`)) {
    const tex = new DynamicTexture(`label_${text}`, { width: 256, height: 96 }, scene, true);
    const c = tex.getContext();
    c.fillStyle = CARD; c.fillRect(0, 0, 256, 96);
    c.fillStyle = "#1c1b19"; c.font = `bold ${text.length > 8 ? 36 : 46}px "Marker Felt", "Comic Sans MS", sans-serif`;
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, 128, 50);
    tex.update();
    const p = new PBRMaterial(`label_${text}`, scene);
    p.albedoTexture = tex; p.roughness = 0.92; p.metallic = 0;
    m.set(`label_${text}`, p);
  }
  const plane = MeshBuilder.CreatePlane("d", { width: w, height: h }, scene);
  plane.material = m.get(`label_${text}`);
  plane.parent = parent;
  plane.position.set(0, y, z);
  plane.rotation.y = Math.PI; // a plane faces -z
}

/** One moving box standing on y0: taped shut, or open with its flaps up. */
function movingBox(scene, holder, { size: [w, h, d], y: y0, text, open }) {
  const k = kit(scene, holder), card = mat(scene, CARD, 0.92);
  if (!open) {
    k.box(card, w, h, d, 0, y0 + h / 2, 0);
    const tape = mat(scene, "#C9AE80", 0.25);
    k.box(tape, 0.065, 0.004, d + 0.004, 0, y0 + h + 0.002, 0);
    for (const z of [-d / 2 - 0.002, d / 2 + 0.002]) k.box(tape, 0.065, 0.12, 0.003, 0, y0 + h - 0.06, z);
  } else {
    const t = 0.008;
    k.box(card, w, t, d, 0, y0 + t / 2, 0);
    for (const s of [-1, 1]) {
      k.box(card, w, h, t, 0, y0 + h / 2, s * (d - t) / 2);
      k.box(card, t, h, d, s * (w - t) / 2, y0 + h / 2, 0);
      const long = k.box(card, w, t, d * 0.45, 0, y0 + h + d * 0.16, s * (d / 2 + d * 0.16)); long.rotation.x = -s * 0.8;
      const end = k.box(card, w * 0.4, t, d, s * (w / 2 + w * 0.14), y0 + h + w * 0.14, 0); end.rotation.z = s * 0.8;
    }
    // What is still in it: folded things and a few books on end.
    k.box(mat(scene, "#7B8C9E", 0.98), w * 0.55, h * 0.7, d * 0.8, -w * 0.16, y0 + h * 0.36, 0);
    ["#7A2E2E", "#2F5D50", "#C9A24A"].forEach((c, i) => k.box(mat(scene, c, 0.6), w * 0.09, h * 0.85, d * 0.6, w * (0.18 + i * 0.1), y0 + h * 0.44, 0));
  }
  label(scene, holder, text, w * 0.8, Math.min(h * 0.55, w * 0.3), y0 + h * 0.45, d / 2 + 0.003);
}

/** Curtains for the home's street windows, hung just inside the wall. */
function curtains(scene, root, room) {
  const f = room.local.front;
  if (!f) return;
  const { X, Z, walls, side, at, span: [lo, hi] } = f;
  const F = sideOf(side, X, Z);
  const door = [at - STREET_DOOR_W / 2, at + STREET_DOOR_W / 2];
  for (const { mid } of wallWindows(F.half, [door], walls, F.axis, F.fixed)) {
    if (mid - WIN_W / 2 < lo || mid + WIN_W / 2 > hi) continue;
    const inner = F.fixed - F.sign * (SHELL_HALF + 0.07);
    const lx = F.axis === "z" ? inner : mid, lz = F.axis === "z" ? mid : inner;
    const holder = new TransformNode("curtain", scene);
    holder.parent = root;
    const w = room.toW(lx, lz);
    holder.position.set(w.x, FLOOR_TOP, w.y);
    holder.rotation.y = room.rotY + (F.axis === "z" ? -F.sign * Math.PI / 2 : F.sign > 0 ? Math.PI : 0);
    const k = kit(scene, holder), cloth = mat(scene, "#3F5266", 0.97);
    const rod = HEAD + 0.12;
    k.cyl(BLACK(scene), 0.025, 0.025, WIN_W + 0.55, 0, rod, 0).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) {
      k.ball(BLACK(scene), 0.05, 0.05, 0.05, s * (WIN_W / 2 + 0.29), rod, 0);
      k.cloth(cloth, 0.34, 0.06, rod - 0.01, s * (WIN_W / 2 + 0.08), 0, 4, 0.035);
    }
    k.box(WHITE(scene), WIN_W + 0.12, 0.035, 0.11, 0, SILL - 0.0175, -0.04); // the sill board
  }
}

// One mesh per material under `root`: a home's worth of small things is a handful of draws.
function merge(scene, root) {
  const byMat = new Map();
  for (const mesh of root.getChildMeshes()) {
    if (mesh.name.startsWith("fcol_")) continue;
    (byMat.get(mesh.material) ?? byMat.set(mesh.material, []).get(mesh.material)).push(mesh);
  }
  const holders = root.getChildren();
  for (const [material, list] of byMat) {
    for (const mesh of list) {
      mesh.computeWorldMatrix(true);
      // Ribbons and boxes differ in which vertex data they carry; merging needs the same set.
      if (!mesh.isVerticesDataPresent(VertexBuffer.UVKind)) mesh.setVerticesData(VertexBuffer.UVKind, new Float32Array(mesh.getTotalVertices() * 2));
      if (!mesh.isVerticesDataPresent(VertexBuffer.NormalKind)) {
        const normals = [];
        VertexData.ComputeNormals(mesh.getVerticesData(VertexBuffer.PositionKind), mesh.getIndices(), normals);
        mesh.setVerticesData(VertexBuffer.NormalKind, normals);
      }
    }
    for (const mesh of list) mesh.setParent(null);
    const one = Mesh.MergeMeshes(list, true, true);
    one.name = `dress_${material.name}`;
    one.material = material;
    one.isPickable = false;
    one.parent = root;
  }
  for (const h of holders) if (h instanceof TransformNode && !(h instanceof Mesh) && !h.getChildren().length) h.dispose();
}

/**
 * Dress the home in `room` (world.rooms.get(id)). Returns { root, showBoxes(on) }; the boxes are a
 * group of their own, solid only while they are there.
 */
export function dressHome(scene, room) {
  const { dress = [], boxes = [] } = room.local;
  const root = new TransformNode("homeDressing", scene);
  const stuff = new TransformNode("homeThings", scene);
  stuff.parent = root;
  const place = (parent, x, z, yaw) => {
    const holder = new TransformNode("piece", scene);
    holder.parent = parent;
    const w = room.toW(x, z);
    holder.position.set(w.x, FLOOR_TOP, w.y);
    holder.rotation.y = room.rotY + yaw;
    return holder;
  };
  for (const { kind, x, z, yaw, y, opts } of dress) PIECES[kind](kit(scene, place(stuff, x, z, yaw)), scene, y, opts);
  curtains(scene, stuff, room);
  merge(scene, stuff);

  const packed = new TransformNode("movingBoxes", scene);
  packed.parent = root;
  const solids = new TransformNode("movingBoxSolids", scene);
  solids.parent = root;
  for (const b of boxes) {
    movingBox(scene, place(packed, b.x, b.z, b.yaw), b);
    if (b.y === 0) blockWalker(scene, solids, "box", b.size, room.toW(b.x, b.z), room.rotY + b.yaw);
  }
  merge(scene, packed);
  let shown = true;
  return {
    root,
    showBoxes(on) {
      if (on === shown) return;
      shown = on;
      packed.setEnabled(on);
      for (const m of solids.getChildMeshes()) m.checkCollisions = on;
    },
  };
}
