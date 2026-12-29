// restaurant.js: a one-story neighborhood grill in the city core, for the calls whose text puts the
// patient at a restaurant or a bar. Plain numbers, no Babylon (./placeScene.js draws it,
// ./diningProps.js the furniture).
//
// Local frame is every building's: x toward the street door (+x), z along the frontage, origin in
// the middle of the footprint. The kitchen is across the back 4 m, behind a wall with a door and a
// pass-through; the dining room has the bar on one side, booths on the other and tables between.
//
// Dimensions: kitchen door 1.1 m, pass-through counter 1.1 m [A]; 0.9 m square tables for four [A];
// bar aisle 0.77 m behind a 0.6 m counter [A]; stools 0.7 m apart, center to center [A].

const KITCHEN = 4.2;
const WHITE = "#E4E6E2", STEEL = "#AEB4BA", WOOD = "#7A4A28", DARK = "#24262A", GREEN = "#6F8A5B", VINYL = "#8E2F33";
const gap = (s, w) => [s - w / 2, s + w / 2];

/** Where things are, for any footprint: x1 the kitchen wall, the bar's and the booths' lines. */
function plan(X, Z) {
  const x1 = -X + KITCHEN;
  return { x1, barX: x1 + 3.4, stoolZ: Z - 2.25, boothZ: -Z + 0.7, table: (i, z) => ({ x: x1 + (i ? 4.8 : 2.2), z }) };
}
const NEAR = -1.7, FAR = 1.5; // the two rows of tables, along z

function layout(X, Z) {
  const { x1 } = plan(X, Z);
  return {
    walls: [
      { axis: "z", fixed: x1, a: -Z, b: Z, gaps: [gap(-Z + 2.2, 1.1), [0.4, 2.2]] },
      { axis: "z", fixed: x1, a: 0.4, b: 2.2, gaps: [], h: 1.1 },
    ],
    floors: [{ x0: -X, x1: X, z0: -Z, z1: Z, mat: "wood" }, { x0: -X, x1, z0: -Z, z1: Z, mat: "tile" }],
    rooms: { dining: { x: X - 2, z: 0 }, kitchen: { x: -X + 2, z: 0 } },
    noStair: true,
  };
}

/** Every piece, as careHome.js's. The key picks which chair the patient had. */
function items(X, Z, frame, key = "choking40") {
  const P = plan(X, Z), { x1 } = P, out = [];
  const add = (x, z, w, d, h, color, more = {}) => out.push({ x, z, w, d, h, color, lift: 0, yaw: 0, ...more });
  const chair = (x, z, dx, dz, more = {}) => add(x, z, 0.45, 0.45, 0.9, WOOD, { prop: "diningChair", yaw: Math.atan2(dx, dz), ...more });

  // Four tables. The one by the door on the bar side is the patient's.
  for (const i of [0, 1]) {
    for (const z of [NEAR, FAR]) {
      const t = P.table(i, z), own = i === 1 && z === FAR;
      add(t.x, t.z, 0.9, 0.9, 0.75, WOOD, { prop: "diningTable", places: [[-0.26, 0], [0.26, 0]] });
      chair(t.x - 0.65, t.z, 1, 0);
      if (own && key === "choking40") {
        // Pushed over when she went down.
        add(t.x + 1.0, t.z + 0.85, 0.45, 0.9, 0.42, WOOD, { prop: "diningChair", fallen: true, open: true });
      } else chair(t.x + 0.65, t.z, -1, 0, own && key === "fbao" ? { open: true } : {});
      if (!(own && key === "fbao")) chair(t.x, t.z + 0.65, 0, -1);
      add(t.x, t.z, 0.36, 0.36, 0.23, "#2F4A42", { prop: "pendant", lift: 1.9, drop: 0.8 });
    }
  }
  // Booths along the wall opposite the bar, under framed pictures.
  for (const i of [0, 1, 2]) {
    const x = x1 + 1.6 + i * 2;
    add(x, P.boothZ, 1.85, 1.2, 1.1, VINYL, { prop: "booth" });
    add(x, -Z + 0.1, 0.7, 0.04, 0.5, DARK, { lift: 1.45 });
    add(x, -Z + 0.125, 0.6, 0.02, 0.4, i === 1 ? "#C98F55" : "#7FA3B5", { lift: 1.5 });
  }
  // The bar, its back shelves and six stools. The patient's stool is open: they are on it.
  add(P.barX, Z - 1.55, 5, 0.64, 1.07, WOOD, { prop: "barCounter", len: 5 });
  add(P.barX, Z - 0.32, 5, 0.46, 1.95, WOOD, { prop: "backBar", len: 5 });
  for (let i = 0; i < 6; i++) add(x1 + 1.4 + i * 0.7, P.stoolZ, 0.44, 0.44, 0.76, VINYL, { prop: "barStool", open: key === "hypomagnesemia" && i === 4 });
  // By the door: the host's stand, a menu board and plants.
  add(X - 1.3, -2.3, 0.52, 0.62, 1.1, WOOD, { prop: "hostStand" });
  add(X - 0.12, 2.6, 0.04, 1.0, 0.7, "#2C332E", { lift: 1.3 });
  add(X - 0.45, -Z + 0.45, 0.5, 0.5, 1.1, GREEN, { model: "pottedPlant" });
  add(X - 0.45, Z - 0.45, 0.5, 0.5, 1.1, GREEN, { model: "pottedPlant" });
  // The kitchen: the range under its hood, the fridge, sinks, counters and a steel prep table.
  add(-X + 0.42, -1.6, 0.65, 0.76, 0.91, STEEL, { model: "kitchenStove", yaw: Math.PI / 2 });
  add(-X + 0.42, -0.84, 0.65, 0.76, 0.91, STEEL, { model: "kitchenStove", yaw: Math.PI / 2 });
  add(-X + 0.45, -1.22, 0.75, 1.7, 0.35, STEEL, { lift: 1.85 });
  add(-X + 0.42, 0.0, 0.6, 0.9, 0.9, STEEL, { model: "kitchenCabinet", yaw: Math.PI / 2 });
  add(-X + 0.42, 0.85, 0.6, 0.8, 0.98, STEEL, { model: "kitchenSink", yaw: Math.PI / 2 });
  add(-X + 0.45, Z - 0.55, 0.7, 0.8, 1.75, WHITE, { model: "kitchenFridge", yaw: Math.PI / 2 });
  add(-X + 2.3, 0.4, 0.75, 1.8, 0.04, STEEL, { lift: 0.86 });
  add(-X + 2.3, 0.4, 0.7, 1.75, 0.86, STEEL, { hidden: true, solid: true });
  for (const x of [-0.32, 0.32]) for (const z of [-0.83, 0.83]) add(-X + 2.3 + x, 0.4 + z, 0.05, 0.05, 0.86, DARK, { solid: false });
  return out;
}

/** People and gear given as points; the patient's row first. */
const spots = (patient, bystander, player, partner, monitor, ...bags) => {
  const at = ([x, z]) => ({ x, z });
  return { patient: { ...patient, ...at(patient.at) }, bystander: at(bystander), player: at(player), partner: at(partner), monitor: at(monitor), bags: bags.map(at) };
};

function stage(X, Z, frame, key = "choking40") {
  const P = plan(X, Z), t = P.table(1, FAR);
  if (key === "fbao") {
    // Still on her chair at the table.
    const x = t.x + 0.65, z = t.z;
    return spots({ at: [x, z], face: [-1, 0], posture: "chairSit", seat: 0.45 },
      [x - 0.1, z + 1.0], [x + 1.1, z - 0.3], [x + 0.4, z - 1.2], [x + 0.75, z + 0.9], [x + 1.65, z - 1.1], [x + 1.75, z + 0.7], [x + 1.35, z - 1.45]);
  }
  if (key === "hypomagnesemia") {
    // On a barstool, turned out to the room; the bartender is behind the bar.
    const x = P.x1 + 1.4 + 4 * 0.7, z = P.stoolZ;
    return spots({ at: [x, z], face: [0, -1], posture: "chairSit", seat: 0.76 },
      [x, Z - 0.9], [x + 0.9, z - 0.9], [x - 0.8, z - 0.9], [x + 0.3, z - 1.2], [x + 1.4, z - 1.3], [x - 1.3, z - 1.3], [x + 0.2, z - 1.85]);
  }
  // On the floor between their table and the door.
  const x = P.table(1, FAR).x + 2.1, z = 0.6;
  return spots({ at: [x, z], face: [0, 1], posture: "supine" },
    [x - 0.1, z - 1.6], [x + 1.1, z + 0.4], [x + 1.0, z - 0.6], [x + 0.7, z + 1.3], [x + 1.3, z + 1.5], [x + 1.0, z + 2.0], [x + 0.4, z + 2.0]);
}

export default {
  id: "restaurant",
  name: "Larkspur Grill",
  layout,
  items,
  stage,
  // A one-story corner storefront in the core, wide and deep enough for the floor above.
  building: { kind: "corner store", minW: 15, minD: 12, floors: 1, awayM: 460, look: { awnings: true } },
  cases: {
    // `shift: false`: nothing in 3D clears an airway yet (no back blows, thrusts or Magill), so
    // shifts do not draw these two; Medical Education Mode runs them here.
    choking40: { room: "dining", posture: "supine", complaint: "choking at dinner, now unresponsive", bystander: { label: "friend", room: "dining" }, shift: false },
    fbao: { room: "dining", posture: "chairSit", complaint: "choking at her table", bystander: { label: "friend", room: "dining" }, shift: false },
    hypomagnesemia: { room: "dining", posture: "chairSit", complaint: "passed out briefly at the bar", bystander: { label: "bartender", room: "dining" } },
  },
};
