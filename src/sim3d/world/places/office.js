// office.js: a one-story insurance office in the city core, for the calls whose text puts the
// patient at work, with a coworker. Plain numbers, no Babylon (./placeScene.js draws it,
// ./officeProps.js the furniture).
//
// Local frame is every building's: x toward the street door (+x), z along the frontage, origin in
// the middle of the footprint. The back 4.5 m is split into a break room (+z) and a meeting room
// (-z); in front of them are two clusters of desks on each side of the way in, and reception.
//
// Dimensions: room doors 1.1 m, 36 in clear and a frame [A]; desks in facing pairs with a partition
// between; 1.5 m or more of aisle down the middle [A].

const BACK = 4.5;
const GREEN = "#6F8A5B", FILE = "#8C9298", BOARD = "#F4F6F4";
const gap = (s, w) => [s - w / 2, s + w / 2];

/** x1: the back rooms' front wall. desk(i): the middle of cluster i along x. */
function plan(X) {
  const x1 = -X + BACK;
  return { x1, desk: (i) => x1 + (i ? 5.4 : 2.0) };
}
const SIDE = 3.2; // the clusters' middle along z, either side of the aisle

function layout(X, Z) {
  const { x1 } = plan(X);
  return {
    walls: [
      { axis: "z", fixed: x1, a: -Z, b: 0, gaps: [gap(-1.2, 1.1)] },
      { axis: "z", fixed: x1, a: 0, b: Z, gaps: [gap(1.2, 1.1)] },
      { axis: "x", fixed: 0, a: -X, b: x1, gaps: [] },
    ],
    floors: [{ x0: -X, x1: X, z0: -Z, z1: Z, mat: "vinyl" }, { x0: -X, x1, z0: 0, z1: Z, mat: "tile" }],
    rooms: { office: { x: X - 2, z: 0 }, breakRoom: { x: -X + 2.2, z: 1.6 }, meetingRoom: { x: -X + 2.2, z: -1.2 } },
    noStair: true,
  };
}

// Where the two patients who are at their desks sit: the far cluster on the +z side.
const atDesk = (P) => ({ x: P.desk(1) + 1.05, z: SIDE });
// The break room chair, beside the table.
const atBreak = (X, Z) => ({ x: -X + 2.35, z: Math.min(3.4, Z - 1.8) });

/** Every piece, as careHome.js's. The key picks which chair the patient has. */
function items(X, Z, frame, key = "upperGIBleed") {
  const P = plan(X), { x1 } = P, out = [];
  const add = (x, z, w, d, h, color, more = {}) => out.push({ x, z, w, d, h, color, lift: 0, yaw: 0, ...more });
  const yawTo = (dx, dz) => Math.atan2(dx, dz);
  const chair = (x, z, dx, dz, more = {}) => add(x, z, 0.55, 0.55, 1.1, "#3F5568", { prop: "officeChair", yaw: yawTo(dx, dz), ...more });
  const atWork = key !== "upperGIBleed";

  // Desk clusters: two desks back to back with a partition between them.
  let n = 0;
  for (const i of [0, 1]) {
    for (const s of [-1, 1]) {
      const x = P.desk(i), z = s * SIDE;
      add(x, z, 0.06, 1.4, 1.2, FILE, { prop: "partition", yaw: Math.PI / 2, len: 1.4 });
      for (const e of [-1, 1]) {
        add(x + e * 0.385, z, 0.7, 1.4, 0.74, "#C9B08A", { prop: "officeDesk", yaw: yawTo(e, 0), seed: n++ });
        // The patient has turned their own chair out to the aisle.
        if (!(atWork && i === 1 && s === 1 && e === 1)) chair(x + e * 1.05, z, -e, 0);
      }
    }
  }
  if (atWork) { const p = atDesk(P); chair(p.x, p.z, 0, -1, { open: true }); }
  // Reception, off the way in from the door, and the file cabinets and printer along the walls.
  add(X - 2.3, -2.4, 0.9, 1.86, 1.09, "#6E4A2E", { prop: "receptionDesk", yaw: Math.PI / 2 });
  chair(X - 3.1, -2.4, 1, 0);
  for (let i = 0; i < 4; i++) add(x1 + 1.0 + i * 0.5, Z - 0.35, 0.47, 0.62, 1.32, FILE);
  add(X - 2.2, Z - 0.5, 0.7, 0.65, 1.0, "#D8D9D6");
  add(X - 2.2, Z - 0.5, 0.55, 0.5, 0.18, "#3A3F45", { lift: 1.0 });
  add(X - 0.45, -Z + 0.45, 0.5, 0.5, 1.1, GREEN, { model: "pottedPlant" });
  add(X - 0.45, Z - 0.45, 0.5, 0.5, 1.1, GREEN, { model: "pottedPlant" });
  // Waiting chairs inside the door.
  for (const z of [1.9, 2.6]) add(X - 0.4, z, 0.55, 0.55, 0.9, "#5C7686", { model: "chairCushion", yaw: -Math.PI / 2 });

  // The break room: counter along the side wall, fridge, vending machine, cooler and the table.
  const b = atBreak(X, Z), tx = -X + 1.5;
  add(-X + 2.1, Z - 0.4, 2.4, 0.64, 1.45, "#E4E6E2", { prop: "kitchenette", yaw: Math.PI, len: 2.4 });
  add(-X + 0.45, Z - 0.45, 0.7, 0.7, 1.75, "#E4E6E2", { model: "kitchenFridge", yaw: Math.PI / 2 });
  add(-X + 0.52, 0.75, 0.85, 0.99, 1.83, "#2C3A4A", { prop: "vendingMachine", yaw: Math.PI / 2 });
  add(x1 - 0.3, Z - 0.3, 0.32, 0.32, 1.44, "#E4E6E2", { prop: "waterCooler", yaw: Math.PI });
  add(tx, b.z, 0.9, 0.9, 0.74, "#C9B08A", { prop: "officeTable" });
  add(tx, b.z - 0.75, 0.45, 0.45, 0.9, "#7A4A28", { prop: "diningChair", yaw: 0 });
  add(tx - 0.75, b.z, 0.45, 0.45, 0.9, "#7A4A28", { prop: "diningChair", yaw: Math.PI / 2 });
  add(b.x, b.z, 0.45, 0.45, 0.9, "#7A4A28", { prop: "diningChair", yaw: Math.PI / 2, open: key === "upperGIBleed" });

  // The meeting room: a long table, six chairs and a whiteboard.
  const mx = -X + 2.25, mz = -Math.min(Z / 2, 3.2);
  add(mx, mz, 2.4, 1.1, 0.74, "#C9B08A", { prop: "officeTable", w: 2.4, d: 1.1 });
  for (const dx of [-0.75, 0, 0.75]) for (const s of [-1, 1]) chair(mx + dx, mz + s * 0.85, 0, -s);
  add(-X + 0.1, mz, 0.04, 1.8, 1.0, BOARD, { lift: 1.0 });
  return out;
}

/** People and gear given as points; the patient's row first. */
const spots = (patient, bystander, player, partner, monitor, ...bags) => {
  const at = ([x, z]) => ({ x, z });
  return { patient: { ...patient, ...at(patient.at) }, bystander: at(bystander), player: at(player), partner: at(partner), monitor: at(monitor), bags: bags.map(at) };
};

function stage(X, Z, frame, key = "upperGIBleed") {
  if (key === "upperGIBleed") {
    // On a break room chair beside the table, the basin on the floor by their foot.
    const { x, z } = atBreak(X, Z);
    return {
      ...spots({ at: [x, z], face: [1, 0], posture: "chairSit", seat: 0.45 },
        [x - 0.1, z + 0.95], [x + 1.1, z - 0.4], [x + 0.75, z + 0.7], [x + 0.55, z - 1.05], [x + 1.45, z + 1.15], [x + 1.6, z + 0.25], [x + 1.25, z - 1.35]),
      props: [{ prop: "basin", x: x + 0.3, z: z + 0.42, face: [1, 0] }],
    };
  }
  const { x, z } = atDesk(plan(X));
  return spots({ at: [x, z], face: [0, -1], posture: "chairSit", seat: 0.47 },
    [x + 1.0, z + 0.1], [x + 0.4, z - 1.2], [x + 0.6, z - 0.55], [x - 0.15, z - 1.35], [x + 1.3, z - 1.4], [x + 1.45, z - 0.65], [x - 0.2, z - 1.95]);
}

const coworker = { label: "coworker", room: "office" };

export default {
  id: "office",
  name: "Tidewater Insurance",
  layout,
  items,
  stage,
  // A one-story corner storefront, a little farther out than the grill.
  building: { kind: "corner store", minW: 15, minD: 12, floors: 1, awayM: 640 },
  cases: {
    upperGIBleed: { room: "breakRoom", posture: "chairSit", painAt: "abdomen", complaint: "vomiting blood at work", bystander: { label: "coworker", room: "breakRoom" } },
    acuteBronchitis: { room: "office", posture: "chairSit", complaint: "a week of cough and some wheeze", bystander: coworker },
    simplePartialSeizure: { room: "office", posture: "chairSit", complaint: "one hand jerking", bystander: coworker },
  },
};
