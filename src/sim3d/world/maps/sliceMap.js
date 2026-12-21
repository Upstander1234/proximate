// Vertical-slice map for the 3D transition (docs/design/3d.md,
//). Same schema as src/data/maps.js so mapGraph.js (shortestPath,
// nearestStation, pathToWaypoints) works on it unchanged. Not registered in
// MAPS: the 2D game never offers it.
//
// Owner directive (2026-12-14): the map is drawn and approved BEFORE any 3D
// road or building is generated. Preview it at /sim3d-map.html (CityMap.jsx).
//
// Units are meters, +x east, +y north, origin at the southwest corner
// (CityMap draws 0..bounds, so every coordinate is non-negative). Node `control` ("signal" | "stop") is
// new and optional; the 2D game ignores it, the 3D traffic layer reads it.
// Speeds: arterial 35 mph, local 25 mph (typical US posted limits) [A].

const N = (id, x, y, control) => (control ? { id, x, y, control } : { id, x, y });

const nodes = [
  // Main Street, west to east
  N("m0", 160, 460),
  N("m1", 460, 460, "stop"),
  N("m2", 760, 460, "signal"),
  N("m3", 1060, 460),
  // Hospital Drive, north from Main at m2
  N("h1", 760, 760),
  N("h2", 760, 960),
  // Elm Street, south from Main at m1; Oak Lane closes the loop to m2's south leg
  N("e1", 460, 240, "stop"),
  N("e2", 460, 40),
  N("o1", 760, 240, "stop"),
  // Station driveway west of m0
  N("st", 40, 460),
];

const road = (a, b, type, name, speedMph) => [
  { id: `${a}>${b}`, from: a, to: b, type, name, speedMph },
  { id: `${b}>${a}`, from: b, to: a, type, name, speedMph },
];

const edges = [
  ...road("st", "m0", "local", "Station Drive", 15),
  ...road("m0", "m1", "arterial", "Main Street", 35),
  ...road("m1", "m2", "arterial", "Main Street", 35),
  ...road("m2", "m3", "arterial", "Main Street", 35),
  ...road("m2", "h1", "local", "Hospital Drive", 25),
  ...road("h1", "h2", "local", "Hospital Drive", 25),
  ...road("m1", "e1", "local", "Elm Street", 25),
  ...road("e1", "e2", "local", "Elm Street", 25),
  ...road("e1", "o1", "local", "Oak Lane", 25),
  ...road("o1", "m2", "local", "Oak Lane", 25),
];

export const SLICE_MAP = {
  id: "slice",
  name: "Vertical Slice",
  version: 1,
  units: "meters",
  bounds: { width: 1120, height: 1020 },
  nodes,
  edges,
  buildings: [
    { id: "slice-ems1", type: "emsStation", name: "EMS Station 1", department: "County EMS",
      node: "st", vehicles: { ambALS: 1 }, offset: { dx: -30, dy: 25 } },
    { id: "slice-hospital", type: "hospital", name: "Valley General Hospital", node: "h2",
      capabilities: ["trauma", "cardiac", "stroke"],
      designations: { traumaLevel: 3, stroke: "primary", stemi: true },
      offset: { dx: 60, dy: 20 },
      // Where an ambulance actually stops: the apron off the end of Hospital
      // Drive, clear of the 70 x 45 m building (its west face is 25 m east of
      // node h2), facing the ambulance entrance. Same dx/dy convention as offset.
      bay: { dx: 18, dy: 12 } },
    // The opioid-overdose call (scenario `od`) happens here.
    // The test map's call address. A walk-up needs a footprint of at least 9.85 by 13 m
    // (MIN_W, MIN_D in src/sim3d/world/walkUpPlan.js), which the 12 by 10 house default is not.
    { id: "slice-house1", type: "house", name: "418 Elm Street", node: "e2", offset: { dx: -35, dy: 0 },
      footprint: { w: 11, d: 14 }, floors: 3, interior: "walkUp" }, // enterable: the 3D call scene
    { id: "slice-house2", type: "house", name: "402 Elm Street", node: "e2", offset: { dx: 35, dy: 10 } },
    { id: "slice-house3", type: "house", name: "12 Oak Lane", node: "o1", offset: { dx: -60, dy: -30 } },
    { id: "slice-biz1", type: "business", name: "Main Street Market", node: "m3", offset: { dx: -40, dy: 30 } },
  ],
  station: "st",
};

export default SLICE_MAP;
