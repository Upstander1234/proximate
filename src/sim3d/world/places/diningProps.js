// diningProps.js: the furniture of a sit-down restaurant, built from plain shapes at real size and
// merged by color (./yardProps.js kit). Used by ./placeScene.js for an item with `prop`: local +x
// and +z are the item's own, y = 0 is what it stands on, and a chair faces +z.
//
// Dimensions: dining table 0.75 m high (30 in) and chair seat 0.45 m (18 in) [A]; bar 1.07 m (42 in)
// with a 0.76 m (30 in) stool seat and its foot ring at 0.3 m [A]; booth bench seat 0.45 m, back
// 1.1 m [A]; dinner plate 0.27 m, tumbler 0.08 by 0.14 m [E]; host stand 1.1 m [A].
import { TransformNode } from "@babylonjs/core";
import { kit } from "./yardProps.js";

const WOOD = "#7A4A28", DARKWOOD = "#4E301B", TOP = "#A9733F", VINYL = "#8E2F33", CHROME = "#B9BEC2",
  DARK = "#24262A", PLATE = "#F1EFE8", GLASS = "#BFD8E6", FOOD = "#B9803F", GREENS = "#5E7F3A", NAPKIN = "#E7DFC9";

/** One setting on a table at (x, z): a plate, what is on it, a tumbler and a folded napkin. */
function setting(k, x, z, y, food) {
  k.round(PLATE, x, y + 0.008, z, 0.27, 0.016);
  if (food) {
    k.round(FOOD, x - 0.04, y + 0.03, z, 0.11, 0.03);
    k.round(GREENS, x + 0.06, y + 0.028, z + 0.03, 0.07, 0.025);
  }
  k.round(GLASS, x + 0.17, y + 0.07, z - 0.1, 0.075, 0.14);
  k.box(NAPKIN, x - 0.19, y, z, 0.07, 0.006, 0.17);
}

/** A square table on a pedestal. `places`: [[x, z]] settings; `meal`: half-eaten food on them. */
function diningTable(scene, mat, parent, { w = 0.9, d = 0.9, places = [], meal = true }) {
  const k = kit(scene, mat, parent, "diningTable");
  k.box(TOP, 0, 0.715, 0, w, 0.035, d);
  k.box(DARKWOOD, 0, 0.69, 0, w - 0.08, 0.025, d - 0.08);
  k.round(DARK, 0, 0.36, 0, 0.09, 0.66);
  k.round(DARK, 0, 0.012, 0, 0.55, 0.024);
  for (const [x, z] of places) setting(k, x, z, 0.75, meal);
  k.round(CHROME, 0.05, 0.81, -0.03, 0.045, 0.12);   // shaker
  k.round(PLATE, -0.04, 0.805, -0.03, 0.045, 0.11);
  return k.done();
}

function chairShapes(k) {
  for (const x of [-0.19, 0.19]) {
    k.box(WOOD, x, 0, 0.18, 0.04, 0.43, 0.04);
    k.box(WOOD, x, 0, -0.19, 0.04, 0.9, 0.04);        // back post
    k.box(DARKWOOD, x, 0.16, 0, 0.025, 0.025, 0.34);  // stretcher
  }
  k.box(WOOD, 0, 0.415, 0, 0.44, 0.035, 0.43);
  for (const y of [0.62, 0.8]) k.box(DARKWOOD, 0, y, -0.19, 0.36, 0.08, 0.025);
}

/** A wooden dining chair; `fallen` lies it on its back where it was pushed over. */
function diningChair(scene, mat, parent, { fallen = false }) {
  const k = kit(scene, mat, parent, "diningChair");
  chairShapes(k);
  const root = k.done();
  if (!fallen) return root;
  const tip = new TransformNode("fallenChair", scene);
  tip.parent = parent;
  root.parent = tip;
  root.rotation.x = -Math.PI / 2;
  root.position.y = 0.21;       // resting on the backs of its posts
  return tip;
}

/** A booth along a wall at -z: two benches facing each other along x, the table between them. */
function booth(scene, mat, parent) {
  const k = kit(scene, mat, parent, "booth"), D = 1.2;
  for (const s of [-1, 1]) {
    k.box(DARKWOOD, s * 0.65, 0, 0, 0.5, 0.33, D);                // bench base
    k.box(VINYL, s * 0.63, 0.33, 0, 0.5, 0.12, D);                // cushion
    k.box(VINYL, s * 0.855, 0.45, 0, 0.11, 0.62, D);              // back
    k.box(DARKWOOD, s * 0.855, 1.07, 0, 0.14, 0.04, D);           // cap rail
    for (const z of [-0.2, 0.2]) k.box("#7C272B", s * 0.79, 0.5, z, 0.025, 0.52, 0.015); // seams
    setting(k, s * 0.19, 0.1, 0.75, true);
  }
  k.box(TOP, 0, 0.715, 0, 0.72, 0.035, D - 0.05);
  k.round(CHROME, 0, 0.36, 0, 0.08, 0.7);
  k.round(DARK, 0, 0.012, 0, 0.45, 0.024);
  k.round("#A8322C", 0.05, 0.84, -0.45, 0.06, 0.18);             // ketchup
  k.round("#D6A62E", -0.05, 0.83, -0.45, 0.055, 0.16);           // mustard
  return k.done();
}

/** A bar stool: a round vinyl seat on a chrome post with a foot ring. */
function barStool(scene, mat, parent) {
  const k = kit(scene, mat, parent, "barStool");
  k.round(VINYL, 0, 0.725, 0, 0.36, 0.07);
  k.round(CHROME, 0, 0.685, 0, 0.32, 0.015);
  k.round(CHROME, 0, 0.35, 0, 0.07, 0.68);
  k.round(CHROME, 0, 0.012, 0, 0.44, 0.024);
  for (const s of [-1, 1]) {
    k.box(CHROME, s * 0.17, 0.29, 0, 0.025, 0.025, 0.36);
    k.box(CHROME, 0, 0.29, s * 0.17, 0.36, 0.025, 0.025);
  }
  return k.done();
}

/** A bar `len` m long along x, its stools on the -z side. */
function barCounter(scene, mat, parent, { len = 5 }) {
  const k = kit(scene, mat, parent, "barCounter");
  k.box(WOOD, 0, 0, 0.04, len, 1.02, 0.46);
  for (let x = -len / 2 + 0.3; x < len / 2; x += 0.6) k.box(DARKWOOD, x, 0.18, -0.2, 0.46, 0.68, 0.02); // front panels
  k.box(DARKWOOD, 0, 1.02, -0.02, len + 0.08, 0.05, 0.64);   // top
  k.box(CHROME, 0, 0.17, -0.27, len, 0.04, 0.04);            // foot rail
  for (let x = -len / 2 + 0.45; x < len / 2 - 0.3; x += 1.1) {
    k.round(GLASS, x, 1.145, -0.1, 0.075, 0.15);
    k.round(PLATE, x + 0.3, 1.074, -0.12, 0.1, 0.008);
  }
  k.box(DARK, len / 2 - 0.35, 1.07, 0.1, 0.36, 0.16, 0.3);   // register
  k.box("#3A7CA5", len / 2 - 0.35, 1.23, 0.12, 0.3, 0.2, 0.03);
  return k.done();
}

/** The back bar against a wall at +z: cabinets, two shelves of bottles, a mirror between. */
function backBar(scene, mat, parent, { len = 5 }) {
  const k = kit(scene, mat, parent, "backBar"), STOCK = ["#2E5D3A", "#8A5A2B", GLASS, "#6B1F24", "#D9C27A"];
  k.box(DARKWOOD, 0, 0, 0, len, 0.9, 0.45);
  k.box(TOP, 0, 0.9, -0.01, len, 0.04, 0.48);
  k.box("#9DAEB6", 0, 0.98, 0.21, len - 0.2, 1.0, 0.02);
  let n = 0;
  for (const y of [1.28, 1.66]) {
    k.box(WOOD, 0, y, 0.1, len - 0.2, 0.03, 0.22);
    for (let x = -len / 2 + 0.22; x < len / 2 - 0.2; x += 0.16) {
      const c = STOCK[(n += 3) % STOCK.length], h = n % 2 ? 0.24 : 0.2;
      k.round(c, x, y + 0.03 + h / 2, 0.1, 0.075, h);
      k.round(c, x, y + 0.03 + h + 0.04, 0.1, 0.03, 0.08);
    }
  }
  k.round(CHROME, -len / 4, 1.15, -0.05, 0.22, 0.42);        // coffee urn
  return k.done();
}

/** The host's stand inside the door, with menus on it. */
function hostStand(scene, mat, parent) {
  const k = kit(scene, mat, parent, "hostStand");
  k.box(DARKWOOD, 0, 0, 0, 0.45, 1.05, 0.55);
  k.box(TOP, 0, 1.05, 0, 0.52, 0.05, 0.62);
  for (const i of [0, 1, 2]) k.box(i % 2 ? PLATE : VINYL, 0.02, 1.1 + i * 0.012, -0.12, 0.24, 0.012, 0.34);
  k.box(DARK, -0.05, 1.1, 0.18, 0.18, 0.03, 0.12);
  return k.done();
}

/** A hanging lamp: the shade's rim at y = 0, its cord up `drop` m to the ceiling. */
function pendant(scene, mat, parent, { drop = 0.6 }) {
  const k = kit(scene, mat, parent, "pendant");
  k.round("#2F4A42", 0, 0.09, 0, 0.36, 0.14);
  k.round("#2F4A42", 0, 0.19, 0, 0.14, 0.06);
  k.round("#F6D7A0", 0, 0.012, 0, 0.3, 0.02);
  k.round(DARK, 0, (drop + 0.2) / 2, 0, 0.012, drop - 0.2);
  return k.done();
}

export const DINING_PROPS = { diningTable, diningChair, booth, barStool, barCounter, backBar, hostStand, pendant };
