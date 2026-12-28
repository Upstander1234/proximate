// railModels.js: the trains, as pieces for ../world/detailMesh.js (no Babylon here). Each car is one
// list for its body and one for its glass, centered on the origin, +z to its front, y = 0 at the
// railhead. Sizes are published dimensions of the class of equipment [A]; the liveries are
// Northwood's own (no real railroad's name, mark or paint).
import { CAR_LEN, GAUGE } from "./railLogic.js";

const C = {
  silver: "#B9BEC2", blue: "#23456B", gold: "#D9A441", under: "#26282A", truck: "#3A3B3D", wheel: "#77726C", roof: "#83888C", door: "#C9A23E",
  dark: "#17191B", black: "#202224", freight: "#7A2E24", cream: "#D8CFB8", grey: "#8D9093", green: "#3E5B48", brown: "#6B3B2A", white: "#D7D8D4", glass: "#1B2A33", step: "#D6B13A",
};
// Trim stands 3 cm or so proud of the side it is on: any less and it flickers into it at a distance.
const B = "body", G = "glass";
const box = (c, x0, x1, y0, y1, z0, z1, r) => ({ k: B, c, b: [x0, x1, y0, y1, z0, z1], ...(r ? { r } : {}) });
const pane = (x0, x1, y0, y1, z0, z1, r) => ({ k: G, c: C.glass, b: [x0, x1, y0, y1, z0, z1], ...(r ? { r } : {}) });
/** The same box on both sides of the car: x runs outward. */
const both = (make, c, x0, x1, ...rest) => (make === pane ? [pane(x0, x1, ...rest), pane(-x1, -x0, ...rest)] : [box(c, x0, x1, ...rest), box(c, -x1, -x0, ...rest)]);

/** A solid with outline [[u, v], ...] (convex), swept along an axis from a to b: "z" (u = x, v = y) or "x" (u = z, v = y). */
function sweep(c, outline, a, b, axis = "z") {
  const P = (u, v, w) => (axis === "z" ? [u, v, w] : [w, v, u]), tris = [], n = outline.length;
  const mu = outline.reduce((s, p) => s + p[0], 0) / n, mv = outline.reduce((s, p) => s + p[1], 0) / n;
  for (let i = 0; i < n; i++) {
    const [u0, v0] = outline[i], [u1, v1] = outline[(i + 1) % n];
    tris.push(P(u0, v0, a), P(u1, v1, a), P(u1, v1, b), P(u0, v0, a), P(u1, v1, b), P(u0, v0, b));
    for (const w of [a, b]) tris.push(P(mu, mv, w), P(u0, v0, w), P(u1, v1, w));
  }
  return { k: B, c, tris, in: P(mu, mv, (a + b) / 2) };
}
const circle = (u, v, r, n) => Array.from({ length: n }, (_, i) => [u + r * Math.cos((2 * Math.PI * (i + 0.5)) / n), v + r * Math.sin((2 * Math.PI * (i + 0.5)) / n)]);

/** A truck (bogie) at z: axles `gap` apart, wheels of diameter d, and the side frames. */
function truck(z, gap, d, axles = 2) {
  const out = [], half = (gap * (axles - 1)) / 2;
  for (let i = 0; i < axles; i++) {
    const az = z - half + i * gap;
    for (const s of [-1, 1]) out.push(sweep(C.wheel, circle(az, d / 2, d / 2, 12), s * (GAUGE / 2 - 0.03), s * (GAUGE / 2 + 0.11), "x"));
    out.push(box(C.truck, -0.9, 0.9, d / 2 - 0.08, d / 2 + 0.08, az - 0.08, az + 0.08));
    out.push(...both(box, C.truck, 0.86, 1.12, d / 2 - 0.16, d / 2 + 0.2, az - 0.18, az + 0.18)); // journal boxes
  }
  out.push(...both(box, C.truck, 0.88, 1.04, d / 2 + 0.02, d / 2 + 0.26, z - half - 0.45, z + half + 0.45));
  out.push(box(C.truck, -1, 1, d / 2 + 0.1, d / 2 + 0.34, z - 0.3, z + 0.3));
  return out;
}
/** Couplers and hoses at both ends, the middle of the knuckle 0.88 m up. [A: AAR 34.5 in] */
const couplers = (L) => [box(C.under, -0.12, 0.12, 0.74, 1.0, -L / 2, -L / 2 + 0.7), box(C.under, -0.12, 0.12, 0.74, 1.0, L / 2 - 0.7, L / 2)];

/** A bilevel commuter coach, 25.9 by 3.0 by 4.85 m. cab: a driving cab at the front end. */
function coach({ cab = false } = {}) {
  const L = CAR_LEN.coach, h = L / 2 - 0.35, W = 1.49, out = [...couplers(L), ...truck(-8.9, 2.6, 0.84), ...truck(8.9, 2.6, 0.84)];
  // The stainless body, narrower at the roof as a bilevel's is, and the low floor between the trucks.
  const front = cab ? h - 0.75 : h;
  out.push(sweep(C.silver, [[-W, 1.05], [W, 1.05], [W, 3.55], [1.2, 4.55], [0.8, 4.85], [-0.8, 4.85], [-1.2, 4.55], [-W, 3.55]], -h, front));
  out.push(box(C.silver, -W, W, 0.42, 1.06, -7, 7));
  out.push(...both(box, C.blue, W, W + 0.03, 2.12, 2.62, -h + 0.02, front - 0.02), ...both(box, C.gold, W, W + 0.034, 2.04, 2.12, -h + 0.02, front - 0.02));
  // Two rows of windows between the doors, and one over each truck.
  for (let i = 0; i < 6; i++) { const z = -4.6 + i * 1.84; out.push(...both(pane, 0, W, W + 0.04, 1.02, 1.82, z - 0.75, z + 0.75)); }
  for (let i = 0; i < 11; i++) { const z = -10.3 + i * 2.06; if (z + 0.8 < front - 0.6) out.push(...both(pane, 0, W, W + 0.04, 2.74, 3.44, z - 0.82, z + 0.82)); }
  for (const z of [-9.6, 9.6]) out.push(...both(pane, 0, W, W + 0.04, 1.36, 1.92, z - 0.9, z + 0.9));
  // Double doors at the low floor's ends, with a window in each leaf.
  for (const z of [-6.2, 6.2]) {
    out.push(...both(box, C.under, W, W + 0.026, 0.5, 2.03, z - 0.76, z + 0.76), ...both(box, C.door, W, W + 0.04, 0.52, 2.0, z - 0.7, z - 0.02), ...both(box, C.door, W, W + 0.04, 0.52, 2.0, z + 0.02, z + 0.7));
    for (const d of [-0.36, 0.36]) out.push(...both(pane, 0, W + 0.04, W + 0.055, 1.15, 1.85, z + d - 0.2, z + d + 0.2));
  }
  for (const z of [-8, 0, 7]) out.push(box(C.roof, -0.75, 0.75, 4.8, 4.98, z - 1.5, z + 1.5)); // air conditioning
  out.push(box(C.under, -1, 1, 0.3, 0.5, -5, 5));
  out.push(box(C.under, -0.55, 0.55, 1.2, 3.2, -h - 0.25, -h)); // the diaphragm to the next car
  if (cab) out.push(...cabFront(front, h, W, 4.85));
  else out.push(box(C.under, -0.55, 0.55, 1.2, 3.2, h, h + 0.25));
  return out;
}
/** A raked cab front from z0 to z1: windshield, ditch lights' panel, plow. */
function cabFront(z0, z1, W, top) {
  const side = [[z0, 0.75], [z1, 0.75], [z1, 2.3], [z0 + 0.12, top - 0.25], [z0, top - 0.25]];
  const slope = Math.atan2(z1 - z0 - 0.12, top - 0.25 - 2.3), mid = [(z0 + 0.12 + z1) / 2, (2.3 + top - 0.25) / 2];
  const glass = (x0, x1) => pane(x0, x1, mid[1] - 0.72, mid[1] + 0.72, mid[0] - 0.02, mid[0] + 0.05, { axis: "x", a: slope, o: [0, mid[1], mid[0]] });
  return [sweep(C.blue, side, -W + 0.06, W - 0.06, "x"), glass(-1.2, -0.05), glass(0.05, 1.2),
    box(C.gold, -W + 0.05, W - 0.05, 1.9, 2.05, z1 - 0.01, z1 + 0.012), box(C.under, -1.35, 1.35, 0.2, 0.78, z1 - 0.3, z1 + 0.12)];
}

/** The commuter diesel, 17.7 by 3.1 by 4.75 m, an F59 class of machine: full-width body, one cab. */
function loco() {
  const L = CAR_LEN.loco, h = L / 2 - 0.35, W = 1.55, out = [...couplers(L), ...truck(-5.2, 2.74, 1.02), ...truck(5.2, 2.74, 1.02)];
  const front = h - 1.3;
  out.push(sweep(C.blue, [[-W, 1.15], [W, 1.15], [W, 3.9], [1.05, 4.5], [-1.05, 4.5], [-W, 3.9]], -h, front));
  out.push(...both(box, C.gold, W, W + 0.03, 1.55, 1.75, -h, front), ...both(box, C.silver, W, W + 0.026, 1.15, 1.55, -h, front));
  // The nose slopes to a windshield over it.
  out.push(sweep(C.blue, [[front, 0.9], [h, 0.9], [h, 2.55], [front + 0.35, 3.0], [front, 4.4]], -W + 0.08, W - 0.08, "x"));
  const a = Math.atan2(0.35, 1.4);
  for (const x of [[-1.25, -0.05], [0.05, 1.25]]) out.push(pane(...x, 3.12, 4.08, front + 0.16, front + 0.24, { axis: "x", a, o: [0, 3.6, front + 0.2] }));
  out.push(box(C.gold, -W + 0.07, W - 0.07, 1.55, 1.75, h - 0.01, h + 0.012));
  out.push(...both(pane, 0, W, W + 0.04, 3.0, 3.75, front - 1.5, front - 0.35), ...both(box, C.door, W, W + 0.03, 1.3, 3.5, front - 2.5, front - 1.8));
  for (let i = 0; i < 5; i++) out.push(...both(box, C.dark, W, W + 0.03, 2.5, 3.7, -h + 0.7 + i * 1.6, -h + 2.0 + i * 1.6)); // radiator and filter grilles
  for (const z of [-6, -3.8, -1.6]) out.push(sweep(C.dark, circle(0, 0, 0.62, 10).map(([u, v]) => [z + u, 4.55 + v * 0.12]), -0.62, 0.62, "x"));
  out.push(box(C.dark, -0.35, 0.35, 4.5, 4.75, 1.2, 2.4));                                    // exhaust
  out.push(sweep(C.under, circle(0, 0.72, 0.62, 10).map(([u, v]) => [u * 1.9, Math.max(0.28, v)]), -2.3, 2.3)); // fuel tank
  out.push(box(C.under, -1.4, 1.4, 0.15, 0.95, h - 0.1, h + 0.18), box(C.under, -1.3, 1.3, 0.95, 1.2, -h, h));  // plow, frame
  return out;
}

/** The branch's diesel railcar: low floor, 25.9 by 2.95 by 4.1 m, one raked cab. */
function railcar() {
  const L = CAR_LEN.railcar, h = L / 2 - 0.35, W = 1.47, front = h - 1.1, out = [...couplers(L), ...truck(-9.4, 2.4, 0.84), ...truck(8.4, 2.4, 0.84)];
  out.push(sweep(C.white, [[-W, 0.5], [W, 0.5], [W, 3.2], [1.15, 3.85], [-1.15, 3.85], [-W, 3.2]], -7.6, 6.6));
  for (const [a, b] of [[-h, -7.6], [6.6, front]]) out.push(sweep(C.white, [[-W, 1.08], [W, 1.08], [W, 3.2], [1.15, 3.85], [-1.15, 3.85], [-W, 3.2]], a, b));
  out.push(...both(box, C.green, W, W + 0.03, 1.1, 1.5, -h, front), ...both(box, C.gold, W, W + 0.03, 1.5, 1.57, -h, front));
  // One long band of windows broken by the doors.
  for (const [a, b] of [[-h + 0.5, -5.4], [-3.6, 2.6], [4.4, front - 1.6]]) for (let z = a, n = Math.max(1, Math.round((b - a) / 1.9)), w = (b - a) / n, i = 0; i < n; i++) out.push(...both(pane, 0, W, W + 0.04, 1.85, 2.85, z + i * w + 0.05, z + (i + 1) * w - 0.05));
  for (const z of [-4.5, 3.5]) {
    for (const d of [-0.36, 0.36]) out.push(...both(box, C.door, W, W + 0.04, 0.55, 2.75, z + d - 0.34, z + d + 0.34), ...both(pane, 0, W + 0.04, W + 0.055, 1.2, 2.55, z + d - 0.22, z + d + 0.22));
  }
  for (const [a, b] of [[-9, -5], [-2, 2], [4, 8]]) out.push(box(C.roof, -0.95, 0.95, 3.82, 4.12, a, b));
  out.push(box(C.under, -0.55, 0.55, 1.15, 3.1, -h - 0.35, -h), ...both(pane, 0, W, W + 0.04, 1.95, 2.85, front - 1.2, front - 0.35));
  out.push(...cabFront(front, h, W, 3.85));
  return out;
}

/** A six-axle road-switcher freight diesel, 22.3 by 3.15 by 4.8 m: long hood, cab behind a short nose, walkways. */
function freightLoco() {
  const L = CAR_LEN.freightLoco, h = L / 2 - 0.4, W = 1.55, out = [...couplers(L), ...truck(-6.8, 1.8, 1.04, 3), ...truck(6.8, 1.8, 1.04, 3)];
  out.push(box(C.under, -W, W, 1.35, 1.6, -h, h));
  out.push(sweep(C.freight, [[-0.95, 1.6], [0.95, 1.6], [0.95, 3.95], [0.6, 4.25], [-0.6, 4.25], [-0.95, 3.95]], -h + 1.2, h - 4.4)); // long hood
  out.push(sweep(C.freight, [[-W, 1.6], [W, 1.6], [W, 3.9], [1.1, 4.4], [-1.1, 4.4], [-W, 3.9]], h - 4.4, h - 2.3));                // cab
  out.push(sweep(C.freight, [[h - 2.3, 1.6], [h - 0.9, 1.6], [h - 0.9, 2.75], [h - 2.3, 3.1]], -0.95, 0.95, "x"));                 // short nose
  out.push(box(C.cream, -0.96, 0.96, 1.75, 2.05, h - 0.91, h - 0.88), ...both(box, C.cream, 0.95, 0.98, 1.9, 2.25, -h + 1.2, h - 4.4), ...both(box, C.cream, W, W + 0.03, 1.9, 2.25, h - 4.4, h - 2.3));
  for (const x of [[-1.4, -0.75], [-0.68, -0.03], [0.03, 0.68], [0.75, 1.4]]) out.push(pane(...x, 3.18, 3.85, h - 2.31, h - 2.27));
  out.push(...both(pane, 0, W, W + 0.04, 3.0, 3.75, h - 4.1, h - 2.7));
  for (let i = 0; i < 6; i++) out.push(...both(box, C.dark, 0.95, 0.98, 2.4, 3.7, -h + 1.6 + i * 2.1, -h + 3.3 + i * 2.1));
  out.push(...both(box, C.dark, 0.6, W, 3.3, 4.1, -h + 1.3, -h + 4.6));                                                            // the flared radiators
  for (const z of [-7.6, -5.6]) out.push(box(C.dark, -0.7, 0.7, 4.25, 4.42, z - 0.8, z + 0.8));
  out.push(box(C.dark, -0.4, 0.4, 4.25, 4.6, -1.2, 0.6), box(C.gold, -0.45, 0.45, 4.4, 4.62, h - 3.5, h - 3.2));                    // exhaust, horn
  out.push(sweep(C.under, circle(0, 0.8, 0.62, 10).map(([u, v]) => [u * 2.1, Math.max(0.35, v)]), -3.4, 3.4));
  // Handrails along the walkways, and the steps and plow at the ends.
  for (let z = -h + 0.6; z < h - 4.6; z += 2.4) out.push(...both(box, C.step, W - 0.05, W, 1.6, 2.6, z - 0.02, z + 0.02));
  out.push(...both(box, C.step, W - 0.05, W, 2.56, 2.6, -h + 0.6, h - 4.6));
  for (const s of [-1, 1]) out.push(box(C.under, -1.45, 1.45, 0.18, 1.35, Math.min(s * h, s * (h - 0.12)), Math.max(s * h, s * (h - 0.12))), ...both(box, C.step, 0.7, 1.45, 1.6, 2.65, s * h - 0.03, s * h + 0.03));
  return out;
}

/** A 50 ft boxcar, 17 by 3.1 by 4.7 m, ribbed sides and a sliding door. */
function boxcar() {
  const L = CAR_LEN.box, h = L / 2 - 0.55, W = 1.5, out = [...couplers(L), ...truck(-5.9, 1.78, 0.84), ...truck(5.9, 1.78, 0.84)];
  out.push(sweep(C.brown, [[-W, 1.1], [W, 1.1], [W, 4.4], [0, 4.7], [-W, 4.4]], -h, h), box(C.under, -1.1, 1.1, 0.72, 1.1, -h, h));
  for (let z = -h + 0.3; z < h; z += 0.95) if (Math.abs(z) > 1.7) out.push(...both(box, C.brown, W, W + 0.05, 1.12, 4.38, z - 0.05, z + 0.05));
  out.push(...both(box, C.grey, W, W + 0.07, 1.15, 4.3, -1.55, 1.55), ...both(box, C.dark, W, W + 0.09, 4.3, 4.38, -3.2, 3.2), ...both(box, C.dark, W + 0.06, W + 0.1, 1.2, 4.25, -1.2, -1.15), ...both(box, C.white, W + 0.05, W + 0.06, 3.3, 3.7, 3, 5.4));
  for (const s of [-1, 1]) for (let y = 1.4; y < 4.2; y += 0.4) out.push(box(C.dark, W - 0.5, W - 0.05, y, y + 0.03, s * (h + 0.05) - 0.03, s * (h + 0.05) + 0.03));
  return out;
}
/** A 30,000 gallon tank car, 18 m long, the shell 3.05 m across. */
function tank() {
  const L = CAR_LEN.tank, h = L / 2 - 0.9, r = 1.5, cy = 2.75, out = [...couplers(L), ...truck(-6.6, 1.78, 0.84), ...truck(6.6, 1.78, 0.84)];
  out.push(sweep(C.black, circle(0, cy, r, 20), -h + 0.35, h - 0.35));
  for (const s of [-1, 1]) for (const [f, a, b] of [[0.88, 0.35, 0.12], [0.55, 0.12, 0]]) out.push(sweep(C.black, circle(0, cy, r * f, 20), Math.min(s * (h - a), s * (h - b)), Math.max(s * (h - a), s * (h - b))));
  for (const z of [-5.4, 5.4]) out.push(sweep(C.white, circle(0, cy, r + 0.012, 20), z - 0.12, z + 0.12));
  out.push(sweep(C.grey, circle(0, 4.1, 0.55, 10).map(([u, v]) => [u, Math.max(4.1, v)]), -0.6, 0.6), box(C.grey, -0.7, 0.7, 4.2, 4.26, -1.6, 1.6));
  for (const s of [-1, 1]) out.push(box(C.under, -1.35, 1.35, 0.95, 1.35, Math.min(s * (h - 1.6), s * (L / 2 - 0.5)), Math.max(s * (h - 1.6), s * (L / 2 - 0.5))));
  for (const s of [-1, 1]) out.push(...both(box, C.white, 1.3, 1.34, 1.35, 2.3, s * (h + 0.2) - 0.02, s * (h + 0.2) + 0.02));
  out.push(...both(box, C.dark, 0.9, 1.5, 1.7, 1.74, -1, 1), ...both(box, C.dark, 1.44, 1.5, 1.1, 4.1, -0.25, -0.21), ...both(box, C.dark, 1.44, 1.5, 1.1, 4.1, 0.21, 0.25));
  return out;
}
/** A covered hopper, 18.3 by 3.2 by 4.7 m, sloped bays under a rounded roof. */
function hopper() {
  const L = CAR_LEN.hopper, h = L / 2 - 0.55, W = 1.55, out = [...couplers(L), ...truck(-6.6, 1.78, 0.84), ...truck(6.6, 1.78, 0.84)];
  out.push(sweep(C.grey, [[-W, 1.7], [W, 1.7], [W, 4.1], [1.1, 4.55], [-1.1, 4.55], [-W, 4.1]], -h + 1.1, h - 1.1));
  out.push(...both(box, C.under, W - 0.12, W + 0.04, 1.35, 1.75, -h, h));
  for (const z of [-3.9, 0, 3.9]) out.push(sweep(C.grey, [[z - 1.85, 1.7], [z + 1.85, 1.7], [z + 0.45, 0.5], [z - 0.45, 0.5]], -1.35, 1.35, "x"));
  for (let z = -h + 1.6; z < h - 1; z += 1.5) out.push(...both(box, C.grey, W, W + 0.07, 1.72, 4.08, z - 0.05, z + 0.05));
  for (const z of [-5.4, -1.8, 1.8, 5.4]) out.push(box(C.cream, -0.35, 0.35, 4.55, 4.68, z - 1.4, z + 1.4));
  for (const s of [-1, 1]) out.push(box(C.under, -W, W, 1.2, 1.4, Math.min(s * h, s * (h - 1.9)), Math.max(s * h, s * (h - 1.9))), ...both(box, C.under, 1.35, 1.45, 1.4, 4.1, s * (h - 0.2) - 0.05, s * (h - 0.2) + 0.05));
  return out;
}
/** A 53 ft well car with two containers stacked, 21.6 m long, 6.1 m tall. */
function well() {
  const L = CAR_LEN.well, h = L / 2 - 0.6, out = [...couplers(L), ...truck(-8.6, 1.78, 0.84), ...truck(8.6, 1.78, 0.84)];
  out.push(...both(box, C.step, 1.32, 1.5, 0.45, 1.3, -7.3, 7.3), box(C.step, -1.4, 1.4, 0.3, 0.45, -7.3, 7.3));
  for (const s of [-1, 1]) out.push(box(C.step, -1.35, 1.35, 0.98, 1.3, Math.min(s * 7.2, s * h), Math.max(s * 7.2, s * h)));
  // A 40 ft box in the well (12.19 by 2.44 by 2.59 m) and a 53 ft one over it (16.15 by 2.59 by 2.9 m).
  for (const [c, l, w, y0, y1] of [[C.blue, 12.19, 1.22, 0.46, 3.05], [C.white, 16.15, 1.295, 3.08, 5.98]]) {
    out.push(box(c, -w, w, y0, y1, -l / 2, l / 2));
    for (let z = -l / 2 + 0.35; z < l / 2 - 0.2; z += 0.62) out.push(...both(box, c, w, w + 0.03, y0 + 0.15, y1 - 0.12, z - 0.12, z + 0.12));
    for (const s of [-1, 1]) for (const x of [-0.75, -0.3, 0.3, 0.75]) out.push(box(C.grey, x - 0.02, x + 0.02, y0 + 0.1, y1 - 0.1, s * (l / 2 + 0.03) - 0.02, s * (l / 2 + 0.03) + 0.02));
  }
  return out;
}

export const CAR_MODELS = { loco, coach: () => coach(), cab: () => coach({ cab: true }), railcar, freightLoco, box: boxcar, tank, hopper, well };
/** Height and half width of the solid a car is, for its collider. */
export const CAR_BODY = { loco: [4.6, 1.55], coach: [4.85, 1.5], cab: [4.85, 1.5], railcar: [4.1, 1.5], freightLoco: [4.4, 1.55], box: [4.7, 1.55], tank: [4.3, 1.5], hopper: [4.6, 1.6], well: [6, 1.5] };
/** Lamps at a cab front: [x, y, z] of the headlight pair up top and the ditch lights below. [A: 49 CFR 229.125] */
export const HEADLIGHTS = {
  loco: [[-0.2, 2.75, 8.42], [0.2, 2.75, 8.42], [-1.05, 1.3, 8.55], [1.05, 1.3, 8.55]],
  cab: [[-0.2, 2.2, 12.62], [0.2, 2.2, 12.62], [-1.05, 1.3, 12.64], [1.05, 1.3, 12.64]],
  railcar: [[-0.2, 2.2, 12.62], [0.2, 2.2, 12.62], [-1.05, 1.3, 12.64], [1.05, 1.3, 12.64]],
  freightLoco: [[-0.18, 2.45, 9.9], [0.18, 2.45, 9.9], [-1.1, 1.75, 10.8], [1.1, 1.75, 10.8]],
};

/** A gate arm along +x from its pivot, 16 in red and white stripes [A: MUTCD 8D.03], with a counterweight behind. */
export function armPieces(len) {
  const out = [], W = 0.41;
  for (let x = 0.35, i = 0; x < len; x += W, i++) { const h = 0.075 - 0.03 * (x / len), c = i % 2 ? "#E9E9E3" : "#B3261E"; out.push(box(c, x, Math.min(len, x + W), -h, h, -0.02, 0.02)); }
  out.push(box("#9AA0A4", -0.9, 0.36, -0.06, 0.06, -0.03, 0.03), box("#3A3B3D", -1.05, -0.6, -0.2, 0.2, -0.09, 0.09));
  return out;
}
