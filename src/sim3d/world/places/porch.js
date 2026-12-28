// porch.js: the front porch and steps of a two-story single family house in the city core, for the
// calls whose text puts the patient on their porch or its steps. Plain numbers, no Babylon
// (./placeScene.js draws it).
//
// Street frame (./registry.js): the wall is at x = X, its outer face 0.1 m further out; +x is the
// street. The house's own street door is on a side wall, so the front door here is only drawn.
//
// Dimensions: risers 0.19 m and treads 0.28 m (IRC R311.7.5: 7 3/4 in at most, 10 in at least)
// [E]; guard 0.91 m above the deck, balusters under 4 in apart (IRC R312.1) [E]; three risers up to
// the deck, deck 2.1 by 4.3 m, posts 0.14 m, 2.35 m from deck to beam [A]; door 0.91 by 2.03 m
// (36 by 80 in) [A].
const FACE = 0.1, DEEP = 2.1, HALF = 2.15, RISE = 0.19, RUN = 0.28, STEP_HALF = 0.75;
const DECK = 3 * RISE, GUARD = 0.91, POST = 0.14, HEAD = 2.35, PITCH = 0.12, SIDEWALK = 2.5;
const TRIM = "#F1EEE6", BOARDS = "#8B8378", SKIRT = "#CFC9BB", ROOF = "#5A5A58", DOOR = "#7A2B26", CONCRETE = "#B9B5AC", DARK = "#3B3F42", WOOD = "#8A6A48", GREEN = "#6F8A5B";

/** Height of the deck or a step above the ground at (x, z), or null off the porch. */
function floorAt(x, z, X) {
  const out = x - X - FACE - DEEP;
  if (out <= 0.03 && x >= X && Math.abs(z) <= HALF) return DECK;
  if (out > 0 && out <= 2 * RUN && Math.abs(z) <= STEP_HALF + 0.05) return out <= RUN ? 2 * RISE : RISE;
  return null;
}

/** The pieces, as careHome.js's. solid: whether it stops a walker; hidden: only that. */
function items(X, Z, frame) {
  const W = X + FACE, E = W + DEEP, out = [];
  const add = (x, z, w, d, h, lift, color, more = {}) => out.push({ x, z, w, d, h, lift, color, yaw: 0, solid: false, ...more });
  // The deck: boards over a skirt, then two steps to the front walk, which runs to the sidewalk.
  add(W + DEEP / 2 - 0.02, 0, DEEP - 0.04, 2 * HALF - 0.06, DECK - 0.04, 0, SKIRT);
  add(W + DEEP / 2 + 0.01, 0, DEEP + 0.02, 2 * HALF, 0.04, DECK - 0.04, BOARDS);
  for (const [i, h] of [[0, 2 * RISE], [1, RISE]]) {
    add(E + (i + 0.5) * RUN, 0, RUN, 2 * STEP_HALF, h - 0.03, 0, SKIRT);
    add(E + (i + 0.5) * RUN + 0.01, 0, RUN + 0.02, 2 * STEP_HALF + 0.04, 0.03, h - 0.03, BOARDS);
  }
  const foot = E + 2 * RUN, walk = X + frame.curb - SIDEWALK;
  if (walk > foot + 0.1) add((foot + walk) / 2, 0, walk - foot, 1.3, 0.03, 0, CONCRETE);

  // Posts, beams and the shed roof, which falls toward the street.
  const px = E - 0.09, side = HALF - 0.09, rail = STEP_HALF + 0.09;
  for (const z of [-side, side]) add(px, z, POST, POST, HEAD, DECK, TRIM);
  for (const z of [-rail, rail]) add(px, z, POST, POST, HEAD, DECK, TRIM);
  add(px, 0, POST, 2 * HALF, 0.2, DECK + HEAD, TRIM);
  const top = DECK + HEAD + 0.2, over = 0.35, run = px - W;
  const up = (x) => top + (px - x) * Math.tan(PITCH);
  for (const z of [-side, side]) add((W + px) / 2, z, run / Math.cos(PITCH), POST, 0.2, up((W + px) / 2) - 0.21, TRIM, { tilt: -PITCH });
  const mid = (W + E + over) / 2;
  add(mid, 0, (DEEP + over) / Math.cos(PITCH), 2 * (HALF + over), 0.1, up(mid), ROOF, { tilt: -PITCH });

  // Guards: a top and a bottom rail and balusters, with one plain box to walk into.
  const guard = (x0, x1, z0, z1) => {
    const alongX = x1 - x0 > z1 - z0, len = alongX ? x1 - x0 : z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    const bar = (t, h, lift) => add(x, z, alongX ? len : t, alongX ? t : len, h, lift, TRIM);
    bar(0.09, 0.05, DECK + GUARD - 0.05); bar(0.05, 0.05, DECK + 0.09);
    for (let n = Math.ceil(len / 0.13), i = 1; i < n; i++) {
      const s = -len / 2 + (i * len) / n;
      add(x + (alongX ? s : 0), z + (alongX ? 0 : s), 0.035, 0.035, GUARD - 0.19, DECK + 0.14, TRIM);
    }
    add(x, z, alongX ? len : 0.08, alongX ? 0.08 : len, DECK + GUARD, 0, TRIM, { solid: true, hidden: true });
  };
  for (const s of [-1, 1]) {
    guard(W, px - POST / 2, s * side, s * side);
    guard(px, px, Math.min(s * (rail + POST / 2), s * (side - POST / 2)), Math.max(s * (rail + POST / 2), s * (side - POST / 2)));
    // The handrail down the steps, and its post at the bottom.
    const slope = Math.atan2(RISE, RUN), hx = E + RUN, z = s * rail;
    add(hx, z, (2 * RUN) / Math.cos(slope), 0.06, 0.06, DECK - RISE + GUARD - 0.06, TRIM, { tilt: -slope });
    add(foot, z, 0.09, 0.09, RISE + GUARD, 0, TRIM);
    add(hx, z, 2 * RUN + 0.09, 0.08, DECK + 0.6, 0, TRIM, { solid: true, hidden: true });
  }

  // The front door: casing, leaf with a light over two panels, knob, mat and a lamp.
  add(W + 0.02, 0, 0.05, 1.15, 2.15, DECK, TRIM);
  add(W + 0.045, 0, 0.05, 0.91, 2.03, DECK, DOOR);
  add(W + 0.06, 0, 0.03, 0.55, 0.45, DECK + 1.4, "#A9BAC2");
  for (const s of [-1, 1]) add(W + 0.065, s * 0.2, 0.03, 0.28, 0.85, DECK + 0.3, "#8C3A34");
  add(W + 0.1, 0.38, 0.06, 0.06, 0.06, DECK + 0.95, "#C9A227");
  add(W + 0.08, 0.68, 0.13, 0.13, 0.24, DECK + 1.65, DARK);
  add(W + 0.42, 0, 0.5, 0.8, 0.015, DECK, "#5B5245");
  // A chair and a plant.
  add(W + 0.42, HALF - 0.55, 0.55, 0.55, 0.95, DECK, WOOD, { model: "chair", yaw: Math.PI / 2, solid: true });
  add(W + 0.32, -HALF + 0.4, 0.4, 0.4, 0.9, DECK, GREEN, { model: "pottedPlant", solid: true });
  return out;
}

export default {
  id: "porch",
  name: "Front porch",
  items,
  floorAt,
  // Two stories, so the porch roof meets a wall and not the eaves; wide enough for four windows
  // across the front, so none is behind the door. The porch replaces the house's own front pieces.
  building: { kind: "single family", minW: 12.6, minD: 13, floors: 2, curbMin: 5.8, curbMax: 9, awayM: 495,
    look: { garage: false, porch: false, frontShrubs: false } },
  stage(X, Z, frame, key) {
    const W = X + FACE, E = W + DEEP;
    if (key === "copperheadBite") {
      // On the edge of the deck, feet on the lower step.
      return {
        patient: { x: E - 0.04, z: 0.3, face: [1, 0], posture: "chairSit", seat: 0.03 },
        bystander: { x: W + 1.0, z: -0.6 },
        player: { x: E + 1.15, z: 0.1 },
        partner: { x: E + 1.0, z: -0.85 },
        monitor: { x: E + 0.85, z: 1.0 },
        bags: [{ x: E + 0.6, z: -1.5 }, { x: E + 0.75, z: -2.1 }, { x: E + 0.5, z: 1.6 }],
      };
    }
    return {
      patient: { x: W + 1.15, z: -1.2, face: [1, 0], posture: "stand" },
      bystander: { x: W + 0.75, z: 0.95 },
      player: { x: W + 1.45, z: 0.25 },
      partner: { x: W + 0.6, z: -0.25 },
      monitor: { x: W + 0.75, z: -1.85 },
      bags: [{ x: W + 1.75, z: 1.1 }, { x: W + 1.75, z: 1.7 }, { x: W + 1.2, z: 1.75 }],
    };
  },
  cases: {
    prankCall: { room: "street", posture: "stand", complaint: "reported unresponsive, found standing and well", bystander: { label: "friend", room: "street" } },
    prematureAtrialContractions: { room: "street", posture: "stand", complaint: "a flutter in the chest now and then", bystander: { label: "neighbor", room: "street" } },
    copperheadBite: { room: "street", posture: "chairSit", painAt: "lowerLeg", complaint: "snakebite to the lower right leg", bystander: { label: "wife", build: "b", room: "street" } },
  },
};
