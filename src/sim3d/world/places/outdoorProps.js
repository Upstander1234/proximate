// outdoorProps.js: things that stand around an outdoor call (./placeScene.js PROPS), at real size.
// Each is a box model merged to one mesh per color. Local +z is the way the piece faces, base at 0.
import { Mesh, MeshBuilder, StandardMaterial, Color3, TransformNode, VertexData } from "@babylonjs/core";
import { loadCarMesh } from "../../traffic/carModels.js";

/** pieces: [w, h, d, x, y, z, color, { rx, ry, rz }] boxes, or { cyl: [top, bottom, height, x, y, z], color }. */
function build(scene, mat, parent, name, pieces) {
  const root = new TransformNode(name, scene), by = new Map();
  root.parent = parent;
  for (const p of pieces) {
    let m, color;
    if (p.cyl) {
      const [diameterTop, diameterBottom, height, x, y, z] = p.cyl;
      m = MeshBuilder.CreateCylinder(name, { diameterTop, diameterBottom, height, tessellation: 12 }, scene);
      m.position.set(x, y, z); color = p.color;
    } else {
      const [width, height, depth, x, y, z, c, { rx = 0, ry = 0, rz = 0 } = {}] = p;
      m = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz); color = c;
    }
    if (!by.has(color)) by.set(color, []);
    by.get(color).push(m);
  }
  for (const [color, list] of by) {
    const m = list.length > 1 ? Mesh.MergeMeshes(list, true) : list[0];
    m.parent = root; m.material = mat(color); m.isPickable = false;
  }
  return root;
}

const WHITE = "#E8E6DF", STEEL = "#A9AFB5", DARK = "#24272B";

/** A 42 in picket fence, `len` long across the way it faces. [A] */
function picketFence(scene, mat, parent, { len = 4 }) {
  const out = [], posts = Math.max(1, Math.round(len / 2.4)), n = Math.round(len / 0.14);
  for (let i = 0; i <= posts; i++) out.push([0.09, 1.1, 0.09, -len / 2 + (i * len) / posts, 0.55, -0.05, WHITE]);
  for (const y of [0.25, 0.85]) out.push([len, 0.09, 0.035, 0, y, -0.02, WHITE]);
  for (let i = 0; i < n; i++) out.push([0.075, 1.0, 0.02, -len / 2 + ((i + 0.5) * len) / n, 0.55, 0.01, WHITE]);
  return build(scene, mat, parent, "picketFence", out);
}

/** A steel crowd-control barrier, 2.3 by 1.1 m, on two flat feet. [A] */
function crowdBarrier(scene, mat, parent) {
  const out = [[2.3, 0.035, 0.035, 0, 1.08, 0, STEEL], [2.3, 0.035, 0.035, 0, 0.2, 0, STEEL]];
  for (const s of [-1, 1]) out.push([0.035, 0.9, 0.035, s * 1.13, 0.64, 0, STEEL], [0.05, 0.02, 0.5, s * 0.8, 0.01, 0, STEEL], [0.03, 0.2, 0.03, s * 0.8, 0.1, 0, STEEL]);
  for (let i = 1; i < 18; i++) out.push([0.014, 0.88, 0.014, -1.13 + (i * 2.26) / 18, 0.64, 0, STEEL]);
  return build(scene, mat, parent, "crowdBarrier", out);
}

const cone = (scene, mat, parent) => build(scene, mat, parent, "cone", [
  [0.36, 0.03, 0.36, 0, 0.015, 0, DARK], { cyl: [0.16, 0.26, 0.32, 0, 0.19, 0], color: "#E0601F" },
  { cyl: [0.11, 0.16, 0.15, 0, 0.425, 0], color: "#EDEDE8" }, { cyl: [0.05, 0.11, 0.21, 0, 0.605, 0], color: "#E0601F" }]);

/** A half-liter bottle. */
const waterBottle = (scene, mat, parent) => build(scene, mat, parent, "waterBottle", [
  { cyl: [0.065, 0.065, 0.16, 0, 0.08, 0], color: "#A9CBE0" }, { cyl: [0.028, 0.065, 0.035, 0, 0.177, 0], color: "#A9CBE0" },
  { cyl: [0.03, 0.03, 0.018, 0, 0.203, 0], color: "#2F6FB0" }]);

const shoulderBag = (scene, mat, parent) => build(scene, mat, parent, "shoulderBag", [
  [0.34, 0.24, 0.12, 0, 0.12, 0, "#5B3A29"], [0.35, 0.12, 0.13, 0, 0.19, 0.004, "#6E4833"],
  [0.02, 0.16, 0.02, -0.12, 0.31, 0, "#5B3A29"], [0.02, 0.16, 0.02, 0.12, 0.31, 0, "#5B3A29"], [0.26, 0.02, 0.02, 0, 0.39, 0, "#5B3A29"]]);

/** A leaf rake dropped flat: 1.5 m handle, 0.55 m fan. */
function leafRake(scene, mat, parent) {
  const out = [[0.028, 0.028, 1.5, 0, 0.03, -0.2, "#B58B57"]];
  for (let i = -5; i <= 5; i++) out.push([0.012, 0.008, 0.46, i * 0.027, 0.02, 0.74, "#3E7A46", { ry: i * 0.1 }]);
  out.push([0.36, 0.012, 0.02, 0, 0.024, 0.8, "#3E7A46"]);
  return build(scene, mat, parent, "leafRake", out);
}

/** A paper yard-waste bag, 30 gal: 0.4 by 0.3 by 0.8 m, leaves showing. */
const leafBag = (scene, mat, parent) => build(scene, mat, parent, "leafBag", [
  [0.4, 0.8, 0.3, 0, 0.4, 0, "#B08D5E"], [0.36, 0.08, 0.26, 0, 0.82, 0, "#6B7A35"], [0.2, 0.08, 0.18, 0.04, 0.87, 0.02, "#8A6A2C"]]);

/** The street's own pickup (public/models/vehicles) at the curb with its hood up. */
async function stalledPickup(scene, mat, parent) {
  const root = build(scene, mat, parent, "stalledPickup", HOOD);
  await loadCarMesh(scene, "truck", "stalledPickupBody", root);
  return root;
}
const HOOD = [[1.5, 0.04, 1.0, 0, 1.55, 1.45, "#2BA57C", { rx: -0.95 }], [0.02, 0.75, 0.02, 0.6, 1.4, 1.75, DARK, { rx: 0.1 }], [1.4, 0.02, 0.85, 0, 1.13, 1.75, DARK]];

/**
 * A foil rescue blanket round the back and shoulders of someone sitting, open in front. Worn: it
 * hangs from their spine joint, in the rig's own frame (+z forward).
 */
export function foilBlanket(scene, spine) {
  // [height over the spine joint, half width, depth behind, depth in front, how far round (rad from the back)]
  const rows = [[0.43, 0.1, 0.1, 0.08, 2.3], [0.37, 0.21, 0.14, 0.12, 2.35], [0.28, 0.29, 0.18, 0.17, 2.3], [0.1, 0.32, 0.21, 0.24, 2.1], [-0.08, 0.35, 0.25, 0.3, 1.95], [-0.2, 0.38, 0.29, 0.33, 1.9]];
  const COLS = 32, FINE = 3, positions = [], indices = [], normals = [], colors = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  const last = (rows.length - 1) * FINE;
  for (let r = 0; r <= last; r++) {
    const i = Math.min(rows.length - 2, Math.floor(r / FINE)), t = r / FINE - i;
    const [y, w, back, front, round] = rows[i].map((v, k) => v + (rows[i + 1][k] - v) * t);
    for (let c = 0; c <= COLS; c++) {
      // Long folds that deepen toward the hem, and small creases all over.
      const a = -round + (2 * round * c) / COLS, k = 1 + 0.05 * Math.sin(c * 1.6) * (r / last + 0.2) + 0.05 * rnd(), z = -Math.cos(a), shade = 1 + 0.5 * rnd();
      positions.push(Math.sin(a) * w * k, y + 0.02 * rnd(), z * (z < 0 ? back : front) * k);
      colors.push(shade, shade, shade, 1);
    }
  }
  for (let r = 0; r < last; r++) for (let c = 0; c < COLS; c++) {
    const a = r * (COLS + 1) + c, b = a + COLS + 1;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  VertexData.ComputeNormals(positions, indices, normals);
  const m = new Mesh("foilBlanket", scene), vd = new VertexData();
  Object.assign(vd, { positions, indices, normals, colors });
  vd.applyToMesh(m);
  m.convertToFlatShadedMesh(); // creased, as foil is
  const s = new StandardMaterial("foilBlanket", scene);
  s.diffuseColor = new Color3(0.82, 0.85, 0.9); s.specularColor = new Color3(1, 1, 0.95); s.specularPower = 12;
  s.emissiveColor = new Color3(0.1, 0.11, 0.13);
  s.backFaceCulling = false; s.twoSidedLighting = true;
  m.material = s; m.parent = spine; m.isPickable = false;
  return m;
}

/** A team's 2.4 m pop-up canopy: four legs and a flat roof at 2.1 m. */
const popUpCanopy = (scene, mat, parent) => build(scene, mat, parent, "popUpCanopy", [
  ...[[-1.18, -1.18], [-1.18, 1.18], [1.18, -1.18], [1.18, 1.18]].map(([x, z]) => [0.035, 2.1, 0.035, x, 1.05, z, "#8E9499"]),
  [2.45, 0.05, 2.45, 0, 2.12, 0, "#1F4E8C"], [2.45, 0.22, 0.02, 0, 2.0, 1.215, "#1F4E8C"], [2.45, 0.22, 0.02, 0, 2.0, -1.215, "#1F4E8C"],
  [0.02, 0.22, 2.45, 1.215, 2.0, 0, "#1F4E8C"], [0.02, 0.22, 2.45, -1.215, 2.0, 0, "#1F4E8C"]]);

export const OUTDOOR_PROPS = { popUpCanopy, picketFence, crowdBarrier, cone, waterBottle, shoulderBag, leafRake, leafBag, stalledPickup };
