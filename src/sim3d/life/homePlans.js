// homePlans.js: the player's home in 3D follows the housing the story gave them
// (campaign home.housing and campus.housing). Each kind of housing is a flat or a
// room of real size just inside its building's street door; the rest of the floor
// is other people's and stays shut. Pure data, no Babylon: checked in Node by
// src/scripts/verifyHomePlans.mjs.
//
// Plans are written from the street door: u is meters in from the door wall, v is
// meters to the right of the door as you come in. toLayout() turns that into the
// building's local frame (../world/interiors.js) whichever wall the door is in.

const DOOR = 0.9;              // [A] interior door
const WALL_GAP = 0.3;          // closer to the shell than this and the shell is the wall
const HALF_WALL = 0.075;       // half of interiors.js WALL_T

/**
 * Which home the save's story puts the player in. The opening says a one bedroom
 * apartment, so that is the answer until a move says otherwise. campus.housing
 * starts as "dormNorth" for every save, so only a move away from it counts.
 */
export function homeKind(g) {
  const h = g?.life?.home?.housing;
  if (HOMES[h]) return h;
  const c = g?.life?.campus?.housing;
  if (c && c !== "dormNorth" && HOMES[c]) return c;
  return "oneBedroom";
}

/** Kind -> the campaign place whose building it is in (life/places3d.js) and its plan. */
export const HOMES = {
  parents: { place: null, plan: "residence" },                 // the house near University Hill
  oneBedroom: { place: "oneBedroom", plan: "home_oneBedroom" },
  studio: { place: "studio", plan: "home_studio" },
  rentedRoom: { place: "rentedRoom", plan: "home_rentedRoom" },
  dorm: { place: "dormNorth", plan: "home_dorm" },
  dormSouth: { place: "dormSouth", plan: "home_dorm" },
  offCampusApartments: { place: "offCampusApartments", plan: "home_oneBedroom" },
  greekRow: { place: "greekRow", plan: "residence" },
  couchSurfing: { place: "hangout", plan: "home_couch" },
};

// Each spec: size of the unit (du deep, v from v0 to v1), partitions, floor finishes,
// room anchors, furniture and the three things the player can use.
//   wall: { u, v: [a, b], doors: [v...] } runs across; { v, u: [a, b], doors: [u...] } runs in.
//   model.solids: [name, x0, x1, y0, y1, height], see homeLayout().
//   dress, boxes: small things and moving boxes (./homeDressing.js).
//   furniture: [model, u, v, facing, [width, height, depth], lift]; facing is "in", "out", "right"
//   or "left", and the size is meters before the turn (../world/furnish.js).
//   station: [u, v, reach, [u0, u1, v0, v1]] the rectangle it can be used from.
const SPECS = {
  // 8 x 8 m, about 690 sq ft: living room and kitchen across the front, bedroom and bath behind.
  home_oneBedroom: {
    du: 8, v0: -4, v1: 4,
    walls: [
      { u: 4.6, v: [-4, 0.8], doors: [-0.3] }, { u: 4.6, v: [2, 4], doors: [3] },
      { v: 0.8, u: [4.6, 8] }, { v: 2, u: [4.6, 8] },
    ],
    floors: [[0, 4.6, 2.6, 4, "tile"], [4.6, 8, 2, 4, "tile"]],
    rooms: { living: [2.2, -1.8], kitchen: [1.8, 2.4], bedroom: [5.4, -0.4], bathroom: [6, 3] },
    furniture: [
      ["rugDoormat", 0.45, 0, "in", [0.9, 0.012, 0.6]],
      ["loungeSofa", 2.3, -3.5, "right", [2.1, 0.85, 0.9]],
      ["rugRectangle", 2.3, -2.5, "right", [2.4, 0.015, 1.6]],
      ["tableCoffee", 2.3, -2.4, "right", [1.1, 0.42, 0.6]],
      ["cabinetTelevision", 2.3, -1, "left", [1.5, 0.5, 0.45]],
      ["televisionModern", 2.3, -1, "left", [1.1, 0.68, 0.22], 0.5],
      ["kitchenFridge", 0.6, 3.6, "left", [0.76, 1.75, 0.7]],
      ["kitchenCabinet", 1.3, 3.65, "left", [0.6, 0.9, 0.6]],
      ["kitchenStove", 2, 3.65, "left", [0.76, 0.91, 0.65]],
      ["kitchenSink", 2.7, 3.65, "left", [0.6, 0.98, 0.6]],
      ["table", 3.4, 1.4, "in", [1.1, 0.75, 0.75]],
      ["chair", 3.4, 0.75, "right", [0.45, 0.9, 0.5]],
      ["chair", 3.4, 2.05, "left", [0.45, 0.9, 0.5]],
      ["bedDouble", 6.9, -2.3, "out", [1.52, 0.6, 2.03]],
      ["sideTable", 7.65, -1.15, "out", [0.55, 0.6, 0.4]],
      ["bookcaseClosedDoors", 5.6, -3.65, "right", [0.9, 1.9, 0.55]],
      ["bathtub", 7.55, 3, "out", [1.52, 0.55, 0.76]],
      ["toilet", 6.2, 2.5, "right", [0.4, 0.76, 0.7]],
      ["bathroomSink", 5.4, 3.65, "left", [0.55, 0.86, 0.45]],
      ["bathroomMirror", 5.4, 3.89, "left", [0.6, 0.75, 0.1], 1.1],
      // living room
      ["pillowBlue", 1.55, -3.62, "right", [0.45, 0.42, 0.16], 0.42],
      ["pillowBlue", 3.05, -3.62, "right", [0.45, 0.42, 0.16], 0.42],
      ["lampRoundFloor", 3.75, -3.65, "right", [0.4, 1.55, 0.4]],
      ["pottedPlant", 0.45, -3.55, "in", [0.45, 0.9, 0.45]],
      ["coatRackStanding", 0.4, 1.15, "in", [0.45, 1.75, 0.45]],
      // kitchen: a second counter, wall cabinets, a hood and the small appliances
      ["kitchenCabinetDrawer", 3.45, 3.65, "left", [0.9, 0.9, 0.6]],
      ["kitchenCabinetUpper", 1.3, 3.76, "left", [0.6, 0.75, 0.33], 1.45],
      ["kitchenCabinetUpper", 2.7, 3.76, "left", [0.6, 0.75, 0.33], 1.45],
      ["kitchenCabinetUpperDouble", 3.45, 3.76, "left", [0.9, 0.75, 0.33], 1.45],
      ["hoodModern", 2, 3.7, "left", [0.76, 0.55, 0.45], 1.65],
      ["kitchenMicrowave", 1.3, 3.7, "left", [0.5, 0.3, 0.38], 0.9],
      ["kitchenCoffeeMachine", 3.2, 3.72, "left", [0.2, 0.34, 0.26], 0.9],
      ["toaster", 3.65, 3.72, "left", [0.29, 0.2, 0.18], 0.9],
      ["trashcan", 4.33, 2.2, "out", [0.34, 0.65, 0.3]],
      // bedroom and bath
      ["pillow", 7.6, -2.66, "out", [0.62, 0.14, 0.42], 0.52],
      ["pillow", 7.6, -1.94, "out", [0.62, 0.14, 0.42], 0.52],
      ["lampRoundTable", 7.65, -1.15, "out", [0.28, 0.45, 0.28], 0.6],
      ["rugRounded", 6.3, -0.65, "in", [0.9, 0.012, 1.4]],
      ["rugDoormat", 6.85, 3, "out", [0.6, 0.012, 0.45]],
    ],
    // What the kit has no model for (./homeDressing.js): [kind, u, v, facing, height of what it sits on].
    dress: [
      ["pot", 1.82, 3.52, "left", 0.91], ["kettle", 2.2, 3.78, "left", 0.91],
      ["dishTowel", 2, 3.3, "left", 0.74],
      ["mug", 3.35, 3.48, "left", 0.9], ["mug", 3.52, 3.52, "right", 0.9, { color: "#D9D4C7" }],
      ["paperTowels", 3.8, 3.75, "left", 0.9],
      ["board", 1.3, 3.5, "left", 0.9],
      ["plates", 3.7, 1.42, "in", 0.75], ["textbooks", 3.05, 1.35, "out", 0.75],
      ["mug", 3.35, 1.62, "in", 0.75, { color: "#7A2E2E" }],
      ["textbooks", 2.25, -2.6, "right", 0.42], ["remote", 2.4, -2.15, "right", 0.42],
      ["suitcase", 6.45, -3.72, "right", 0],
      ["towelRail", 5.1, 2.075, "right", 1.2], ["toiletRoll", 6.65, 2.075, "right", 0.7],
      ["toiletries", 5.4, 3.7, "left", 0.775],
      ["showerCurtain", 7.14, 3, "out", 2, { length: 1.82 }],
      ["ceilingLight", 2.3, -1.8, "in", 0], ["ceilingLight", 2.1, 2.5, "in", 0],
      ["ceilingLight", 6.3, -1.6, "in", 0], ["ceilingLight", 6, 3, "in", 0],
    ],
    // Moving day: [u, v, facing, [width, height, depth], standing on, marker label, open].
    boxes: [
      [0.75, -1.35, "in", [0.6, 0.45, 0.45], 0, "LIVING ROOM"],
      [0.75, -1.3, "in", [0.46, 0.32, 0.38], 0.455, "BOOKS"],
      [1.05, -2.15, "in", [0.46, 0.41, 0.46], 0, "MISC", true],
      [0.42, 2.55, "in", [0.46, 0.41, 0.46], 0, "KITCHEN", true],
      [5, -2.55, "in", [0.6, 0.45, 0.45], 0, "BEDROOM"],
      [5.02, -2.55, "in", [0.46, 0.41, 0.4], 0.455, "WINTER"],
      [5.05, -1.55, "in", [0.46, 0.41, 0.46], 0, "CLOTHES", true],
      [4.95, 2.28, "in", [0.4, 0.3, 0.3], 0, "BATH"],
    ],
    stations: {
      bed: [6.9, -2.3, 1.7, [4.6, 8, -4, 0.8]],
      sofa: [2.3, -3.5, 1.5, [0, 4.6, -4, -1.2]],
      table: [3.4, 1.4, 1.2, [0, 4.6, 0, 3]],
      boxes: [0.75, -1.35, 1.4, [0, 4.6, -4, 0]],
      stove: [2, 3.65, 1.4, [0, 4.6, 1.5, 4]],
      wardrobe: [5.6, -3.65, 1.4, [4.6, 8, -4, 0.8]],
    },
  },
  // The studio is the story's own room (public/models/story/apartment.glb, 5.2 x 5.6 m)
  // behind a small entry, with the bathroom off the entry.
  home_studio: {
    du: 7.4, v0: -2.8, v1: 4.9,
    walls: [
      { v: 2.8, u: [0, 7.4], doors: [0.8] }, { v: -2.8, u: [0, 7.4] }, { u: 7.4, v: [-2.8, 2.8] },
      { u: 2.6, v: [2.8, 4.9] }, { v: 4.9, u: [0, 2.6] },
    ],
    perimeter: false,
    floors: [[0, 2.6, 2.8, 4.9, "tile"]],
    rooms: { living: [2.8, 0], kitchen: [4.3, 1.3], bedroom: [4.8, -0.2], bathroom: [1.2, 3.8] },
    model: { file: "apartment", u: 1.6, v: 0, solids: [
      ["bed", -2.6, -0.55, 2.98, 4.54, 0.62],
      ["nightstand", -2.58, -2.07, 4.57, 5.07, 0.62],
      ["desk", -2.6, -1.9, 0.4, 2.0, 0.74],
      ["officeChair", -1.9, -1.23, 1.0, 1.42, 0.95],
      ["counter", 1.98, 2.6, 1.8, 5.6, 0.92],
      ["diningTable", 1.0, 1.8, 1.2, 2.0, 0.75],
      ["diningChair", 1.17, 1.63, 1.96, 2.44, 0.9],
      ["diningChair", 1.17, 1.63, 0.76, 1.24, 0.9],
      ["shelves", 2.15, 2.55, 0.83, 1.37, 1.2],
      ["plant", -0.88, -0.12, 4.85, 5.55, 0.9],
    ] },
    furniture: [
      ["rugDoormat", 0.45, 0, "in", [0.9, 0.012, 0.6]],
      ["bookcaseClosedDoors", 0.9, -2.4, "right", [0.9, 1.9, 0.55]],
      ["shower", 2.1, 4.35, "out", [0.9, 2, 0.9]],
      ["toilet", 0.6, 4.45, "left", [0.4, 0.76, 0.7]],
      ["bathroomSink", 1.4, 4.55, "left", [0.55, 0.86, 0.45]],
      ["bathroomMirror", 1.4, 4.79, "left", [0.6, 0.75, 0.1], 1.1],
    ],
    stations: {
      bed: [5.35, -1.6, 1.9, [1.6, 7.2, -2.6, 2.6]],
      stove: [4.35, 2.3, 1.4, [1.6, 7.2, 0, 2.6]],
      wardrobe: [0.9, -2.4, 1.4, [0, 1.6, -2.8, 2.8]],
    },
  },
  // A bedroom of your own in a shared house; the kitchen and bath are everyone's.
  home_rentedRoom: {
    du: 5.2, v0: -4, v1: 4,
    walls: [
      { v: -0.9, u: [1.4, 5.2], doors: [2.2] }, { u: 1.4, v: [-4, -0.9] },
      { u: 2.8, v: [2, 4], doors: [3] }, { v: 2, u: [2.8, 5.2] },
    ],
    floors: [[2.8, 5.2, 2, 4, "tile"]],
    rooms: { living: [1.2, 0], kitchen: [3.8, 0.4], bedroom: [3, -1.8], bathroom: [3.7, 3] },
    furniture: [
      ["rugDoormat", 0.45, 0, "in", [0.9, 0.012, 0.6]],
      ["bedSingle", 4.15, -3.4, "out", [0.97, 0.6, 1.95]],
      ["sideTable", 4.85, -2.55, "out", [0.55, 0.6, 0.4]],
      ["bookcaseClosedDoors", 1.75, -2.9, "in", [0.9, 1.9, 0.55]],
      ["desk", 3, -3.6, "right", [1.2, 0.75, 0.6]],
      ["chairDesk", 3, -2.95, "left", [0.55, 0.95, 0.55]],
      ["kitchenFridge", 4.75, -0.45, "out", [0.76, 1.75, 0.7]],
      ["kitchenCabinet", 4.85, 0.25, "out", [0.6, 0.9, 0.6]],
      ["kitchenStove", 4.85, 0.95, "out", [0.76, 0.91, 0.65]],
      ["kitchenSink", 4.85, 1.65, "out", [0.6, 0.98, 0.6]],
      ["table", 1.7, 1.7, "in", [1.1, 0.75, 0.75]],
      ["chair", 1.7, 1.05, "right", [0.45, 0.9, 0.5]],
      ["chair", 1.7, 2.35, "left", [0.45, 0.9, 0.5]],
      ["shower", 4.7, 3.5, "out", [0.9, 2, 0.9]],
      ["toilet", 4.6, 2.5, "out", [0.4, 0.76, 0.7]],
      ["bathroomSink", 3.4, 3.65, "left", [0.55, 0.86, 0.45]],
      ["bathroomMirror", 3.4, 3.89, "left", [0.6, 0.75, 0.1], 1.1],
    ],
    stations: {
      bed: [4.15, -3.4, 1.6, [1.4, 5.2, -4, -0.9]],
      stove: [4.85, 0.95, 1.4, [0, 5.2, -0.9, 2]],
      wardrobe: [1.75, -2.9, 1.4, [1.4, 5.2, -4, -0.9]],
    },
  },
  // The story's dorm room (public/models/story/dorm_room.glb, 3.6 x 4.2 m) off a small
  // hall, with the bathroom the floor shares.
  home_dorm: {
    du: 5.9, v0: -3.2, v1: 3.6,
    walls: [
      { v: -3.2, u: [0, 5.9] }, { v: 0.8, u: [1.5, 5.9] }, { u: 5.9, v: [-3.2, 0.8] },
      { u: 1.5, v: [0.8, 3.6], doors: [2.2] }, { u: 4, v: [0.8, 3.6] }, { v: 3.6, u: [0, 4] },
    ],
    perimeter: false,
    floors: [[0, 1.5, -3.2, 3.6, "vinyl"], [1.5, 4, 0.8, 3.6, "tile"]],
    rooms: { hall: [0.8, 0], bedroom: [3, -1], bathroom: [2.6, 2.2] },
    model: { file: "dorm_room", u: 1.5, v: -1.2, solids: [
      ["bed", -1.8, -0.43, 1.9, 3.8, 0.85],
      ["desk", -0.17, 1.77, 3.24, 4.13, 0.76],
      ["stool", 0.65, 0.95, 2.94, 3.26, 0.46],
      ["boxStack", -1.67, -0.61, 0.17, 0.83, 0.8],
      ["box", 0.99, 1.61, 0.84, 1.56, 0.4],
    ] },
    furniture: [
      ["bookcaseClosedDoors", 0.75, -2.8, "right", [0.9, 1.9, 0.55]],
      ["kitchenFridgeSmall", 0.55, 3.1, "left", [0.55, 0.85, 0.55]],
      ["kitchenMicrowave", 0.55, 3.1, "left", [0.5, 0.3, 0.38], 0.85],
      ["shower", 3.45, 3, "out", [0.9, 2, 0.9]],
      ["toilet", 3.5, 1.3, "out", [0.4, 0.76, 0.7]],
      ["bathroomSink", 2.3, 3.25, "left", [0.55, 0.86, 0.45]],
      ["bathroomMirror", 2.3, 3.45, "left", [0.6, 0.75, 0.1], 1.1],
    ],
    stations: {
      bed: [4.35, -2.3, 1.7, [1.5, 5.7, -3, 0.6]],
      stove: [0.55, 3.1, 1.4, [0, 1.5, -3.2, 3.6]],
      wardrobe: [0.75, -2.8, 1.4, [0, 1.5, -3.2, 3.6]],
    },
  },
  // A friend's living room: the sofa is the bed and your things are in boxes.
  home_couch: {
    du: 5, v0: -3, v1: 3,
    walls: [],
    floors: [],
    rooms: { living: [2.5, 0], kitchen: [1.8, 1.8] },
    furniture: [
      ["rugDoormat", 0.45, 0, "in", [0.9, 0.012, 0.6]],
      ["loungeSofa", 3, -2.5, "right", [2.1, 0.85, 0.9]],
      ["tableCoffee", 3, -1.4, "right", [1.1, 0.42, 0.6]],
      ["cabinetTelevision", 3, 0, "left", [1.5, 0.5, 0.45]],
      ["televisionModern", 3, 0, "left", [1.1, 0.68, 0.22], 0.5],
      ["cardboardBoxClosed", 4.6, -2.6, "out", [0.45, 0.45, 0.45]],
      ["cardboardBoxOpen", 4.55, -2, "out", [0.45, 0.45, 0.45]],
      ["kitchenFridge", 0.6, 2.6, "left", [0.76, 1.75, 0.7]],
      ["kitchenCabinet", 1.3, 2.65, "left", [0.6, 0.9, 0.6]],
      ["kitchenStove", 2, 2.65, "left", [0.76, 0.91, 0.65]],
      ["kitchenSink", 2.7, 2.65, "left", [0.6, 0.98, 0.6]],
    ],
    stations: {
      bed: [3, -2.5, 1.6, [0, 5, -3, 0]],
      stove: [2, 2.65, 1.4, [0, 5, 0.5, 3]],
      wardrobe: [4.6, -2.3, 1.4, [0, 5, -3, 0]],
    },
  },
};

export const HOME_PLANS = Object.keys(SPECS);
export const HOME_SPECS = SPECS;

// How u and v run in the building's frame for each door wall: [du -> (x, z), dv -> (x, z)].
const AXES = {
  px: { u: [-1, 0], v: [0, 1] },
  mx: { u: [1, 0], v: [0, -1] },
  pz: { u: [0, -1], v: [-1, 0] },
  mz: { u: [0, 1], v: [1, 0] },
};
const FACING = { in: [1, 0], out: [-1, 0], right: [0, 1], left: [0, -1] };

/** The plan for one home in a footprint of half sizes X, Z with its street door at `door`. */
export function homeLayout(name, X, Z, door = null) {
  const s = SPECS[name];
  const side = door?.side ?? "px", at = door?.at ?? 0, ax = AXES[side];
  const alongX = side[1] === "x";   // the door wall is across x, so u runs along x
  const depthHalf = alongX ? X : Z, wideHalf = alongX ? Z : X;
  // Where v = 0 falls along the door wall: at the door, pulled in if the unit would leave the footprint.
  const sign = alongX ? ax.v[1] : ax.v[0];
  const lo = sign > 0 ? -wideHalf - s.v0 : -wideHalf + s.v1;
  const hi = sign > 0 ? wideHalf - s.v1 : wideHalf + s.v0;
  const c = Math.min(Math.max(at, Math.min(lo, hi)), Math.max(lo, hi));
  const du = Math.min(s.du, 2 * depthHalf);
  const P = (u, v) => ({
    x: (alongX ? 0 : c) + ax.u[0] * u + ax.v[0] * v + (alongX ? -ax.u[0] * X : 0),
    z: (alongX ? c : 0) + ax.u[1] * u + ax.v[1] * v + (alongX ? 0 : -ax.u[1] * Z),
  });
  const rect = (u0, u1, v0, v1) => {
    const a = P(u0, v0), b = P(u1, v1);
    return { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) };
  };
  const yaw = (facing) => {
    const [fu, fv] = FACING[facing];
    return Math.atan2(ax.u[0] * fu + ax.v[0] * fv, ax.u[1] * fu + ax.v[1] * fv);
  };
  const clamp = (v, lim) => Math.min(lim, Math.max(-lim, v));
  const wall = (w) => {
    const across = w.u !== undefined && !Array.isArray(w.u);
    const span = across ? w.v : w.u;
    const ends = span.map((t) => (across ? P(w.u, t) : P(t, w.v)));
    const gaps = (w.doors ?? []).map((t) => (across ? P(w.u, t) : P(t, w.v)));
    const axis = Math.abs(ends[0].x - ends[1].x) > 1e-9 ? "x" : "z";
    const along = (p) => (axis === "x" ? p.x : p.z);
    const fixed = axis === "x" ? ends[0].z : ends[0].x;
    const lim = axis === "x" ? X : Z;
    return {
      axis, fixed,
      a: clamp(Math.min(along(ends[0]), along(ends[1])), lim), b: clamp(Math.max(along(ends[0]), along(ends[1])), lim),
      gaps: gaps.map((g) => [along(g) - DOOR / 2, along(g) + DOOR / 2]),
    };
  };
  // The unit's own outside walls, where the building's shell is not already there.
  const edge = s.perimeter === false ? [] : [
    { u: du, v: [s.v0, s.v1] }, { v: s.v0, u: [0, du] }, { v: s.v1, u: [0, du] },
  ];
  const walls = [...edge, ...s.walls].map(wall).filter((w) => Math.abs(w.fixed) < (w.axis === "x" ? Z : X) - WALL_GAP - HALF_WALL);
  const floors = [{ x0: -X, x1: X, z0: -Z, z1: Z, mat: "wood" },
    ...s.floors.map(([u0, u1, v0, v1, mat]) => ({ ...rect(u0, u1, v0, v1), mat }))];
  const rooms = Object.fromEntries(Object.entries(s.rooms).map(([k, [u, v]]) => [k, P(u, v)]));
  const furniture = s.furniture.map(([file, u, v, facing, size, lift]) => { const p = P(u, v); return [file, p.x, p.z, yaw(facing), size, lift]; });
  const stations = Object.fromEntries(Object.entries(s.stations).map(([k, [u, v, reach, r]]) => [k, { ...P(u, v), reach, room: rect(...r) }]));
  // A story room's door side is its +z once loaded, so facing "out" turns that side to the street door.
  // Its furniture is one mesh with the walls, so what stops the walker is listed as boxes in the
  // room script's own meters (tools/blender/story_*.py: x across, y in from the door side).
  const model = s.model ? {
    file: s.model.file, ...P(s.model.u, s.model.v), yaw: yaw("out"),
    solids: s.model.solids.map(([name, x0, x1, y0, y1, h]) => {
      const p = P(s.model.u + (y0 + y1) / 2, s.model.v + (x0 + x1) / 2);
      return [name, p.x, p.z, [x1 - x0, h, y1 - y0]];
    }),
  } : null;
  const dress = (s.dress ?? []).map(([kind, u, v, facing, y, opts]) => ({ kind, ...P(u, v), yaw: yaw(facing), y, opts }));
  const boxes = (s.boxes ?? []).map(([u, v, facing, size, y, text, open]) => ({ ...P(u, v), yaw: yaw(facing), size, y, text, open }));
  // The unit's stretch of the street wall, along that wall, for what hangs at its windows.
  const ends = [P(0, s.v0), P(0, s.v1)].map((p) => (alongX ? p.z : p.x));
  const front = s.dress ? { X, Z, side, at, walls, span: [Math.min(...ends), Math.max(...ends)] } : null;
  const spawn = { ...P(1.1, 0), yaw: yaw("in") };
  return { walls, floors, rooms, noStair: true, local: { stations, furniture, model, spawn, dress, boxes, front } };
}
