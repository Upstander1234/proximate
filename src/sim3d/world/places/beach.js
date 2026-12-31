// beach.js: Northwood Beach, on the sand near the coast, for the jellyfish sting. No road reaches
// the beach: gameMap/registry.groundAccess() find the nearest road point, the crew park there and
// walk the sand access path out to the patient. Plain numbers, no Babylon (./placeScene.js draws it).
// Frame: registry.groundFrame(), local +x toward the roadhead, walkM = the walking distance.
//
// Dimensions: beach umbrella 2 m across, 2.1 m high [A]; towel 1.8 by 0.9 m [A].

const SAND = "#D9C595", PATH = "#C4AA72", POLE = "#E8E8E4", CANOPY = "#D2453A", TOWEL = "#2F7FA8",
  COOLER = "#2D6FB0", LID = "#F0F0EC", BOARD = "#F2EEE4", STRIPE = "#D2453A";

function items(X, Z, frame) {
  const out = [];
  const add = (x, z, w, d, h, lift, color, more = {}) => out.push({ x, z, w, d, h, lift, color, yaw: 0, solid: false, ...more });
  // The sand itself, clear of the road, and the marked access path from the roadhead to the patient.
  add(0, 0, 70, 54, 0.012, 0, SAND, { surface: "sand" });
  const walkM = frame.walkM ?? frame.curb ?? 0;
  // The path runs from the roadhead to the sand edge just short of the patient.
  add(2 + (walkM - 2) / 2, 0, Math.max(0, walkM - 2), 2.4, 0.018, 0, PATH, { path: true, pathFrom: 2, pathTo: walkM });
  // The umbrella and what is spread out on the sand beside the patient.
  const ux = 2.4, uz = -2.4;
  add(ux, uz, 0.05, 0.05, 2.1, 0, POLE, { solid: true });
  add(ux, uz, 2, 0.8, 0.06, 2.05, CANOPY);
  add(ux, uz, 0.8, 2, 0.05, 2.06, CANOPY);
  add(ux, uz, 1.45, 1.45, 0.05, 2.09, CANOPY);
  add(-1.8, -2.3, 0.9, 1.8, 0.02, 0, TOWEL);
  add(1.7, -1.4, 0.6, 0.4, 0.34, 0, COOLER, { solid: true });
  add(1.7, -1.4, 0.62, 0.42, 0.06, 0.34, LID);
  // A board left flat by the towel.
  add(-2.9, -1.7, 0.52, 1.7, 0.06, 0, BOARD);
  add(-2.9, -1.7, 0.1, 1.7, 0.065, 0, STRIPE);
  return out;
}

function stage() {
  const x = 0, z = 0;
  return {
    patient: { x, z, face: [-1, 0], posture: "supine" },
    // The vinegar the swimmers are pouring on the welts.
    props: [{ prop: "waterBottle", x: x + 0.55, z: z - 0.8, face: [1, 0] }],
    bystander: { x: x + 1.0, z: z - 1.4 },
    player: { x: x + 1.15, z: z + 0.5 },
    partner: { x: x + 1.0, z: z - 0.5 },
    monitor: { x: x + 0.7, z: z + 1.3 },
    bags: [{ x: x + 1.2, z: z + 1.5 }, { x: x + 0.9, z: z + 2.0 }, { x: x + 0.3, z: z + 1.9 }],
  };
}

export default {
  id: "beach",
  name: "Northwood Beach",
  // The sand near the coast, inside region.js's beach district. No building is taken.
  ground: { x: 240, y: 2300, r: 40 },
  items,
  stage,
  cases: {
    boxJellyfishSting: { room: "street", posture: "supine", complaint: "27M, marine sting, severe pain", bystander: { label: "swimmer", room: "street" } },
  },
};
