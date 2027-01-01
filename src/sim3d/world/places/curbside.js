// curbside.js: the sidewalk in front of an apartment building in the city core, for the calls whose
// text puts the patient on a curb, against a fence or down on the pavement outdoors. Plain
// numbers, no Babylon (./placeScene.js draws it).
//
// One stretch of street, several calls: `key` picks who is where and what stands round them.
// Frame: registry.js streetFrame(). S is the curb's edge, the sidewalk the 2.5 m behind it.
//
// Dimensions: curb 0.15 m (world/units.js); picket fence 1.07 m (42 in) [A]; crowd barrier 2.3 by
// 1.1 m [A]; traffic cone 0.71 m (28 in, MUTCD 6F.64) [E]; pickup as world/streetRules.js; parking lane about 2.2 m.

const WALK = 2.5;
const SPOT = -6;        // m along the front: clear of the middle, where the ambulance pulls up
const GATE = 1.4;       // m: the opening in the fence, in the middle of the front
const SEAT_BACK = 0.3;  // m from the curb's edge back to the hips of someone sitting on it

/** The fence line: just behind the sidewalk. */
const fenceX = (S) => S - WALK - 0.06;
function fence(S, Z) {
  const len = Z - 0.4 - GATE / 2;
  return [1, -1].map((side) => ({ prop: "picketFence", x: fenceX(S), z: side * (GATE / 2 + len / 2), face: [1, 0], len, solid: { w: 0.1, d: len, h: 1.07 } }));
}

/** Sitting on the curb, feet in the gutter, facing the street; the crew are on the sidewalk. */
export function onCurb(S, extra = {}, props = []) {
  const x = S - SEAT_BACK, z = SPOT;
  return {
    patient: { x, z, face: [1, 0], posture: "floorSit", pose: "curbSit", ...extra },
    props,
    bystander: { x: S - 1.3, z: z - 1.0 },
    player: { x: S - 0.45, z: z + 1.5 },
    partner: { x: S - 1.5, z: z + 0.9 },
    monitor: { x: S - 1.0, z: z + 0.45 },
    bags: [{ x: S - 1.9, z: z + 1.8 }, { x: S - 1.3, z: z + 1.9 }, { x: S - 1.9, z: z + 0.2 }],
  };
}

/** Lying along the sidewalk, head the way `head` says (1 or -1 along z), the crew on the building side. */
export function onPavement(S, x, head, extra = {}, props = []) {
  const z = SPOT;
  return {
    patient: { x, z, face: [0, head], posture: "supine", ...extra },
    props,
    bystander: { x: S - 1.9, z: z - 1.5 },
    player: { x: x - 1.15, z: z + 0.5 },
    partner: { x: x - 1.0, z: z - 0.5 },
    monitor: { x: x - 0.7, z: z + 1.3 },
    bags: [{ x: x - 1.2, z: z + 1.5 }, { x: x - 0.9, z: z + 2.0 }, { x: x - 0.3, z: z + 1.9 }],
  };
}

const bottle = (x, z) => ({ prop: "waterBottle", x, z, face: [1, 0] });
const barrier = (S, z) => ({ prop: "crowdBarrier", x: S - 0.35, z, face: [1, 0], solid: { w: 0.5, d: 2.3, h: 1.1 } });

const SETUPS = {
  secondDegreeAVBlockTypeI: (S) => onCurb(S, {}, [bottle(S - 0.3, SPOT - 0.42)]),
  prematureVentricularContractions: (S) => onCurb(S, { holds: "chest" }, [{ prop: "shoulderBag", x: S - 0.35, z: SPOT - 0.55, face: [1, 0] }]),
  // The end of a race: barriers along the curb, a cone, a cup of water she was handed.
  hyponatremia: (S) => onCurb(S, { blanket: "foil" }, [
    barrier(S, SPOT - 2.5), barrier(S, SPOT + 3.6),
    { prop: "cone", x: S - 0.35, z: SPOT - 1.05, face: [1, 0] }, bottle(S - 0.35, SPOT - 0.5),
  ]),
  // Practice on a hot day: the team's pop-up canopy stands a few steps along, the only shade.
  heatStroke: (S) => ({
    ...onPavement(S, S - 0.85, 1, {}, [bottle(S - 0.4, SPOT + 0.7), { prop: "popUpCanopy", x: S - 1.7, z: SPOT - 3.4, face: [1, 0] }]),
    shade: { x: S - 1.3, z: SPOT - 3.4 },
  }),
  // Against the pickets, legs out across the sidewalk, the yard work left where it was.
  aorticStenosis(S) {
    const x = fenceX(S) + 0.24, z = SPOT;
    return {
      patient: { x, z, face: [1, 0], posture: "floorSit" },
      props: [{ prop: "leafRake", x: x + 0.45, z: z - 0.95, face: [1, 0.35] }, { prop: "leafBag", x: x + 0.15, z: z - 1.9, face: [1, 0] }],
      bystander: { x: fenceX(S) + 0.48, z: SPOT - 1.15, face: [-1, 0] },
      bystanderLean: { distance: 0.36, height: 1.04 },
      player: { x: x + 1.3, z: z + 1.0 },
      partner: { x: x + 0.4, z: z + 1.4 },
      monitor: { x: x + 0.55, z: z + 0.7 },
      bags: [{ x: x + 0.9, z: z + 1.9 }, { x: x + 0.3, z: z + 2.1 }, { x: x + 1.5, z: z + 1.9 }],
    };
  },
  // Beside the pickup, his back to it; the hood is up.
  accidentalHypothermia: (S) => onPavement(S, S - 0.6, -1, { pose: "curledLeft" }, [
    { prop: "stalledPickup", x: S + 1.15, z: SPOT - 0.4, face: [0, -1], road: true, solid: { w: 2, d: 5.6, h: 1.9 } },
  ]),
};

const street = (label) => ({ label, room: "street" });

export default {
  id: "curbside",
  name: "the sidewalk outside an apartment building",
  items: () => [],
  // Apartments set a little back from the sidewalk, on a street with a parking lane.
  building: { kind: "courtyard apartments", minW: 20, minD: 20, awayM: 450, curbMin: 3.9, curbMax: 4.2 },
  stage(X, Z, frame, key = "secondDegreeAVBlockTypeI") {
    const S = X + frame.curb, set = SETUPS[key](S);
    return { ...set, props: [...fence(S, Z), ...set.props] };
  },
  cases: {
    secondDegreeAVBlockTypeI: { room: "street", posture: "floorSit", complaint: "lightheaded after a long run", bystander: street("running club teammate") },
    prematureVentricularContractions: { room: "street", posture: "floorSit", complaint: "heart skipping beats", bystander: street("coworker") },
    hyponatremia: { room: "street", posture: "floorSit", complaint: "confused after a marathon", bystander: street("race volunteer") },
    heatStroke: { room: "street", posture: "supine", complaint: "collapsed at practice in the heat", bystander: street("teammate") },
    aorticStenosis: { room: "street", posture: "floorSit", complaint: "chest tightness, nearly passed out", bystander: street("neighbor") },
    accidentalHypothermia: { room: "street", posture: "bedLeft", complaint: "found down in the cold", bystander: street("neighbor") },
  },
};
