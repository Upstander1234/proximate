// careHome.js: a small single-story nursing home in the city core, for the calls whose text puts
// the patient in one. Plain numbers, no Babylon (./placeScene.js draws it).
//
// Local frame is every building's: x toward the street door (+x), z along the frontage, origin in
// the middle of the footprint. The front 9 m is the lobby and day room; behind a pair of doors a
// corridor runs to the back with resident rooms on both sides.
//
// Dimensions: corridor 2.44 m (8 ft, NFPA 101 19.2.3.4 for nursing homes) [E]; resident room doors
// 1.12 m (41.5 in clear is the NFPA 101 minimum) [E]; handrails at 0.9 m (ADA 505.4: 34 to 38 in)
// [E]; nursing bed 2.15 by 0.98 m, top at 0.55 m [A]; wheelchair seat 0.50 m [A].

const CORRIDOR = 2.44, DOOR = 1.12, FRONT = 9;
const WOOD = "#8A6A48", CLOTH = "#5C7686", WHITE = "#E4E6E2", DARK = "#3A3F45", SHEET = "#C9D6DF", GREEN = "#6F8A5B";
const gap = (s, w) => [s - w / 2, s + w / 2];

/** Where the resident rooms start and end along x, and how wide each is. */
function wing(X) {
  const x1 = X - FRONT, len = x1 + X, n = Math.max(1, Math.floor(len / 4));
  return { x0: -X, x1, n, w: len / n };
}

function layout(X, Z) {
  const { x0, x1, n, w } = wing(X), h = CORRIDOR / 2;
  const walls = [{ axis: "z", fixed: x1, a: -Z, b: Z, gaps: [gap(0, 1.8)] }];
  const rooms = { lobby: { x: X - 2, z: -1.5 }, dayRoom: { x: X - 4.5, z: Z / 2 }, nursesStation: { x: X - 6.5, z: -Z / 2 }, corridor: { x: x0 + 2, z: 0 } };
  for (const side of [1, -1]) {
    walls.push({ axis: "x", fixed: side * h, a: x0, b: x1, gaps: Array.from({ length: n }, (_, i) => gap(x0 + i * w + 0.85, DOOR)) });
    for (let i = 0; i < n; i++) {
      if (i) walls.push({ axis: "z", fixed: x0 + i * w, a: Math.min(side * h, side * Z), b: Math.max(side * h, side * Z), gaps: [] });
      rooms[`room${i + 1}${side > 0 ? "a" : "b"}`] = { x: x0 + (i + 0.5) * w, z: side * (h + 1.6) };
    }
  }
  return { walls, floors: [{ x0: -X, x1: X, z0: -Z, z1: Z, mat: "vinyl" }, { x0: x1, x1: X, z0: -Z, z1: Z, mat: "wood" }], rooms };
}

/** Where the patient sits: at the day room table, facing the front door. */
const seat = (X, Z) => ({ x: X - 4.4, z: Math.min(2.6, Z - 2.2) });

/**
 * Every piece: x, z its middle; w (x), d (z), h its real size; lift off the floor. `model` is a
 * file in public/models/library/furniture fitted to that size; without one it is a plain box.
 */
function items(X, Z) {
  const { x0, x1, n, w } = wing(X), h = CORRIDOR / 2, p = seat(X, Z), out = [];
  const add = (x, z, sx, sz, sy, color, more = {}) => out.push({ x, z, w: sx, d: sz, h: sy, color, lift: 0, yaw: 0, ...more });
  for (const side of [1, -1]) {
    for (let i = 0; i < n; i++) {
      const a = x0 + i * w, back = side * (Z - 0.15), facing = side > 0 ? Math.PI : 0;
      // Bed with its head to the outside wall, cabinet beside it, wardrobe and a chair.
      add(a + w - 0.75, back - side * 1.1, 0.98, 2.15, 0.55, SHEET, { model: "bedSingle", yaw: side > 0 ? Math.PI : 0 });
      add(a + w - 1.6, back - side * 0.3, 0.5, 0.45, 0.75, WOOD, { model: "cabinetBedDrawerTable", yaw: facing });
      add(a + 0.45, back - side * 0.35, 0.8, 0.6, 1.8, WOOD, { model: "bookcaseClosedDoors", yaw: facing });
      add(a + 0.6, back - side * 1.6, 0.55, 0.55, 0.95, CLOTH, { model: "chairCushion", yaw: Math.PI / 2 });
    }
    // Corridor handrails between the doors.
    for (let i = 0; i < n; i++) {
      const a = x0 + i * w + 0.85 + DOOR / 2 + 0.05, b = x0 + (i + 1) * w - 0.05 - (i + 1 < n ? 0.3 : 0);
      if (b - a > 0.3) add((a + b) / 2, side * (h - 0.13), b - a, 0.06, 0.05, WOOD, { lift: 0.87 });
    }
  }
  // The nurses' station: a counter with a lower desk behind it.
  const nz = -(Z - 2.1);
  add(x1 + 2.6, nz + 0.9, 3.2, 0.35, 1.1, WOOD);
  add(x1 + 2.6, nz + 0.4, 3.2, 0.65, 0.75, WHITE);
  add(x1 + 2.0, nz + 0.4, 0.55, 0.2, 0.4, DARK, { lift: 0.75, model: "computerScreen" });
  add(x1 + 2.6, nz - 0.5, 0.6, 0.6, 0.95, DARK, { model: "chairDesk", yaw: 0 });
  add(x1 + 0.45, -Z + 0.4, 1.6, 0.5, 1.9, WHITE, { model: "bookcaseClosedDoors" });
  // The day room: the patient's table, a second one, a sofa, the television and plants.
  add(p.x + 0.95, p.z, 1.0, 1.0, 0.75, WOOD, { model: "tableRound" });
  add(p.x + 0.95, p.z + 0.95, 0.5, 0.5, 0.9, CLOTH, { model: "chairCushion", yaw: Math.PI });
  add(x1 + 1.5, Z - 1.7, 1.0, 1.0, 0.75, WOOD, { model: "tableRound" });
  add(x1 + 0.65, Z - 1.7, 0.5, 0.5, 0.9, CLOTH, { model: "chairCushion", yaw: Math.PI / 2 });
  add(x1 + 2.35, Z - 1.7, 0.5, 0.5, 0.9, CLOTH, { model: "chairCushion", yaw: -Math.PI / 2 });
  add(X - 2.3, Z - 0.6, 2.1, 0.9, 0.85, CLOTH, { model: "loungeSofa", yaw: Math.PI });
  add(X - 2.3, Z - 2.0, 1.1, 0.6, 0.42, WOOD, { model: "tableCoffee" });
  add(x1 + 0.35, 2.8, 0.45, 1.5, 0.55, WOOD, { model: "cabinetTelevision", yaw: Math.PI / 2 });
  add(x1 + 0.35, 2.8, 0.15, 1.2, 0.7, DARK, { lift: 0.55, model: "televisionModern", yaw: Math.PI / 2 });
  add(X - 0.5, Z - 0.5, 0.5, 0.5, 1.1, GREEN, { model: "pottedPlant" });
  add(X - 0.5, -Z + 0.5, 0.5, 0.5, 1.1, GREEN, { model: "pottedPlant" });
  // Waiting bench inside the door.
  add(X - 2.4, -Z + 0.35, 1.5, 0.5, 0.85, CLOTH, { model: "benchCushion", yaw: 0 });
  return out;
}

export default {
  id: "careHome",
  name: "Cedar Court Care Home",
  layout,
  items,
  // A one-story strip-retail lot in the core, about as far from EMS 1 as the first call.
  building: { kind: "strip retail", minW: 28, minD: 14, floors: 1, awayM: 500 },
  stage(X, Z) {
    const p = seat(X, Z);
    return {
      patient: { x: p.x, z: p.z, face: [1, 0], posture: "chairSit", seat: 0.5 },
      props: [{ prop: "wheelchair", x: p.x, z: p.z, face: [1, 0] }],
      bystander: { x: p.x, z: p.z + 0.95 > Z - 0.5 ? p.z - 1 : p.z - 1.05 },
      player: { x: p.x + 2.1, z: p.z - 0.7 },
      partner: { x: p.x - 0.2, z: p.z - 2.0 },
      monitor: { x: p.x + 0.9, z: p.z - 1.35 },
      bags: [{ x: p.x + 1.7, z: p.z - 1.9 }, { x: p.x + 2.4, z: p.z - 1.6 }, { x: p.x + 2.8, z: p.z + 0.4 }],
    };
  },
  cases: {
    deliriumFluctuating: { room: "dayRoom", posture: "chairSit", complaint: "confusion that comes and goes", bystander: { label: "nursing home aide", room: "dayRoom" } },
  },
};
