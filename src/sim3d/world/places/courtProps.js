// courtProps.js: the props of the basketball court and its yard (./court.js), in code at real size.
// Each builder makes one node, its origin on the ground at the middle of the item's footprint, in
// the item's own frame (x and z are the footprint's w and d; a seat faces +z). Boxes of one color
// are merged, so a prop is a mesh or two.
import { MeshBuilder, Mesh, TransformNode, Vector3 } from "@babylonjs/core";

const METAL = "#A9AEB2", WHITE = "#EDEDE8", WOOD = "#8A6A48", IRON = "#2B2F33";

/** Collects a prop's parts and merges them by color. */
function kit(scene, mat, parent, name) {
  const root = new TransformNode(name, scene), parts = new Map();
  root.parent = parent;
  const put = (m, hex, layer = 0) => { const k = `${hex}|${layer}`; (parts.get(k) ?? parts.set(k, []).get(k)).push(m); return m; };
  return {
    root, put,
    box(w, h, d, x, y, z, hex, { rx = 0, ry = 0, layer = 0 } = {}) {
      const m = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
      return put(m, hex, layer);
    },
    done() {
      const out = [];
      for (const [k, list] of parts) {
        const [hex, layer] = k.split("|"), m = Mesh.MergeMeshes(list, true, true);
        m.name = name; m.material = mat(hex, Number(layer)); m.parent = root; m.isPickable = false;
        out.push(m);
      }
      return out;
    },
  };
}

/** A painted half court: baseline at +x, 50 ft wide along z. Lines 2 in (0.05 m). */
function halfCourt(scene, mat, parent, it) {
  const k = kit(scene, mat, parent, "halfCourt"), L = 0.05, hx = it.w / 2, hz = it.d / 2;
  const flat = (x, z, w, d, hex, layer, y) => k.box(w, 0.002, d, x, y, z, hex, { layer });
  const line = (x, z, w, d) => flat(x, z, w, d, WHITE, 4, 0.011);
  flat(0, 0, it.w, it.d, "#2F5445", 2, 0.007);
  // The key, 12 ft wide, its free-throw line 5.79 m from the baseline.
  const KEY = 3.66, FT = 5.79, RING = 1.6, R3 = 6.02;
  flat(hx - FT / 2, 0, FT, KEY, "#7E3828", 3, 0.009);
  line(hx - L / 2, 0, L, it.d); line(-hx + L / 2, 0, L, it.d);
  for (const s of [1, -1]) {
    line(0, s * (hz - L / 2), it.w, L);
    line(hx - FT / 2, s * KEY / 2, FT, L);
    line(hx - RING / 2, s * R3, RING, L);
  }
  line(hx - FT, 0, L, KEY);
  const arc = (cx, r, from, to, n) => {
    for (let i = 0; i < n; i++) {
      const a = from + ((to - from) * (i + 0.5)) / n, len = (Math.abs(to - from) * r) / n + 0.02;
      k.box(L, 0.002, len, cx - Math.cos(a) * r, 0.011, Math.sin(a) * r, WHITE, { ry: a, layer: 4 });
    }
  };
  arc(hx - RING, R3, -Math.PI / 2, Math.PI / 2, 32);
  arc(hx - FT, KEY / 2, -Math.PI / 2, Math.PI / 2, 14);
  k.done();
  return k.root;
}

/** A pole, a backboard (1.83 by 1.07 m) and a rim at 3.05 m, reaching out toward -x. */
function hoop(scene, mat, parent) {
  // The pole stands 0.65 m behind the baseline; the board's face is 1.22 m inside it.
  const k = kit(scene, mat, parent, "hoop"), face = -0.65 - 1.22, ring = -0.65 - 1.6;
  const pole = MeshBuilder.CreateCylinder("hoop", { diameter: 0.14, height: 3.3, tessellation: 10 }, scene);
  pole.position.y = 1.65; k.put(pole, METAL);
  k.box(-face, 0.1, 0.1, face / 2, 3.25, 0, METAL);
  k.box(0.04, 1.07, 1.83, face, 3.44, 0, WHITE);
  // The painted square and the board's edge.
  for (const [h, d, y, z] of [[0.05, 0.61, 3.55, 0], [0.05, 0.61, 3.1, 0], [0.45, 0.05, 3.32, 0.28], [0.45, 0.05, 3.32, -0.28]]) k.box(0.01, h, d, face - 0.024, y, z, "#B4452F");
  k.box(0.16, 0.04, 0.12, face - 0.08, 3.04, 0, "#C9502B");
  const rim = MeshBuilder.CreateTorus("hoop", { diameter: 0.457, thickness: 0.018, tessellation: 20 }, scene);
  rim.position.set(ring, 3.05, 0); k.put(rim, "#C9502B");
  // A net of twelve cords, drawn in toward the bottom.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, at = (r, y) => new Vector3(ring + Math.cos(a) * r, y, Math.sin(a) * r);
    k.put(MeshBuilder.CreateTube("hoop", { path: [at(0.228, 3.05), at(0.17, 2.83), at(0.14, 2.62)], radius: 0.006, tessellation: 4 }, scene), WHITE);
  }
  k.done();
  return k.root;
}

/** Chain link along z: posts and rails, with the mesh as one see-through panel. */
function fence(scene, mat, parent, it) {
  const k = kit(scene, mat, parent, "fence"), n = Math.round(it.d / 3);
  for (let i = 0; i <= n; i++) k.box(0.06, it.h, 0.06, 0, it.h / 2, -it.d / 2 + (it.d * i) / n, METAL);
  for (const y of [0.06, it.h - 0.03]) k.box(0.045, 0.045, it.d, 0, y, 0, METAL);
  k.done();
  const web = MeshBuilder.CreateBox("fenceWeb", { width: 0.01, height: it.h - 0.1, depth: it.d }, scene);
  web.position.y = it.h / 2; web.parent = k.root; web.isPickable = false;
  web.material = mat("#9AA1A6").clone("place_fenceWeb");
  web.material.alpha = 0.3;
  return k.root;
}

/** Aluminum bleachers, three rows facing +z. The front seat is at 0.43 m. */
function bleachers(scene, mat, parent, it) {
  const k = kit(scene, mat, parent, "bleachers"), front = it.d / 2 - 0.18;
  for (let i = 0; i < 3; i++) {
    const z = front - i * 0.61, seat = 0.43 + i * 0.3;
    k.box(it.w, 0.04, 0.25, 0, seat - 0.02, z, "#C3C8CB");
    if (i) k.box(it.w, 0.04, 0.25, 0, seat - 0.41, z + 0.33, "#C3C8CB");
  }
  for (const x of [-it.w / 2 + 0.3, 0, it.w / 2 - 0.3]) {
    for (let i = 0; i < 3; i++) k.box(0.05, 0.39 + i * 0.3, 0.05, x, (0.39 + i * 0.3) / 2, front - i * 0.61, "#7E858A");
    k.box(0.05, 0.05, 1.35, x, 0.05, front - 0.6, "#7E858A");
    k.box(0.05, 0.05, 1.36, x, 0.67, front - 0.61, "#7E858A", { rx: Math.atan2(0.3, 0.61) });
  }
  k.done();
  return k.root;
}

/** A slatted park bench facing +z, seat at 0.45 m. */
function parkBench(scene, mat, parent, it) {
  const k = kit(scene, mat, parent, "parkBench");
  for (const z of [-0.12, 0.01, 0.14]) k.box(it.w, 0.035, 0.115, 0, 0.4325, z, WOOD);
  for (const y of [0.6, 0.73]) k.box(it.w, 0.1, 0.03, 0, y, -0.2 - (y - 0.6) * 0.2, WOOD, { rx: -0.2 });
  for (const x of [-it.w / 2 + 0.2, it.w / 2 - 0.2]) {
    k.box(0.05, 0.42, 0.05, x, 0.21, 0.17, IRON); k.box(0.05, 0.84, 0.05, x, 0.42, -0.24, IRON);
    k.box(0.05, 0.04, 0.46, x, 0.4, -0.03, IRON);
  }
  k.done();
  return k.root;
}

/** A small street tree, as the city's parks draw them. */
function tree(scene, mat, parent, it) {
  const k = kit(scene, mat, parent, "courtTree");
  const trunk = MeshBuilder.CreateCylinder("courtTree", { diameterBottom: 0.3, diameterTop: 0.2, height: it.h, tessellation: 7 }, scene);
  trunk.position.y = it.h / 2; k.put(trunk, "#6B4F38");
  for (const [x, y, z, r] of [[0, 1.0, 0, 1.45], [0.8, 0.5, 0.5, 1.0], [-0.7, 0.6, -0.6, 1.05]]) {
    const crown = MeshBuilder.CreateIcoSphere("courtTree", { radius: r, subdivisions: 2 }, scene);
    crown.position.set(x, it.h + y, z); k.put(crown, it.color);
  }
  k.box(1.3, 0.012, 1.3, 0, 0.006, 0, "#6A5A45", { layer: 2 });
  k.done();
  return k.root;
}

function ball(scene, mat, parent, it) {
  const m = MeshBuilder.CreateSphere("ball", { diameter: it.w, segments: 12 }, scene), root = new TransformNode("ball", scene);
  m.position.y = it.w / 2; m.parent = root; m.material = mat("#C4682F"); m.isPickable = false;
  root.parent = parent;
  return root;
}

export const COURT_PROPS = { halfCourt, hoop, fence, bleachers, parkBench, tree, ball };
