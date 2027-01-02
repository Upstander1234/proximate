// kitBagShape.js: what one of the crew's bags looks like, as plain data with no Babylon in it.
// Split out of ./kitBag.js so src/scripts/verifySmallFixes3.mjs can measure the parts under plain
// node: kitBag.js builds the meshes from this list, so the shape the check reads and the shape the
// game draws are the same list.
//
// A bag is a soft rounded jump bag: a capsule body (the length of the bag across its width, its
// height and depth as the diameter), a lid and zipper along the top, two dark webbing straps round
// the body, a grab handle standing up from the lid, and a white medical cross on the front. The
// colour is the bag's own: red for trauma, green for airway, orange for the drug box.
//
// Sizes are [A] from the real articles, the same figures the single jump bag used before: a trauma
// jump bag is about 55 x 30 x 30 cm, an airway bag a little shallower, a drug box a hard case
// rather than a soft bag. The stow spots sit on and above the curb-side shelf in the ambulance.
import { TRAUMA_BAG_SIZE, AIRWAY_BAG_SIZE, DRUG_BAG_SIZE } from "../world/dimensions.js";

export const BAG_LOOK = {
  trauma: { body: { ...TRAUMA_BAG_SIZE }, color: "#A32B25", trim: "#7A1F1B", stow: { x: -0.70, y: 0.86, z: -0.15 } },
  airway: { body: { ...AIRWAY_BAG_SIZE }, color: "#1F5F3A", trim: "#16442A", stow: { x: -0.70, y: 1.20, z: -0.15 } },
  drug: { body: { ...DRUG_BAG_SIZE }, color: "#C96A1B", trim: "#8F4A12", stow: { x: -0.70, y: 0.86, z: -0.52 } },
};

const WEBBING = "#24272B";
const ZIPPER = "#CFCFC8";
const CROSS = "#F2F1EA";

/**
 * The parts of one bag, in its own frame: x across its width, y up from its base, z out its front.
 * Each part: { name, role, shape: "box" | "capsule", color, at: [x, y, z], and either
 * size: { width, height, depth } for a box or radius and height for a capsule lying along x }.
 * `role` is what the part is for: body, lid, zipper, strap, handle or cross.
 */
export function bagParts(kind = "trauma") {
  const look = BAG_LOOK[kind] ?? BAG_LOOK.trauma;
  const { width: w, height: h, depth: d } = look.body;
  const half = h / 2;
  const r = Math.min(h, d) / 2;             // the body's rounded cross-section
  const lift = w * 0.05;                    // how far the lid and handle stand above the body
  const parts = [
    // The soft body: a capsule across the width, round ends and a round belly.
    { name: "body", role: "body", shape: "capsule", radius: r, height: w, at: [0, half, 0], color: look.color },
    // The lid along the top, in the darker trim colour, with its zipper.
    { name: "lid", role: "lid", shape: "box", size: { width: w * 0.62, height: 0.055, depth: d * 0.82 },
      at: [0, h + lift, 0], color: look.trim },
    { name: "zipper", role: "zipper", shape: "box", size: { width: w * 0.64, height: 0.012, depth: 0.022 },
      at: [0, h + lift + 0.032, 0], color: ZIPPER },
  ];
  // Two webbing straps round the body, one each side of the centre.
  for (const side of [-1, 1]) parts.push({
    name: `strap_${side < 0 ? "left" : "right"}`, role: "strap", shape: "box",
    size: { width: 0.045, height: h + 0.012, depth: d + 0.012 },
    at: [side * w * 0.2, half, 0], color: WEBBING,
  });
  // The grab handle: two short posts and a rounded grip above the lid.
  const top = h + lift + 0.056;
  for (const side of [-1, 1]) parts.push({
    name: `handle_post_${side < 0 ? "left" : "right"}`, role: "handle", shape: "box",
    size: { width: 0.035, height: 0.1, depth: 0.045 }, at: [side * 0.11, top, 0], color: WEBBING,
  });
  parts.push({
    name: "handle_grip", role: "handle", shape: "capsule", radius: 0.022, height: 0.26,
    at: [0, top + 0.055, 0], color: WEBBING,
  });
  // A white medical cross on the front, so the bag reads as a medical bag at a glance.
  const front = d / 2 + 0.006;
  parts.push(
    { name: "cross_bar", role: "cross", shape: "box", size: { width: 0.13, height: 0.042, depth: 0.012 }, at: [0, half, front], color: CROSS },
    { name: "cross_post", role: "cross", shape: "box", size: { width: 0.042, height: 0.13, depth: 0.012 }, at: [0, half, front], color: CROSS },
  );
  return parts;
}

/** The highest point of a bag above its base, in metres. */
export function bagTop(kind = "trauma") {
  return Math.max(...bagParts(kind).map((p) => p.at[1] + (p.shape === "capsule" ? p.radius : p.size.height / 2)));
}
