// pool.js: the pool in a house's yard, for the drowning and the diving injury. Plain numbers, no
// Babylon (./placeScene.js draws it). Frame: registry.js streetFrame(): the yard is the ground
// between the wall (x = X) and the sidewalk.
//
// Dimensions: above-grade edge of a 3 by 4.9 m (10 by 16 ft) pool [A]; coping 0.3 m (12 in) [E];
// pool ladder rails 0.75 m over the deck [A].

const Z0 = -3.4;           // m along the front: the pool's middle
const WIDE = 3, LONG = 4.9, COPING = 0.3;
const NEAR = 1.8;          // m from the wall to the water, clear of the house's air conditioner
const DECK = "#C9C4BA", WATER = "#3A9BC8", STEEL = "#C7CCD1", TOWEL = "#D2603A";

function items(X) {
  const out = [];
  const add = (x, z, w, d, h, lift, color, more = {}) => out.push({ x, z, w, d, h, lift, color, yaw: 0, solid: false, ...more });
  const x0 = X + NEAR, mid = x0 + WIDE / 2;
  // Low enough to step on; the water sits just inside the coping.
  add(mid, Z0, WIDE, LONG, 0.008, 0, WATER);
  for (const s of [-1, 1]) {
    add(mid + s * (WIDE + COPING) / 2, Z0, COPING, LONG + 2 * COPING, 0.02, 0, DECK);
    add(mid, Z0 + s * (LONG + COPING) / 2, WIDE, COPING, 0.02, 0, DECK);
    add(x0 + WIDE + 0.02, Z0 + 1.6 + s * 0.25, 0.04, 0.04, 0.75, 0, STEEL);
  }
  // Nobody walks into the water.
  add(mid, Z0, WIDE, LONG, 1, 0, WATER, { solid: true, hidden: true });
  // The deck the patient is on, and a towel dropped on it.
  add(x0 + WIDE + COPING + 0.9, Z0, 1.8, LONG + 2 * COPING, 0.012, 0, DECK);
  add(x0 + WIDE + 0.9, Z0 - 2.1, 0.9, 0.55, 0.03, 0, TOWEL);
  return out;
}

/** On the deck along the pool's edge, the crew on the street side. */
function stage(X, Z, frame, key = "drowning") {
  const x = X + NEAR + WIDE + COPING + 0.55, z = Z0, head = key === "drowning" ? 1 : -1;
  return {
    patient: { x, z, face: [0, head], posture: "supine" },
    props: [],
    bystander: { x: x + 0.9, z: z - 1.7 },
    player: { x: x + 1.15, z: z + 0.5 },
    partner: { x: x + 1.0, z: z - 0.5 },
    monitor: { x: x + 0.7, z: z + 1.3 },
    bags: [{ x: x + 1.2, z: z + 1.5 }, { x: x + 0.9, z: z + 2.0 }, { x: x + 0.3, z: z + 1.9 }],
  };
}

const row = (complaint, label) => ({ room: "street", posture: "supine", complaint, bystander: { label, room: "street" } });

export default {
  id: "pool",
  name: "a backyard pool",
  items,
  building: { kind: "single family", awayM: 550, curbMin: 9, curbMax: 12, minW: 10, anySide: true },
  stage,
  cases: {
    drowning: row("3-year-old, pulled from a backyard pool", "parent"),
    neurogenicShock: row("24M, diving accident, shallow pool", "friend"),
  },
};
