// beach.js: a sand lot by the shops at the beach end of town, for the jellyfish sting. Northwood
// Beach itself has no road to it, so the call is here. Plain numbers, no Babylon
// (./placeScene.js draws it). Frame: registry.js streetFrame().
//
// Dimensions: beach umbrella 2 m across, 2.1 m high [A]; towel 1.8 by 0.9 m [A].

const Z0 = -5;
const SAND = "#D9C595", POLE = "#E8E8E4", CANOPY = "#D2453A", TOWEL = "#2F7FA8", COOLER = "#2D6FB0", LID = "#F0F0EC";

function items(X, Z, frame) {
  const out = [];
  const add = (x, z, w, d, h, lift, color, more = {}) => out.push({ x, z, w, d, h, lift, color, yaw: 0, solid: false, ...more });
  const x0 = X + 0.6, x1 = X + frame.curb - 2.6;
  add((x0 + x1) / 2, Z0, x1 - x0, 9, 0.012, 0, SAND, { surface: "sand" });
  // The umbrella and what is under it.
  const ux = X + 2.4, uz = Z0 - 2.4;
  add(ux, uz, 0.05, 0.05, 2.1, 0, POLE, { solid: true });
  add(ux, uz, 2, 0.8, 0.06, 2.05, CANOPY);
  add(ux, uz, 0.8, 2, 0.05, 2.06, CANOPY);
  add(ux, uz, 1.45, 1.45, 0.05, 2.09, CANOPY);
  add(X + 3.4, Z0 - 2.3, 0.9, 1.8, 0.02, 0, TOWEL);
  add(X + 1.7, Z0 - 1.4, 0.6, 0.4, 0.34, 0, COOLER, { solid: true });
  add(X + 1.7, Z0 - 1.4, 0.62, 0.42, 0.06, 0.34, LID);
  return out;
}

function stage(X) {
  const x = X + 4.6, z = Z0;
  return {
    patient: { x, z, face: [0, 1], posture: "supine" },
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
  name: "the sand by the beach shops",
  items,
  building: { kind: "corner store", awayM: 648, curbMin: 11, curbMax: 14, minW: 12, anySide: true },
  stage,
  cases: {
    boxJellyfishSting: { room: "street", posture: "supine", complaint: "27M, marine sting, severe pain", bystander: { label: "swimmer", room: "street" } },
  },
};
