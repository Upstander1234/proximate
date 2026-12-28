// court.js: the basketball court and small paved yard beside a school in the city core, for the
// calls whose text puts the patient on a court, on bleachers, on a bench or against a wall outside.
// Plain numbers, no Babylon (./placeScene.js draws it, ./courtProps.js the props).
//
// Street frame (./registry.js): x = X is the school's side wall, with its door at z = 0, and the
// side yard runs out to the sidewalk of the side street. The school's front street is at -z, so
// the yard with the benches comes first and the court is behind it.
//
// Dimensions: half court 15.24 m (50 ft) wide with a high school key and three-point line, rim at
// 3.05 m [E: NFHS court]; here 11 m deep, as a 3x3 court is [E: FIBA 3x3]. Three-row bleachers
// 4.57 m (15 ft) long, rows 0.61 m apart, first seat 0.43 m [A]. Park bench 1.8 m, seat 0.45 m [A].
// Chain-link fence 3.05 m (10 ft) [A].
const COURT = { x: 8.1, z: 14, w: 11, d: 15.24 };            // x: out from the wall
const SEATS = { x: 8.6, z: 4.3, w: 4.57, d: 1.6 };           // the bleachers, facing the court
const BENCHES = [{ x: 8, z: -16.5, yaw: 0 }, { x: 8, z: -11.9, yaw: Math.PI }];
const PAVING = "#B4B0A7", ASPHALT = "#55585B", GREEN = "#4E7A45";
const DEEP = 15;                                             // wall to the back of the sidewalk
const PAD = 0.03;                                            // as registry.js PLACE_FLOOR: clear of the grass

function items(X, Z, frame, key) {
  const out = [];
  const add = (x, z, w, d, h, color, more = {}) => out.push({ x: X + x, z, w, d, h, color, lift: 0, yaw: 0, ...more });
  // The ground: a paved yard, and asphalt under and round the court.
  add(DEEP / 2, (-Z + 5.6) / 2, DEEP, Z + 5.6, PAD, PAVING, { walk: true, surface: "curb" });
  add(DEEP / 2, 14.1, DEEP, 17, PAD, ASPHALT, { walk: true, surface: "apron" });
  add(COURT.x, COURT.z, COURT.w, COURT.d, 0.009, null, { prop: "halfCourt", open: true });
  add(COURT.x + COURT.w / 2 + 0.65, COURT.z, 0.16, 0.16, 3.05, null, { prop: "hoop" });
  add(DEEP - 0.12, COURT.z, 0.06, 17, 3.05, null, { prop: "fence" });
  add(SEATS.x, SEATS.z, SEATS.w, SEATS.d, 1.05, null, { prop: "bleachers" });
  for (const b of BENCHES) add(b.x, b.z, 1.8, 0.6, 0.85, null, { prop: "parkBench", yaw: b.yaw });
  for (const z of [-19.3, -9.1]) add(12.6, z, 0.3, 0.3, 2.6, GREEN, { prop: "tree" });
  add(9.7, -18.4, 0.5, 0.5, 0.85, "#3A3F45", { model: "trashcan" });
  if (key === "minorSprain" || key === "hocmObstructive") add(11.6, 13.6, 0.24, 0.24, 0.24, null, { prop: "ball", open: true });
  return out;
}

/** People and gear given as [out from the wall, along it]. */
function spots(X, patient, [by, me, mate, mon, ...bags]) {
  const at = ([x, z]) => ({ x: X + x, z });
  return { patient: { ...patient, ...at(patient.at), ...(patient.pace ? { pace: at(patient.pace) } : {}) },
    bystander: at(by), player: at(me), partner: at(mate), monitor: at(mon), bags: bags.map(at) };
}

const STAGES = {
  // On the court, near the free-throw line.
  minorSprain: (X) => spots(X, { at: [8.6, 11.2], face: [0, -1], posture: "floorSit", holds: "ankle" },
    [[7.0, 12.5], [7.7, 9.5], [10.0, 10.3], [9.6, 11.7], [10.6, 9.4], [11.1, 11.3], [6.9, 10.7]]),
  // The front row of the bleachers.
  hocmObstructive: (X) => spots(X, { at: [SEATS.x, SEATS.z + 0.62], face: [0, 1], posture: "chairSit", seat: 0.43, holds: "chest" },
    [[10.4, 6.0], [8.9, 6.5], [7.3, 6.3], [9.5, 5.7], [10.2, 7.1], [6.8, 5.7], [8.0, 7.3]]),
  allergicReactionModerateCall: (X) => spots(X, { at: [8, -16.48], face: [0, 1], posture: "chairSit", seat: 0.45 },
    [[9.9, -15.5], [8.3, -14.8], [6.7, -15.1], [9.0, -15.7], [9.8, -14.4], [6.3, -16.2], [7.5, -14.1]]),
  // Back and forth between the two benches.
  frequentFlyerCannabis: (X) => spots(X, { at: [6.2, -14.2], face: [1, 0], pace: [11.4, -14.2], posture: "stand", holds: "wrist" },
    [[4.2, -15.9], [7.8, -14.6], [7.2, -13.0], [5.9, -13.1], [5.2, -12.6], [4.7, -13.6], [8.6, -13.3]]),
  // Against the school wall: one past the benches from the door, one nearer the front street.
  frequentFlyerIntoxicated: (X) => spots(X, { at: [0.27, -8], face: [1, 0], posture: "floorSit" },
    [[2.0, -5.7], [1.7, -8.9], [0.7, -9.7], [0.8, -6.9], [2.3, -7.1], [2.7, -8.2], [1.4, -10.2]]),
  openPneumothorax: (X) => spots(X, { at: [0.27, -16.5], face: [1, 0], posture: "floorSit" },
    [[1.0, -15.4], [1.6, -17.3], [0.6, -18.2], [1.8, -16.2], [2.3, -15.4], [2.7, -16.7], [1.5, -18.8]]),
};

const row = (posture, complaint, label, more = {}) => ({ room: "street", posture, complaint, bystander: { label, room: "street" }, ...more });

export default {
  id: "court",
  name: "School Basketball Court",
  items,
  // A school with a side yard about 15 m deep on a corner lot: the yard's street is not the one
  // its front wall is nearest to.
  building: { kind: "elementary", minW: 60, awayM: 310, curbMin: 17, curbMax: 19, anySide: true, shared: true },
  stage: (X, Z, frame, key) => (STAGES[key] ?? STAGES.minorSprain)(X),
  cases: {
    minorSprain: row("floorSit", "ankle injury playing basketball", "teammate"),
    hocmObstructive: row("chairSit", "chest tightness and lightheadedness during a game", "teammate", { painAt: "chest" }),
    allergicReactionModerateCall: row("chairSit", "hives and wheezing after a bee sting", "friend"),
    frequentFlyerIntoxicated: row("floorSit", "intoxicated, sitting against a wall", "friend"),
    openPneumothorax: row("floorSit", "stab wound to the chest", "bystander"),
    frequentFlyerCannabis: row("stand", "anxious, says his heart is racing", "onlooker"),
  },
};
