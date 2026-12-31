// walkUpPropModels.js: which model dresses which piece of the walk-up's furniture, and which
// pieces keep their box. Plain data with no Babylon in it, split out the same way walkUpPlan.js is
// split from walkUp.js and for the same reason: src/scripts/verifyWalkUpProps.mjs measures these
// numbers against the real .glb files under plain node, so the table the check proves and the table
// the game draws from are the same table. ./walkUpProps.js is what reads it.
//
// The models are the CC0 Kenney Furniture Kit in public/models/library/furniture (see its
// LICENSE.txt), the same kit ./furnish.js uses for an ordinary house.
//
// A model is only used where it matches what the piece's own `look` line already says it is, and
// then only if filling the box distorts it by less than MAX_DISTORTION. The kit is drawn at about
// half scale and to its own proportions, so some pieces cannot be filled by anything in it without
// the result reading as the wrong object. Those are modeled for this flat instead, by
// tools/blender/clue_props.py, at the plan's own footprint. Every percentage below is a
// measurement against the file on disk, not a target.

/** The most a model may be stretched to fill its box: the largest axis scale may sit no further
 *  than this from the mean of the three. A quarter. Anything that cannot come under it keeps its
 *  box, which is honest rather than wrong. */
export const MAX_DISTORTION = 0.25;

/**
 * prop id -> [file, yaw in degrees, tiles along the box's width, options?]. Yaw 90 turns the model so its own
 * x runs along the plan's depth, for the pieces the kit draws lengthways; 180 turns it round. The percentage is the
 * measured distortion at that fit. Options: `uniform` scales every axis alike to fit inside the box
 * (no stretch, for a piece whose box is bigger than the thing); `tint` sets the model's material color.
 */
export const MODELS = {
  // Two bins in the hall: scaled evenly, not stretched to the box, and tinted dark gray so they
  // read as bins rather than pale pillars.
  binsHall: ["library/furniture/trashcan", 0, 2, { uniform: true, tint: "#4A5054" }], // 0%, "Two trash bins inside the street door"
  counter: ["library/furniture/kitchenSink", 90, 1],                // 22%  the tap end the look line stacks dishes at
  stove: ["library/furniture/kitchenStove", 90, 1],                 // 17%
  fridge: ["library/furniture/kitchenFridgeLarge", 0, 1],           // 18%
  kitchenBin: ["library/furniture/trashcan", 0, 1],                 // 16%
  toilet: ["library/furniture/toilet", 0, 1],                       // 15%
  vanity: ["library/furniture/bathroomSink", 180, 1],               //  9%  a basin on a pedestal, tap to the wall
  mirrorCab: ["clues/medCabinet", 0, 1],        //  0%, open-fronted; its door is MED_CABINET below
  tub: ["library/furniture/bathtub", 90, 1],                        //  4%
  bathMat: ["library/furniture/rugDoormat", 90, 1],                 // 15%
  couch: ["library/furniture/loungeDesignSofa", 0, 1],              // 10%
  coffeeTable: ["library/furniture/tableCoffee", 0, 1],             // 10%
  tvStand: ["library/furniture/cabinetTelevisionDoors", 90, 1],     // 11%
  floorLamp: ["library/furniture/lampRoundFloor", 0, 1],            // 11%
  armchair: ["library/furniture/loungeChair", 0, 1],
  diningChair: ["library/furniture/chair", 0, 1],                   // 12%  a kitchen chair, not the kit's desk chair
  closetShelf: ["library/furniture/bookcaseClosedWide", 0, 1],      // 13%
  landingBoxes: ["library/furniture/cardboardBoxClosed", 0, 1],     //  9%
  // Built for this flat by tools/blender/clue_props.py, at the footprint the plan already gives
  // them, so none is stretched.
  backpack: ["clues/backpack", 0, 1],             //  5%
  diningTable: ["clues/smallTable", 0, 1],        //  0%, built to the plan
  dresser: ["clues/dresser", 0, 1],               //  0%
  cabinet: ["clues/wallCabinet", 0, 1],           //  0%, open-fronted; its doors are CABINET below
  mailboxes: ["clues/mailboxes", 0, 1],           //  0%
  strollerHall: ["clues/stroller", 0, 1],         //  0%
  crate: ["clues/milkCrate", 0, 1],               //  0%
  dryingRack: ["clues/dryingRack", 0, 1],         //  1%
  laundry: ["clues/laundryBasket", 0, 1],         //  0%
  mattress: ["clues/mattress", 0, 1],             //  0%
  shelf: ["clues/bookshelf", 0, 1],               //  0%
};

/**
 * The kitchen wall cabinet's moving parts and its contents (./walkUpProps.js hangs them). The doors overlay the front of the case, hinged at its outer edges; the
 * one on the -x side already hangs open, as the piece's own look line says, and "Open it" swings
 * both. Angles in degrees. What is on the shelves is the file named by this call's own
 * kitchenCabinet row (`stock` in life/apartmentSearch.js), or plain crockery where there is none.
 * `stock` here is the start of those files' names.
 */
export const CABINET = {
  id: "cabinet",
  stock: "cabinet",
  doors: [
    { file: "clues/cabinetDoorL", hinge: -1, ajar: 40, open: 105 },
    { file: "clues/cabinetDoorR", hinge: 1, ajar: 0, open: 105 },
  ],
  doorW: 0.6, doorT: 0.018,
  degPerSec: 260,
};
/** The mirrored cabinet over the basin, the same way: "the door not quite shut", and "Open it" swings it. */
export const MED_CABINET = {
  id: "mirrorCab",
  stock: "medcab",
  doors: [{ file: "clues/medCabinetDoor", hinge: -1, ajar: 14, open: 105 }],
  doorW: 0.44, doorT: 0.018,
  degPerSec: 260,
};
/** The pieces with an inside. */
export const CABINETS = [CABINET, MED_CABINET];
export const cabinetStockFile = (clue, cabinet = CABINET) => `clues/${cabinet.stock}_${clue?.stock ?? "plain"}`;

/**
 * The pieces that keep their box, and why. None does now; a new piece with nothing to draw it goes
 * here with its reason, so the next session does not have to work out whether it was considered.
 */
export const BOXES = {};

/**
 * The things the crew are actually looking for, placed where apartmentSearch.js's CLUES lines
 * already say they are. Keyed by the same search slot, so a line of text and the object it
 * describes cannot drift apart: a slot with no row here is a place whose text describes nothing
 * you could see from the doorway.
 *
 * `at` is [x, y, z] in the box of the piece it sits on, with x
 * across its width, z across its depth and y measured UP FROM THE BOX'S FLOOR, so y 0 is on the
 * ground and y equal to the piece's height is on top of it. A row may sit outside the box on
 * purpose (something taken out of a bag and put down beside it). `room` in place of `host` anchors
 * to a point in the flat instead, offset in the plan's own frame, for the one clue that is lying
 * on a floor rather than on a thing. `host` names a different piece to hang it on than the one
 * carrying the slot, for something taken out of one thing and put down on another. `yaw` and
 * `tilt` are degrees.
 *
 * On a piece drawn as a model, y is the height of the model's surface under the thing, not the
 * box's height. The box is as tall as the tallest part of the model (a sink's is the top of its
 * tap), so a thing placed at the box's top hangs in the air. src/scripts/verifyWalkUpProps.mjs
 * measures every row against the model's own triangles.
 *
 * `when` is what has to have happened before it can be seen:
 *   sight  in plain view from the moment the crew walk in
 *   found  only once that place has actually been gone through
 * What is inside the two cabinets is not here: their shelves are CABINETS above.
 * Nothing here reports a finding or writes to the record: the search rules own that, and these are
 * only the objects. They are not pickable either, so looking at a flat is unchanged.
 */
/**
 * Whether a clue prop should be showing. A prop is keyed by SLOT, not by scenario, so the whole
 * table was being placed for every one of the fifteen calls the house stages: the used syringe on
 * the bathroom tile and the spoon, lighter and foil under the coffee table stood in the home of a
 * woman with pneumonia and a man with back pain, both "sight" props and so switched on from the
 * first frame. The "found" props were only a little better: they came up once the slot had been
 * gone through, whether or not that scenario had anything there, so searching an empty backpack put
 * an inhaler and a discharge paper on the floor beside it, and searching a bin whose own text says
 * "Packaging and peel. Nothing with a label on it" put a blister card in it.
 *
 * So a prop shows only where this scenario's own clue row says there is something there: a row with
 * `what: null` is the house saying the place holds nothing worth reporting, and a prop would be the
 * scene contradicting the words the player just read.
 *
 * Pure, and takes the row rather than reading CLUES, so this module stays free of the life layer
 * and the check can drive it under plain node (src/scripts/verifyWalkUpProps.mjs).
 */
export function clueShows({ when = "sight", clue = null, searched = false } = {}) {
  if (!clue || !clue.what) return false;
  return when === "sight" ? true : !!searched;
}

export const CLUE_PROPS = {
  // "A syringe on the tile by his hip, the plunger down, the cap nowhere." He is lying along the
  // front hall, so this is a hand's width to one side of him and level with his hip. Measured
  // against the plan's own rects by src/scripts/verifyWalkUpProps.mjs.
  bathroomFloor: [
    { file: "clues/syringe", room: "hall", at: [-0.1, 0, -0.42], yaw: 16, when: "sight" },
  ],
  // "A bent spoon, a lighter and a square of torn foil, pushed under the edge of the table."
  coffeeTable: [
    { file: "clues/spoon", at: [-0.18, 0, -0.2], yaw: 15, when: "sight" },
    { file: "clues/lighter", at: [-0.04, 0.011, -0.25], yaw: 70, tilt: 90, when: "sight" },
    { file: "clues/foilSquare", at: [0.14, 0, -0.21], yaw: 35, when: "sight" },
  ],
  // "His phone face down. The screen wakes."
  counter: [{ file: "clues/phone", at: [0.36, 0.79, -0.06], yaw: 20, when: "sight" }],
  // "A delivery receipt printed at 6:48 PM, and the food still in the box beside it."
  diningTable: [
    { file: "clues/receipt", at: [-0.22, 0.74, 0.08], yaw: 8, when: "sight" },
    { file: "clues/takeoutBox", at: [0.15, 0.74, -0.02], yaw: -12, when: "sight" },
  ],
  // "an empty blister card with the foil pushed through": out from under the take-out boxes and
  // put down on the lid, only once somebody has gone through the bin. The model's top is shut, so
  // a card any lower is inside it and cannot be seen.
  kitchenBin: [{ file: "clues/blisterCard", at: [0.04, 0.663, 0.03], yaw: 25, tilt: 12, when: "found" }],
  // "Two more syringes under the loose corner of the sheet, neither of them capped."
  mattress: [
    { file: "clues/syringe", at: [0.42, 0.253, 0.7], yaw: 20, when: "found" },
    { file: "clues/syringe", at: [0.5, 0.253, 0.58], yaw: 65, when: "found" },
  ],
  // "A blue inhaler and a folded hospital discharge paper", out of the bag and put down beside it.
  backpack: [
    { file: "clues/inhaler", at: [0.27, 0, 0.02], yaw: 30, when: "found" },
    { file: "clues/paperFold", at: [0.36, 0, -0.11], yaw: 25, when: "found" },
  ],
  // "A prescription bottle with somebody else's name on it. Empty." Out of the drawer, on the top,
  // at the front edge.
  dresser: [{ file: "clues/pillBottle", at: [-0.1, 0.82, 0.2], yaw: 0, when: "found" }],
};
