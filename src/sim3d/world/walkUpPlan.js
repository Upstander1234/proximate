// walkUpPlan.js: the floor plan of a walk-up apartment building, as plain numbers in the
// building's local frame, so src/scripts/verifyApartment.mjs can check it in Node. No Babylon
// here; ./walkUp.js builds the geometry from what this returns.
//
// Local frame is the one every other building uses (./interiors.js): x across the width, z across
// the depth, the origin in the middle of the footprint, and the STREET DOOR in the +x wall, so +x
// is the front of the building and -x is the back.
//
// Shape of the building: a street door into a narrow entry hall that runs back across the ground
// floor to a stair core, two ground-floor apartment doors off that hall, then a switchback stair:
// one flight up toward the back, a half landing where a carry has to turn through 180 degrees, and
// a second flight back toward the front, arriving on a small landing with the call's apartment door
// and the neighbor's door side by side.
//
// Measurements and their sources:
// - Riser 190 mm on a 250 mm tread. These are the same two numbers
//   src/sim3d/equipment/stairChair.js is written against (its createStairChair defaults), so a
//   tracked descent of this stair is the flight those rules model; verifyApartment.mjs checks the
//   two agree by pitch rather than trusting this comment. The International Residential Code
//   R311.7.5 allows a riser of at most 7 3/4 in (196 mm) and asks for a tread of at least 10 in
//   (254 mm): the riser is legal and the tread is 4 mm under it, which is what a walk-up built
//   before the code is actually like. [E, with one deliberate 4 mm shortfall]
// - 16 risers to the floor above in two flights of 8, so floor to floor is 3.04 m. A flight may not
//   climb more than 12 ft 7 in (3.84 m) between landings (IRC R311.7.3). [E]
// - Clear stair width 0.95 m: at least 36 in (914 mm) is asked for above the handrail
//   (IRC R311.7.1). [E]
// - A landing at least as deep as the stair is wide, so 1.0 m (IRC R311.7.6). [E]
// - Headroom at least 6 ft 8 in (2.03 m) from the tread nosings (IRC R311.7.2). [E]
// - Guard at least 36 in (914 mm) at the open side of the stairwell (IRC R312.1.2). [E]
// - Ceiling 2.70 m, matching ./interiors.js CEILING_H, leaving a 0.34 m floor assembly: nominal
//   2x10 joists (235 mm) plus subfloor, finish and ceiling board. [A]
// - Interior door 0.81 m (32 in) clear, entry door 0.91 m (36 in): ordinary US residential sizes,
//   and 32 in clear is the code's own minimum for the required egress door. [A, E]
// - A one-bedroom in a walk-up of this age runs 35 to 50 m2, and the bathroom here is 1.7 by 2.1 m,
//   which is a real small full bath: a 5 ft tub, a toilet and a basin. [A]

import { CEILING_HEIGHT_M } from "../../world/units.js";

/** Riser and tread. Kept equal to stairChair.js's own defaults; the check proves it. */
export const RISE = 0.19, RUN = 0.25;
/** Risers in one flight, so the half landing is halfway up. */
export const RISERS_PER_FLIGHT = 8;
export const FLIGHTS_PER_FLOOR = 2;
/** Floor to floor: 16 risers. */
export const FLOOR_TO_FLOOR = RISE * RISERS_PER_FLIGHT * FLIGHTS_PER_FLOOR;
export const CEILING = CEILING_HEIGHT_M;
export const SLAB_T = FLOOR_TO_FLOOR - CEILING;   // a 0.34 m floor assembly
/** Horizontal extent of one flight: steps x tread, interiors.js's own convention, with the top
 *  tread running into the landing. */
export const FLIGHT_RUN = RISERS_PER_FLIGHT * RUN;
export const STAIR_W = 0.95;                      // [E] IRC R311.7.1
export const LANDING_D = 1.0;                     // [E] IRC R311.7.6
export const HEADROOM = 2.03;                     // [E] IRC R311.7.2
export const RAIL_H = 0.96;                       // [E] IRC R312.1.2
export const SOFFIT_T = 0.25;                     // [A] tread line down to the plastered soffit
export const STRINGER_T = 0.1;                    // [A] the partition between the two flights
export const DOOR_W = 0.81;                       // [A] 32 in clear
export const ENTRY_DOOR_W = 0.91;                 // [A] 36 in
/** A piece no taller than this is stepped over, not walked round: a comfortable step for an
 *  adult is well above a stair riser (IRC caps a riser at 196 mm). A stair chair and a patient
 *  being dragged still have to go round it (life/apartmentSearch.js asks with its own height). [A] */
export const STEP_OVER_H = 0.3;
export const WALL_T = 0.12;
/** The radius the on-foot player's own collider has (player/onFoot.js: a 0.25 m ellipsoid, about an
 *  adult's shoulder half-width), so "can somebody walk here" is asked with the same figure the
 *  camera is actually resolved against. [A] */
export const WALK_R = 0.25;                       // [A] stud wall, board both sides

/** Depth (x) and width (z) the stair core takes. */
export const CORE_X = FLIGHT_RUN + LANDING_D;             // 3.0 m
export const CORE_Z = 2 * STAIR_W + STRINGER_T;           // 2.0 m
/** The landing in front of the apartment doors, and the entry hall, are this deep. */
export const LANDING_X = 1.25;                            // [A] room to stand and swing a leaf
/** The call's apartment will not fit in less than this. */
export const UNIT_MIN_W = 5.2, UNIT_MIN_D = 5.6;
export const MIN_W = CORE_X + LANDING_X + UNIT_MIN_W + 0.4;
export const MIN_D = 2 * (UNIT_MIN_D + 0.1) + 1.6;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const gap = (s, w) => [s - w / 2, s + w / 2];
const rectsOverlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;

/**
 * Height of the walking line of one flight at distance u from its foot. A ramp through the tread
 * midpoints, as interiors.js does, so the camera does not stutter up the risers while the drawn
 * steps stay boxes. Clamped to the top of the flight.
 */
export function flightHeight(u) {
  return clamp(RISE * (u / RUN + 0.5), 0, RISE * RISERS_PER_FLIGHT);
}

/** First distance along a flight at which a slab whose underside is `underside` above the flight's
 *  own floor still leaves the code's headroom. */
export function holeStart(underside = CEILING) {
  return Math.max(0, ((underside - HEADROOM) / RISE - 0.5) * RUN);
}

/**
 * The free cell nearest the middle of `rect` on this storey, for a disc of radius r. Falls back to
 * the middle of the rectangle when nothing in it is free, so a caller always has a point; the check
 * fails instead of the game silently placing somebody inside a wardrobe.
 */
export function freeSpotIn(plan, floor, rect, r = WALK_R, cell = 0.05, reach = null) {
  const cx = (rect.x0 + rect.x1) / 2, cz = (rect.z0 + rect.z1) / 2;
  let best = null, bestD = Infinity;
  const inReach = (x, z) => !reach || reach.cells.has(reach.key(Math.round(x / reach.cell), Math.round(z / reach.cell)));
  for (let x = rect.x0 + r; x <= rect.x1 - r + 1e-9; x += cell) {
    for (let z = rect.z0 + r; z <= rect.z1 - r + 1e-9; z += cell) {
      const d = (x - cx) ** 2 + (z - cz) ** 2;
      if (d >= bestD || !inReach(x, z) || !freeAt(plan, floor, x, z, r)) continue;
      best = { x: Math.round(x * 1000) / 1000, z: Math.round(z * 1000) / 1000 }; bestD = d;
    }
  }
  return best ?? { x: cx, z: cz };
}

/**
 * The plan. X and Z are the footprint's half width and half depth, `storeys` counts floors
 * including the ground floor. Returns null when the footprint cannot hold it, so the caller falls
 * back to another layout rather than building a broken one.
 */
export function walkUpPlan(X, Z, storeys = 3) {
  if (2 * X < MIN_W || 2 * Z < MIN_D || storeys < 2) return null;
  const coreX0 = -X + 0.2, coreX1 = coreX0 + CORE_X;          // the stair core, at the back
  const landX1 = coreX1 + LANDING_X;                           // hall on the ground, landing above
  const zLo = -CORE_Z / 2, zHi = CORE_Z / 2;
  const slotA = [zLo, zLo + STAIR_W];                          // the flight climbing toward -x
  const slotB = [zHi - STAIR_W, zHi];                          // the flight climbing back toward +x
  const half = { x0: coreX0, x1: coreX0 + LANDING_D, z0: zLo, z1: zHi };   // the turn

  const flight = (floor, which) => ({
    id: `f${floor}${which}`, floor, which,
    base: floor * FLOOR_TO_FLOOR + (which === "b" ? RISE * RISERS_PER_FLIGHT : 0),
    dir: which === "a" ? -1 : 1,
    xFoot: which === "a" ? coreX1 : half.x1,
    z0: which === "a" ? slotA[0] : slotA[1] + STRINGER_T,
    z1: which === "a" ? slotA[1] : zHi,
    steps: RISERS_PER_FLIGHT,
  });
  const flights = [];
  for (let f = 0; f < storeys - 1; f++) for (const w of ["a", "b"]) flights.push(flight(f, w));

  // The call's apartment, laid out from its own back corner: it takes the -z half of the upper
  // floor and the neighbor's flat takes the +z half, which is walled off and not built inside.
  const u = { x0: landX1, x1: X, z0: -Z, z1: -0.1 };
  const kit = { x0: u.x0, x1: u.x0 + 2.6, z0: u.z1 - 2.1, z1: u.z1 };
  const bath = { x0: kit.x1, x1: kit.x1 + 1.7, z0: u.z1 - 2.1, z1: u.z1 };
  const bed = { x0: u.x0, x1: u.x0 + 3.2, z0: u.z0, z1: u.z0 + 1.9 };
  const closet = { x0: bed.x1, x1: u.x1, z0: u.z0, z1: u.z0 + 1.9 };
  const liv = { x0: u.x0, x1: u.x1, z0: bed.z1, z1: bath.z0 };
  const nook = { x0: bath.x1, x1: u.x1, z0: bath.z0, z1: u.z1 };   // the corner the bathroom does not take
  const unitFloor = 1;

  const doors = [
    // The street door, in the +x shell wall, swinging into the entry hall.
    { id: "street", floor: 0, axis: "z", fixed: X, at: 0, w: ENTRY_DOOR_W, hinge: -1, swing: -1, kind: "street" },
    // Two ground-floor apartment doors off the hall. Locked: this call is upstairs.
    { id: "apt1a", floor: 0, axis: "x", fixed: zLo, at: landX1 + 1.7, w: DOOR_W, hinge: 1, swing: -1, locked: true, kind: "unit" },
    { id: "apt1b", floor: 0, axis: "x", fixed: zHi, at: landX1 + 1.7, w: DOOR_W, hinge: -1, swing: 1, locked: true, kind: "unit" },
    // The call's own front door. It swings OUT onto the landing, so while it stands open its leaf
    // takes a bite out of the floor at the top of the stair (see leafRect and apartmentSearch.js).
    { id: "apt2a", floor: unitFloor, axis: "z", fixed: landX1, at: -0.52, w: DOOR_W, hinge: 1, swing: -1, kind: "unit", room: "kitchen", opensOnto: "landing" },
    { id: "apt2b", floor: unitFloor, axis: "z", fixed: landX1, at: 0.52, w: DOOR_W, hinge: 1, swing: -1, kind: "unit", locked: true, opensOnto: "landing" },
    // Inside the apartment. The bathroom door opens inward, over the floor the patient is on.
    { id: "bath", floor: unitFloor, axis: "x", fixed: bath.z0, at: bath.x0 + 0.5, w: 0.71, hinge: -1, swing: 1, kind: "interior", room: "bathroom" },
    { id: "bedroom", floor: unitFloor, axis: "x", fixed: bed.z1, at: bed.x0 + 1.1, w: DOOR_W, hinge: -1, swing: -1, kind: "interior", room: "bedroom" },
    { id: "closet", floor: unitFloor, axis: "x", fixed: closet.z1, at: closet.x1 - 0.7, w: 0.76, hinge: -1, swing: -1, kind: "interior", room: "closet" },
  ];

  // Storeys above the call's own: a bare landing with two locked doors, so the stair arrives
  // somewhere and nobody walks off the top flight into the shaft. Nothing inside those flats is
  // built, because the call never goes in.
  for (let k = unitFloor + 1; k < storeys; k++) {
    doors.push(
      { id: `apt${k + 1}a`, floor: k, axis: "z", fixed: landX1, at: -0.52, w: DOOR_W, hinge: 1, swing: -1, locked: true, kind: "unit", opensOnto: "landing" },
      { id: `apt${k + 1}b`, floor: k, axis: "z", fixed: landX1, at: 0.52, w: DOOR_W, hinge: 1, swing: -1, locked: true, kind: "unit", opensOnto: "landing" },
    );
  }

  // Walls floor by floor, in interiors.js's own shape. A LOCKED door is not a gap: it is a wall
  // with a leaf in it, which is exactly what a locked door is to somebody trying to walk through.
  const doorGaps = (floor, axis, fixed) => doors
    .filter((d) => !d.locked && d.floor === floor && d.axis === axis && Math.abs(d.fixed - fixed) < 0.01)
    .map((d) => gap(d.at, d.w));
  const wall = (floor, axis, fixed, a, b, extra = {}) =>
    ({ axis, fixed, a: Math.min(a, b), b: Math.max(a, b), gaps: doorGaps(floor, axis, fixed), ...extra });

  const ground = [
    wall(0, "x", zLo, coreX1, X),                 // the entry hall's two long walls
    wall(0, "x", zHi, coreX1, X),
    wall(0, "z", coreX1, slotA[1], zHi),          // the core's front face: open only at the flight foot
    wall(0, "x", zLo, coreX0, coreX1),
    wall(0, "x", zHi, coreX0, coreX1),
    { axis: "x", fixed: slotA[1] + STRINGER_T / 2, a: half.x1, b: coreX1, gaps: [], thick: STRINGER_T },
  ];
  const topLanding = (k) => [
    wall(k, "x", zLo, coreX0, landX1),
    wall(k, "x", zHi, coreX0, landX1),
    wall(k, "z", landX1, zLo, zHi),               // both flats on that storey are locked, so solid
  ];
  const upper = [
    wall(unitFloor, "x", zLo, coreX0, landX1),    // the landing's sides
    wall(unitFloor, "x", zHi, coreX0, landX1),
    wall(unitFloor, "z", landX1, -Z, Z),          // the wall the two apartment doors are in
    wall(unitFloor, "x", u.z1, landX1, X),        // the party wall with the neighbor's flat
    wall(unitFloor, "z", kit.x1, kit.z0, kit.z1), // kitchen and bathroom
    wall(unitFloor, "z", bath.x1, bath.z0, bath.z1),
    wall(unitFloor, "x", bath.z0, bath.x0, bath.x1),  // the kitchen itself is open to the living room
    wall(unitFloor, "x", bed.z1, bed.x0, closet.x1),
    wall(unitFloor, "z", bed.x1, bed.z0, bed.z1),
  ];

  // Room anchors. Everything but the patient's own spot is the free cell nearest the middle of
  // the room, so no anchor can end up inside a piece of furniture when the clutter is moved about.
  const partial = {
    plan: "walkUp", X, Z, storeys, unitFloor, half,
    core: { x0: coreX0, x1: coreX1, z0: zLo, z1: zHi },
    // The stairwell opening through every slab. The flight above sits over the flight below in the
    // same slot, so the clear height over a nosing is the storey height less the soffit.
    hole: { x0: coreX0, x1: coreX1, z0: zLo, z1: zHi, headroom: FLOOR_TO_FLOOR - SOFFIT_T },
    flights, walls: { 0: ground, [unitFloor]: upper }, doors, props: [],
  };
  for (let k = unitFloor + 1; k < storeys; k++) partial.walls[k] = topLanding(k);
  partial.props = props({ unit: u, kitchen: kit, bathroom: bath, living: liv, nook, bedroom: bed, closet,
    hall: { x0: landX1, x1: X, z0: zLo, z1: zHi }, landing: { x0: coreX1, x1: landX1, z0: zLo, z1: zHi } });
  // Anchors are picked only from floor the crew can actually walk to from the door, so a pocket
  // between the couch and the table can never become the place a scenario stands somebody.
  const doorIn = { 0: { x: X - 0.9, z: 0 }, [unitFloor]: { x: landX1 + 0.35, z: -0.52 } };
  const reach = { 0: reachable(partial, 0, doorIn[0]), [unitFloor]: reachable(partial, unitFloor, doorIn[unitFloor]) };
  const spot = (floor, rect, r = WALK_R) => freeSpotIn(partial, floor, rect, r, 0.05, reach[floor]);
  const rooms = {
    entry: { ...spot(0, { x0: X - 2.0, x1: X - 0.5, z0: zLo, z1: zHi }), floor: 0 },
    // Someone lying here lies along the hall (toward the street door), not across it.
    hall: { ...spot(0, { x0: landX1, x1: X - 2.0, z0: zLo, z1: zHi }), floor: 0, lieYaw: 0 },
    stairFoot: { x: coreX1 - 0.4, z: (slotA[0] + slotA[1]) / 2, floor: 0 },
    // Where a chair has to be set down and turned at the top of the last flight, on the unit floor.
    stairHead: { x: coreX1 + 0.35, z: (slotB[0] + slotB[1]) / 2, floor: unitFloor },
    halfLanding: { x: (half.x0 + half.x1) / 2, z: 0, floor: 0 },
    landing: { ...spot(unitFloor, { x0: coreX1, x1: landX1, z0: zLo, z1: zHi }), floor: unitFloor },
    kitchen: { ...spot(unitFloor, kit), floor: unitFloor },
    // Where the patient is found: the strip of bathroom floor between the toilet and the tub, feet
    // at the door and head toward the basin. 0.55 keeps the head beside the bowl rather than in it.
    bathroom: { x: bath.x0 + 0.55, z: bath.z0 + 0.95, floor: unitFloor },
    living: { ...spot(unitFloor, liv), floor: unitFloor },
    nook: { ...spot(unitFloor, nook), floor: unitFloor },
    bedroom: { ...spot(unitFloor, bed), floor: unitFloor },
    closet: { ...spot(unitFloor, closet), floor: unitFloor },
  };

  const aboveWalls = {}, aboveFloors = {}, aboveRails = [];
  for (let k = unitFloor + 1; k < storeys; k++) {
    aboveWalls[k] = topLanding(k);
    aboveFloors[k] = [{ x0: coreX1, x1: landX1, z0: zLo, z1: zHi, mat: "tile" }];
    aboveRails.push({ axis: "z", fixed: coreX1, a: zLo, b: slotA[1] + STRINGER_T, floor: k });
  }

  const rects = { unit: u, kitchen: kit, bathroom: bath, living: liv, nook, bedroom: bed, closet, half,
    core: { x0: coreX0, x1: coreX1, z0: zLo, z1: zHi },
    landing: { x0: coreX1, x1: landX1, z0: zLo, z1: zHi },
    hall: { x0: landX1, x1: X, z0: zLo, z1: zHi },
    neighbor: { x0: landX1, x1: X, z0: 0.1, z1: Z } };

  return {
    plan: "walkUp", X, Z, storeys, unitFloor,
    stairs: { rise: RISE, run: RUN, stepsPerFlight: RISERS_PER_FLIGHT, flightsPerFloor: FLIGHTS_PER_FLOOR, width: STAIR_W },
    core: rects.core, half, flights, slotA, slotB, rects, rooms, doors,
    walls: { 0: ground, [unitFloor]: upper, ...aboveWalls },
    // The opening each upper slab needs: the whole shaft, because the half landing needs the code's
    // headroom as much as the flights do.
    hole: { ...rects.core, headroom: FLOOR_TO_FLOOR - SOFFIT_T },
    floors: {
      0: [{ ...rects.hall, mat: "tile" }, { ...rects.landing, mat: "tile" }, { ...rects.half, mat: "tile" }],
      [unitFloor]: [{ ...rects.landing, mat: "tile" }, { ...u, mat: "wood" }, { ...kit, mat: "vinyl" }, { ...bath, mat: "tile" }],
      ...aboveFloors,
    },
    // The guard along the open side of the stairwell: the part of the slab edge flight b does not
    // arrive at.
    rails: [{ axis: "z", fixed: coreX1, a: zLo, b: slotA[1] + STRINGER_T, floor: unitFloor },
      ...aboveRails],
    props: partial.props,
    shellDoors: { px: [gap(0, ENTRY_DOOR_W)], mx: [], pz: [], mz: [] },
    frontDoor: { x: X + 1.2, z: 0 },
    // interiors.js's residence plan publishes these and call/callStage.js reads them, so the names
    // keep pointing at something real rather than leaving a downstream NaN.
    local: { bx: bath.x0, bz: bath.z0, dx: bed.x1, dz: bed.z1, unitFloor, floorY: unitFloor * FLOOR_TO_FLOOR },
  };
}

/**
 * What stands in the apartment, the entry hall and on the landing. Every piece is a real object
 * with a footprint and a height in the building's own frame, not a box standing in for nothing:
 * `look` is what a pair of eyes gets from it, `search` what a pair of hands finds in or on it
 * (life/apartmentSearch.js turns that into a finding on the call's record), `mass` marks a piece
 * the crew can shove out of the way, `pass` a piece on a wall or a counter that nobody walks into.
 * Sizes are ordinary furniture and fixtures. [A]
 */
function props(r) {
  const { kitchen: k, bathroom: b, living: l, nook: n, bedroom: bd, hall: h, landing: ld } = r;
  const p = (id, room, x, z, w, d, hgt, rest = {}) => ({ id, room, x, z, w, d, h: hgt, lift: 0, ...rest });
  return [
    // --- the entry hall and the stair core -------------------------------------------------
    p("mailboxes", "hall", h.x1 - 0.14, h.z0 + 0.5, 0.12, 1.0, 0.9, { lift: 0.9, floor: 0, pass: true,
      look: "A bank of mailboxes, half of them without a name card." }),
    p("strollerHall", "hall", h.x0 + 0.8, h.z0 + 0.42, 1.1, 0.6, 0.95, { floor: 0, mass: 14,
      look: "A folded stroller against the wall, taking half the hall." }),
    p("binsHall", "hall", h.x0 + 2.6, h.z1 - 0.36, 0.7, 0.62, 1.0, { floor: 0, mass: 22,
      look: "Two trash bins inside the street door, one of them full." }),
    // --- kitchen: the apartment's own entry, with one lane through it -----------------------
    p("counter", "kitchen", k.x0 + 1.27, k.z1 - 0.31, 1.0, 0.62, 0.92,
      { look: "A counter run with the tap end stacked with dishes.",
        search: { slot: "counter" } }),
    p("stove", "kitchen", k.x0 + 2.15, k.z1 - 0.33, 0.76, 0.65, 0.92,
      { look: "An old gas range, a pan left on a cold burner." }),
    p("fridge", "kitchen", k.x0 + 0.37, k.z0 + 0.36, 0.7, 0.68, 1.75,
      { look: "A fridge with a takeout menu stuck to the door." }),
    p("cabinet", "kitchen", k.x0 + 1.5, k.z1 - 0.17, 1.2, 0.33, 0.7, { lift: 1.5, pass: true, openable: true,
      look: "A wall cabinet over the counter, one door hanging open.",
      search: { slot: "kitchenCabinet" } }),
    p("kitchenBin", "kitchen", k.x1 - 0.3, k.z1 - 1.03, 0.44, 0.44, 0.66, { mass: 7,
      look: "A kitchen bin with the lid off and the bag pulled over the rim.",
      search: { slot: "kitchenBin" } }),
    // --- bathroom: where the patient is, and why there is no room to work ----------------------
    p("toilet", "bathroom", b.x0 + 0.25, b.z1 - 0.38, 0.4, 0.68, 0.76,
      { look: "The toilet, seat up, vomit down the side of the bowl." }),
    p("vanity", "bathroom", b.x0 + 0.68, b.z1 - 0.26, 0.46, 0.46, 0.86,
      { look: "A basin on a pedestal, the tap dripping." }),
    p("mirrorCab", "bathroom", b.x0 + 0.68, b.z1 - 0.1, 0.44, 0.16, 0.6, { lift: 1.35, pass: true, openable: true,
      look: "A mirrored cabinet over the basin, the door not quite shut.",
      search: { slot: "mirrorCabinet" } }),
    p("tub", "bathroom", b.x1 - 0.39, b.z1 - 0.86, 0.78, 1.52, 0.56,
      { look: "A tub, dry, the curtain half off its rings." }),
    p("bathMat", "bathroom", b.x0 + 0.5, b.z0 + 0.62, 0.6, 0.9, 0.02, { pass: true, mass: 1,
      look: "A bath mat shoved up against the door." }),
    // --- living room: the working space, once it is made ---------------------------------------
    // A three-seat sleeper sofa: 90 to 110 kg with the frame and mattress in it, so one person
    // shoving on their own gets nowhere. [E] manufacturer shipping weights for 3-seat sofa beds.
    p("couch", "living", l.x0 + 2.95, l.z0 + 0.5, 2.05, 0.92, 0.82, { mass: 95,
      look: "A sofa bed with the blanket pulled off it onto the floor." }),
    // The one piece standing where a patient would have to be laid down.
    p("coffeeTable", "living", l.x0 + 2.95, l.z0 + 1.5, 1.1, 0.6, 0.42, { mass: 18,
      look: "A low table pulled up against the couch.",
      search: { slot: "coffeeTable" } }),
    p("tvStand", "living", l.x1 - 0.25, (l.z0 + l.z1) / 2, 0.5, 1.5, 0.5,
      { look: "A television stand against the wall. The set is on with the sound off." }),
    // Between the couch and the lamp, clear of the closet door: where the chair calls are found.
    p("armchair", "living", l.x0 + 4.42, l.z0 + 0.5, 0.8, 0.8, 0.85, { mass: 32,
      look: "A worn armchair with a folded blanket over one arm." }),
    p("floorLamp", "living", l.x0 + 5.05, l.z0 + 0.25, 0.34, 0.34, 1.6, { mass: 4,
      look: "A floor lamp with a bent shade." }),
    p("backpack", "living", l.x0 + 0.5, l.z0 + 0.4, 0.4, 0.3, 0.45, { mass: 5,
      look: "A backpack on the floor by the couch, unzipped.",
      search: { slot: "backpack" } }),
    // The open floor between the couch and the bathroom wall is where anybody would work, and it
    // is where everything has been dumped. None of this is heavy; all of it is in the way.
    p("crate", "living", l.x0 + 1.45, l.z1 - 0.5, 0.5, 0.45, 0.45, { mass: 9,
      look: "A milk crate doing duty as a side table, rings on the top.",
      search: { slot: "crate" } }),
    p("dryingRack", "living", l.x0 + 0.55, l.z1 - 0.78, 0.6, 0.55, 1.0, { mass: 5,
      look: "A clothes rack with washing still hanging on it." }),
    p("diningChair", "living", l.x0 + 5.2, l.z1 - 0.75, 0.45, 0.5, 0.92, { mass: 6,
      look: "A kitchen chair carried in here and never carried back." }),
    // --- the corner the bathroom does not take: where they eat --------------------------------
    p("diningTable", "nook", n.x0 + 0.95, n.z1 - 0.45, 0.9, 0.75, 0.74, { mass: 16,
      look: "A table with two chairs, the near one pulled right out.",
      search: { slot: "diningTable" } }),
    p("shelf", "nook", n.x1 - 0.16, n.z1 - 0.9, 0.3, 1.5, 1.8,
      { look: "Paperbacks, disc cases and a dead plant." }),
    p("laundry", "nook", n.x0 + 0.4, n.z0 + 0.35, 0.55, 0.45, 0.6, { mass: 6,
      look: "A laundry basket nobody emptied." }),
    // --- bedroom and closet ---------------------------------------------------------------------
    p("mattress", "bedroom", bd.x0 + 1.1, bd.z0 + 0.95, 1.4, 1.9, 0.26,
      { look: "A mattress on the floor with no frame, the sheet off one corner.",
        search: { slot: "mattress" } }),
    p("dresser", "bedroom", bd.x1 - 0.3, bd.z0 + 0.62, 0.5, 0.9, 0.82, { mass: 35, openable: true,
      look: "A dresser with the top drawer out and clothes hanging from it.",
      search: { slot: "dresser" } }),
    p("closetShelf", "closet", r.closet.x0 + 1.1, r.closet.z0 + 0.32, 2.0, 0.5, 1.9,
      { look: "Coats, a vacuum, boxes." }),
    // --- the landing outside the door --------------------------------------------------------
    p("landingBoxes", "landing", ld.x1 - 0.33, ld.z1 - 0.42, 0.62, 0.7, 0.8, { floor: 1, mass: 11,
      look: "Flattened boxes and a bag of cans stacked at the head of the stair." }),
  ];
}

/** A prop's footprint. */
export const propRect = (q) => ({ x0: q.x - q.w / 2, x1: q.x + q.w / 2, z0: q.z - q.d / 2, z1: q.z + q.d / 2 });
/** Does a prop stand on this storey's floor and stop a walker? Something on a wall or a counter, or
 *  flat enough to walk over, does not. */
export const propBlocks = (q, floor, unitFloor, clears = STEP_OVER_H) =>
  (q.floor ?? unitFloor) === floor && !q.pass && (q.lift ?? 0) < 0.3 && q.h > clears;

/**
 * The floor a door leaf takes while it stands open, as a rectangle. A leaf at 90 degrees lies
 * across the opening's own line: the rectangle is the leaf's own width out from the hinge, 50 mm
 * thick, which is what actually stands in the way of a chair coming past it. [A]
 */
export function leafRect(d, open = 1) {
  if (open < 0.35) return null;                 // nearly shut: it is in the doorway, not the room
  const t = 0.05;
  const hx = d.axis === "z" ? d.fixed : d.at + d.hinge * d.w / 2;
  const hz = d.axis === "z" ? d.at + d.hinge * d.w / 2 : d.fixed;
  // Swung open it reaches `w` out from the hinge, on the side `swing` points at.
  return d.axis === "z"
    ? { x0: Math.min(hx, hx + d.swing * d.w), x1: Math.max(hx, hx + d.swing * d.w), z0: hz - t, z1: hz + t }
    : { x0: hx - t, x1: hx + t, z0: Math.min(hz, hz + d.swing * d.w), z1: Math.max(hz, hz + d.swing * d.w) };
}

/** Open doors as pieces in the way, so free floor answers the same way for a leaf as for a table. */
export function leafProps(plan, openIds = new Set(), openFrac = () => 1) {
  const out = [];
  for (const d of plan.doors) {
    if (!openIds.has(d.id)) continue;
    const rect = leafRect(d, openFrac(d.id));
    if (!rect) continue;
    out.push({ id: `leaf_${d.id}`, room: "door", floor: d.floor, h: 2.04, lift: 0,
      x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2, w: rect.x1 - rect.x0, d: rect.z1 - rect.z0 });
  }
  return out;
}

/**
 * Walking surface of the stair core at a point in the building's local frame, for feet at `feet`,
 * or null where no flight or landing is under them. A flight only catches feet within a step's
 * reach above it (0.55 m), so the space under a high flight stays walkable.
 */
/**
 * The solid pieces of the stair, in the building's own local frame. walkUp.js draws these and
 * gives each one a collider; verifyApartment.mjs walks a body up the flights against the same
 * list, so the stair a player is stopped by and the stair the check proves are the same stair.
 *
 * Two kinds, and they are solid for different reasons. A `stringer` closes the side of a flight
 * where the walking line beside it is above knee height, so nobody steps into the open underside
 * of a tread. A `halfFace` closes the outer face of a half landing so a walker on the floor below
 * cannot step under it and into its soffit.
 *
 * A HALF LANDING ONLY GETS A FACE WHERE THERE IS FLOOR UNDER IT. This is a real bug fixed, not a
 * tidy-up: the face used to be built for every landing, as a box filling the landing's whole
 * footprint from 0.9 m above the floor below up to the landing itself. Above the lowest landing
 * there is no floor below, only the shaft and the flight people are climbing, so that box walled
 * off the landing and the top of the flight beneath it from the chest up. MEASURED: walking the
 * centre line of the first flight, a body of the on-foot player's own size is stopped 0.25 m short
 * of the first landing and cannot reach it at all, 32 of 102 points on the climb blocked. With the
 * face built only where a floor rectangle covers the landing footprint, none of them is.
 */
export function stairColliders(plan) {
  const out = [];
  for (const f of plan.flights) {
    // Where the walking line beside the flight passes knee height, 0.55 m, measured up the slope.
    const uKnee = Math.max(0, (0.55 / RISE - 0.5) * RUN);
    const xa = f.xFoot + f.dir * uKnee, xb = f.xFoot + f.dir * FLIGHT_RUN;
    const [x0, x1] = [Math.min(xa, xb), Math.max(xa, xb)];
    const y0 = f.base, y1 = f.base + RISE * RISERS_PER_FLIGHT;
    out.push({ kind: "stringer", x0, x1, z0: f.z0 - STRINGER_T, z1: f.z0, y0, y1 });
    out.push({ kind: "stringer", x0, x1, z0: f.z1, z1: f.z1 + STRINGER_T, y0, y1 });
  }
  const h = plan.half;
  for (let f = 0; f < plan.storeys - 1; f++) {
    const y = f * FLOOR_TO_FLOOR + RISE * RISERS_PER_FLIGHT;
    const floored = (plan.floors[f] ?? []).some((r) => r.x0 <= h.x0 && r.x1 >= h.x1 && r.z0 <= h.z0 && r.z1 >= h.z1);
    if (!floored) continue;
    out.push({ kind: "halfFace", x0: h.x0, x1: h.x1, z0: h.z0, z1: h.z1, y0: y - FLOOR_TO_FLOOR + 0.9, y1: y - 0.12 });
  }
  return out;
}

export function stairSurfaceAt(plan, lx, lz, feet) {
  let best = null;
  const take = (y) => { if (feet >= y - 0.55 && (best === null || y > best)) best = y; };
  for (const f of plan.flights) {
    if (lz < f.z0 || lz > f.z1) continue;
    const u = (lx - f.xFoot) * f.dir;
    if (u < 0 || u > FLIGHT_RUN) continue;
    take(f.base + flightHeight(u));
  }
  const h = plan.half;
  if (lx >= h.x0 && lx <= h.x1 && lz >= h.z0 && lz <= h.z1) {
    for (let f = 0; f < plan.storeys - 1; f++) take(f * FLOOR_TO_FLOOR + RISE * RISERS_PER_FLIGHT);
  }
  return best;
}

/** The storey whose light switch a walker reaches, from the height of their feet (not their eyes).
 *  A half landing belongs to the floor below it; the 0.3 m takes up the slack in standing height. */
export const switchFloorOfY = (feetY) => Math.max(0, Math.floor((feetY + 0.3) / FLOOR_TO_FLOOR));
/** The height of a storey's floor. */
export const floorY = (floor) => floor * FLOOR_TO_FLOOR;

/**
 * Is (lx, lz) free floor on this storey for a disc of radius `r`? The footprint edge, the walls
 * (minus the gaps their unlocked doors leave), the open stairwell and every blocking piece are
 * solid. Pass a changed `props` list to ask the same question after the crew has shoved something.
 */
export function freeAt(plan, floor, lx, lz, r = 0.25, props = plan.props, clears = STEP_OVER_H) {
  if (Math.abs(lx) > plan.X - 0.1 - r || Math.abs(lz) > plan.Z - 0.1 - r) return false;
  const disc = { x0: lx - r, x1: lx + r, z0: lz - r, z1: lz + r };
  // The stairwell. Standing at the head of a flight means half your feet are over the shaft, so
  // the shaft only stops you where there is no tread or landing within a step of this storey's
  // floor: the centre and the rim of the disc are each asked, not the whole rectangle.
  if (floor > 0 && rectsOverlap(disc, plan.hole)) {
    const y = floorY(floor);
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7]]) {
      const px = lx + dx, pz = lz + dz;
      if (px < plan.hole.x0 || px > plan.hole.x1 || pz < plan.hole.z0 || pz > plan.hole.z1) continue;
      const surf = stairSurfaceAt(plan, px, pz, y);
      if (surf === null || Math.abs(surf - y) > 0.25) return false;
    }
  }
  for (const w of plan.walls[floor] ?? []) {
    const t = (w.thick ?? WALL_T) / 2;
    const rect = w.axis === "x"
      ? { x0: w.a, x1: w.b, z0: w.fixed - t, z1: w.fixed + t }
      : { x0: w.fixed - t, x1: w.fixed + t, z0: w.a, z1: w.b };
    if (!rectsOverlap(disc, rect)) continue;
    const along = w.axis === "x" ? lx : lz;
    if (!(w.gaps ?? []).some(([g0, g1]) => along - r >= g0 && along + r <= g1)) return false;
  }
  for (const q of props) {
    if (!propBlocks(q, floor, plan.unitFloor, clears)) continue;
    if (rectsOverlap(disc, propRect(q))) return false;
  }
  return true;
}

/**
 * Every cell of this storey a walker of radius `r` can reach from `start`, on a grid of `cell`
 * meters. The check uses it to prove every room is reachable, and the drag uses it to find a path
 * wide enough to pull somebody along, so there is one implementation and not two.
 */
export function reachable(plan, floor, start, { r = WALK_R, cell = 0.05, props = plan.props, limit = 400000, clears = STEP_OVER_H } = {}) {
  const key = (i, j) => `${i},${j}`;
  const seen = new Set();
  const si = Math.round(start.x / cell), sj = Math.round(start.z / cell);
  if (!freeAt(plan, floor, si * cell, sj * cell, r, props, clears)) return { cells: seen, key, cell, blockedStart: true };
  const queue = [[si, sj]];
  seen.add(key(si, sj));
  while (queue.length && seen.size < limit) {
    const [i, j] = queue.pop();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj, k = key(ni, nj);
      if (seen.has(k) || !freeAt(plan, floor, ni * cell, nj * cell, r, props, clears)) continue;
      seen.add(k); queue.push([ni, nj]);
    }
  }
  return { cells: seen, key, cell, blockedStart: false };
}

/**
 * Can something of radius r get from a to within `near` meters of b? The last step of putting a
 * patient down is the crew shuffling them into place, which they can do in a space their own
 * shoulders would not fit through, so the path does not have to reach the exact point.
 */
export function connectedNear(plan, floor, a, b, near = 0.4, opts = {}) {
  const { cells, cell, blockedStart } = reachable(plan, floor, a, opts);
  if (blockedStart) return false;
  const n2 = near * near;
  for (const k of cells) {
    const [i, j] = k.split(",");
    const dx = i * cell - b.x, dz = j * cell - b.z;
    if (dx * dx + dz * dz <= n2) return true;
  }
  return false;
}

/** Can a walker of radius r get from a to b on this storey? */
export function connected(plan, floor, a, b, opts = {}) {
  const { cells, key, cell, blockedStart } = reachable(plan, floor, a, opts);
  if (blockedStart) return false;
  return cells.has(key(Math.round(b.x / cell), Math.round(b.z / cell)));
}
