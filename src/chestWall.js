// One hemithorax seen from the front, for needle decompression and chest tube
// (src/components/ProcMinigame.jsx). Pure, no React, Node-importable, so the
// drawing, the fingertip halo and the placement gate all read the same ribs and
// cannot disagree. Checked by src/scripts/verifyZth2ChestFeel.mjs.
//
// Coordinates are viewBox units of a CHEST_VIEW-sized scene. The sternum is on
// the left edge, the axilla on the right. No affected-side logic: the scene is
// "the side you are working on".
//
// Shape (no single numeric anchor; proportions from standard surface anatomy):
// anterior rib shafts run down and medially from the axilla toward the
// sternum, the lower ribs more steeply than the upper ones, so a given
// intercostal space sits higher at the mid-axillary line than at the
// midclavicular line. A rib is about half as tall as the space below it.
// The neurovascular bundle runs in the costal groove along the LOWER border of
// each rib, which is why the safe track is just over the UPPER border of the
// rib below the space.

export const CHEST_VIEW = { w: 200, h: 175 };

// Vertical landmark lines (x). Not drawn: the player finds them from the
// sternum, the nipple and the edge of the chest.
export const CHEST = {
  midline: 10,
  sternalEdge: 26,
  mcl: 70, // midclavicular line
  aal: 148, // anterior axillary line
  mal: 180, // mid-axillary line
  lateral: 194, // edge of the chest wall in this view
};

export const RIB_COUNT = 7;
const RIB_GAP = 22; // centerline spacing at the axilla
const RIB_HALF = 3.6; // half the rib's height

// 0 at the lateral edge, 1 at the sternal edge: how far medial a point is.
const medial = (x) => {
  const t = (CHEST.lateral - x) / (CHEST.lateral - CHEST.sternalEdge);
  return Math.pow(Math.max(0, Math.min(1, t)), 1.3);
};

// Centerline of rib k (1-based) at x: higher laterally, dropping toward the
// sternum, lower ribs dropping further.
export function ribCenter(k, x) {
  return 6 + RIB_GAP * k + (6 + 3 * k) * medial(x);
}

// The two borders of rib k at x. upper < lower (y grows downward).
export function ribBorders(k, x) {
  const c = ribCenter(k, x);
  return { upper: c - RIB_HALF, lower: c + RIB_HALF };
}

// Closed SVG path of rib k, from the same borders the classifier uses.
export function ribPath(k, step = 4) {
  const xs = [];
  for (let x = CHEST.sternalEdge; x < CHEST.lateral; x += step) xs.push(x);
  xs.push(CHEST.lateral);
  const top = xs.map((x) => `${x.toFixed(1)},${ribBorders(k, x).upper.toFixed(2)}`);
  const bot = xs.slice().reverse().map((x) => `${x.toFixed(1)},${ribBorders(k, x).lower.toFixed(2)}`);
  return `M${top.join(" L")} L${bot.join(" L")} Z`;
}

// The point inside an intercostal space where the nipple sits (4th space, MCL).
export const NIPPLE = (() => {
  const x = CHEST.mcl;
  return { x, y: (ribBorders(4, x).lower + ribBorders(5, x).upper) / 2 };
})();

// Accepted sites per procedure: which intercostal spaces (space n lies between
// rib n and rib n+1) and the lateral band [x0, x1] that counts as "on the line".
// NEAR is how far outside that band still feels close.
const SITES = {
  needleD: [
    { spaces: [2], x0: CHEST.mcl - 7, x1: CHEST.mcl + 7 },
    { spaces: [4, 5], x0: CHEST.aal, x1: CHEST.mal },
  ],
  chestTube: [
    { spaces: [4, 5], x0: CHEST.aal, x1: CHEST.mal },
  ],
};
const NEAR = 9;
// Fractions of the space's height, measured from the upper border of the
// lower rib (green) and from the lower border of the upper rib (red).
const GREEN_FRAC = 0.4;
const GREEN_MAX = 0.55;
const BUNDLE_FRAC = 0.3;

export const CHEST_PROCS = Object.keys(SITES);

// Where a point sits on the wall: on rib k, in space n with its geometry, or
// off the ribcage.
export function chestLocate(point) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return { kind: "off" };
  const { x, y } = point;
  if (x < CHEST.sternalEdge || x > CHEST.lateral) return { kind: "off" };
  for (let k = 1; k <= RIB_COUNT; k++) {
    const b = ribBorders(k, x);
    if (y >= b.upper && y <= b.lower) return { kind: "rib", rib: k };
  }
  for (let n = 1; n < RIB_COUNT; n++) {
    const above = ribBorders(n, x).lower, below = ribBorders(n + 1, x).upper;
    if (y > above && y < below) return { kind: "space", space: n, height: below - above, fromLower: below - y };
  }
  return { kind: "off" };
}

// What a fingertip (or the needle or scalpel tip) feels at a point:
// "green" accepted site, just over the upper border of the lower rib;
// "yellow" close: the right space and line but too high in it, or the right
// space just outside the line; "red" anywhere else, including on a rib, the
// strip along the lower border of the upper rib, and every other space.
// tol >= 1 (assist) widens the green strip and the line; it never makes the
// bundle strip or a rib safe.
export function chestFeel(procId, point, tol = 1) {
  const sites = SITES[procId];
  if (!sites) return "red";
  const at = chestLocate(point);
  if (at.kind !== "space") return "red";
  const { space, height, fromLower } = at;
  if (fromLower > height * (1 - BUNDLE_FRAC)) return "red";
  const greenH = height * Math.min(GREEN_MAX, GREEN_FRAC * tol);
  const widen = 7 * (tol - 1);
  let near = false;
  for (const s of sites) {
    if (!s.spaces.includes(space)) continue;
    const x0 = s.x0 - widen, x1 = s.x1 + widen;
    if (point.x >= x0 && point.x <= x1) return fromLower <= greenH ? "green" : "yellow";
    if (point.x >= x0 - NEAR && point.x <= x1 + NEAR) near = true;
  }
  return near ? "yellow" : "red";
}

// The placement gate: the instrument goes in only where the tip feels green.
export const canPlaceAt = (procId, tip, tol = 1) => chestFeel(procId, tip, tol) === "green";

// A point in the middle of the green strip of space n at x (for tests and
// browser checks; never drawn).
export function greenPoint(n, x) {
  const below = ribBorders(n + 1, x).upper, above = ribBorders(n, x).lower;
  return { x, y: below - (below - above) * GREEN_FRAC * 0.5 };
}
