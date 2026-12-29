// yardProps.js: things that stand in a work yard, built from plain shapes at real size. Every piece
// of one color is merged, so a prop is a mesh or two per color. Used by ./placeScene.js for an item
// with `prop`: local +x and +z are the item's own, y = 0 is the ground.
//
// Dimensions: pallet 1.22 by 1.02 by 0.144 m (the 48 by 40 in GMA pallet) [E]; tires 0.81 m across
// (225/70R19.5, the size on a medium box truck) [E]; box truck 6.9 m long, 2.4 m wide, 3.2 m high,
// a 16 ft body [A]; steel beam 0.31 m deep with 0.2 m flanges (W12x40) [E]; drum 0.58 by 0.88 m
// (55 US gal) [E]; portable generator 0.7 by 0.55 by 0.6 m [A].
import { Mesh, MeshBuilder, TransformNode } from "@babylonjs/core";

const WOOD = "#B08D5E", STEEL = "#8C4B36", DARK = "#1F2226", METAL = "#9AA0A6";

/** Collects shapes by color, then merges each color into one mesh under a node. */
export function kit(scene, mat, parent, name) {
  const root = new TransformNode(name, scene), by = new Map();
  root.parent = parent;
  const put = (m, hex, x, y, z) => { m.position.set(x, y, z); (by.get(hex) ?? by.set(hex, []).get(hex)).push(m); return m; };
  return {
    /** A box by its middle (x, z), the height of its underside and its size. */
    box: (hex, x, y, z, w, h, d) => put(MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene), hex, x, y + h / 2, z),
    /** A cylinder about the axis given, by its middle. */
    round: (hex, x, y, z, dia, len, axis = "y") => {
      const m = put(MeshBuilder.CreateCylinder(name, { diameter: dia, height: len, tessellation: 20 }, scene), hex, x, y, z);
      if (axis === "x") m.rotation.z = Math.PI / 2;
      if (axis === "z") m.rotation.x = Math.PI / 2;
      return m;
    },
    done() {
      for (const [hex, list] of by) {
        const m = Mesh.MergeMeshes(list, true, true);
        m.name = name; m.parent = root; m.material = mat(hex); m.isPickable = false;
      }
      return root;
    },
  };
}

/** `n` pallets in a stack, with a wrapped load on top when `load` gives its height. */
function pallets(scene, mat, parent, { n = 1, load = 0 }) {
  const k = kit(scene, mat, parent, "pallets"), L = 1.22, W = 1.02;
  for (let i = 0; i < n; i++) {
    const y = i * 0.144;
    for (const z of [-0.45, -0.225, 0, 0.225, 0.45]) k.box(WOOD, 0, y + 0.126, z, L, 0.018, 0.12);
    for (const z of [-0.45, 0, 0.45]) k.box(WOOD, 0, y, z, L, 0.018, 0.12);
    for (const x of [-0.59, 0, 0.59]) k.box("#94744A", x, y + 0.018, 0, 0.038, 0.108, W);
  }
  if (load) {
    const y = n * 0.144, rows = Math.max(1, Math.round(load / 0.4)), h = load / rows;
    for (let r = 0; r < rows; r++) for (const x of [-0.29, 0.29]) for (const z of [-0.24, 0.24]) k.box(r % 2 ? "#B9925F" : "#C39C69", x, y + r * h, z, 0.565, h - 0.012, 0.465);
  }
  return k.done();
}

/** A 16 ft box truck, its back at -x and its cab at +x. */
function boxTruck(scene, mat, parent) {
  const k = kit(scene, mat, parent, "boxTruck"), R = 0.405;
  k.box("#B9BCBB", -1.0, 0.95, 0, 4.9, 2.25, 2.4);                 // cargo body
  k.box(METAL, -1.0, 0.86, 0, 4.9, 0.09, 2.4);                     // its floor frame
  k.box("#A4A8A8", -3.46, 1.0, 0, 0.03, 2.1, 2.1);                 // roll-up back door
  for (const z of [-0.42, 0.42]) k.box(DARK, 0, 0.55, z, 6.5, 0.2, 0.08); // frame rails
  k.box(DARK, -3.4, 0.45, 0, 0.1, 0.12, 2.2);                      // back bumper
  k.box("#234766", 2.45, 0.5, 0, 1.7, 0.9, 2.05);                  // cab, below the glass
  k.box("#234766", 2.3, 1.4, 0, 1.4, 0.85, 1.95);                  // and above it
  k.box("#27333D", 3.01, 1.45, 0, 0.03, 0.65, 1.75);               // windshield
  for (const z of [-0.98, 0.98]) k.box("#27333D", 2.45, 1.45, z, 0.8, 0.55, 0.04);
  k.box(DARK, 3.36, 0.42, 0, 0.14, 0.25, 2.1);                     // front bumper
  for (const z of [-0.8, 0.8]) k.box("#F1EFD8", 3.31, 0.78, z, 0.03, 0.16, 0.26);
  for (const s of [-1, 1]) {
    k.box(DARK, 2.4, 0.5, s * 1.03, 1.0, 0.42, 0.03);              // front wheel arch
    k.round(DARK, 2.4, R, s * 1.04, R * 2, 0.24, "z");
    k.round(METAL, 2.4, R, s * 1.04, 0.5, 0.26, "z");
    k.round(DARK, -2.0, R, s * 0.93, R * 2, 0.5, "z");             // twin back wheels
    k.round(METAL, -2.0, R, s * 0.93, 0.5, 0.52, "z");
    k.box("#C9302C", -3.47, 0.98, s * 1.1, 0.04, 0.12, 0.12);
  }
  return k.done();
}

/** An I-beam along z, `d` long, resting at both ends on the cribbing the rescue crew put under it. */
function girder(scene, mat, parent, { d = 4.5, rest = 0.2 }) {
  const k = kit(scene, mat, parent, "girder"), H = 0.31, W = 0.2, T = 0.013;
  k.box(STEEL, 0, rest, 0, W, T, d);
  k.box(STEEL, 0, rest + H - T, 0, W, T, d);
  k.box(STEEL, 0, rest, 0, 0.01, H, d);
  for (const s of [-1, 1]) {
    const z = s * (d / 2 - 0.45), h = rest / 2;
    for (const o of [-0.16, 0.16]) { k.box(WOOD, 0, 0, z + o, 0.6, h, 0.14); k.box(WOOD, o, h, z, 0.14, h, 0.6); }
  }
  return k.done();
}

/** An open-frame portable generator, its pull start on +z. */
function generator(scene, mat, parent) {
  const k = kit(scene, mat, parent, "generator");
  for (const x of [-0.32, 0.32]) for (const z of [-0.23, 0.23]) k.box(DARK, x, 0.04, z, 0.03, 0.53, 0.03);
  for (const y of [0.1, 0.55]) {
    for (const z of [-0.23, 0.23]) k.box(DARK, 0, y, z, 0.67, 0.03, 0.03);
    for (const x of [-0.32, 0.32]) k.box(DARK, x, y, 0, 0.03, 0.03, 0.49);
  }
  k.box("#C23B2E", 0, 0.43, 0, 0.56, 0.13, 0.4);                   // fuel tank
  k.box("#3A3F45", -0.12, 0.13, 0, 0.32, 0.29, 0.32);              // engine
  k.round(METAL, 0.17, 0.27, 0, 0.24, 0.26, "x");                  // alternator
  k.round("#5A5E63", -0.12, 0.27, 0.18, 0.2, 0.05, "z");           // recoil cover
  k.box(METAL, -0.3, 0.3, -0.08, 0.05, 0.12, 0.2);                 // muffler
  for (const z of [-0.2, 0.2]) k.round(DARK, -0.28, 0.1, z * 1.4, 0.2, 0.06, "z");
  return k.done();
}

/** A closed-head 55 gallon drum with a label. */
function drum(scene, mat, parent, { color }) {
  color ??= "#2C5E8F";
  const k = kit(scene, mat, parent, "drum");
  k.round(color, 0, 0.44, 0, 0.57, 0.88);
  for (const y of [0.02, 0.3, 0.58, 0.87]) k.round(color, 0, y, 0, 0.59, 0.03);
  k.box("#EDE9DC", 0, 0.36, 0.275, 0.3, 0.2, 0.03);
  k.box("#D9A21B", 0, 0.5, 0.277, 0.3, 0.05, 0.03);
  return k.done();
}

/** Concrete steps climbing toward +z, with a rail on the open (+x) side. */
function steps(scene, mat, parent, { w, d, h }) {
  const k = kit(scene, mat, parent, "steps"), n = Math.round(h / 0.2), run = d / (n - 1);
  for (let i = 0; i < n - 1; i++) k.box("#7C7A74", 0, 0, -d / 2 + (i + 0.5) * run, w, (i + 1) * h / n, run);
  for (const i of [0, n - 2]) k.box("#D9B32B", w / 2 - 0.04, (i + 1) * h / n, -d / 2 + (i + 0.5) * run, 0.04, 0.9, 0.04);
  const rise = (n - 2) * h / n, len = Math.hypot(rise, (n - 2) * run);
  k.box("#D9B32B", w / 2 - 0.04, h / 2 + 0.9 - 0.02, 0, 0.04, 0.04, len).rotation.x = -Math.atan2(rise, (n - 2) * run);
  return k.done();
}

/** A ground-level roll-up garage door on the wall at -x, open a crack at the bottom. */
function garageDoor(scene, mat, parent, { w, d, h }) {
  const k = kit(scene, mat, parent, "garageDoor");
  k.box("#15171A", -w / 2 + 0.02, 0, 0, 0.02, h, d);
  for (let y = 0.25; y < h - 0.1; y += 0.5) k.box("#9B9F9F", -w / 2 + 0.05, y, 0, 0.03, Math.min(0.49, h - y), d);
  for (const s of [-1, 1]) k.box("#5B6066", 0, 0, s * (d / 2 + 0.06), w, h, 0.12);
  k.box("#5B6066", 0, h, 0, w, 0.12, d + 0.24);
  return k.done();
}

export const YARD_PROPS = { pallets, boxTruck, girder, generator, drum, steps, garageDoor };
