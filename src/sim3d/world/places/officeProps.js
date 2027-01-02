// officeProps.js: the furniture of a small office and its break room, built from plain shapes at
// real size and merged by color (./yardProps.js kit). Used by ./placeScene.js for an item with
// `prop`: local +x and +z are the item's own, y = 0 is what it stands on, and a chair or anything
// with a front faces +z.
//
// Dimensions: desk 1.4 by 0.7 m, 0.74 m high; task chair seat 0.47 m on a 0.6 m five-arm base;
// desk partition 1.2 m; 24 in monitor 0.54 by 0.32 m; kitchenette counter 0.9 m; water cooler
// 1.0 m plus its 5 gallon bottle; vending machine 1.83 by 0.99 by 0.85 m [A]; kidney basin
// 0.25 m long [E].
import { kit } from "./yardProps.js";
import { DESK_HEIGHT_M, CHAIR_SEAT_HEIGHT_M, COUNTER_HEIGHT_M } from "../dimensions.js";

const LAMINATE = "#C9B08A", STEEL = "#8C9298", DARK = "#24262A", FABRIC = "#3F5568", PAPER = "#F4F2EA",
  SCREEN = "#2D4A63", WHITE = "#E4E6E2", PANEL = "#7E8B93", BLOOD = "#5A0C10", BASIN = "#D9D3C4";

/** A desk with a monitor, keyboard, mouse, papers and a mug. The sitter is on its +z side. */
function officeDesk(scene, mat, parent, { seed = 0 }) {
  const k = kit(scene, mat, parent, "officeDesk");
  k.box(LAMINATE, 0, 0.71, 0, 1.4, 0.03, 0.7);
  for (const x of [-0.66, 0.66]) k.box(STEEL, x, 0, 0, 0.04, 0.71, 0.62);
  k.box(STEEL, 0, 0.45, -0.3, 1.28, 0.22, 0.02);             // modesty panel
  k.box(WHITE, 0.48, 0.1, 0.02, 0.32, 0.55, 0.5);            // drawer unit
  for (const y of [0.28, 0.46]) k.box(DARK, 0.48, y, 0.275, 0.12, 0.015, 0.01);
  k.box(DARK, 0, DESK_HEIGHT_M, -0.2, 0.2, 0.012, 0.16);
  k.box(DARK, 0, DESK_HEIGHT_M + 0.012, -0.23, 0.04, 0.16, 0.025);
  k.box(DARK, 0, 0.87, -0.22, 0.56, 0.34, 0.025);
  k.box(SCREEN, 0, 0.885, -0.206, 0.53, 0.31, 0.004);
  k.box(DARK, -0.03, 0.74, 0.14, 0.44, 0.02, 0.14);          // keyboard
  k.box(DARK, 0.28, 0.74, 0.15, 0.065, 0.03, 0.11);          // mouse
  const s = seed % 2 ? 1 : -1;
  k.box(PAPER, -0.45, 0.74, 0.05 * s, 0.21, 0.012, 0.3);
  k.box(PAPER, -0.4, 0.752, 0.12 * s, 0.21, 0.004, 0.3);
  k.round(seed % 3 ? "#A8322C" : "#2F6B4A", 0.5, 0.79, -0.12, 0.085, 0.1);
  return k.done();
}

/** A task chair on a gas lift and five arms. */
function officeChair(scene, mat, parent) {
  const k = kit(scene, mat, parent, "officeChair");
  k.box(FABRIC, 0, CHAIR_SEAT_HEIGHT_M - 0.03, 0, 0.48, 0.07, 0.46);
  k.box(FABRIC, 0, 0.6, -0.23, 0.44, 0.5, 0.06);
  k.box(DARK, 0, 0.45, -0.24, 0.08, 0.2, 0.03);
  k.round(STEEL, 0, 0.26, 0, 0.06, 0.32);
  k.round(DARK, 0, 0.1, 0, 0.1, 0.06);
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5, x = Math.sin(a), z = Math.cos(a);
    k.box(DARK, x * 0.15, 0.08, z * 0.15, 0.04, 0.03, 0.3).rotation.y = a;
    k.round("#111214", x * 0.29, 0.035, z * 0.29, 0.065, 0.05, "x");
  }
  for (const x of [-0.27, 0.27]) {
    k.box(DARK, x, 0.66, -0.02, 0.05, 0.035, 0.28);
    k.box(DARK, x, 0.45, -0.1, 0.025, 0.22, 0.04);
  }
  return k.done();
}

/** A fabric-faced partition `len` m long along x. */
function partition(scene, mat, parent, { len = 1.4 }) {
  const k = kit(scene, mat, parent, "partition");
  k.box(PANEL, 0, 0.08, 0, len, 1.1, 0.05);
  k.box(STEEL, 0, 1.18, 0, len + 0.02, 0.025, 0.07);
  for (const x of [-len / 2 + 0.08, len / 2 - 0.08]) k.box(STEEL, x, 0, 0, 0.05, 0.08, 0.35);
  return k.done();
}

/** A plain rectangular table: the break room's and the meeting room's. */
function officeTable(scene, mat, parent, { w = 0.9, d = 0.9 }) {
  const k = kit(scene, mat, parent, "officeTable");
  k.box(LAMINATE, 0, 0.71, 0, w, 0.03, d);
  for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) for (const z of [-d / 2 + 0.08, d / 2 - 0.08]) k.box(STEEL, x, 0, z, 0.045, 0.71, 0.045);
  k.round(PAPER, -0.1, 0.79, 0.12, 0.08, 0.1);
  k.box("#B9803F", 0.14, 0.74, -0.1, 0.18, 0.05, 0.12);
  return k.done();
}

/** A counter along a wall at -z, with a coffee maker, microwave, sink and cupboards over it. */
function kitchenette(scene, mat, parent, { len = 2.4 }) {
  const k = kit(scene, mat, parent, "kitchenette");
  k.box(WHITE, 0, 0, -0.02, len, 0.86, 0.56);
  k.box("#4A4D52", 0, 0.86, 0, len + 0.02, 0.04, 0.62);
  for (let x = -len / 2 + 0.3; x < len / 2; x += 0.6) {
    k.box(STEEL, x + 0.22, 0.55, 0.262, 0.015, 0.14, 0.012);
    k.box(WHITE, x, 1.45, -0.13, 0.58, 0.7, 0.34);             // wall cupboard
    k.box(STEEL, x + 0.22, 1.52, 0.046, 0.015, 0.14, 0.012);
  }
  k.box(DARK, -len / 2 + 0.3, COUNTER_HEIGHT_M, -0.08, 0.2, 0.36, 0.26);    // coffee maker
  k.round("#3B2314", -len / 2 + 0.3, 0.97, 0.1, 0.13, 0.13);
  k.box(DARK, len / 2 - 0.35, 0.9, -0.05, 0.5, 0.3, 0.36);     // microwave
  k.box(SCREEN, len / 2 - 0.41, 0.93, 0.132, 0.34, 0.22, 0.004);
  k.box(STEEL, 0, 0.9, 0.02, 0.5, 0.006, 0.38);                // sink
  k.box(DARK, 0, 0.907, 0.04, 0.4, 0.002, 0.28);
  k.round(STEEL, 0, 1.0, -0.18, 0.03, 0.2);
  k.box(STEEL, 0, 1.09, -0.11, 0.03, 0.025, 0.16);
  return k.done();
}

function waterCooler(scene, mat, parent) {
  const k = kit(scene, mat, parent, "waterCooler");
  k.box(WHITE, 0, 0, 0, 0.32, 1.0, 0.32);
  k.box(DARK, 0, 0.72, 0.162, 0.2, 0.18, 0.008);
  for (const [x, c] of [[-0.05, "#2B5C8A"], [0.05, "#A8322C"]]) k.box(c, x, 0.84, 0.175, 0.035, 0.045, 0.03);
  k.round("#9CC7DD", 0, 1.19, 0, 0.27, 0.38);
  k.round("#9CC7DD", 0, 1.41, 0, 0.14, 0.06);
  return k.done();
}

function vendingMachine(scene, mat, parent) {
  const k = kit(scene, mat, parent, "vendingMachine"), GOODS = ["#B8403A", "#D9C27A", "#2B5C8A", "#4F7A55"];
  k.box("#2C3A4A", 0, 0, 0, 0.99, 1.83, 0.84);
  k.box("#10161C", -0.12, 0.55, 0.422, 0.64, 1.15, 0.006);
  let n = 0;
  for (let row = 0; row < 5; row++) {
    k.box(STEEL, -0.12, 0.62 + row * 0.21, 0.43, 0.62, 0.012, 0.02);
    for (let x = -0.37; x < 0.16; x += 0.125) k.box(GOODS[(n += 3) % GOODS.length], x, 0.632 + row * 0.21, 0.428, 0.085, 0.13, 0.014);
  }
  k.box(DARK, 0.34, 0.85, 0.425, 0.16, 0.6, 0.012);
  k.box(SCREEN, 0.34, 1.3, 0.433, 0.11, 0.07, 0.004);
  k.box(DARK, -0.12, 0.2, 0.425, 0.6, 0.2, 0.012);
  return k.done();
}

/** The front desk, its raised ledge toward +z (the door side). */
function receptionDesk(scene, mat, parent) {
  const k = kit(scene, mat, parent, "receptionDesk");
  k.box("#6E4A2E", 0, 0, 0.3, 1.8, 1.05, 0.08);
  k.box(LAMINATE, 0, 1.05, 0.28, 1.86, 0.04, 0.24);
  k.box(LAMINATE, 0, 0.71, -0.05, 1.8, 0.03, 0.62);
  for (const x of [-0.88, 0.88]) k.box("#6E4A2E", x, 0, -0.04, 0.04, 1.05, 0.6);
  k.box(DARK, -0.3, 0.74, 0.02, 0.2, 0.012, 0.16);
  k.box(DARK, -0.3, 0.75, 0.04, 0.04, 0.16, 0.025);
  k.box(DARK, -0.3, 0.87, 0.04, 0.5, 0.31, 0.025);
  k.box(DARK, -0.33, 0.74, -0.2, 0.44, 0.02, 0.14);
  k.box(DARK, 0.45, 0.74, -0.1, 0.18, 0.06, 0.22);             // phone
  k.box(PAPER, 0.45, 1.09, 0.28, 0.21, 0.01, 0.3);
  return k.done();
}

/** A kidney basin with blood in it. */
function basin(scene, mat, parent) {
  const k = kit(scene, mat, parent, "basin");
  k.round(BASIN, -0.05, 0.03, 0, 0.15, 0.06);
  k.round(BASIN, 0.06, 0.03, 0.015, 0.14, 0.06);
  k.round(BLOOD, -0.045, 0.062, 0, 0.12, 0.006);
  k.round(BLOOD, 0.055, 0.0625, 0.015, 0.11, 0.006);
  return k.done();
}

export const OFFICE_PROPS = { officeDesk, officeChair, partition, officeTable, kitchenette, waterCooler, vendingMachine, receptionDesk, basin };
