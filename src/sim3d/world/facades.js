// facades.js: what a building looks like from the street, as plain numbers. buildWorld draws the
// walls with their window and door openings (./interiors.js gives the plan); this module says what
// those walls are made of and everything that hangs on, stands on or sits around them: window
// frames, sills and lintels, storefronts and awnings, cornices, balconies, fire escapes, roofs,
// rooftop plant, garages and driveways, entrance canopies, gas station canopies, loading docks.
// No Babylon here, so every building's pieces can be checked in Node
// (src/scripts/verifyFacades.mjs): none may stand in a doorway, and the windows trimmed are the
// windows the shell cut.
//
// Local frame, as in ./interiors.js: x across the width, z across the depth, y up from the ground,
// origin at the middle of the footprint, the street door in the +x wall. An outside wall is 0.2 m
// thick, centered on the footprint edge, so its outer face is 0.1 m outside the footprint.
// Pieces are the formats of ./detailMesh.js.
//
// Sizes are [A] typical US (and for the Tokyo kits Japanese) construction, read off ordinary
// practice, not measured from any one building; [G] marks a choice made for the game's look with
// no anchor. Kits follow docs/design/3d.md ("City build-out"): LA, New York and Tokyo flavors.
import { FLOOR_H } from "./interiors.js";

// ---- the shell's windows (buildWorld cuts these; the trim here has to match them) ---------------
// [A] a domestic or shopfront window: 1.2 m wide, sill at 0.95 m, head at 2.2 m, one per ~3 m of wall.
export const WIN_W = 1.2, SILL = 0.95, HEAD = 2.2, BAY = 3, DOOR_H = 2.1; // [A] rough outside frame opening for the 2.03 m leaf
export const OUT = 0.1; // outer face of an outside wall, from the footprint edge

/** Solid runs of a wall: a to b with the door gaps taken out. */
export function wallSpans(a, b, gaps = []) {
  const out = [];
  let s = a;
  for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (g0 > s) out.push([s, g0]);
    s = Math.max(s, g1);
  }
  if (b > s) out.push([s, b]);
  return out;
}

/**
 * The windows of one outside wall, as buildWorld cuts them: per solid run, one window to a bay,
 * none where a partition meets the wall. axis: the way the wall runs ("z" for the +-x walls).
 */
export function wallWindows(half, gaps, partitions, axis, fixed) {
  const out = [];
  for (const [a, b] of wallSpans(-half, half, gaps)) {
    const n = Math.floor((b - a - 0.4) / BAY) || (b - a >= WIN_W + 0.6 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const mid = a + ((i + 0.5) * (b - a)) / n, w0 = mid - WIN_W / 2, w1 = mid + WIN_W / 2;
      if (partitions.some((p) => p.axis !== axis && p.fixed > w0 - 0.15 && p.fixed < w1 + 0.15
        && (Math.abs(p.a - fixed) < 0.3 || Math.abs(p.b - fixed) < 0.3))) continue;
      out.push({ mid, w0, w1, run: [a, b] });
    }
  }
  return out;
}

export const SIDES = ["px", "mx", "pz", "mz"];
/** One outside wall: which way it runs, where it stands, its outward sign. */
export function sideOf(side, X, Z) {
  switch (side) {
    case "px": return { side, axis: "z", fixed: X, half: Z, sign: 1 };
    case "mx": return { side, axis: "z", fixed: -X, half: Z, sign: -1 };
    case "pz": return { side, axis: "x", fixed: Z, half: X, sign: 1 };
    default: return { side, axis: "x", fixed: -Z, half: X, sign: -1 };
  }
}
/** Outward unit vector of a side, in the local frame (x, z). */
export const outward = (side) => ({ px: [1, 0], mx: [-1, 0], pz: [0, 1], mz: [0, -1] })[side];

// ---- small helpers ------------------------------------------------------------------------------
export const hashSeed = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const seeded = (seed) => { let rs = seed >>> 0; return () => { rs = (rs + 0x6d2b79f5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const pickOf = (rnd, list) => list[Math.floor(rnd() * list.length) % list.length];

/**
 * A box against one wall: `s0..s1` along the wall, `y0..y1` up, `o0..o1` out from the wall's
 * center plane (the face is at OUT). Optional `drop` (radians) tips it down away from the wall about
 * the line along the wall at (pivotOut, pivotY), as an awning hangs.
 */
function wallBox(F, s0, s1, y0, y1, o0, o1, k, c, drop = 0, pivotOut = OUT, pivotY = y1) {
  const { axis, fixed, sign } = F;
  const n0 = fixed + sign * o0, n1 = fixed + sign * o1;
  const lo = Math.min(n0, n1), hi = Math.max(n0, n1);
  const b = axis === "z" ? [lo, hi, y0, y1, s0, s1] : [s0, s1, y0, y1, lo, hi];
  // The face against the wall cannot be seen: leave it out (./detailMesh.js face order).
  if (!drop) return o0 <= OUT + 0.001 && o0 >= OUT - 0.03 ? { k, c, b, cull: CULL[F.side] } : { k, c, b };
  // detailMesh turns about a line along local z (axis "z") or local x; a > 0 lifts +x (or +z).
  const pivot = fixed + sign * pivotOut;
  return { k, c, b, r: { axis: axis === "z" ? "z" : "x", a: -sign * drop, o: axis === "z" ? [pivot, pivotY, 0] : [0, pivotY, pivot] } };
}
// Index of the inward face of a box against each wall: faces +z, -z, +x, -x, +y, -y.
const CULL = { px: 3, mx: 2, pz: 1, mz: 0 };
/** Local (x, z) of a point s along side F, `o` out from its center plane. */
const at = (F, s, o) => (F.axis === "z" ? [F.fixed + F.sign * o, s] : [s, F.fixed + F.sign * o]);

// ---- palettes (sRGB) ----------------------------------------------------------------------------
// Wall colors multiply the surface's photo texture (./detailMesh.js stores them per vertex).
const STUCCO = ["#E8DCC6", "#D9C9B0", "#C9D6DF", "#E3D3D9", "#D8E0CC", "#EFE6D2", "#D6C2A0", "#C7CBBE", "#E9D4BC"];
const SIDING = ["#E9E4D8", "#B9C7CF", "#C7B99A", "#8FA0A8", "#D8D2BE", "#9DAE95", "#F0EEE6", "#B7A58C", "#7F8E86"];
const BRICK = ["#FFFFFF", "#E9D9CF", "#D2C1B8", "#F3E2D2", "#C4ABA0"];   // over the red-brick photo
const STONE = ["#FFFFFF", "#E8DDD6", "#D8CFC6"];                       // over the brownstone photo
const CONCRETE = ["#E6E4DE", "#D8D4CC", "#CFCBC2", "#E2DED3", "#C9CCCC"];
const TILE = ["#F2EEE6", "#E6DDD0", "#D9D4CB", "#C9CCC9", "#E8E2D6", "#BDB7AE"];
const METAL = ["#C8CCCF", "#B4BAB8", "#D6D3C8", "#9AA6AA", "#C9BFA8", "#A8B3A1"];
const CURTAIN = ["#5D7383", "#4E6470", "#6A7C84", "#3F5562", "#71838A"];
const SHINGLE = ["#5A5A58", "#6B6258", "#4A4C50", "#7A6E62", "#5E5048"];
const CLAY = ["#B8613F", "#A9573A", "#C26F48"];
const HOUSE_TRIM = ["#F4F2EC", "#EDE8DC", "#3B3F42", "#F7F4EE", "#5B4636"];
const FRAME_DARK = ["#2E3236", "#3A3D40", "#24282B"];
const AWNING = ["#2F5D50", "#7A2B2B", "#2B3F66", "#B88A2E", "#3E3E3E", "#6B4A7A", "#C1502E"];
const FASCIA = ["#1F3B57", "#7A1F1F", "#2E5A3A", "#2B2B2B", "#C9A227", "#E7E2D6", "#5A2E5A", "#B5541E"];
const GARAGE = ["#F2F0EA", "#E3DCCD", "#8C8C86", "#6B5544"];
const FRONT_DOOR = ["#7A2B26", "#1F3B57", "#2E4A3A", "#3B2F28", "#6E4B32", "#2B2B2B"];
const SIGN = ["#C0392B", "#F2C14E", "#2E86C1", "#27AE60", "#E67E22", "#8E44AD", "#ECF0F1"];
const IRON = "#202326", STEEL = "#8A9096", ALU = "#A9AFB3", WOOD = "#7A5A3E", DARK = "#1E2124";
const LIMESTONE = "#D9D0BE", BROWNSTONE_TRIM = "#8C6A55", GRANITE = "#8E8A86", OPENING = "#16191B";

// ---- kits ---------------------------------------------------------------------------------------
// wall: [surface, palette]; roof: the form over the walls; trim: how windows are dressed;
// the rest are features below, each a probability or a setting. Surfaces: stucco (plaster),
// siding (painted lap boards), brick, stone (brownstone), concrete, metal (corrugated), tile
// (Japanese ceramic facade tile), curtain (glass curtain wall).
const HOUSE = { trim: "house", gutters: true, path: true, lamp: true };
const KITS = {
  // Single family and small multifamily
  bungalow: { ...HOUSE, wall: ["stucco", STUCCO], roof: { form: ["gable"], pitch: [18, 24], mat: "shingle", eave: 0.7 },
    garage: 0.35, porch: 0.75, chimney: 0.25, shutters: 0.05, condenser: 0.5, mailbox: 1 },
  "single family": { ...HOUSE, wall: ["stucco", STUCCO, "siding", SIDING], roof: { form: ["hip", "gable"], pitch: [20, 30], mat: ["clay", "shingle", "shingle"], eave: 0.6 },
    garage: 0.7, porch: 0.35, chimney: 0.4, shutters: 0.3, condenser: 0.7, mailbox: 1 },
  "ranch house": { ...HOUSE, wall: ["stucco", STUCCO, "siding", SIDING], roof: { form: ["hip", "hip", "gable"], pitch: [16, 22], mat: "shingle", eave: 0.75 },
    garage: 0.9, porch: 0.15, chimney: 0.35, shutters: 0.25, condenser: 0.85, mailbox: 1 },
  "two-story house": { ...HOUSE, wall: ["siding", SIDING, "stucco", STUCCO], roof: { form: ["gable", "gable", "hip"], pitch: [26, 34], mat: "shingle", eave: 0.5 },
    garage: 0.85, porch: 0.4, chimney: 0.45, shutters: 0.5, condenser: 0.8, mailbox: 1 },
  duplex: { ...HOUSE, wall: ["siding", SIDING, "stucco", STUCCO], roof: { form: ["gable"], pitch: [22, 30], mat: "shingle", eave: 0.5 },
    garage: 0.3, porch: 0.6, shutters: 0.3, condenser: 0.6, mailbox: 1 },
  "pencil house": { trim: "tokyo", lamp: true, wall: ["siding", ["#ECEAE4", "#D9D6CE", "#C7CDD1", "#E4DCCB", "#BFC4BD"], "tile", TILE],
    roof: { form: ["shed", "flat"], pitch: [8, 12], mat: "metal", eave: 0.35 }, balcony: { p: 0.6, style: "tokyo" }, acUnits: 0.8, gutters: true, railRoof: 0.5 },
  // Apartments
  dingbat: { trim: "modern", wall: ["stucco", ["#F2EDE2", "#E9DCC4", "#D7E3E1", "#EED9CF"]], cap: true, beltAt1: true, balcony: { p: 0.5, style: "rail" }, condenser: 0.4, hvac: 0.3 },
  condo: { trim: "modern", wall: ["stucco", STUCCO], cap: true, balcony: { p: 0.9, style: "rail" }, hvac: 0.8 },
  "courtyard apartments": { trim: "house", wall: ["stucco", STUCCO], roof: { form: ["hip", "flat"], pitch: [18, 22], mat: ["clay", "shingle"], eave: 0.5 }, gallery: 0.8, cap: true, hvac: 0.5 },
  "garden apartments": { trim: "house", wall: ["stucco", STUCCO, "siding", SIDING], roof: { form: ["gable", "hip"], pitch: [20, 26], mat: "shingle", eave: 0.5 }, gallery: 1, condenser: 0.6 },
  midrise: { trim: "modern", wall: ["stucco", STUCCO, "concrete", CONCRETE], cap: true, belts: true, balcony: { p: 0.8, style: "rail" }, hvac: 1 },
  "midrise over shops": { trim: "modern", wall: ["stucco", STUCCO, "concrete", CONCRETE], cap: true, belts: true, storefront: { awning: 0.5 }, balcony: { p: 0.7, style: "rail" }, hvac: 1 },
  "small block": { trim: "tokyo", wall: ["tile", TILE, "concrete", CONCRETE], cap: true, balcony: { p: 1, style: "tokyo" }, acUnits: 1, hvac: 0.3 },
  brownstone: { trim: "brownstone", wall: ["stone", STONE], cornice: { depth: 0.5, brackets: true }, base: "rusticated", acWindow: 0.15 },
  walkup: { trim: "masonry", wall: ["brick", BRICK], cornice: { depth: 0.45, brackets: true }, fireEscape: 0.8, acWindow: 0.25, bulkhead: 0.8, tank: 0.35, belts: true },
  "tenement over shops": { trim: "masonry", wall: ["brick", BRICK], cornice: { depth: 0.55, brackets: true }, storefront: { awning: 0.6, grille: 0.4 }, fireEscape: 0.95, acWindow: 0.3, bulkhead: 1, tank: 0.5 },
  "single room occupancy": { trim: "masonry", wall: ["brick", BRICK, "stucco", ["#CFC6B4", "#BDB5A6"]], cornice: { depth: 0.3 }, fireEscape: 0.9, acWindow: 0.3, bulkhead: 0.7 },
  dormitory: { trim: "masonry", wall: ["brick", BRICK], cornice: { depth: 0.3 }, belts: true, hvac: 1, entry: "canopy" },
  // Shops
  "storefront block": { trim: "masonry", wall: ["brick", BRICK, "stucco", STUCCO], cornice: { depth: 0.45, brackets: true }, storefront: { awning: 0.55 }, belts: true, hvac: 0.6 },
  bodega: { trim: "masonry", wall: ["brick", BRICK], cornice: { depth: 0.35 }, storefront: { awning: 0.7, grille: 0.8, rollBox: 0.8 }, acWindow: 0.3 },
  shop: { trim: "tokyo", wall: ["tile", TILE, "siding", ["#E9E7E1", "#D5D8DA", "#CFC8BA"]], cap: true, storefront: { awning: 0.6, rollBox: 0.7, vertical: 0.7 }, acUnits: 0.9 },
  "corner store": { trim: "modern", wall: ["stucco", STUCCO, "brick", BRICK], cap: true, storefront: { awning: 0.5, grille: 0.3 }, hvac: 0.8 },
  "strip retail": { trim: "modern", wall: ["stucco", STUCCO, "concrete", CONCRETE], cap: true, parapet: 1.2, storefront: { canopy: true }, hvac: 1 },
  "big box": { trim: "none", wall: ["concrete", CONCRETE], cap: true, parapet: 2.0, storefront: { vestibule: true }, hvac: 1, roofVents: true },
  "gas station": { trim: "modern", wall: ["stucco", STUCCO], cap: true, parapet: 0.8, storefront: {}, gas: true, hvac: 0.6 },
  warehouse: { trim: "none", wall: ["metal", METAL, "concrete", CONCRETE], cap: true, docks: true, roofVents: true, hvac: 0.4 },
  "yard shed": { trim: "none", wall: ["metal", METAL], roof: { form: ["gable"], pitch: [8, 12], mat: "metal", eave: 0.3 }, rollup: true },
  "campus annex": { trim: "modern", wall: ["concrete", CONCRETE, "brick", BRICK], cap: true, belts: true, hvac: 1, entry: "canopy" },
  "academic hall": { trim: "masonry", wall: ["brick", BRICK], cornice: { depth: 0.6 }, belts: true, hvac: 1, entry: "portico" },
  // Offices and towers
  "office block": { trim: "masonry", wall: ["concrete", CONCRETE, "stone", STONE, "brick", BRICK], cornice: { depth: 0.6 }, base: "granite", belts: true, hvac: 1, bulkhead: 1, entry: "canopy" },
  tower: { trim: "curtain", wall: ["curtain", CURTAIN, "concrete", CONCRETE], crown: true, hvac: 1, entry: "canopy", billboard: 0.25 },
  // Medical
  "medical office": { trim: "modern", wall: ["concrete", CONCRETE], cap: true, bands: true, hvac: 1, entry: "canopy" },
  clinic: { trim: "modern", wall: ["stucco", STUCCO, "concrete", CONCRETE], cap: true, hvac: 1, entry: "canopy" },
  dialysis: { trim: "modern", wall: ["stucco", STUCCO], cap: true, hvac: 1, entry: "canopy" },
  "parking structure": { trim: "none", wall: ["concrete", ["#CFCBC2", "#C4C0B8"]], garageDeck: true },
};
// By map type, for buildings without a kit of their own (named sites, civic buildings).
const BY_TYPE = {
  hospital: { trim: "modern", wall: ["concrete", ["#E6E8EA"]], cap: true, bands: true, hvac: 1, bulkhead: 1, entry: "canopy", ambulanceCanopy: true },
  emsStation: { trim: "modern", wall: ["brick", BRICK, "concrete", ["#D9D2C4"]], cap: true, station: "ems", hvac: 1, flag: true, entry: "hood" },
  fireStation: { trim: "masonry", wall: ["brick", BRICK], cap: true, station: "fire", hvac: 1, flag: true, entry: "hood" },
  policeStation: { trim: "modern", wall: ["concrete", ["#D8D4CC", "#CFCBC2"]], cap: true, base: "granite", bands: true, hvac: 1, flag: true, entry: "canopy" },
  cityHall: { trim: "masonry", wall: ["stone", ["#F4EEE6"]], cornice: { depth: 0.8 }, base: "granite", belts: true, flag: true, entry: "portico", hvac: 1 },
  school: { trim: "masonry", wall: ["brick", BRICK], cap: true, belts: true, hvac: 1, flag: true, entry: "canopy" },
  clinic: { trim: "modern", wall: ["stucco", STUCCO], cap: true, hvac: 1, entry: "canopy" },
  shelter: { trim: "masonry", wall: ["brick", BRICK], cornice: { depth: 0.3 }, hvac: 0.6, entry: "hood" },
  apartment: { trim: "modern", wall: ["stucco", STUCCO], cap: true, hvac: 0.6 },
  condo: { trim: "modern", wall: ["stucco", STUCCO], cap: true, balcony: { p: 0.8, style: "rail" } },
  skyscraper: { trim: "curtain", wall: ["curtain", CURTAIN], crown: true, hvac: 1, entry: "canopy" },
  house: { ...HOUSE, wall: ["stucco", STUCCO], roof: { form: ["gable"], pitch: [22, 28], mat: "shingle", eave: 0.5 }, mailbox: 1 },
  business: { trim: "modern", wall: ["stucco", STUCCO, "concrete", CONCRETE], cap: true, storefront: { awning: 0.4 }, hvac: 0.8, entry: "canopy" },
};
// Named kinds on sites (./maps/sites.js, ./maps/cityMap.js).
const BY_KIND = {
  library: { trim: "masonry", wall: ["stone", ["#F1EBE2"]], cornice: { depth: 0.7 }, base: "granite", entry: "portico", hvac: 1 },
  transit: { trim: "curtain", wall: ["concrete", CONCRETE], cap: true, storefront: { canopy: true }, hvac: 1 },
  mall: { trim: "none", wall: ["concrete", CONCRETE], cap: true, parapet: 2, storefront: { vestibule: true }, hvac: 1, roofVents: true },
  market: { trim: "modern", wall: ["stucco", STUCCO], cap: true, parapet: 1.2, storefront: { canopy: true }, hvac: 1 },
  pharmacy: { trim: "modern", wall: ["stucco", STUCCO], cap: true, parapet: 1, storefront: { awning: 0.3 }, hvac: 1 },
};

// What a building's kind or type resolves to.
export function kitOf(bld) {
  return BY_KIND[bld.kind] ?? KITS[bld.kind] ?? BY_TYPE[bld.type] ?? BY_TYPE.business;
}

/**
 * A building's look, settled once from its id: the wall surface and color, the roof, and which
 * features it has. Pure and cheap: buildWorld asks for it for every shell it draws.
 */
export function styleOf(bld) {
  const kit = kitOf(bld), rnd = seeded(hashSeed(`style:${bld.id}`));
  const pairs = [];
  for (let i = 0; i < kit.wall.length; i += 2) pairs.push([kit.wall[i], kit.wall[i + 1]]);
  const [surface, palette] = pickOf(rnd, pairs);
  const worn = bld.condition === "derelict" ? 0.78 : bld.condition === "worn" ? 0.9 : 1;
  const wallColor = shade(pickOf(rnd, palette), worn);
  const roof = kit.roof ? {
    form: pickOf(rnd, kit.roof.form),
    pitch: (kit.roof.pitch[0] + rnd() * (kit.roof.pitch[1] - kit.roof.pitch[0])) * (Math.PI / 180),
    mat: Array.isArray(kit.roof.mat) ? pickOf(rnd, kit.roof.mat) : kit.roof.mat,
    eave: kit.roof.eave,
  } : null;
  // A flat roof's membrane or gravel. [A] grey to tan built-up roofing.
  const flatRoof = pickOf(rnd, ["#8C8A86", "#A39E94", "#6F7275", "#9A968C", "#7D7A74"]);
  if (roof) roof.color = roof.mat === "clay" ? pickOf(rnd, CLAY) : roof.mat === "metal" ? pickOf(rnd, ["#7D8287", "#5C6B73", "#8A4B3B", "#4E5B52"]) : pickOf(rnd, SHINGLE);
  const roll = (p) => rnd() < (p ?? 0);
  return {
    kit, surface, wallKey: `bld_${surface}`, wallColor, roof: roof?.form === "flat" ? null : roof, flatRoof,
    trim: surface === "brick" || surface === "stone" ? pickOf(rnd, [LIMESTONE, "#CFC5B0", "#E9E3D6"]) : pickOf(rnd, HOUSE_TRIM),
    frame: kit.trim === "house" ? pickOf(rnd, ["#F4F2EC", "#F4F2EC", "#E9E4D8", "#3B3F42"]) : pickOf(rnd, FRAME_DARK),
    door: pickOf(rnd, FRONT_DOOR), awning: pickOf(rnd, AWNING), fascia: pickOf(rnd, FASCIA),
    garage: roll(kit.garage), porch: roll(kit.porch), chimney: roll(kit.chimney), shutters: roll(kit.shutters),
    condenser: roll(kit.condenser), balcony: kit.balcony && roll(kit.balcony.p) ? kit.balcony.style : null,
    fireEscape: roll(kit.fireEscape), bulkhead: roll(kit.bulkhead), tank: roll(kit.tank), hvac: roll(kit.hvac),
    gallery: roll(kit.gallery), acUnits: roll(kit.acUnits), railRoof: roll(kit.railRoof), billboard: roll(kit.billboard),
    awnings: kit.storefront ? roll(kit.storefront.awning) : false, grille: kit.storefront ? roll(kit.storefront.grille) : false,
    rollBox: kit.storefront ? roll(kit.storefront.rollBox) : false, vertical: kit.storefront ? roll(kit.storefront.vertical) : false,
    worn, derelict: bld.condition === "derelict", seed: hashSeed(`fx:${bld.id}`),
    ...bld.look, // a call place's own changes (./places/registry.js)
  };
}

function shade(hex, k) {
  if (k === 1) return hex;
  const v = [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k));
  return `#${v.map((n) => n.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

// ---- roofs (always drawn, far and near) ---------------------------------------------------------

/**
 * The roof over the walls, for pitched kits: slopes, gable ends in the wall's own surface, soffit
 * and fascia. h is the wall top. The slopes pass through the outer wall face at the wall top, so
 * nothing shows between wall and roof. Returns pieces.
 */
export function roofPieces(st, X, Z, h) {
  const r = st.roof;
  if (!r) return [];
  const out = [], e = r.eave, t = Math.tan(r.pitch), along = X >= Z; // ridge along the long side
  const A = (along ? X : Z) + OUT, B = (along ? Z : X) + OUT;   // half run, half span to the wall face
  // In (u, v) = (along the ridge, across it); map to local (x, z).
  const P = (u, y, v) => (along ? [u, y, v] : [v, y, u]);
  const roofKey = `roof_${r.mat}`, ye = h - e * t, ridge = h + B * t, inside = P(0, h + 0.05, 0);
  const tris = [];
  const quad = (a, b, c, d) => tris.push(a, b, c, a, c, d);
  if (r.form === "gable") {
    const ue = A + e * 0.6; // rake overhang a little shorter than the eave
    for (const s of [1, -1]) quad(P(-ue, ye, s * (B + e)), P(ue, ye, s * (B + e)), P(ue, ridge, 0), P(-ue, ridge, 0));
    out.push({ k: roofKey, c: r.color, tris, in: inside, slope: true });
    // Gable ends: the wall carried up to the ridge, in the wall's own finish.
    const ends = [];
    for (const s of [1, -1]) ends.push(P(s * A, h, -B), P(s * A, h, B), P(s * A, ridge - 0.05, 0));
    out.push({ k: st.wallKey, c: st.wallColor, tris: ends, in: P(0, h + 0.3, 0) });
    // Soffit under each eave, and a fascia board along it.
    for (const s of [1, -1]) {
      out.push(box(P, -ue, ue, ye - 0.02, ye, s > 0 ? B : -B - e, s > 0 ? B + e : -B, "fx_trim", st.trim));
      out.push(box(P, -ue, ue, ye - 0.2, ye + 0.02, s > 0 ? B + e - 0.04 : -B - e, s > 0 ? B + e : -B - e + 0.04, "fx_trim", st.trim));
    }
  } else if (r.form === "hip") {
    const ua = A + e, vb = B + e, ur = Math.max(0, ua - vb); // ridge half length
    for (const s of [1, -1]) {
      quad(P(-ua, ye, s * vb), P(ua, ye, s * vb), P(ur, ridge, 0), P(-ur, ridge, 0));
      tris.push(P(s * ua, ye, -vb), P(s * ua, ye, vb), P(s * ur, ridge, 0));
    }
    out.push({ k: roofKey, c: r.color, tris, in: inside, slope: true });
    // Soffit, the gap between the wall top and the eave, and a fascia round the eave.
    out.push(box(P, -ua, ua, ye - 0.02, ye, -vb, vb, "fx_trim", st.trim));
    for (const s of [1, -1]) {
      out.push(box(P, -ua, ua, ye - 0.2, ye + 0.02, s > 0 ? vb - 0.04 : -vb, s > 0 ? vb : -vb + 0.04, "fx_trim", st.trim));
      out.push(box(P, s > 0 ? ua - 0.04 : -ua, s > 0 ? ua : -ua + 0.04, ye - 0.2, ye + 0.02, -vb, vb, "fx_trim", st.trim));
    }
  } else if (r.form === "shed") {
    // One slope rising across the span; side walls carried up as triangles.
    const lo = h, hi = h + 2 * B * t, ue = A + e;
    quad(P(-ue, lo - e * t, -B - e), P(ue, lo - e * t, -B - e), P(ue, hi + e * t, B + e), P(-ue, hi + e * t, B + e));
    out.push({ k: roofKey, c: r.color, tris, in: P(0, lo - 1, 0), slope: true });
    out.push({ k: st.wallKey, c: st.wallColor, tris: [P(A, lo, -B), P(A, lo, B), P(A, hi, B), P(-A, lo, -B), P(-A, lo, B), P(-A, hi, B)], in: P(0, lo + 0.2, 0) });
    out.push(box(P, -A, A, lo, hi, B - 0.1, B + 0.1, st.wallKey, st.wallColor));
  }
  return out;
}
/** A box given in roof (u, y, v) coordinates. */
function box(P, u0, u1, y0, y1, v0, v1, k, c) {
  const a = P(u0, y0, v0), b = P(u1, y1, v1);
  return { k, c, b: [Math.min(a[0], b[0]), Math.max(a[0], b[0]), y0, y1, Math.min(a[2], b[2]), Math.max(a[2], b[2])] };
}

/** Height of the roof's highest point above the ground (for checks and rooftop plant). */
export function roofTop(st, X, Z, h) {
  const r = st.roof;
  if (!r) return h;
  const B = Math.min(X, Z) + OUT, t = Math.tan(r.pitch);
  return r.form === "shed" ? h + (2 * B + r.eave) * t : h + B * t;
}

// ---- everything else (drawn near the player) ----------------------------------------------------

/**
 * The near pieces and the solid ones of a building. `site` is what the world knows about where it
 * stands: { front: the side that faces the street, hidden: sides with a neighbor against them,
 * gap: { side: meters from that wall to the back of the sidewalk } }.
 * rec: { fp, h, floors, layout } as buildWorld records them; st from styleOf().
 */
export function facade(rec, st, site) {
  const { layout, h } = rec, { X, Z, shellDoors: D } = layout;
  const floors = Math.max(1, Math.round((h - 0.6) / FLOOR_H));
  const rnd = seeded(st.seed);
  const pieces = [], solids = [];
  const kit = st.kit, front = site.front, hidden = site.hidden ?? new Set();
  const F = Object.fromEntries(SIDES.map((s) => [s, sideOf(s, X, Z)]));
  const doors = (s) => D[s] ?? [];
  const wins = {};
  for (const s of SIDES) wins[s] = wallWindows(F[s].half, doors(s), layout.walls, F[s].axis, F[s].fixed);
  const ctx = { rec, st, kit, site, X, Z, h, floors, F, wins, doors, pieces, solids, rnd, front, hidden };
  const shown = SIDES.filter((s) => !hidden.has(s));

  // Storeys where the ground floor is a shop front.
  const shopFront = kit.storefront && front ? front : null;

  // Window dressing, every storey of every side that can be seen.
  for (const s of shown) {
    for (let f = 0; f < floors; f++) {
      if (f === 0 && s === shopFront) continue;
      for (const w of wins[s]) windowDress(ctx, s, f, w, s === front);
    }
  }
  if (kit.trim === "curtain") for (const s of shown) curtainWall(ctx, s);
  if (kit.belts || kit.bands) for (const s of shown) belts(ctx, s, kit.bands);
  if (kit.beltAt1) for (const s of shown) belts(ctx, s, false, [1]);
  if (kit.base) for (const s of shown) plinth(ctx, s, kit.base);
  else if (kit.trim === "house") for (const s of shown) plinth(ctx, s, "foundation");
  if (shopFront) storefront(ctx, shopFront, kit.storefront);
  if (kit.cornice) for (const s of shown) cornice(ctx, s, kit.cornice, s === front);
  else if (kit.cap && !st.roof) for (const s of shown) coping(ctx, s, kit.parapet ?? 0);
  if (st.balcony && front) balconies(ctx, front, st.balcony);
  if (st.gallery && front && floors > 1) gallery(ctx, front);
  if (st.fireEscape && front && floors > 2) fireEscape(ctx, front);
  if (st.acUnits) acUnits(ctx, shown);
  if (kit.station) station(ctx, kit.station);
  if (kit.gas && front) gasStation(ctx, front);
  if (kit.docks && front) docks(ctx, front);
  if (kit.rollup && front) rollupDoor(ctx, front);
  if (kit.garageDeck) for (const s of shown) parkingDecks(ctx, s);
  if (st.roof) houseRoofExtras(ctx);
  else rooftop(ctx);
  if (kit.trim === "house" || kit.trim === "tokyo") houseGround(ctx);
  entries(ctx);
  if (kit.flag) flagpole(ctx);
  if (kit.ambulanceCanopy) ambulanceCanopy(ctx);
  if (rec.type === "hospital" && floors >= 5) helipad(ctx);
  const next = site.neighbors ?? [];
  return next.length ? { pieces: clipToNeighbors(pieces, next), solids: solids.filter((s) => !next.some((n) => within(n, s[0], s[2], s[1] - s[4] / 2))) } : { pieces, solids };
}

// ---- keeping out of the building next door --------------------------------------------------------
const SEAM = 0.05; // m: footprints drawn wall to wall may overlap by a rounding's worth
const within = (n, x, z, y, r = 0) => y < n.h && x > n.x0 + SEAM - r && x < n.x1 - SEAM + r && z > n.z0 + SEAM - r && z < n.z1 - SEAM + r;

/**
 * Cornices, eaves, balconies and canopies reach past the footprint, so in a tight row they ran into
 * the building next door and the two surfaces fought. Cut every piece back to the neighbor's wall.
 * neighbors: [{ x0, x1, z0, z1, h }] in this building's local frame; h is how high each one stands.
 */
export function clipToNeighbors(pieces, neighbors) {
  const out = [];
  for (const piece of pieces) {
    let p = piece;
    for (const n of neighbors) {
      if (!p) break;
      if (p.b) p = clipBox(p, n);
      else if (p.tris) {
        if (p.tris.some(([x, y, z]) => within(n, x, z, y))) p = { ...p, tris: p.tris.map((v) => (within(n, v[0], v[2], v[1]) ? outOf(n, v) : v)) };
      } else {
        const [x, z, r, y0] = p.cyl ?? p.cone;
        if (within(n, x, z, y0, r)) p = null;
      }
    }
    if (p) out.push(p);
  }
  return out;
}
/** The point moved to the nearest wall of the neighbor it is in. */
function outOf(n, [x, y, z]) {
  const moves = [[n.x0 + SEAM - x, 0], [n.x1 - SEAM - x, 0], [0, n.z0 + SEAM - z], [0, n.z1 - SEAM - z]];
  const [dx, dz] = moves.reduce((a, b) => (Math.abs(b[0] + b[1]) < Math.abs(a[0] + a[1]) ? b : a));
  return [x + dx, y, z + dz];
}
function clipBox(p, n) {
  const [x0, x1, y0, y1, z0, z1] = p.b, nx0 = n.x0 + SEAM, nx1 = n.x1 - SEAM, nz0 = n.z0 + SEAM, nz1 = n.z1 - SEAM;
  if (y0 >= n.h || x1 <= nx0 || x0 >= nx1 || z1 <= nz0 || z0 >= nz1) return p;
  // What is left on each side of the neighbor; keep the biggest. A tipped box (an awning) is only
  // shortened along the line it tips about, so its slope stays where it was.
  const cuts = [];
  if (p.r?.axis !== "z") cuts.push([x0, Math.min(x1, nx0), y0, y1, z0, z1], [Math.max(x0, nx1), x1, y0, y1, z0, z1]);
  if (p.r?.axis !== "x") cuts.push([x0, x1, y0, y1, z0, Math.min(z1, nz0)], [x0, x1, y0, y1, Math.max(z0, nz1), z1]);
  const size = (b) => Math.max(0, b[1] - b[0]) * Math.max(0, b[5] - b[4]);
  const best = cuts.filter((b) => b[1] - b[0] > 0.004 && b[5] - b[4] > 0.004).sort((a, b) => size(b) - size(a))[0];
  return best ? { ...p, b: best } : null;
}

// A piece may not stand in a doorway: nothing below head height in line with a door gap, however
// far out from the wall (so the way in from the street stays open).
function blocksDoor(ctx, s, s0, s1, y0) {
  if (y0 >= 2.3) return false;
  return ctx.doors(s).some(([g0, g1]) => s0 < g1 + 0.05 && s1 > g0 - 0.05);
}

function windowDress(ctx, s, f, w, isFront) {
  const { st, F, pieces, rnd, kit } = ctx, Fs = F[s];
  const sill = f * FLOOR_H + SILL, head = f * FLOOR_H + HEAD, { w0, w1, mid } = w;
  if (st.derelict && f === 0 && rnd() < 0.6) {
    // Boarded up: a sheet of plywood over the opening.
    pieces.push(wallBox(Fs, w0 - 0.05, w1 + 0.05, sill - 0.05, head + 0.05, OUT, OUT + 0.03, "fx_trim", "#9C8463"));
    return;
  }
  const trim = kit.trim;
  if (trim === "none" || trim === "curtain") return;
  // Blinds and curtains: the whole street front, and the lower two storeys of the other walls. [G]
  if (isFront || f < 2) behindGlass(ctx, s, f, w, sill, head);
  // The street front gets the whole window up to the fourth storey; other walls and the storeys
  // above that get the pieces that read from a distance (sill and head). [G] a vertex budget.
  const full = isFront && f < 4, frame = st.frame;
  // The glass of a storey nobody can enter is a box 0.02 m proud of the wall face; muntins sit on it.
  const mull = [OUT, OUT + 0.04];
  if (full) {
    pieces.push(wallBox(Fs, w0 - 0.07, w0, sill, head, OUT - 0.02, OUT + 0.05, "fx_trim", frame));
    pieces.push(wallBox(Fs, w1, w1 + 0.07, sill, head, OUT - 0.02, OUT + 0.05, "fx_trim", frame));
  }
  if (trim === "masonry" || trim === "brownstone") {
    // Stone sill and lintel, wider than the opening. [A] about 100 mm proud, 150-250 mm deep.
    pieces.push(wallBox(Fs, w0 - 0.12, w1 + 0.12, sill - 0.1, sill, OUT, OUT + 0.09, "fx_stone", st.trim));
    const hood = trim === "brownstone" ? 0.32 : 0.22, stone = trim === "brownstone" ? BROWNSTONE_TRIM : st.trim;
    pieces.push(wallBox(Fs, w0 - 0.15, w1 + 0.15, head, head + hood, OUT, OUT + (trim === "brownstone" ? 0.14 : 0.06), "fx_stone", stone));
    if (trim === "brownstone" && full) pieces.push(wallBox(Fs, w0 - 0.2, w1 + 0.2, head + hood, head + hood + 0.05, OUT, OUT + 0.2, "fx_stone", stone));
    // Double hung: a meeting rail across the middle.
    if (full) pieces.push(wallBox(Fs, w0, w1, (sill + head) / 2 - 0.03, (sill + head) / 2 + 0.03, ...mull, "fx_trim", frame));
  } else if (trim === "house") {
    pieces.push(wallBox(Fs, w0 - 0.1, w1 + 0.1, sill - 0.05, sill + 0.01, OUT, OUT + 0.07, "fx_trim", st.trim));
    pieces.push(wallBox(Fs, w0 - 0.07, w1 + 0.07, head, head + 0.09, OUT - 0.02, OUT + 0.05, "fx_trim", frame));
    if (full) {
      // A slider: one vertical mullion.
      pieces.push(wallBox(Fs, mid - 0.03, mid + 0.03, sill, head, ...mull, "fx_trim", frame));
      if (st.shutters) for (const [a, b] of [[w0 - 0.55, w0 - 0.09], [w1 + 0.09, w1 + 0.55]]) {
        if (b < -Fs.half + 0.1 || a > Fs.half - 0.1) continue;
        pieces.push(wallBox(Fs, a, b, sill - 0.05, head + 0.05, OUT, OUT + 0.04, "fx_trim", st.door));
      }
    }
  } else if (trim === "modern" || trim === "tokyo") {
    pieces.push(wallBox(Fs, w0 - 0.05, w1 + 0.05, sill - 0.04, sill, OUT, OUT + 0.06, "fx_metal", ALU));
    if (full) {
      pieces.push(wallBox(Fs, w0 - 0.05, w1 + 0.05, head, head + 0.05, OUT - 0.02, OUT + 0.04, "fx_metal", trim === "tokyo" ? ALU : frame));
      pieces.push(wallBox(Fs, mid - 0.025, mid + 0.025, sill, head, ...mull, "fx_metal", trim === "tokyo" ? ALU : frame));
    }
    // Tokyo: a grille over the street-side ground floor windows. [A] common on Japanese houses.
    if (trim === "tokyo" && isFront && f === 0) for (let k = 0; k < 6; k++) {
      const x = w0 + (k + 0.5) * (WIN_W / 6);
      pieces.push(wallBox(Fs, x - 0.012, x + 0.012, sill + 0.05, head - 0.05, OUT + 0.08, OUT + 0.11, "fx_metal", ALU));
    }
  }
  // A window air conditioner here and there, upper storeys. [A] about 0.6 x 0.4 m, half outside.
  if (st.kit.acWindow && f > 0 && rnd() < st.kit.acWindow) {
    pieces.push(wallBox(Fs, mid - 0.3, mid + 0.3, sill, sill + 0.38, OUT - 0.05, OUT + 0.42, "fx_metal", "#D9DAD6"));
  }
}

const BLINDS = ["#E8E4DA", "#D9D2C2", "#C9C4BA", "#EDEBE6", "#B8AE9C"];
const DRAPES = ["#8A5A4C", "#5E6E7E", "#C7B79A", "#6F7D64", "#E4DED2", "#7A6A86"];

/**
 * What shows in a window from the street: a blind part way down, a pair of curtains, or a bare
 * pane, so no two windows in a row read alike. On a storey that can be walked into it hangs just
 * inside the pane; on a solid one, just proud of the dark glass. Its own random stream, seeded
 * per window, so it does not reshuffle the building's other features. [G] how often each.
 */
function behindGlass(ctx, s, f, w, sill, head) {
  const { F, pieces, st } = ctx, Fs = F[s], { w0, w1 } = w;
  const rnd = seeded(st.seed ^ hashSeed(`${s}${f}:${w.mid.toFixed(1)}`));
  const [o0, o1] = f < seeThrough(ctx) ? [OUT - 0.14, OUT - 0.125] : [OUT + 0.02, OUT + 0.028];
  const roll = rnd();
  if (roll < 0.34) {
    const drop = (head - sill) * (0.2 + rnd() * 0.55);
    pieces.push(wallBox(Fs, w0 + 0.02, w1 - 0.02, head - drop, head - 0.01, o0, o1, "fx_trim", pickOf(rnd, BLINDS)));
  } else if (roll < 0.58) {
    const wide = 0.16 + rnd() * 0.2, c = pickOf(rnd, DRAPES);
    pieces.push(wallBox(Fs, w0 + 0.01, w0 + wide, sill + 0.02, head - 0.02, o0, o1, "fx_trim", c));
    pieces.push(wallBox(Fs, w1 - wide, w1 - 0.01, sill + 0.02, head - 0.02, o0, o1, "fx_trim", c));
  }
}
/** How many storeys can be seen into (buildWorld buildShell decides the same way). */
const seeThrough = (ctx) => (ctx.rec.layout.stair || ctx.rec.layout.walkUp ? ctx.floors : 1);

const GLAZING = ["#8FA9BD", "#86A0B5", "#97AFC0", "#7E98AE"];

/** Curtain wall: a mullion every 1.5 m up the whole face and a spandrel band at each floor. */
function curtainWall(ctx, s) {
  const { F, h, floors, pieces, st } = ctx, Fs = F[s], half = Fs.half;
  const n = Math.max(2, Math.round((2 * half) / 1.5));
  for (let i = 0; i <= n; i++) {
    const x = -half + (i * 2 * half) / n, overDoor = blocksDoor(ctx, s, x - 0.04, x + 0.04, 0);
    pieces.push(wallBox(Fs, x - 0.04, x + 0.04, overDoor ? DOOR_H + 0.15 : 0, h - 0.2, OUT, OUT + 0.12, "fx_metal", "#5B6166"));
  }
  for (let f = 0; f < floors; f++) {
    const y = f * FLOOR_H;
    if (f) pieces.push(wallBox(Fs, -half, half, y - 0.45, y + 0.5, OUT, OUT + 0.06, "fx_trim", shade(st.wallColor, 0.55)));
    // Reflective glazing bay by bay between the spandrels, over the shell's own openings, down to
    // a low kerb in the lobby. Its inward face is left out, so the view out stays clear.
    const rnd = seeded(st.seed ^ hashSeed(`${s}${f}`)), foot = f ? y + 0.5 : 0.2;
    for (let i = 0; i < n; i++) {
      const x = -half + (i * 2 * half) / n, x0 = x + 0.04, x1 = x + (2 * half) / n - 0.04;
      if (!f && blocksDoor(ctx, s, x0, x1, foot)) continue;
      pieces.push(wallBox(Fs, x0, x1, foot, Math.min(y + FLOOR_H - 0.45, h - 0.2), OUT, OUT + 0.03, "fx_glass", pickOf(rnd, GLAZING)));
    }
  }
}

/** A band at floor lines: a string course in masonry, a spandrel band on modern fronts. */
function belts(ctx, s, spandrel, only = null) {
  const { F, floors, pieces, st } = ctx, Fs = F[s];
  for (let f = 1; f < floors; f++) {
    if (only && !only.includes(f)) continue;
    const y = f * FLOOR_H;
    if (spandrel) pieces.push(wallBox(Fs, -Fs.half - OUT, Fs.half + OUT, y - 0.35, y + 0.6, OUT, OUT + 0.05, "fx_trim", shade(st.wallColor, 0.82)));
    else pieces.push(wallBox(Fs, -Fs.half - OUT, Fs.half + OUT, y - 0.1, y + 0.08, OUT, OUT + 0.07, "fx_stone", st.trim));
  }
}

/**
 * A base course under the ground floor windows: rusticated stone, a granite plinth, or on a house
 * the concrete of the foundation showing below the siding or stucco. [A] 150-300 mm exposed.
 */
function plinth(ctx, s, kind) {
  const { F, pieces } = ctx, Fs = F[s];
  const top = kind === "rusticated" ? SILL - 0.05 : kind === "foundation" ? 0.28 : 0.7;
  const c = kind === "rusticated" ? "#7C5E4C" : kind === "foundation" ? "#A9A59E" : GRANITE;
  for (const [a, b] of wallSpans(-Fs.half - OUT, Fs.half + OUT, ctx.doors(s).map(([g0, g1]) => [g0 - 0.05, g1 + 0.05]))) {
    pieces.push(wallBox(Fs, a, b, 0, top, OUT, OUT + (kind === "foundation" ? 0.03 : 0.06), "fx_stone", c));
    if (kind === "rusticated") for (let y = 0.3; y < top; y += 0.3) pieces.push(wallBox(Fs, a, b, y - 0.02, y, OUT + 0.06, OUT + 0.07, "fx_stone", "#5E4638"));
  }
}

/** The ground floor shop front on the street side. */
function storefront(ctx, s, opt) {
  const { F, wins, pieces, solids, st, rnd, h } = ctx, Fs = F[s], half = Fs.half;
  const doors = ctx.doors(s);
  const glassTop = Math.min(2.55, h - 0.5);
  // Kick plate and display glass between the real openings; pilasters at the corners.
  pieces.push(wallBox(Fs, -half - OUT, -half + 0.35, 0, glassTop + 0.1, OUT, OUT + 0.12, "fx_stone", st.trim));
  pieces.push(wallBox(Fs, half - 0.35, half + OUT, 0, glassTop + 0.1, OUT, OUT + 0.12, "fx_stone", st.trim));
  const holes = [...wins[s].map((w) => [w.w0 - 0.07, w.w1 + 0.07]), ...doors.map(([g0, g1]) => [g0 - 0.08, g1 + 0.08])];
  for (const [a, b] of wallSpans(-half + 0.35, half - 0.35, holes)) {
    if (b - a < 0.1) continue;
    pieces.push(wallBox(Fs, a, b, 0, 0.45, OUT, OUT + 0.05, "fx_trim", DARK));
    pieces.push(wallBox(Fs, a, b, 0.45, glassTop, OUT, OUT + 0.025, "glass", "#FFFFFF"));
    for (let x = a; x <= b + 0.01; x += Math.max(1.2, (b - a) / Math.max(1, Math.round((b - a) / 1.6)))) {
      pieces.push(wallBox(Fs, Math.min(x, b) - 0.03, Math.min(x, b) + 0.03, 0.45, glassTop, OUT, OUT + 0.06, "fx_metal", "#3A3F44"));
    }
  }
  // Below and over each real window: the same glass, so the shop reads as one front.
  for (const w of wins[s]) {
    pieces.push(wallBox(Fs, w.w0, w.w1, 0, 0.45, OUT, OUT + 0.05, "fx_trim", DARK));
    pieces.push(wallBox(Fs, w.w0, w.w1, 0.45, SILL, OUT, OUT + 0.025, "glass", "#FFFFFF"));
    pieces.push(wallBox(Fs, w.w0 - 0.07, w.w1 + 0.07, SILL - 0.04, SILL, OUT, OUT + 0.06, "fx_metal", "#3A3F44"));
    for (const x of [w.w0 - 0.035, w.w1 + 0.035]) pieces.push(wallBox(Fs, x - 0.035, x + 0.035, 0.45, glassTop, OUT, OUT + 0.06, "fx_metal", "#3A3F44"));
    if (ctx.st.grille) for (let k = 0; k < 7; k++) {
      const x = w.w0 + (k + 0.5) * (WIN_W / 7);
      pieces.push(wallBox(Fs, x - 0.012, x + 0.012, SILL + 0.05, HEAD, OUT + 0.08, OUT + 0.11, "fx_metal", IRON));
    }
  }
  // Transom bar and the sign band over the front.
  pieces.push(wallBox(Fs, -half + 0.35, half - 0.35, glassTop, glassTop + 0.1, OUT, OUT + 0.07, "fx_metal", "#3A3F44"));
  const bandTop = Math.min(glassTop + 0.85, h - 0.15);
  if (bandTop - glassTop > 0.35) pieces.push(wallBox(Fs, -half + 0.2, half - 0.2, glassTop + 0.1, bandTop, OUT, OUT + 0.16, "fx_trim", st.fascia));
  if (st.rollBox) pieces.push(wallBox(Fs, -half + 0.4, half - 0.4, glassTop + 0.1, glassTop + 0.4, OUT + 0.16, OUT + 0.32, "fx_metal", "#9AA0A4"));
  // Awnings: canvas tipped down 25 degrees, one over each opening or run of glass. [A] 1.0-1.5 m projection.
  if (st.awnings && !st.derelict) {
    const proj = 1.3, drop = (25 * Math.PI) / 180, top = glassTop + 0.35, runs = [];
    for (const w of wins[s]) runs.push([w.w0 - 0.25, w.w1 + 0.25]);
    if (!runs.length) runs.push([-half + 0.5, half - 0.5]);
    for (const [a, b] of runs) {
      pieces.push(wallBox(Fs, a, b, top - 0.03, top, OUT, OUT + proj, "fx_trim", st.awning, drop, OUT, top));
      const yEnd = top - proj * Math.sin(drop), oEnd = OUT + proj * Math.cos(drop);
      pieces.push(wallBox(Fs, a, b, yEnd - 0.25, yEnd, oEnd - 0.03, oEnd, "fx_trim", st.awning));
    }
  }
  // Tokyo: upright signboards standing out from the front above the shop. [A] tategaki kanban.
  if (st.vertical && h > 4.5) {
    const x = rnd() < 0.5 ? -half + 0.6 : half - 0.6, y0 = glassTop + 0.9, y1 = Math.min(h - 0.3, y0 + 2.6 + rnd() * 1.6);
    pieces.push(wallBox(Fs, x - 0.05, x + 0.05, y0, y1, OUT + 0.15, OUT + 0.85, "fx_trim", pickOf(rnd, SIGN)));
    pieces.push(wallBox(Fs, x - 0.03, x + 0.03, y0 + 0.2, y0 + 0.28, OUT, OUT + 0.15, "fx_metal", STEEL));
    pieces.push(wallBox(Fs, x - 0.03, x + 0.03, y1 - 0.28, y1 - 0.2, OUT, OUT + 0.15, "fx_metal", STEEL));
  }
  // Strip mall: a flat canopy along the whole front on posts. [A] about 2.5-3 m deep, 3 m clear.
  if (opt.canopy) {
    const depth = Math.min(2.8, Math.max(1.5, (ctx.site.gap?.[s] ?? 3) - 0.6)), y = Math.min(3.1, h - 0.3);
    pieces.push(wallBox(Fs, -half, half, y, y + 0.35, OUT, OUT + depth, "fx_trim", st.trim));
    pieces.push(wallBox(Fs, -half, half, y + 0.35, y + 0.95, OUT + depth - 0.05, OUT + depth + 0.05, "fx_trim", st.fascia));
    for (const x of postsAlong(-half + 0.4, half - 0.4, 6)) {
      if (blocksDoor(ctx, s, x - 0.6, x + 0.6, 0)) continue;
      pieces.push(wallBox(Fs, x - 0.15, x + 0.15, 0, y, OUT + depth - 0.4, OUT + depth - 0.1, "fx_trim", st.trim));
      solids.push(solid(Fs, x - 0.15, x + 0.15, 0, y, OUT + depth - 0.4, OUT + depth - 0.1));
    }
  }
  // Big box: a glass vestibule round the door, taller than the wall's own glass.
  if (opt.vestibule) {
    const c = doors.length ? (doors[0][0] + doors[0][1]) / 2 : 0, w = 4;
    pieces.push(wallBox(Fs, c - w, c + w, glassTop + 0.3, glassTop + 1.3, OUT, OUT + 0.3, "fx_trim", st.fascia));
  }
}

const postsAlong = (a, b, step) => {
  const n = Math.max(1, Math.round((b - a) / step)), out = [];
  for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n);
  return out;
};
/** A collider as a local box [cx, cy, cz, w, h, d] (buildWorld turns it with the building). */
function solid(Fs, s0, s1, y0, y1, o0, o1) {
  const b = wallBox(Fs, s0, s1, y0, y1, o0, o1).b;
  return [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2, b[1] - b[0], b[3] - b[2], b[5] - b[4]];
}

/** Cornice: a projecting crown with a frieze and, on the street front, brackets under it. */
function cornice(ctx, s, { depth, brackets }, isFront) {
  const { F, h, pieces, st } = ctx, Fs = F[s], half = Fs.half + OUT;
  const c = st.surface === "brick" ? shade(st.trim, 0.92) : st.surface === "stone" ? BROWNSTONE_TRIM : st.trim;
  const k = isFront ? 1 : 0.6, d = depth * k;
  // Frieze, crown and a cap over the wall top. [A] a crown projecting 0.3-0.6 m.
  pieces.push(wallBox(Fs, -half, half, h - 0.95, h - 0.4, OUT, OUT + 0.1, "fx_stone", c));
  pieces.push(wallBox(Fs, -half - d * 0.6, half + d * 0.6, h - 0.4, h - 0.15, OUT, OUT + d * 0.7, "fx_stone", c));
  pieces.push(wallBox(Fs, -half - d, half + d, h - 0.15, h + 0.1, -OUT, OUT + d, "fx_stone", c));
  if (brackets && isFront) for (let x = -half + 0.3; x <= half - 0.3; x += 0.9) {
    pieces.push(wallBox(Fs, x - 0.07, x + 0.07, h - 0.85, h - 0.4, OUT + 0.1, OUT + d * 0.6, "fx_stone", c));
  }
}

/** Coping on a flat roof's parapet, and a taller parapet where the kit asks for one. */
function coping(ctx, s, parapet) {
  const { F, h, pieces, st } = ctx, Fs = F[s], half = Fs.half + OUT;
  if (parapet) pieces.push(wallBox(Fs, -half, half, h, h + parapet, -OUT, OUT, st.wallKey, st.wallColor));
  const top = h + parapet;
  pieces.push(wallBox(Fs, -half - 0.05, half + 0.05, top, top + 0.07, -OUT - 0.05, OUT + 0.05, "fx_metal", "#8C9296"));
}

/** Balconies on the street side, one to a window, every storey above the ground. */
function balconies(ctx, s, style) {
  const { F, wins, floors, pieces, st } = ctx, Fs = F[s];
  const deep = style === "tokyo" ? 1.0 : 1.3;
  // Pairs of neighboring windows share one balcony.
  const groups = [];
  for (const w of wins[s]) {
    const g = groups[groups.length - 1];
    if (g && w.w0 - g[1] < 1.2 && g[2] < 2) { g[1] = w.w1; g[2]++; } else groups.push([w.w0, w.w1, 1]);
  }
  for (let f = 1; f < floors; f++) {
    const y = f * FLOOR_H;
    for (const [a0, b0] of groups) {
      const a = Math.max(-Fs.half, a0 - 0.5), b = Math.min(Fs.half, b0 + 0.5);
      pieces.push(wallBox(Fs, a, b, y - 0.18, y, OUT, OUT + deep, "fx_stone", "#BEB9B0"));
      if (style === "tokyo") {
        // Solid front panel, as most Japanese apartment balconies have. [A]
        pieces.push(wallBox(Fs, a, b, y, y + 1.1, OUT + deep - 0.08, OUT + deep, "fx_trim", shade(st.wallColor, 0.95)));
        for (const e of [a, b - 0.08]) pieces.push(wallBox(Fs, e, e + 0.08, y, y + 1.1, OUT, OUT + deep, "fx_trim", shade(st.wallColor, 0.95)));
        pieces.push(wallBox(Fs, a + 0.2, b - 0.2, y + 1.8, y + 1.84, OUT + deep - 0.3, OUT + deep - 0.26, "fx_metal", ALU)); // laundry pole
      } else {
        // [E] guard 1.07 m (42 in): a glass panel between a top rail and posts, as most new
        // balconies have it now.
        pieces.push(wallBox(Fs, a, b, y + 1.02, y + 1.07, OUT + deep - 0.05, OUT + deep, "fx_metal", IRON));
        pieces.push(wallBox(Fs, a, b, y + 0.05, y + 1.02, OUT + deep - 0.03, OUT + deep - 0.02, "pane", "#FFFFFF"));
        for (const e of [a, b - 0.04]) pieces.push(wallBox(Fs, e, e + 0.04, y, y + 1.07, OUT, OUT + deep, "fx_metal", IRON));
      }
    }
  }
}

/** Motel-style open walkway along the street front at each upper storey, with a stair at one end. */
function gallery(ctx, s) {
  const { F, floors, pieces, solids, st } = ctx, Fs = F[s], half = Fs.half, deep = 1.4;
  for (let f = 1; f < floors; f++) {
    const y = f * FLOOR_H;
    pieces.push(wallBox(Fs, -half, half, y - 0.25, y, OUT, OUT + deep, "fx_stone", "#C9C3B8"));
    if (st.seed % 2) pieces.push(wallBox(Fs, -half, half, y, y + 1.07, OUT + deep - 0.15, OUT + deep, st.wallKey, st.wallColor));
    else {
      pieces.push(wallBox(Fs, -half, half, y + 0.95, y + 1.07, OUT + deep - 0.06, OUT + deep, "fx_trim", st.trim));
      for (let x = -half + 0.15; x < half; x += 0.3) pieces.push(wallBox(Fs, x - 0.015, x + 0.015, y, y + 0.95, OUT + deep - 0.045, OUT + deep - 0.015, "fx_metal", IRON));
    }
  }
  // Posts under the walkway (solid), clear of the doors.
  for (const x of postsAlong(-half + 0.2, half - 0.2, 4)) {
    if (blocksDoor(ctx, s, x - 0.5, x + 0.5, 0)) continue;
    pieces.push(wallBox(Fs, x - 0.1, x + 0.1, 0, FLOOR_H - 0.25, OUT + deep - 0.25, OUT + deep - 0.05, "fx_trim", st.trim));
    solids.push(solid(Fs, x - 0.1, x + 0.1, 0, FLOOR_H - 0.25, OUT + deep - 0.25, OUT + deep - 0.05));
  }
}

/** New York fire escape: a platform at each upper storey over a pair of windows, stairs between. */
function fireEscape(ctx, s) {
  const { F, wins, floors, pieces } = ctx, Fs = F[s];
  const ws = wins[s];
  if (ws.length < 2) return;
  const i = Math.floor((ws.length - 2) / 2), a = ws[i].w0 - 0.5, b = ws[i + 1].w1 + 0.5, deep = 1.15;
  const plat = (f) => f * FLOOR_H + 0.55; // [A] platform a little under the sill, stepped onto from the window
  for (let f = 1; f < floors; f++) {
    const y = plat(f);
    pieces.push(wallBox(Fs, a, b, y - 0.05, y, OUT, OUT + deep, "fx_metal", IRON));
    pieces.push(wallBox(Fs, a, b, y + 0.95, y + 1.0, OUT + deep - 0.04, OUT + deep, "fx_metal", IRON));
    pieces.push(wallBox(Fs, a, b, y + 0.45, y + 0.48, OUT + deep - 0.03, OUT + deep, "fx_metal", IRON));
    for (let x = a; x <= b + 0.01; x += (b - a) / 6) pieces.push(wallBox(Fs, x - 0.015, x + 0.015, y, y + 1.0, OUT + deep - 0.03, OUT + deep, "fx_metal", IRON));
    for (const e of [a, b - 0.03]) pieces.push(wallBox(Fs, e, e + 0.03, y, y + 1.0, OUT, OUT + deep, "fx_metal", IRON));
    // Brackets under the platform back to the wall.
    for (const e of [a + 0.2, b - 0.2]) pieces.push(wallBox(Fs, e - 0.02, e + 0.02, y - 0.6, y - 0.05, OUT, OUT + 0.05, "fx_metal", IRON));
    if (f < floors - 1) {
      // A stair along the platform's outer half, up to the next one. [A] steep, about 55 degrees.
      const rise = FLOOR_H, run = Math.min(b - a - 0.3, rise / Math.tan((55 * Math.PI) / 180)), len = Math.hypot(rise, run);
      const ang = Math.atan2(rise, run) * (f % 2 ? 1 : -1);
      const mid = (a + b) / 2, ym = y + rise / 2, [mx, mz] = at(Fs, mid, OUT + deep - 0.4);
      const st = Fs.axis === "z"
        ? { k: "fx_metal", c: IRON, b: [mx - 0.3, mx + 0.3, ym - 0.04, ym + 0.04, mz - len / 2, mz + len / 2], r: { axis: "x", a: ang, o: [mx, ym, mz] } }
        : { k: "fx_metal", c: IRON, b: [mx - len / 2, mx + len / 2, ym - 0.04, ym + 0.04, mz - 0.3, mz + 0.3], r: { axis: "z", a: ang, o: [mx, ym, mz] } };
      pieces.push(st);
    }
  }
  // The drop ladder hanging from the lowest platform, folded up out of reach.
  const y1 = plat(1), lx = b - 0.45;
  for (const e of [lx - 0.2, lx + 0.2]) pieces.push(wallBox(Fs, e - 0.015, e + 0.015, y1 - 1.6, y1, OUT + deep - 0.12, OUT + deep - 0.09, "fx_metal", IRON));
  for (let y = y1 - 1.5; y < y1; y += 0.3) pieces.push(wallBox(Fs, lx - 0.2, lx + 0.2, y - 0.012, y + 0.012, OUT + deep - 0.12, OUT + deep - 0.09, "fx_metal", IRON));
}

/** Tokyo: split air conditioner outdoor units on brackets and, at the back, a gas meter. */
function acUnits(ctx, shown) {
  const { F, floors, pieces, rnd, wins } = ctx;
  for (const s of shown) {
    if (s === ctx.front) continue;
    const Fs = F[s];
    for (let f = 0; f < floors; f++) {
      if (rnd() < 0.45) continue;
      const w = wins[s].length ? pickOf(rnd, wins[s]) : null;
      const x = w ? (w.w1 + 0.45 < Fs.half - 0.4 ? w.w1 + 0.45 : w.w0 - 0.45) : 0;
      if (Math.abs(x) > Fs.half - 0.4 || (f === 0 && blocksDoor(ctx, s, x - 0.4, x + 0.4, 0))) continue;
      const y = f * FLOOR_H + (f === 0 ? 0.15 : 0.4);
      // [A] a 2.5 kW outdoor unit is about 0.8 x 0.55 x 0.29 m.
      pieces.push(wallBox(Fs, x - 0.4, x + 0.4, y, y + 0.55, OUT + 0.05, OUT + 0.34, "fx_metal", "#E4E4DF"));
      pieces.push(wallBox(Fs, x - 0.22, x + 0.22, y + 0.06, y + 0.5, OUT + 0.34, OUT + 0.36, "fx_trim", "#4A4E51"));
      if (f > 0) pieces.push(wallBox(Fs, x - 0.45, x + 0.45, y - 0.05, y, OUT, OUT + 0.38, "fx_metal", STEEL));
    }
  }
}

/** Fire and EMS stations: framed bay doors, a colored band, the department's red or blue. */
function station(ctx, kind) {
  const { F, pieces, h } = ctx;
  const open = ctx.rec.layout.bayDoorH; // a bay that can be driven through: nothing hangs in its opening
  const band = kind === "fire" ? "#A8302A" : "#2A4F7A";
  for (const s of SIDES) {
    if (ctx.hidden.has(s)) continue;
    const Fs = F[s];
    // The department's stripe, just over the ground floor windows (clear of the storey above).
    let from = -Fs.half - OUT;
    for (const [g0, g1] of open ? [...ctx.doors(s)].sort((p, q) => p[0] - q[0]) : []) {
      if (g1 - g0 < 3) continue;
      pieces.push(wallBox(Fs, from, g0, HEAD + 0.45, Math.min(h - 0.3, HEAD + 0.95), OUT, OUT + 0.05, "fx_trim", band));
      from = g1;
    }
    pieces.push(wallBox(Fs, from, Fs.half + OUT, HEAD + 0.45, Math.min(h - 0.3, HEAD + 0.95), OUT, OUT + 0.05, "fx_trim", band));
    for (const [g0, g1] of ctx.doors(s)) {
      if (g1 - g0 < 3) continue;
      const top = 4.3; // [A] apparatus door about 4.3 m (14 ft) high; the shell's opening is 2.1 m
      pieces.push(wallBox(Fs, g0 - 0.3, g0, 0, top + 0.3, OUT, OUT + 0.15, "fx_stone", "#D8D4CC"));
      pieces.push(wallBox(Fs, g1, g1 + 0.3, 0, top + 0.3, OUT, OUT + 0.15, "fx_stone", "#D8D4CC"));
      pieces.push(wallBox(Fs, g0 - 0.3, g1 + 0.3, top, top + 0.3, OUT, OUT + 0.15, "fx_stone", "#D8D4CC"));
      if (!open) {
        // The roll-up door's upper panels with their window band, above the opening the shell cut.
        pieces.push(wallBox(Fs, g0, g1, DOOR_H + 0.05, top, OUT - 0.05, OUT + 0.02, "fx_trim", kind === "fire" ? "#B8322B" : "#E9E6DE"));
        for (let y = DOOR_H + 0.5; y < top; y += 0.55) pieces.push(wallBox(Fs, g0, g1, y - 0.015, y + 0.015, OUT + 0.02, OUT + 0.04, "fx_trim", "#8A8A85"));
        pieces.push(wallBox(Fs, g0 + 0.3, g1 - 0.3, top - 0.9, top - 0.6, OUT + 0.02, OUT + 0.04, "glass", "#FFFFFF"));
      }
      // Bollards each side of the bay, painted yellow. [A] steel pipe about 0.15 m, 1.1 m high.
      for (const x of [g0 - 0.5, g1 + 0.5]) {
        const [cx, cz] = at(Fs, x, OUT + 0.4);
        pieces.push({ k: "fx_trim", c: "#E3B21C", cyl: [cx, cz, 0.08, 0, 1.1], n: 8 });
        ctx.solids.push([cx, 0.55, cz, 0.16, 1.1, 0.16]);
      }
    }
  }
}

/** Gas station: a canopy over pump islands between the shop and the street, and a price pylon. */
function gasStation(ctx, s) {
  const { F, pieces, solids, st, site, rnd } = ctx, Fs = F[s];
  const gap = site.gap?.[s] ?? 12;
  if (gap < 9) return;
  // The canopy stops 3 m short of the sidewalk, leaving the drive aisle and room for the pylon.
  const o0 = OUT + 2, o1 = OUT + Math.min(gap - 3, 16), half = Math.min(Fs.half + 3, 14), y = 4.9; // [A] 4.3-5 m clear
  pieces.push(wallBox(Fs, -half, half, y, y + 0.25, o0, o1, "fx_trim", "#F2F2EE"));
  pieces.push(wallBox(Fs, -half - 0.05, half + 0.05, y + 0.25, y + 1.05, o0 - 0.05, o1 + 0.05, "fx_trim", st.fascia));
  const om = (o0 + o1) / 2;
  for (const x of postsAlong(-half * 0.55, half * 0.55, Math.max(6, half))) {
    if (blocksDoor(ctx, s, x - 0.8, x + 0.8, 0)) continue;
    pieces.push(wallBox(Fs, x - 0.2, x + 0.2, 0, y, om - 0.2, om + 0.2, "fx_trim", "#E7E7E2"));
    // Pump island: a curbed plinth and two dispensers. [A] island 1.2 x 6 m; dispenser 0.5 x 1.1 x 1.8 m.
    pieces.push(wallBox(Fs, x - 0.6, x + 0.6, 0, 0.18, om - 3, om + 3, "fx_stone", "#D5D2CB"));
    solids.push(solid(Fs, x - 0.6, x + 0.6, 0, 0.18, om - 3, om + 3));
    for (const d of [-1.6, 1.6]) {
      pieces.push(wallBox(Fs, x - 0.28, x + 0.28, 0.18, 1.95, om + d - 0.55, om + d + 0.55, "fx_trim", pickOf(rnd, ["#E8E8E4", "#D7DCDF"])));
      pieces.push(wallBox(Fs, x - 0.29, x + 0.29, 1.35, 1.7, om + d - 0.4, om + d + 0.4, "fx_trim", DARK));
      solids.push(solid(Fs, x - 0.28, x + 0.28, 0, 1.95, om + d - 0.55, om + d + 0.55));
    }
    solids.push(solid(Fs, x - 0.2, x + 0.2, 0, y, om - 0.2, om + 0.2));
  }
  // Price sign on a pylon at the corner of the lot. [A] 2-3 m wide, 5-6 m high.
  const px = Fs.half - 0.5, po = OUT + gap - 0.6;
  pieces.push(wallBox(Fs, px - 0.2, px + 0.2, 0, 3.2, po - 0.15, po + 0.15, "fx_metal", STEEL));
  pieces.push(wallBox(Fs, px - 1.2, px + 1.2, 3.2, 5.6, po - 0.2, po + 0.2, "fx_trim", st.fascia));
  pieces.push(wallBox(Fs, px - 1.0, px + 1.0, 3.4, 4.8, po - 0.22, po + 0.22, "fx_trim", DARK));
  solids.push(solid(Fs, px - 0.2, px + 0.2, 0, 3.2, po - 0.15, po + 0.15));
}

/** Warehouse loading docks on the street side: raised dock doors with bumpers and seals. */
function docks(ctx, s) {
  const { F, pieces, h } = ctx, Fs = F[s], half = Fs.half;
  const n = Math.min(6, Math.floor((2 * half - 6) / 4.2));
  for (let i = 0; i < n; i++) {
    const x = -half + 3 + 4.2 * (i + 0.5);
    if (blocksDoor(ctx, s, x - 1.6, x + 1.6, 0)) continue;
    // [A] dock height 1.2 m; door 2.7 x 3.0 m; dock seal pads round it; rubber bumpers below.
    const y0 = 1.2, y1 = Math.min(h - 0.5, 4.2);
    pieces.push(wallBox(Fs, x - 1.35, x + 1.35, y0, y1, OUT, OUT + 0.03, "fx_metal", "#A8ADB0"));
    for (let y = y0 + 0.3; y < y1; y += 0.3) pieces.push(wallBox(Fs, x - 1.35, x + 1.35, y - 0.01, y + 0.01, OUT + 0.03, OUT + 0.04, "fx_metal", "#7D8285"));
    pieces.push(wallBox(Fs, x - 1.6, x - 1.35, y0, y1 + 0.25, OUT, OUT + 0.3, "fx_trim", DARK));
    pieces.push(wallBox(Fs, x + 1.35, x + 1.6, y0, y1 + 0.25, OUT, OUT + 0.3, "fx_trim", DARK));
    pieces.push(wallBox(Fs, x - 1.6, x + 1.6, y1, y1 + 0.25, OUT, OUT + 0.3, "fx_trim", DARK));
    for (const e of [x - 1.0, x + 1.0]) pieces.push(wallBox(Fs, e - 0.12, e + 0.12, 0.7, 1.15, OUT, OUT + 0.12, "fx_trim", DARK));
    pieces.push(wallBox(Fs, x - 1.8, x + 1.8, 0.0, 1.2, OUT, OUT + 0.06, "fx_stone", "#BDB9B1"));
    pieces.push(wallBox(Fs, x - 0.3, x + 0.3, y1 + 0.4, y1 + 0.55, OUT, OUT + 0.25, "fx_metal", "#C8C8C2")); // dock light
  }
}

/** A shed's roll-up door on the street side. */
function rollupDoor(ctx, s) {
  const { F, pieces, h } = ctx, Fs = F[s], w = Math.min(4, Fs.half);
  if (blocksDoor(ctx, s, -w / 2, w / 2, 0)) return;
  const top = Math.min(3.6, h - 0.4);
  pieces.push(wallBox(Fs, -w / 2, w / 2, 0, top, OUT, OUT + 0.03, "fx_metal", "#9EA4A6"));
  for (let y = 0.3; y < top; y += 0.3) pieces.push(wallBox(Fs, -w / 2, w / 2, y - 0.01, y + 0.01, OUT + 0.03, OUT + 0.04, "fx_metal", "#767B7E"));
}

/** Parking structure: open bays between concrete spandrels at every deck. */
function parkingDecks(ctx, s) {
  const { F, floors, pieces } = ctx, Fs = F[s];
  for (let f = 0; f < floors; f++) {
    const y = f * FLOOR_H;
    const gaps = f === 0 ? ctx.doors(s).map(([g0, g1]) => [g0 - 0.1, g1 + 0.1]) : [];
    for (const [p0, p1] of wallSpans(-Fs.half, Fs.half, gaps)) pieces.push(wallBox(Fs, p0, p1, y + 1.05, y + FLOOR_H - 0.45, OUT, OUT + 0.02, "fx_trim", OPENING));
    pieces.push(wallBox(Fs, -Fs.half - OUT, Fs.half + OUT, y + FLOOR_H - 0.45, y + FLOOR_H + 1.05, OUT, OUT + 0.08, "fx_stone", "#CFCBC2"));
    for (let x = -Fs.half; x <= Fs.half + 0.01; x += (2 * Fs.half) / Math.max(1, Math.round((2 * Fs.half) / 8.5))) {
      if (f === 0 && blocksDoor(ctx, s, x - 0.3, x + 0.3, 0)) continue;
      pieces.push(wallBox(Fs, x - 0.3, x + 0.3, y + 1.05, y + FLOOR_H - 0.45, OUT, OUT + 0.1, "fx_stone", "#C4C0B8"));
    }
  }
}

/** Over a pitched roof: a chimney, gutters with downspouts at the corners. */
function houseRoofExtras(ctx) {
  const { st, X, Z, h, pieces, rnd } = ctx, r = st.roof;
  const top = roofTop(st, X, Z, h);
  if (st.chimney) {
    // [A] a chimney stack about 0.6 x 0.9 m, 0.6 m above the ridge.
    const along = X >= Z, u = (along ? X : Z) * (0.45 + rnd() * 0.35) * (rnd() < 0.5 ? -1 : 1);
    const [x, z] = along ? [u, Z * 0.3] : [Z * 0.3, u];
    pieces.push({ k: "bld_brick", c: "#C9A896", b: [x - 0.35, x + 0.35, h - 0.5, top + 0.6, z - 0.45, z + 0.45] });
    pieces.push({ k: "fx_stone", c: "#9A948C", b: [x - 0.42, x + 0.42, top + 0.6, top + 0.7, z - 0.52, z + 0.52] });
  }
  if (st.kit.gutters && r.form !== "shed") {
    const e = r.eave, ye = h - e * Math.tan(r.pitch);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      // Downspouts at the corners, from the gutter to the ground. [A] 75 mm square.
      const x = sx * (X + OUT + 0.06), z = sz * (Z + OUT + 0.06);
      pieces.push({ k: "fx_trim", c: st.trim, b: [x - 0.04, x + 0.04, 0, ye, z - 0.04, z + 0.04] });
    }
  }
}

/** Plant on a flat roof: air handlers, a stair bulkhead, a water tank, a mast, a billboard. */
function rooftop(ctx) {
  const { st, X, Z, h, pieces, rnd, rec, kit } = ctx;
  // The top slab, where a stair opens the storeys (the walls stand 0.6 m above it as a parapet);
  // otherwise the building is solid to the wall top.
  const y = rec.layout.stair ? h - 0.6 : h;
  const room = (w, d) => {
    for (let i = 0; i < 8; i++) {
      const x = (rnd() - 0.5) * (2 * X - w - 2), z = (rnd() - 0.5) * (2 * Z - d - 2);
      if (Math.abs(x) + w / 2 < X - 0.8 && Math.abs(z) + d / 2 < Z - 0.8) return [x, z];
    }
    return null;
  };
  if (st.hvac) {
    const n = Math.min(6, 1 + Math.floor((X * Z) / 120));
    for (let i = 0; i < n; i++) {
      // [A] packaged rooftop unit: about 2 x 1.2 x 1.1 m on curbs.
      const big = rnd() < 0.5, w = big ? 2.4 : 1.4, d = big ? 1.4 : 1.0, p = room(w, d);
      if (!p) continue;
      pieces.push({ k: "fx_metal", c: "#C9CBC8", b: [p[0] - w / 2, p[0] + w / 2, y, y + (big ? 1.2 : 0.9), p[1] - d / 2, p[1] + d / 2] });
      pieces.push({ k: "fx_trim", c: "#4B5054", cyl: [p[0] + w / 4, p[1], 0.32, y + (big ? 1.2 : 0.9), y + (big ? 1.26 : 0.96)], n: 10 });
    }
  }
  if (st.bulkhead || kit.bulkhead) {
    // Stair bulkhead: the stair carried up to a door onto the roof. [A]
    const p = room(3, 4);
    if (p) {
      pieces.push({ k: st.wallKey, c: st.wallColor, b: [p[0] - 1.5, p[0] + 1.5, y, y + 2.6, p[1] - 2, p[1] + 2] });
      pieces.push({ k: "fx_metal", c: "#8C9296", b: [p[0] - 1.6, p[0] + 1.6, y + 2.6, y + 2.7, p[1] - 2.1, p[1] + 2.1] });
      pieces.push({ k: "fx_trim", c: "#5A4636", b: [p[0] + 1.5, p[0] + 1.55, y, y + 2.1, p[1] - 0.45, p[1] + 0.45] });
    }
  }
  if (st.tank) {
    // New York rooftop water tank: wooden barrel on a steel frame, conical lid. [A] about 3.5 m across.
    const p = room(4, 4);
    if (p) {
      for (const [dx, dz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) pieces.push({ k: "fx_metal", c: IRON, b: [p[0] + dx - 0.08, p[0] + dx + 0.08, y, y + 3, p[1] + dz - 0.08, p[1] + dz + 0.08] });
      pieces.push({ k: "fx_metal", c: IRON, b: [p[0] - 1.6, p[0] + 1.6, y + 2.9, y + 3.05, p[1] - 1.6, p[1] + 1.6] });
      pieces.push({ k: "fx_trim", c: WOOD, cyl: [p[0], p[1], 1.75, y + 3.05, y + 6.5], n: 12 });
      for (const yy of [y + 3.6, y + 4.6, y + 5.6]) pieces.push({ k: "fx_metal", c: IRON, cyl: [p[0], p[1], 1.78, yy, yy + 0.06], n: 12 });
      pieces.push({ k: "fx_trim", c: "#4A3E33", cone: [p[0], p[1], 1.9, y + 6.5, y + 7.5], n: 12 });
    }
  }
  if (kit.roofVents) for (let i = 0; i < Math.min(10, Math.floor((X * Z) / 60)); i++) {
    const p = room(1, 1);
    if (p) pieces.push({ k: "fx_metal", c: "#B9BDBA", cyl: [p[0], p[1], 0.35, y, y + 0.7], n: 8 }, { k: "fx_metal", c: "#B9BDBA", cone: [p[0], p[1], 0.5, y + 0.7, y + 1.0], n: 8 });
  }
  if (st.railRoof) {
    // A rail round a Tokyo roof terrace.
    for (const s of SIDES) {
      const Fs = ctx.F[s];
      pieces.push(wallBox(Fs, -Fs.half, Fs.half, h + 0.9, h + 0.95, -0.03, 0.03, "fx_metal", ALU));
      for (const x of postsAlong(-Fs.half, Fs.half, 1.2)) pieces.push(wallBox(Fs, x - 0.02, x + 0.02, h, h + 0.95, -0.02, 0.02, "fx_metal", ALU));
    }
  }
  if (kit.crown) {
    // Tower crown: a mechanical penthouse set back from the edge, and on tall ones a mast.
    const w = Math.max(4, X * 1.1), d = Math.max(4, Z * 1.1);
    pieces.push({ k: st.wallKey, c: shade(st.wallColor, 0.8), b: [-w / 2, w / 2, y, y + 4.5, -d / 2, d / 2] });
    pieces.push({ k: "fx_metal", c: "#6B7176", b: [-w / 2 - 0.1, w / 2 + 0.1, y + 4.5, y + 4.7, -d / 2 - 0.1, d / 2 + 0.1] });
    if (rec.floors >= 14) pieces.push({ k: "fx_metal", c: "#B5B9BC", cyl: [0, 0, 0.25, y + 4.7, y + 4.7 + Math.min(25, rec.floors * 0.8)], n: 6 });
  }
  if (st.billboard && ctx.front) {
    // Rooftop billboard on its frame, facing the street. [A] 14 x 4.3 m bulletin; smaller here.
    const Fs = ctx.F[ctx.front], w = Math.min(10, Fs.half * 1.6);
    pieces.push(wallBox(Fs, -w / 2, w / 2, h + 1.5, h + 5.0, -1.2, -1.0, "fx_trim", pickOf(rnd, SIGN)));
    for (const x of [-w / 3, 0, w / 3]) pieces.push(wallBox(Fs, x - 0.08, x + 0.08, h - 0.6, h + 1.5, -1.6, -1.0, "fx_metal", IRON));
  }
}

/** Around a house: garage door and driveway, porch, walk to the door, air conditioner, mailbox. */
function houseGround(ctx) {
  const { st, F, pieces, solids, rnd, front, site } = ctx;
  if (!front) return;
  const Fs = F[front], gap = site.gap?.[front] ?? 0;
  // Garage: a sectional door at one end of the street front, and a driveway to the street.
  // [A] single 2.7 m (9 ft) or double 4.9 m (16 ft) door, 2.1 m (7 ft) high.
  let garage = null;
  if (st.garage && Fs.half >= 4 && gap >= 4) {
    const w = Fs.half >= 7.5 ? 4.9 : 2.7, sgn = rnd() < 0.5 ? -1 : 1, c = sgn * (Fs.half - w / 2 - 0.5);
    if (!blocksDoor(ctx, front, c - w / 2 - 0.2, c + w / 2 + 0.2, 0)) {
      garage = { c, w, sgn };
      const gc = pickOf(rnd, GARAGE);
      pieces.push(wallBox(Fs, c - w / 2, c + w / 2, 0, 2.15, OUT, OUT + 0.05, "fx_trim", gc));
      for (let y = 0.53; y < 2.1; y += 0.53) pieces.push(wallBox(Fs, c - w / 2, c + w / 2, y - 0.015, y + 0.015, OUT + 0.05, OUT + 0.06, "fx_trim", shade(gc, 0.85)));
      pieces.push(wallBox(Fs, c - w / 2 - 0.12, c + w / 2 + 0.12, 2.15, 2.3, OUT, OUT + 0.08, "fx_trim", st.trim));
      pieces.push(wallBox(Fs, c - w / 2 - 0.3, c + w / 2 + 0.3, 0.005, 0.03, OUT, OUT + gap, "fx_stone", "#C7C3BB"));
      const [lx, lz] = at(Fs, c + w / 2 + 0.3, OUT + 0.08);
      pieces.push({ k: "fx_trim", c: "#2B2B2B", b: [lx - 0.08, lx + 0.08, 2.0, 2.3, lz - 0.08, lz + 0.08] });
    }
  }
  // Porch: a roof on two posts over the street front, at the end away from the garage.
  // [A] 1.8-2.4 m deep.
  if (st.porch && gap >= 3.5) {
    const w = Math.min(4, Fs.half), deep = Math.min(2.2, gap - 1.2), y = 2.6;
    const c = garage ? -garage.sgn * (Fs.half - w / 2 - 0.3) : 0;
    const clear = !garage || Math.abs(c - garage.c) >= (w + garage.w) / 2 + 0.3;
    if (clear) {
      pieces.push(wallBox(Fs, c - w / 2, c + w / 2, y, y + 0.18, OUT, OUT + deep, "fx_trim", st.trim));
      pieces.push(wallBox(Fs, c - w / 2, c + w / 2, 0.004, 0.05, OUT, OUT + deep, "fx_stone", "#BEB8AE"));
      for (const x of [c - w / 2 + 0.15, c + w / 2 - 0.15]) {
        pieces.push(wallBox(Fs, x - 0.09, x + 0.09, 0.05, y, OUT + deep - 0.2, OUT + deep - 0.02, "fx_trim", st.trim));
        solids.push(solid(Fs, x - 0.09, x + 0.09, 0, y, OUT + deep - 0.2, OUT + deep - 0.02));
      }
    }
  }
  // A walk from the street to the front door, round the corner when the door is on a side wall.
  const sd = ctx.rec.layout.streetDoor ?? { side: "px", at: 0 }, ds = sd.side;
  const door = ctx.doors(ds).find(([g0, g1]) => Math.abs((g0 + g1) / 2 - sd.at) < 0.01) ?? ctx.doors(ds)[0];
  if (st.kit.path && gap > 0.5 && door && !ctx.hidden.has(ds)) {
    const Fd = F[ds], Ff = F[front], c = (door[0] + door[1]) / 2;
    const line = (s0, o0, s1, o1, w) => { const [x0, z0] = at(Fd, s0, o0), [x1, z1] = at(Fd, s1, o1); return flat(x0, z0, x1, z1, w); };
    if (ds === front) pieces.push(line(c, OUT, c, OUT + gap, 1.1));
    else if (Fd.axis !== Ff.axis) {
      // Out from the door, then along the side wall to the street.
      const end = Ff.fixed + Ff.sign * (OUT + gap);
      pieces.push(line(c, OUT, c, OUT + 1.3, 1.0), line(c, OUT + 0.8, end, OUT + 0.8, 1.0));
    }
  }
  // Air conditioner condenser beside the house, on a pad, away from the door. [A] about 0.8 m cube.
  if (st.condenser) {
    const s = SIDES.find((q) => q !== front && q !== ds && !ctx.hidden.has(q));
    if (s) {
      const Fq = F[s], x = (rnd() - 0.5) * Fq.half;
      pieces.push(wallBox(Fq, x - 0.45, x + 0.45, 0.004, 0.08, OUT + 0.15, OUT + 1.05, "fx_stone", "#BEB8AE"));
      pieces.push(wallBox(Fq, x - 0.38, x + 0.38, 0.08, 0.85, OUT + 0.22, OUT + 0.98, "fx_metal", "#C4C6C2"));
      pieces.push({ k: "fx_trim", c: "#3B3F42", ...cylAt(Fq, x, OUT + 0.6, 0.28, 0.85, 0.88) });
      solids.push(solid(Fq, x - 0.38, x + 0.38, 0, 0.85, OUT + 0.22, OUT + 0.98));
    }
  }
  // Mailbox on a post at the curb. [A] USPS: box 1.0-1.1 m up, 0.15-0.2 m back from the curb face.
  if (st.kit.mailbox && gap >= 2) {
    const x = Math.min(Fs.half - 0.6, 1.4);
    pieces.push(wallBox(Fs, x - 0.05, x + 0.05, 0, 1.0, OUT + gap - 0.35, OUT + gap - 0.25, "fx_trim", "#3E3A35"));
    pieces.push(wallBox(Fs, x - 0.1, x + 0.1, 1.0, 1.22, OUT + gap - 0.55, OUT + gap - 0.05, "fx_metal", "#2E3236"));
    solids.push(solid(Fs, x - 0.1, x + 0.1, 0, 1.22, OUT + gap - 0.55, OUT + gap - 0.05));
  }
}
/** A flat walk from (x0, z0) to (x1, z1), width w, millimeters above the ground so soles do not sink into it. */
function flat(x0, z0, x1, z1, w) {
  const xa = Math.min(x0, x1) - (x0 === x1 ? w / 2 : 0), xb = Math.max(x0, x1) + (x0 === x1 ? w / 2 : 0);
  const za = Math.min(z0, z1) - (z0 === z1 ? w / 2 : 0), zb = Math.max(z0, z1) + (z0 === z1 ? w / 2 : 0);
  return { k: "sidewalk", c: "#FFFFFF", b: [xa, xb, 0.002, 0.008, za, zb] };
}
const cylAt = (Fs, s, o, r, y0, y1) => { const [x, z] = at(Fs, s, o); return { cyl: [x, z, r, y0, y1], n: 12 }; };

/**
 * Every real street door gets a frame, a leaf-colored surround, a light beside it and, by the kit,
 * a hood, a canopy or a portico. Nothing here stands in the opening or the 1.2 m in front of it.
 */
function entries(ctx) {
  const { F, pieces, solids, st, kit, rnd } = ctx;
  for (const s of SIDES) {
    if (ctx.hidden.has(s)) continue;
    const Fs = F[s];
    for (const [g0, g1] of ctx.doors(s)) {
      if (g1 - g0 > 2.6) continue; // bay and ambulance doors are dressed by their own feature
      // Casing round the opening. [A] 90-100 mm trim.
      pieces.push(wallBox(Fs, g0 - 0.12, g0, 0, DOOR_H + 0.12, OUT - 0.02, OUT + 0.05, "fx_trim", st.trim));
      pieces.push(wallBox(Fs, g1, g1 + 0.12, 0, DOOR_H + 0.12, OUT - 0.02, OUT + 0.05, "fx_trim", st.trim));
      pieces.push(wallBox(Fs, g0 - 0.12, g1 + 0.12, DOOR_H, DOOR_H + 0.12, OUT - 0.02, OUT + 0.05, "fx_trim", st.trim));
      // A wall light beside the door at about 1.8 m.
      const lx = g1 + 0.35 < Fs.half ? g1 + 0.35 : g0 - 0.35;
      pieces.push(wallBox(Fs, lx - 0.07, lx + 0.07, 1.7, 1.95, OUT, OUT + 0.14, "fx_metal", IRON));
      pieces.push(wallBox(Fs, lx - 0.05, lx + 0.05, 1.73, 1.9, OUT + 0.14, OUT + 0.15, "glass", "#FFFFFF"));
      const c = (g0 + g1) / 2;
      const entry = kit.entry ?? (kit.trim === "house" || kit.trim === "tokyo" ? "hood" : null);
      if (entry === "hood") {
        // [A] a small door hood, about 0.7 m deep, above the casing.
        pieces.push(wallBox(Fs, g0 - 0.35, g1 + 0.35, DOOR_H + 0.35, DOOR_H + 0.45, OUT, OUT + 0.75, "fx_trim", st.trim, (12 * Math.PI) / 180, OUT, DOOR_H + 0.45));
      } else if (entry === "canopy") {
        // Flat canopy, hung from the wall, no posts. [A] 1.5-2 m deep.
        pieces.push(wallBox(Fs, c - 1.6, c + 1.6, DOOR_H + 0.5, DOOR_H + 0.75, OUT, OUT + 1.8, "fx_metal", "#6A7075"));
        // Tie rods from high on the wall down to the canopy's outer edge.
        const drop = Math.atan2(0.85, 1.7);
        for (const e of [c - 1.4, c + 1.4]) pieces.push(wallBox(Fs, e - 0.02, e + 0.02, DOOR_H + 1.58, DOOR_H + 1.62, OUT, OUT + 1.9, "fx_metal", IRON, drop, OUT, DOOR_H + 1.6));
      } else if (entry === "portico") {
        // Classical porch: four columns carrying an entablature, set wide of the door. [A]
        const deep = 2.6, top = Math.min(ctx.h - 0.6, 5.5), w = Math.max(3.4, g1 - g0 + 2.6);
        pieces.push(wallBox(Fs, c - w / 2, c + w / 2, top, top + 0.7, OUT, OUT + deep, "fx_stone", LIMESTONE));
        pieces.push(wallBox(Fs, c - w / 2 - 0.1, c + w / 2 + 0.1, top + 0.7, top + 0.85, OUT, OUT + deep + 0.1, "fx_stone", LIMESTONE));
        for (const x of [c - w / 2 + 0.3, c - w / 2 + 0.95, c + w / 2 - 0.95, c + w / 2 - 0.3]) {
          if (x > g0 - 0.5 && x < g1 + 0.5) continue;
          pieces.push({ k: "fx_stone", c: LIMESTONE, ...cylAt(Fs, x, OUT + deep - 0.35, 0.24, 0, top) });
          const [cx, cz] = at(Fs, x, OUT + deep - 0.35);
          solids.push([cx, top / 2, cz, 0.48, top, 0.48]);
        }
        pieces.push(wallBox(Fs, c - w / 2, c + w / 2, 0.004, 0.05, OUT, OUT + deep + 0.3, "fx_stone", GRANITE));
      }
      // A house number plaque on homes. [G]
      if (kit.trim === "house" && rnd() < 0.8) pieces.push(wallBox(Fs, lx - 0.12, lx + 0.12, 2.05, 2.2, OUT, OUT + 0.02, "fx_trim", "#2B2B2B"));
    }
  }
}

/** A flagpole by the street front. [A] 6-9 m aluminum pole with a ball finial. */
function flagpole(ctx) {
  const { F, front, pieces, solids, site } = ctx;
  if (!front) return;
  const Fs = F[front], gap = site.gap?.[front] ?? 0;
  if (gap < 2.5) return;
  const x = -Fs.half + 1.5, o = OUT + Math.min(gap - 1, 4), [cx, cz] = at(Fs, x, o);
  pieces.push({ k: "fx_metal", c: "#D3D6D8", cyl: [cx, cz, 0.06, 0, 8], n: 6 });
  pieces.push({ k: "fx_metal", c: "#C9A227", cyl: [cx, cz, 0.1, 8, 8.18], n: 6 });
  pieces.push({ k: "fx_stone", c: GRANITE, cyl: [cx, cz, 0.45, 0, 0.3], n: 8 });
  // The flag: a flat field, hanging out from the pole on a still day. [A] 1.5 x 0.9 m
  const [fx, fz] = at(Fs, x + 0.78, o);
  pieces.push(Fs.axis === "z"
    ? { k: "fx_trim", c: "#2D4E8A", b: [fx - 0.01, fx + 0.01, 7.0, 7.9, fz - 0.75, fz + 0.75] }
    : { k: "fx_trim", c: "#2D4E8A", b: [fx - 0.75, fx + 0.75, 7.0, 7.9, fz - 0.01, fz + 0.01] });
  solids.push([cx, 0.5, cz, 0.9, 1, 0.9]);
}

/** Hospital ambulance entrance: a drive-under canopy on columns, with its red sign band. */
function ambulanceCanopy(ctx) {
  const { F, pieces, solids } = ctx;
  for (const s of SIDES) {
    if (ctx.hidden.has(s)) continue;
    for (const [g0, g1] of ctx.doors(s)) {
      if (g1 - g0 < 2.7) continue;
      const Fs = F[s], c = (g0 + g1) / 2, w = 12, deep = 8, y = 4.3; // [A] ambulance bay clearance 4 m+
      pieces.push(wallBox(Fs, c - w / 2, c + w / 2, y, y + 0.4, OUT, OUT + deep, "fx_trim", "#E9EBEC"));
      pieces.push(wallBox(Fs, c - w / 2, c + w / 2, y + 0.4, y + 1.1, OUT + deep - 0.1, OUT + deep + 0.05, "fx_trim", "#C8312B"));
      // Where the bay is on the street (curbside), the columns stop on the sidewalk and the roof
      // carries on out over the truck.
      const post = ctx.rec.bld?.curbside ? 3.6 : deep - 0.35;
      for (const x of [c - w / 2 + 0.4, c + w / 2 - 0.4]) {
        pieces.push(wallBox(Fs, x - 0.25, x + 0.25, 0, y, OUT + post - 0.25, OUT + post + 0.25, "fx_trim", "#DADCDD"));
        solids.push(solid(Fs, x - 0.25, x + 0.25, 0, y, OUT + post - 0.25, OUT + post + 0.25));
      }
    }
  }
}

/** A helicopter landing pad on a hospital roof: a raised deck with the H and the touchdown ring. */
function helipad(ctx) {
  const { X, Z, h, pieces, rec } = ctx, r = Math.min(X, Z, 13) - 1.5, y = h + 0.3;
  if (r < 6) return;
  pieces.push({ k: "fx_stone", c: "#5C6064", cyl: [0, 0, r, rec.layout.stair ? h - 0.6 : h, y], n: 24 });
  pieces.push({ k: "fx_trim", c: "#E8C33A", cyl: [0, 0, r * 0.62, y, y + 0.015], n: 24 });
  pieces.push({ k: "fx_stone", c: "#5C6064", cyl: [0, 0, r * 0.56, y, y + 0.02], n: 24 });
  for (const b of [[-1.6, -1.1, -2, 2], [1.1, 1.6, -2, 2], [-1.1, 1.1, -0.25, 0.25]]) pieces.push({ k: "fx_trim", c: "#F2F2EE", b: [b[0], b[1], y + 0.02, y + 0.035, b[2], b[3]] });
}
