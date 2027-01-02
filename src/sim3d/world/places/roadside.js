// roadside.js: a street in the city core with a parking lane, for the road crashes, the assaults
// found on the pavement and the fall from a roof. Plain numbers, no Babylon (./placeScene.js and
// ./roadProps.js draw it). The patient is never put in a moving lane: traffic drives there.
//
// One stretch of street, several calls, as ./curbside.js. S is the curb's edge; the parking lane
// (about 2.2 m) lies beyond it and the sidewalk (2.5 m) behind it.
//
// Dimensions: vehicles as world/streetRules.js; motorcycle 2.1 m, bicycle 1.75 m long [A];
// extension ladder 6.5 m (21 ft) set at 75 degrees, rungs 0.30 m apart (OSHA 1926.1053) [E].
import { onCurb, onPavement } from "./curbside.js";

const SPOT = -6;   // as curbside.js
const LANE = 1.2;  // m from the curb out to the middle of the parking lane

const car = (S, z, kind = "sedan", turn = 0) => ({ prop: "stoppedCar", kind, x: S + 1.15, z, face: [turn, 1], road: true, solid: { w: 2, d: 4.9, h: 1.5 } });
const flat = (prop, S, z, face) => ({ prop, x: S + 1.1, z, face });
const cone = (S, z) => ({ prop: "cone", x: S + 1.9, z, face: [1, 0] });

/** Lying along the parking lane, the crew at the curb side, the bags up on the sidewalk. */
function inLane(S, head, props) {
  const x = S + LANE, z = SPOT;
  return {
    patient: { x, z, face: [0, head], posture: "supine" },
    props,
    bystander: { x: S - 0.8, z: z - 1.4 },
    player: { x: x - 1.15, z: z + 0.5 },
    partner: { x: x - 1.0, z: z - 0.5 },
    monitor: { x: x - 0.7, z: z + 1.1 },
    bags: [{ x: S - 0.45, z: z + 0.6 }, { x: S - 0.45, z: z + 1.2 }, { x: S - 0.95, z: z + 0.9 }],
  };
}

const SETUPS = {
  childbirth: (S) => onPavement(S, S - 0.85, 1, {}, [car(S, SPOT - 1.2)]),
  motorcycle: (S) => inLane(S, 1, [car(S, SPOT + 4.3, "sedan", 0.04), flat("downedMotorcycle", S, SPOT - 2.6, [0.6, 1])]),
  bikeVsCar: (S) => inLane(S, -1, [car(S, SPOT + 4.3, "suv"), flat("downedBicycle", S, SPOT - 2.5, [1, 0.5])]),
  // Three patients. The pinned driver (red) is the crew's own, sat on the curb; the passenger lies on
  // the sidewalk beside the sedan and the second driver stands further up (people/casualties.js).
  // Ids are the scenario's roster; the passenger is "she" in its own words.
  mciPileup: (S) => ({
    ...onCurb(S, {}, [
      car(S, SPOT - 3.4, "sedan", 0.05), car(S, SPOT + 2.6, "suv", -0.05), car(S, SPOT - 8.6, "truck", -0.03),
      cone(S, SPOT + 5.6), cone(S, SPOT - 12),
    ]),
    others: [
      { id: "yellow", name: "the back-seat passenger", gender: "female", age: 45, posture: "supine", x: S - 0.9, z: SPOT - 3.6, face: [0, -1] },
      { id: "green", name: "the second car's driver", gender: "male", age: 26, posture: "stand", x: S - 0.6, z: SPOT + 4.2, face: [-0.4, -1] },
    ],
  }),
  activeShooter: (S) => ({
    ...onCurb(S, {}, [car(S, SPOT - 3.4, "sedan", 0.05), car(S, SPOT + 2.6, "suv", -0.05), cone(S, SPOT + 5.6)]),
    others: [
      { id: "yellow", name: "the woman by the door", gender: "female", age: 27, posture: "supine", x: S - 0.9, z: SPOT - 3.6, face: [0, -1] },
      { id: "green", name: "the man with the arm wound", gender: "male", age: 24, posture: "stand", x: S - 0.6, z: SPOT + 4.2, face: [-0.4, -1] },
    ],
  }),
  unsafeSceneAssault: (S) => inLane(S, 1, [car(S, SPOT - 4.3), car(S, SPOT + 4.3, "suv")]),
  stabbingPair: (S) => onPavement(S, S - 0.85, -1),
  fall: (S) => onPavement(S, S - 0.8, 1),
};

/** The ladder still up against the wall. */
function ladder(X) {
  const L = 6.5, a = (75 * Math.PI) / 180, z = SPOT - 2.4, side = 0.22, out = [];
  const add = (s, dz, w, d, h, tilt) => {
    const x = X + 0.06 + (L - s) * Math.cos(a), y = s * Math.sin(a);
    out.push({ x, z: z + dz, w, d, h, lift: Math.max(0.001, y - h / 2), color: "#B9BEC3", yaw: 0, solid: false, tilt });
  };
  for (const dz of [-side, side]) add(L / 2, dz, L, 0.04, 0.08, -a);
  for (let s = 0.3; s < L - 0.1; s += 0.3) add(s, 0, 0.09, 2 * side, 0.03, 0);
  out.push({ x: X + 0.06 + L * Math.cos(a), z, w: 0.3, d: 0.55, h: 1, lift: 0, color: "#B9BEC3", yaw: 0, solid: true, hidden: true });
  return out;
}

const street = (label) => ({ label, room: "street" });
const row = (posture, complaint, label) => ({ room: "street", posture, complaint, bystander: street(label) });

export default {
  id: "roadside",
  name: "the street outside an apartment building",
  inRoad: true,
  items: (X, Z, frame, key) => (key === "fall" ? ladder(X) : []),
  building: { kind: "courtyard apartments", minW: 20, minD: 20, awayM: 600, curbMin: 3.9, curbMax: 4.2 },
  stage(X, Z, frame, key = "motorcycle") {
    return SETUPS[key](X + frame.curb);
  },
  cases: {
    childbirth: row("supine", "30F, pedestrian struck at low speed", "passerby"),
    motorcycle: row("supine", "30M, motorcycle vs car, rider thrown", "driver of the car"),
    bikeVsCar: row("supine", "25M, bicycle vs car, patient thrown", "witness"),
    mciPileup: row("floorSit", "multi-vehicle collision, reported 3 patients", "police officer"),
    activeShooter: row("floorSit", "shots fired, multiple people down, shooter not in custody", "bouncer"),
    unsafeSceneAssault: row("supine", "assault, male down in a parking lane", "bar patron"),
    stabbingPair: row("supine", "stabbing, one patient down outside a bar", "caller"),
    fall: row("supine", "24M, fall from a roof: approximately three storeys", "coworker"),
  },
};
