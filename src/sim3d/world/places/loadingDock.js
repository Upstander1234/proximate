// loadingDock.js: the dock and yard on the street side of a warehouse, for the calls whose text puts
// the patient there: against the dock, up on it, under a girder, against a truck tire, against the
// garage wall. Plain numbers, no Babylon (./placeScene.js draws it, ./yardProps.js the props).
//
// Street frame (./registry.js): x = X is the warehouse wall, the yard runs out to the sidewalk. The
// wall's own dock doors (../facades.js docks()) stand every 4.2 m, sills at 1.2 m.
//
// Dimensions: dock 1.2 m high (47 in, the usual truck dock) [E]; its deck 3 m deep [A]; steps with
// 0.2 m risers and 0.28 m treads [A]; garage door 3 by 2.6 m [A].
const DOCK_H = 1.2, DOCK_D = 3, BAY = 4.2, PAD = 0.03;
const ASPHALT = "#2E3033", CONCRETE = "#7C7A74", YELLOW = "#D9B32B", DARK = "#1F2226";

/** The middle of the wall's dock door `i`, counted from the +z end (six of them). */
const bay = (Z, i) => Z - 3 - BAY * (i + 0.5);

/** The parts of the yard along the wall (z), and the truck's side the patient can lean on. */
function yard(X, Z) {
  const dock = (bay(Z, 4) + bay(Z, 5)) / 2, truck = bay(Z, 3);
  return { dock, dockEnd: dock - BAY, truck, truckSide: truck + 1.2, open: truck + 7.5, garage: dock - 12 };
}

function items(X, Z, frame, key) {
  const y = yard(X, Z), out = [], deep = frame.curb - 2.5;
  const add = (x, z, w, d, h, color, more = {}) => out.push({ x: X + x, z, w, d, h, color, lift: 0, yaw: 0, ...more });
  add(deep / 2, 0, deep, Z * 2, PAD, ASPHALT, { walk: true });
  // The dock: a concrete deck in front of two of the doors, a painted edge, bumpers and steps.
  add(DOCK_D / 2, y.dock, DOCK_D, BAY * 2, DOCK_H, CONCRETE, { walk: true });
  add(DOCK_D - 0.06, y.dock, 0.12, BAY * 2, 0.006, YELLOW, { lift: DOCK_H });
  for (const z of [-3.2, -1.1, 2.4, 3.6]) add(DOCK_D + 0.05, y.dock + z, 0.1, 0.25, 0.45, DARK, { lift: 0.7 });
  add(DOCK_D - 0.7, y.dockEnd - 0.7, 1.4, 1.4, DOCK_H, CONCRETE, { prop: "steps", walk: true, climb: 1 });
  // A box truck backed up to the next door.
  add(0.15 + 3.45, y.truck, 6.9, 2.4, 3.2, null, { prop: "boxTruck" });
  // Freight waiting: loaded pallets on the dock and in the yard, empties in a stack.
  add(0.65, y.dock + 3.55, 1.22, 1.02, 0.144 + 1.2, null, { prop: "pallets", n: 1, load: 1.2, lift: DOCK_H, solid: true });
  add(0.8, y.open + 3.2, 1.22, 1.02, 0.144 + 1.2, null, { prop: "pallets", n: 1, load: 1.2 });
  add(0.8, y.open + 4.5, 1.22, 1.02, 0.144 * 9, null, { prop: "pallets", n: 9 });
  // The garage door, further along the same wall.
  add(0.08, y.garage, 0.16, 3, 2.6, null, { prop: "garageDoor" });
  if (key === "crush") {
    add(2.35, y.open, 1.22, 1.02, 0.144 * 5, null, { prop: "pallets", n: 5 });
    add(3.72, y.open, 0.2, 4.6, 0.31, null, { prop: "girder", rest: 0.2, open: true });
  }
  if (key === "organophosphatePoisoning") add(5.6, y.truckSide + 0.7, 0.58, 0.58, 0.88, null, { prop: "drum" });
  if (key === "carbonMonoxidePoisoning") add(0.75, y.garage + 0.9, 0.7, 0.55, 0.6, null, { prop: "generator" });
  return out;
}

/** People and gear given as [out from the wall, along it]. */
function spots(X, patient, [by, me, mate, mon, ...bags]) {
  const at = ([x, z]) => ({ x: X + x, z });
  return { patient: { ...at(patient.at), face: patient.face, posture: patient.posture }, bystander: at(by), player: at(me), partner: at(mate), monitor: at(mon), bags: bags.map(at) };
}

const STAGES = {
  // Slumped against the front of the dock.
  hemothorax: (X, y) => { const z = y.dock + 0.6, u = DOCK_D + 0.2;
    return spots(X, { at: [u, z], face: [1, 0], posture: "floorSit" }, [[u + 1.2, z + 2.6], [u + 1.5, z - 0.9], [u + 0.3, z - 1.7], [u + 0.5, z + 1.0], [u + 1.9, z + 0.9], [u + 2.4, z + 0.3], [u + 1.2, z - 2.1]]); },
  // Up on the dock, where they dragged him: lying along it.
  cyanidePoisoning: (X, y) => { const z = y.dock - 0.6, u = 1.5;
    return spots(X, { at: [u, z], face: [0, 1], posture: "supine" }, [[1.3, z + 3.1], [u + 0.95, z + 0.2], [u - 0.9, z + 0.3], [u - 0.9, z + 1.3], [u - 0.9, z - 1.0], [u - 0.9, z - 1.7], [u + 0.9, z - 1.6]]); },
  // Sitting up against a stack of pallets, the girder across his thighs.
  crush: (X, y) => { const z = y.open, u = 2.35 + 0.61 + 0.2;
    return spots(X, { at: [u, z], face: [1, 0], posture: "floorSit" }, [[u + 2.4, z + 2.3], [u + 1.3, z - 1.0], [u - 0.3, z - 1.4], [u - 0.2, z + 1.0], [u + 1.9, z + 0.8], [u + 2.5, z + 0.4], [u + 2.2, z - 1.7]]); },
  // Against the truck's back tire, facing away from it.
  organophosphatePoisoning: (X, y) => { const z = y.truckSide + 0.16, u = 1.6;
    return spots(X, { at: [u, z], face: [0, 1], posture: "floorSit" }, [[u + 2.9, z + 1.7], [u + 0.9, z + 1.5], [u - 1.1, z + 0.4], [u + 1.0, z + 0.4], [u - 0.8, z + 1.9], [u - 0.3, z + 2.3], [u + 1.9, z + 0.7]]); },
  // Against the wall beside the garage door, the generator running a few feet away.
  carbonMonoxidePoisoning: (X, y) => { const z = y.garage + 2.5, u = 0.26;
    return spots(X, { at: [u, z], face: [1, 0], posture: "floorSit" }, [[u + 1.6, z + 2.7], [u + 1.5, z + 0.8], [u + 0.3, z + 1.6], [u + 1.0, z - 0.75], [u + 2.0, z + 1.5], [u + 2.5, z + 0.9], [u + 2.4, z - 0.6]]); },
};

const row = (posture, complaint, label) => ({ room: "street", posture, complaint, bystander: { label, room: "street" } });

export default {
  id: "loadingDock",
  name: "Warehouse Loading Dock",
  items,
  // A warehouse with a yard deep enough for a truck between its wall and the sidewalk.
  building: { kind: "warehouse", use: "warehouse", minW: 40, floors: 1, awayM: 650, curbMin: 9.8, curbMax: 13 },
  stage: (X, Z, frame, key) => (STAGES[key] ?? STAGES.hemothorax)(X, yard(X, Z)),
  // collateral: the scenario writes the history as the other person's account.
  cases: {
    hemothorax: row("floorSit", "stab wound to the back, short of breath", "coworker"),
    cyanidePoisoning: { ...row("supine", "collapsed after a chemical splash", "shift supervisor"), collateral: true },
    crush: row("floorSit", "both legs pinned under a steel girder", "workmate"),
    organophosphatePoisoning: { ...row("floorSit", "soaked in pesticide, weak and short of breath", "coworker"), collateral: true },
    carbonMonoxidePoisoning: { ...row("floorSit", "confused, found in the garage", "wife"), collateral: true },
  },
};
