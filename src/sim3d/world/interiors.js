// interiors.js: the floor plan of a building, as plain numbers. No Babylon here,
// so the plans can be checked in Node (src/scripts/verifyInteriorLayouts.mjs):
// every room has to be reachable on foot from the street door, and nothing may
// stand outside the footprint.
//
// Local frame, the same one buildWorld uses: x across the width, z across the
// depth, the origin at the middle of the floor, and the STREET DOOR in the +x
// wall by default. So +x is the front of the building and -x is the back. Where +x
// stands against a neighbor, ./doors.js passes the door's wall and place instead
// (layout.streetDoor).
//
// The ground floor has a plan per building type. Upper storeys are open floors reached
// by a straight stair (see "Stairs" below); a footprint too short to hold one keeps its
// upper floors as solid mass above the ceiling.

import { walkUpPlan, FLOOR_TO_FLOOR as WALK_UP_FLOOR_H } from "./walkUpPlan.js";
import { CEILING_HEIGHT_M } from "../../world/units.js";
import { DOOR_WIDTH_M, DOOR_HEIGHT_M, ENTRY_DOOR_WIDTH_M, COUNTER_HEIGHT_M, STATION_MIN_HEIGHT_M, STATION_BAY_DOOR_HEIGHT_M, STATION_BAY_DOOR_WIDTH_M, STATION_BAY_CEILING_M, HOSPITAL_CORRIDOR_WIDTH_M, HOSPITAL_BAY_PITCH_M } from "./dimensions.js";
import { PLACE_LAYOUTS } from "./places/registry.js";
import { homeLayout, HOME_PLANS } from "../life/homePlans.js";
import { storeLayout } from "./storeLayout.js";
import { crewRoomLayout } from "./crewRoom.js";
import { edRoom, edBackWall, ED_DOOR_W, ED_DOOR_H } from "./edRoom.js";

export const CEILING_H = CEILING_HEIGHT_M;
export const WALL_T = 0.15;     // [A] 2x4 stud wall with board both sides
export const DOOR_W = DOOR_WIDTH_M + 0.09; // [A] 0.90 m rough wall opening for a 0.81 m clear door leaf and frame
export const DOOR_H = DOOR_HEIGHT_M;     // [E] 6 ft 8 in standard door height
export const BAY_DOOR_H = STATION_BAY_DOOR_HEIGHT_M;  // [A] under the 4.3 m frame facades.js draws; a Type III is 2.9 m tall
export const STATION_H = STATION_MIN_HEIGHT_M;   // [A] a station is never lower than this, so its bay door fits under the roof
export const STREET_DOOR_W = ENTRY_DOOR_WIDTH_M;
export const COUNTER_H = COUNTER_HEIGHT_M;  // [A] US service counter, 36 in
export const HALF_WALL_H = 1.0;
export const FLOOR_H = 3.2;      // [A] floor-to-floor height, residential and light commercial
// Top of a floor finish above its storey. Feet stand at the storey's own height, so this is only
// millimeters or soles sink into the floor.
export const FLOOR_TOP = 0.006;
export const SLAB_T = FLOOR_H - CEILING_H;  // floor structure plus ceiling finish between storeys

/** A door gap of width w centered at s. */
const gap = (s, w = DOOR_W) => [s - w / 2, s + w / 2];

// Each layout is a function of the footprint, so the same plan fits the
// footprint the map drew. X and Z are the half width and half depth.
const LAYOUTS = {
  // Small single-story US ranch: living room at the front, kitchen behind it
  // across a half wall, bathroom and bedroom down the back, a hall between.
  residence(X, Z) {
    const bx = -X + 2.5, bz = Z - 3;          // bathroom: back corner, 2.5 x 3 m [A]
    const dx = -X + 3.4, dz = -Z + 3.6;       // bedroom: the other back corner
    return {
      walls: [
        { axis: "z", fixed: bx, a: bz, b: Z, gaps: [gap(bz + 1.05)] },
        { axis: "x", fixed: bz, a: -X, b: bx, gaps: [] },
        { axis: "z", fixed: dx, a: -Z, b: dz, gaps: [gap(dz - 1.1)] },
        { axis: "x", fixed: dz, a: -X, b: dx, gaps: [] },
        { axis: "x", fixed: Z - 3, a: X - 3.5, b: X, gaps: [], h: HALF_WALL_H },
      ],
      floors: [
        { x0: -X, x1: X, z0: -Z, z1: Z, mat: "wood" },
        { x0: -X, x1: bx, z0: bz, z1: Z, mat: "tile" },
        { x0: X - 3.5, x1: X, z0: Z - 3, z1: Z, mat: "tile" },
      ],
      rooms: {
        living: { x: X - 3, z: -1.5 }, kitchen: { x: X - 1.8, z: Z - 1.5 },
        bathroom: { x: -X + 1.25, z: Z - 1.5 }, bedroom: { x: -X + 1.7, z: -Z + 1.8 },
        hall: { x: bx + 1.0, z: Z - 1.0 },
      },
      local: { bx, bz, dx, dz },
    };
  },
  // Shop: sales floor at the front, a service counter, a stockroom across the
  // back with its own door, and a restroom in a back corner.
  business(X, Z) {
    const back = -X + 5;
    return {
      walls: [
        { axis: "z", fixed: back, a: -Z, b: Z, gaps: [gap(-Z + 2.5), gap(Z - 2.5)] },
        { axis: "z", fixed: back + 2.2, a: Z - 2.6, b: Z, gaps: [] },
        { axis: "x", fixed: Z - 2.6, a: back, b: back + 2.2, gaps: [gap(back + 1.1)] },
        { axis: "z", fixed: X - 5, a: -Z + 2, b: Z - 4, gaps: [], h: COUNTER_H },
      ],
      floors: [{ x0: -X, x1: X, z0: -Z, z1: Z, mat: "vinyl" }, { x0: -X, x1: back, z0: -Z, z1: Z, mat: "concrete" }],
      rooms: {
        sales: { x: X - 2.5, z: 0 }, counter: { x: X - 6, z: -Z + 4 },
        stock: { x: -X + 2.5, z: -Z + 3 }, restroom: { x: back + 1.1, z: Z - 1.3 },
      },
    };
  },
  // A shop from the street: open floor, a counter and shelving (./storeLayout.js).
  store: storeLayout,
  // The same open floor and counter without the shop shelving (a diner, a bank, an office desk).
  counter: storeLayout,
  // A food market: the shop's floor and shelving, with the counter up front where the floor is deep.
  market: storeLayout,
  // A first-response crew's room with no apparatus bay (./crewRoom.js).
  crewRoom: crewRoomLayout,
  // Hospital ground floor: the lobby inside the street door, a corridor down the
  // length of it, and treatment bays off both sides, open to the corridor as a
  // curtain is. The ambulance entrance is the second street door, in the -z wall.
  hospital(X, Z) {
    const lobby = X - 12, hall = HOSPITAL_CORRIDOR_WIDTH_M;
    const walls = [{ axis: "z", fixed: lobby, a: -Z, b: Z, gaps: [gap(0, 2.4)] }];
    const rooms = { lobby: { x: X - 6, z: 0 }, triage: { x: X - 4, z: Z - 4 }, corridor: { x: 0, z: 0 } };
    // Bays every 4.5 m down both sides, each open to the corridor.
    let i = 0;
    for (let x = lobby - HOSPITAL_BAY_PITCH_M; x > -X + 1; x -= HOSPITAL_BAY_PITCH_M, i++) {
      for (const side of [1, -1]) {
        // The bay partitions run across the building at a fixed x, from the
        // corridor edge out to the outside wall, and stand open to the corridor.
        walls.push({ axis: "z", fixed: x, a: Math.min(side * (hall / 2), side * Z), b: Math.max(side * (hall / 2), side * Z), gaps: [] });
      }
      rooms[`bay${i + 1}`] = { x: x + 2.2, z: Z / 2 + hall / 4 };
      rooms[`bay${i + 1}b`] = { x: x + 2.2, z: -(Z / 2 + hall / 4) };
    }
    const floorPlan = [{ x0: -X, x1: X, z0: -Z, z1: Z, mat: "vinyl" }, { x0: lobby, x1: X, z0: -Z, z1: Z, mat: "tile" }];
    // The resuscitation room inside the ambulance entrance (./edRoom.js): two bays on that side
    // become one room, so their partition and their own anchors go.
    const ed = edRoom(X, Z, walls.filter((w) => w.axis === "z" && w.b <= 0).map((w) => w.fixed), hall);
    if (ed) {
      walls.splice(walls.findIndex((w) => w.axis === "z" && w.b <= 0 && Math.abs(w.fixed - ed.mid) < 0.01), 1);
      for (const [name, r] of Object.entries(rooms)) if (name.endsWith("b") && r.x > ed.x0 && r.x < ed.x1) delete rooms[name];
      walls.push(edBackWall(ed));
      rooms.ed = { x: ed.doorX - 1.5, z: ed.z0 + 2 };
      floorPlan.push({ x0: ed.x0, x1: ed.x1, z0: ed.z0, z1: ed.z1, mat: "tile" });
    }
    // The EMS room: the bay across the corridor from the resuscitation room, with the desk, chair,
    // keyboard, login screen and paper forms (./call/emsDesk.js). Reachable on foot from the ED.
    const ems = { x: ed ? ed.mid + 2.2 : 2.7, z: Z / 2 };
    rooms.ems = { x: ems.x, z: ems.z };
    return {
      walls,
      floors: floorPlan,
      rooms,
      local: { ed, ems },
      shellDoors: { mz: [ed ? gap(ed.doorX, ED_DOOR_W) : gap(-X + 8, 3.0)] },   // the ambulance entrance
      slideDoorH: ED_DOOR_H,   // its glazed doors slide apart
    };
  },
  // Station: the apparatus bay takes most of the floor, with quarters (a day room
  // and a bunk room) behind a wall at the front end, and the bay door in the -x
  // wall so an ambulance backs straight in.
  station(X, Z) {
    const q = X - 8;
    return {
      walls: [
        { axis: "z", fixed: q, a: -Z, b: Z, gaps: [gap(0)] },
        { axis: "x", fixed: 0, a: q, b: X, gaps: [gap(X - 4)] },
      ],
      floors: [{ x0: -X, x1: X, z0: -Z, z1: Z, mat: "concrete" }, { x0: q, x1: X, z0: -Z, z1: Z, mat: "vinyl" }],
      rooms: { bay: { x: -X + 6, z: 0 }, dayRoom: { x: X - 4, z: Z / 2 }, bunks: { x: X - 4, z: -Z / 2 } },
      shellDoors: { mx: [gap(0, STATION_BAY_DOOR_WIDTH_M)] },        // [A] a drive-through bay door is about 4.2 m wide
      ceil: STATION_BAY_CEILING_M,       // [A] an apparatus bay is about 4.5 m (15 ft) clear
      bayDoorH: BAY_DOOR_H,
      noStair: true,
    };
  },
  // The player's own station (./maps/gameMap.js). The apparatus bay is the -x side, open to the
  // street under its rolled-up door and tall enough to drive through; quarters are behind it, a day
  // room and a bunk room. No stair: the space above is solid.
  quarters(X, Z) {
    const q = X - 8;
    return {
      walls: [
        { axis: "z", fixed: q, a: -Z, b: Z, gaps: [gap(2)] },           // bay to day room
        { axis: "x", fixed: 0, a: q, b: X, gaps: [gap(X - 4)] },        // day room to bunks
      ],
      floors: [{ x0: -X, x1: X, z0: -Z, z1: Z, mat: "concrete" }, { x0: q, x1: X, z0: -Z, z1: Z, mat: "vinyl" }],
      rooms: {
        bay: { x: -X + 6, z: 0 }, rig: { x: q - 8.5, z: 0 },                // where the ambulance stands
        dayRoom: { x: q + 4, z: 2 }, crew: { x: q + 3.2, z: 3.2 }, bunks: { x: X - 4, z: -Z / 2 },
      },
      shellDoors: { mx: [gap(0, STATION_BAY_DOOR_WIDTH_M)] },
      door: { side: "mx", at: 6 },  // the walk-in door, beside the bay door on the street front
      ceil: STATION_BAY_CEILING_M,       // [A] an apparatus bay is about 4.5 m (15 ft) clear
      bayDoorH: BAY_DOOR_H,
      noStair: true,
    };
  },
  // Anything else: a corridor down the middle with rooms off both sides.
  corridorBlock(X, Z) {
    const hall = 2.4, walls = [], rooms = { corridor: { x: 0, z: 0 } };
    for (const side of [1, -1]) {
      walls.push({ axis: "x", fixed: side * (hall / 2), a: -X, b: X, gaps: [] });
    }
    const n = Math.max(2, Math.floor((2 * X) / 9));
    const step = (2 * X) / n;
    for (let i = 1; i < n; i++) {
      const x = -X + i * step;
      for (const side of [1, -1]) walls.push({ axis: "z", fixed: x, a: side * (hall / 2), b: side * Z, gaps: [] });
    }
    // Each room opens onto the corridor through a gap in the corridor wall.
    for (let i = 0; i < n; i++) {
      const cx = -X + (i + 0.5) * step;
      for (const side of [1, -1]) {
        const w = walls.find((v) => v.axis === "x" && v.fixed === side * (hall / 2));
        w.gaps.push(gap(cx));
        rooms[`room${i + 1}${side > 0 ? "a" : "b"}`] = { x: cx, z: side * (Z / 2 + hall / 4) };
      }
    }
    return { walls, floors: [{ x0: -X, x1: X, z0: -Z, z1: Z, mat: "vinyl" }], rooms };
  },
};

// Places a call can happen in (./places/registry.js) bring their own plans.
Object.assign(LAYOUTS, PLACE_LAYOUTS);

// ---- Stairs ---------------------------------------------------------------------------------
// One straight flight per storey, stacked in the same plan rectangle. Numbers are the US
// model-code limits for commercial stairs (IBC 1011), which residential stairs also satisfy:
//   riser at most 7 in (0.178 m), tread at least 11 in (0.279 m), width at least 44 in (1.12 m),
//   headroom at least 80 in (2.03 m). [E]
// The climb is FLOOR_H, so the flight takes 18 risers of 0.1778 m: just inside the limit.
export const STAIR_W = 1.2;                       // [E] at least 1.12 m
export const RISER = FLOOR_H / Math.ceil(FLOOR_H / 0.178);
export const TREAD = 0.279;                       // [E]
export const STAIR_STEPS = Math.ceil(FLOOR_H / 0.178);
export const STAIR_RUN = STAIR_STEPS * TREAD;
export const HEADROOM = 2.03;                     // [E]
const STAIR_CLEAR = 0.6;                          // [A] walking room kept around the flight

/** Height of the walking line of a flight at distance u from its foot (a ramp through the tread midpoints). */
export function flightHeight(u) {
  // A hair above the floor at the top (0.03 m): feet that end exactly on the slab's edge catch the
  // collider's corner and stop short of the landing.
  return Math.max(0, Math.min(FLOOR_H + 0.03, RISER * (u / TREAD + 0.5)));
}
/** First distance from the foot at which a slab overhead leaves the headroom the code asks for. */
export function holeStart() {
  // Slab underside is CEILING_H above its floor; head room = CEILING_H - walking-line height.
  const yMax = CEILING_H - HEADROOM;
  return Math.max(0, (yMax / RISER - 0.5) * TREAD);
}

const overlaps = (a0, a1, b0, b1) => a0 < b1 && b0 < a1;

/**
 * Where the stair goes, or null when there is no room or no floors above. `dir` is the way
 * the flight climbs along z (-1 toward -z). The plan's own walls are respected, with
 * walking room around the flight, so it never stands in a partition.
 */
export function stairPlan(X, Z, floors, walls = [], doors = {}) {
  if (!(floors > 1) || 2 * Z < STAIR_RUN + 2.4 || 2 * X < 2 * STAIR_W + 1) return null;
  const cands = [
    { x0: -X + 0.4, dir: -1 }, { x0: -X + 0.4, dir: 1 },
    { x0: X - 0.4 - STAIR_W, dir: -1 }, { x0: X - 0.4 - STAIR_W, dir: 1 },
  ];
  for (const c of cands) {
    const zTop = c.dir < 0 ? -Z + 1.2 : Z - 1.2;
    const zFoot = zTop - c.dir * STAIR_RUN;
    const zLo = Math.min(zTop, zFoot) - STAIR_CLEAR, zHi = Math.max(zTop, zFoot) + STAIR_CLEAR;
    const xLo = c.x0 - STAIR_CLEAR, xHi = c.x0 + STAIR_W + STAIR_CLEAR;
    const clash = walls.some((w) => {
      const t = WALL_T / 2;
      return w.axis === "x"
        ? overlaps(w.fixed - t, w.fixed + t, zLo, zHi) && overlaps(w.a, w.b, xLo, xHi)
        : overlaps(w.fixed - t, w.fixed + t, xLo, xHi) && overlaps(w.a, w.b, zLo, zHi);
    });
    // Nor may it stand in front of a street door: the entry needs 1.2 m inside it.
    const DEPTH = 1.2;
    const doorRects = [
      ...(doors.px ?? []).map(([g0, g1]) => [X - DEPTH, X, g0, g1]), ...(doors.mx ?? []).map(([g0, g1]) => [-X, -X + DEPTH, g0, g1]),
      ...(doors.pz ?? []).map(([g0, g1]) => [g0, g1, Z - DEPTH, Z]), ...(doors.mz ?? []).map(([g0, g1]) => [g0, g1, -Z, -Z + DEPTH]),
    ];
    const blocksDoor = doorRects.some(([a0, a1, b0, b1]) => overlaps(a0, a1, xLo, xHi) && overlaps(b0, b1, zLo, zHi));
    if (clash || blocksDoor) continue;
    return { x0: c.x0, x1: c.x0 + STAIR_W, dir: c.dir, zTop, zFoot, floors, u0: holeStart() };
  }
  return null;
}

/** Local z of a point u along the flight. */
export const stairZ = (st, u) => st.zFoot + st.dir * u;

/** The opening a slab needs over the flight, as a local rectangle. */
export function stairHole(st) {
  const za = stairZ(st, st.u0), zb = stairZ(st, STAIR_RUN);
  return { x0: st.x0, x1: st.x1, z0: Math.min(za, zb), z1: Math.max(za, zb) };
}

/** A footprint slab with the stairwell cut out: up to four rectangles {x0,x1,z0,z1}. */
export function slabPieces(X, Z, hole) {
  if (!hole) return [{ x0: -X, x1: X, z0: -Z, z1: Z }];
  const out = [
    { x0: -X, x1: hole.x0, z0: -Z, z1: Z },
    { x0: hole.x1, x1: X, z0: -Z, z1: Z },
    { x0: hole.x0, x1: hole.x1, z0: -Z, z1: hole.z0 },
    { x0: hole.x0, x1: hole.x1, z0: hole.z1, z1: Z },
  ];
  return out.filter((r) => r.x1 - r.x0 > 0.01 && r.z1 - r.z0 > 0.01);
}

/**
 * Height of the walking surface at local (lx, lz) for a player whose feet are at `feet`, over a
 * building with stair `st`, or null when the stair is not under them. A flight only catches feet
 * within a step's reach above it (0.55 m), so the space under a high flight stays walkable.
 */
export function stairSurface(st, lx, lz, feet) {
  if (!st || lx < st.x0 || lx > st.x1) return null;
  const u = (lz - st.zFoot) * st.dir;
  if (u < 0 || u > STAIR_RUN) return null;
  let best = null;
  for (let f = 0; f < st.floors - 1; f++) {
    const y = f * FLOOR_H + flightHeight(u);
    if (feet >= y - 0.55 && (best === null || y > best)) best = y;
  }
  return best;
}

const BY_TYPE = {
  house: "residence", bungalow: "residence", pencil: "residence", apartment: "corridorBlock",
  business: "business", restaurant: "business",
  shop: "store", "corner store": "store", bodega: "store", pharmacy: "store", "gas station": "store",
  hospital: "hospital", emsStation: "station", fireStation: "station",
  school: "corridorBlock", police: "corridorBlock", office: "corridorBlock",
};

/**
 * The floor plan of one building. `type` is the map's building type (or `kind`),
 * fp is its footprint in meters. Returns walls, floor patches, room anchors (all
 * in the local frame) and the gaps the shell walls need for its doors.
 */
export function interiorLayout(type, fp, floors = 1, door = null) {
  // A walk-up is not one of the generic plans: its stair is the flight the stair chair's rules were
  // written against, so its storey height and room sizes come out of walkUpPlan.js, not from here.
  // See src/sim3d/world/walkUp.js for how it is built and src/scripts/verifyApartment.mjs for the
  // measurements. Falls back to the ordinary residence where the footprint is too small for one.
  if (type === "walkUp") {
    const wu = walkUpPlan(fp.w / 2, fp.d / 2, Math.max(2, floors));
    if (wu) {
      return { plan: "walkUp", X: wu.X, Z: wu.Z, walls: wu.walls[0], floors: wu.floors[0], rooms: wu.rooms,
        // Its street door is always mid +x (walkUpPlan.js); published like every other plan's so the
        // readers of layout.streetDoor (signs, aprons, facades, doors.js) see a real value.
        local: wu.local ?? {}, shellDoors: wu.shellDoors, frontDoor: wu.frontDoor, streetDoor: { side: "px", at: 0 }, stair: null,
        walkUp: wu, floorH: WALK_UP_FLOOR_H };
    }
    type = "residence";
  }
  // A map may name the plan straight out (building.interior: "residence").
  const home = HOME_PLANS.includes(type);   // the player's own home (../life/homePlans.js)
  const name = home || LAYOUTS[type] ? type : (BY_TYPE[type] ?? "corridorBlock");
  const X = fp.w / 2, Z = fp.d / 2;
  const plan = home ? homeLayout(type, X, Z, door) : LAYOUTS[name](X, Z);
  // The street door goes in the +x wall unless the map says otherwise (./doors.js moves it where
  // +x stands against a neighbor). The plan's own extra doors (an ambulance or bay door) stay.
  const streetDoor = { side: door?.side ?? plan.door?.side ?? "px", at: door?.at ?? plan.door?.at ?? 0 };
  const shellDoors = { px: [], mx: [], pz: [], mz: [] };
  for (const [side, gaps] of Object.entries(plan.shellDoors ?? {})) shellDoors[side] = [...gaps];
  shellDoors[streetDoor.side] = [gap(streetDoor.at, STREET_DOOR_W), ...shellDoors[streetDoor.side]];
  const stair = plan.noStair ? null : stairPlan(X, Z, floors, plan.walls, shellDoors);
  const OUT = 1.2, s = streetDoor.side, a = streetDoor.at;
  const frontDoor = s === "px" ? { x: X + OUT, z: a } : s === "mx" ? { x: -X - OUT, z: a } : s === "pz" ? { x: a, z: Z + OUT } : { x: a, z: -Z - OUT };
  return { plan: name, X, Z, walls: plan.walls, floors: plan.floors, rooms: plan.rooms,
    local: plan.local ?? {}, shellDoors, streetDoor, frontDoor, stair, ceil: plan.ceil, bayDoorH: plan.bayDoorH, slideDoorH: plan.slideDoorH, ownDoor: !!plan.door };
}

export const INTERIOR_PLANS = Object.keys(LAYOUTS);
