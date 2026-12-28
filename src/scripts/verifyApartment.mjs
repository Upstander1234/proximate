// verifyApartment.mjs: the walk-up the first call happens in (src/sim3d/world/walkUpPlan.js) and
// what the crew does inside it (src/sim3d/life/apartmentSearch.js), both sides of each rule: the
// flight is the one the stair chair's rules were written against and a flight that is not fails the
// same test, every room is reachable and a sealed one is not, clutter stands clear of the doorways
// it must and blocks the one it is meant to, a clue is found by searching and never before, the
// bathroom is too tight to work in until a piece of furniture is moved, the patient cannot be
// dragged out until it is, and the chair cannot be set down at the head of the stairs until the
// boxes and the swung-open door are out of its way.
import { createStairChair, pitchDeg, idealTilt, TRACK_TOL_DEG } from "../sim3d/equipment/stairChair.js";
import {
  walkUpPlan, RISE, RUN, RISERS_PER_FLIGHT, FLOOR_TO_FLOOR, CEILING, HEADROOM, STAIR_W, LANDING_D,
  MIN_W, MIN_D, WALK_R, STEP_OVER_H, DOOR_W, flightHeight, stairSurfaceAt, freeAt, reachable,
  connected, connectedNear, propRect, leafProps, floorY, stairColliders, SLAB_T, WALL_T, FLIGHT_RUN,
} from "../sim3d/world/walkUpPlan.js";
import { EYE_M } from "../sim3d/player/onFoot.js";
import { createApartmentSearch, CLUES, DRAG_PATH_R, SHOVE_ONE_KG, SHOVE_TWO_KG } from "../sim3d/life/apartmentSearch.js";
import { SCEN } from "../data/scenarios.js";
import { STAGING, CASES } from "../sim3d/call/scenario3d.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const X = 5.5, Z = 7;
const plan = walkUpPlan(X, Z, 3);
check("a footprint this size takes a walk-up", !!plan, `${X} x ${Z} m`);
if (!plan) { 
console.log(`${pass} passed, ${fail} failed`); process.exit(1); }
check("a footprint under the minimum does not", !walkUpPlan(MIN_W / 2 - 0.6, MIN_D / 2 - 0.6, 3), `min ${MIN_W.toFixed(2)} x ${MIN_D.toFixed(2)} m`);
check("nor does a single-storey building", !walkUpPlan(X, Z, 1));

// --- (a) the stairs are the flight the chair's rules model -------------------------------------
check("the plan's rise and run are the chair's own defaults",
  plan.stairs.rise === RISE && plan.stairs.run === RUN, `${RISE} / ${RUN} m`);
check("so a chair built with no arguments agrees with the plan's pitch",
  Math.abs(createStairChair().pitch - pitchDeg(plan.stairs.rise, plan.stairs.run)) < 1e-9,
  `${createStairChair().pitch.toFixed(2)} deg`);
check("and a chair told a different flight does not",
  Math.abs(createStairChair({ rise: 0.17, run: 0.28 }).pitch - pitchDeg(RISE, RUN)) > 3);
const pitch = pitchDeg(RISE, RUN);
check("its riser is within code and its pitch is one the chair's own suite calls legal",
  RISE <= 0.196 && pitch > 30 && pitch <= 37.8, `${pitch.toFixed(1)} deg`);
check("its tread is deliberately 4 mm under today's minimum, because this is an old walk-up",
  RUN < 0.254 && RUN >= 0.24, `${(RUN * 1000).toFixed(0)} mm vs IRC R311.7.5.2's 254 mm`);
check("it is wide enough and its landings are deep enough (IRC R311.7.1, R311.7.6)",
  STAIR_W >= 0.914 - 1e-9 && LANDING_D >= STAIR_W, `${STAIR_W} m wide, ${LANDING_D} m landing`);
check("no flight climbs more than the code's 3.84 m between landings (IRC R311.7.3)",
  RISE * RISERS_PER_FLIGHT <= 3.84, `${(RISE * RISERS_PER_FLIGHT).toFixed(2)} m`);
check("there is headroom over the flight below (IRC R311.7.2)", plan.hole.headroom >= HEADROOM, `${plan.hole.headroom.toFixed(2)} m`);
check("the storey height is exactly the two flights", Math.abs(FLOOR_TO_FLOOR - RISE * RISERS_PER_FLIGHT * 2) < 1e-9, `${FLOOR_TO_FLOOR.toFixed(2)} m`);

// The tread surface: a foot set on each flight is lifted the right amount, and the half landing is flat.
const fA = plan.flights.find((f) => f.id === "f0a");
// Feet come up a flight one tread at a time, so the surface is asked for from the step below.
const footOn = (f, u) => stairSurfaceAt(plan, f.xFoot + f.dir * u, (f.z0 + f.z1) / 2, f.base + flightHeight(Math.max(0, u - RUN)));
check("a foot a tread up the first flight stands one riser up", Math.abs(footOn(fA, RUN) - flightHeight(RUN)) < 1e-6, `${footOn(fA, RUN).toFixed(3)} m`);
check("the top of a flight is the full climb", Math.abs(footOn(fA, RUN * RISERS_PER_FLIGHT) - RISE * RISERS_PER_FLIGHT) < 1e-6);
check("the half landing between the flights is flat",
  Math.abs(stairSurfaceAt(plan, plan.half.x0 + 0.5, plan.half.z0 + 0.5, 0) - stairSurfaceAt(plan, plan.half.x0 + 0.5, plan.half.z1 - 0.5, 0)) < 1e-6);
check("the flights climb away from each other, so the core turns 180 degrees",
  plan.flights[0].dir === -plan.flights[1].dir && plan.flights[0].dir !== 0);

// The chair comes down this flight the way the rules say, and refuses it held wrong.
const ready = () => {
  const c = createStairChair({ rise: plan.stairs.rise, run: plan.stairs.run });
  c.unfold(); for (let t = 0; t < 3; t += 0.05) c.update(0.05, {});
  c.set("footrest", "down"); c.set("topHandle", "extended"); c.set("tracks", "deployed");
  for (let t = 0; t < 1.5; t += 0.05) c.update(0.05, {});
  c.seat({ massKg: 80, cons: "unresponsive" }); c.strap("chest", true); c.strap("legs", true); c.take();
  return c;
};
const descend = (tilt) => {
  const c = ready();
  for (let t = 0; t < 2; t += 0.05) c.update(0.05, { tilt, rate: 0 });
  const r = c.startDown(plan.stairs.stepsPerFlight, {});
  for (let t = 0; t < 40; t += 0.05) c.update(0.05, { tilt, rate: 0.5 });
  return { c, r };
};
const ideal = descend(idealTilt(pitch));
check("the chair tracks the whole flight of this plan without a jolt",
  ideal.r.ok && ideal.c.state.step === plan.stairs.stepsPerFlight && ideal.c.state.jolts === 0, `${plan.stairs.stepsPerFlight} steps`);
const badTilt = descend(idealTilt(pitch) - TRACK_TOL_DEG - 8);
check("held too upright on the same flight it drops at every nosing", badTilt.c.state.jolts >= 6, `jolts ${badTilt.c.state.jolts}`);

// --- the stair core and the unit are reachable ----------------------------------------------------
const walk = (floor, from, to) => connected(plan, floor, from, to, { r: WALK_R });
check("the street door reaches the foot of the stairs",
  walk(0, plan.rooms.entry, plan.rooms.stairFoot), `entry -> stairFoot`);
const upper = ["kitchen", "bathroom", "living", "nook", "bedroom", "closet"];
const unreachable = upper.filter((id) => !walk(plan.unitFloor, plan.rooms.landing, plan.rooms[id]));
check("every room in the unit is reachable from the landing", unreachable.length === 0, unreachable.length ? unreachable.join(", ") : upper.join(", "));
check("the neighbour's flat is not: its door is locked and its wall is solid",
  !walk(plan.unitFloor, plan.rooms.landing, { x: plan.rects.neighbor.x0 + 1, z: plan.rects.neighbor.z0 + 1 }));
const bathR = plan.rects.bathroom;
const sealed = { ...plan, walls: { ...plan.walls, [plan.unitFloor]: [...plan.walls[plan.unitFloor], { axis: "x", fixed: bathR.z0, a: bathR.x0, b: bathR.x1, gaps: [] }] } };
check("and a room whose doorway is walled up measures unreachable, so the test can fail",
  !connected(sealed, plan.unitFloor, plan.rooms.landing, plan.rooms.bathroom, { r: WALK_R }));

// --- (b) the clutter: real objects, in the way but not in a doorway that must stay clear ---------
check("the unit is furnished with real pieces, not an empty shell", plan.props.length >= 20, `${plan.props.length} pieces`);
const overlaps = [];
for (let i = 0; i < plan.props.length; i++) for (let j = i + 1; j < plan.props.length; j++) {
  const a = plan.props[i], b = plan.props[j];
  if ((a.floor ?? plan.unitFloor) !== (b.floor ?? plan.unitFloor)) continue;
  const ra = propRect(a), rb = propRect(b);
  const a0 = a.lift ?? 0, b0 = b.lift ?? 0;
  if (a0 + a.h <= b0 + 1e-9 || b0 + b.h <= a0 + 1e-9) continue;   // one is above the other
  if (ra.x0 < rb.x1 - 1e-9 && rb.x0 < ra.x1 - 1e-9 && ra.z0 < rb.z1 - 1e-9 && rb.z0 < ra.z1 - 1e-9) overlaps.push(`${a.id}/${b.id}`);
}
check("no two pieces stand in the same place", overlaps.length === 0, overlaps.join(" "));
check("some pieces hang on a wall over others, which is why that test checks height too",
  plan.props.some((q) => (q.lift ?? 0) > 1 && q.pass), plan.props.filter((q) => (q.lift ?? 0) > 1).map((q) => q.id).join(" "));
const inDoorway = plan.doors.filter((d) => d.locked !== true).filter((d) => {
  const half = (d.w ?? DOOR_W) / 2;
  const r = d.axis === "x" ? { x0: d.at - half, x1: d.at + half, z0: d.pos - 0.2, z1: d.pos + 0.2 }
    : { x0: d.pos - 0.2, x1: d.pos + 0.2, z0: d.at - half, z1: d.at + half };
  return plan.props.some((q) => { const p = propRect(q); return q.h > STEP_OVER_H && p.x0 < r.x1 && r.x0 < p.x1 && p.z0 < r.z1 && r.z0 < p.z1; });
}).map((d) => d.id);
check("nothing tall is standing in a doorway the crew has to walk through", inDoorway.length === 0, inDoorway.join(" "));
const tight = plan.props.filter((q) => (q.floor ?? plan.unitFloor) === plan.unitFloor && q.h > STEP_OVER_H && q.room === "living");
check("the living room is genuinely cluttered", tight.length >= 5, `${tight.length} tall pieces`);

// --- the search layer -----------------------------------------------------------------------------
const build = (scenarioKey = "od") => {
  const notes = [], recs = [];
  const a = createApartmentSearch({ plan, scenarioKey, note: (t) => notes.push(t), record: (k, e) => recs.push({ kind: k, ...e }), crew: () => 2 });
  return { a, notes, recs };
};

// --- (d) clues are found by looking and searching, and not before --------------------------------
{
  const { a, notes, recs } = build();
  const slots = Object.keys(CLUES.od);
  check("the scenario puts several clues in the room", slots.length >= 6, slots.join(", "));
  const orphan = slots.filter((s) => s !== "bathroomFloor" && !plan.props.some((q) => q.search?.slot === s));
  check("every clue sits on a piece that is actually in the plan", orphan.length === 0, orphan.join(" "));
  const empty = plan.props.filter((q) => q.search && !CLUES.od[q.search.slot]).map((q) => q.id);
  check("and some searchable pieces hold nothing, so searching is not a guaranteed hit", empty.length > 0, empty.join(" "));
  check("nothing is on the record before anyone looks", recs.length === 0 && a.found().length === 0);
  // Looking at a piece says what it looks like, once, with no prompt and no highlight.
  for (let t = 0; t < 1; t += 0.1) a.gaze("mirrorCab", 0.1);
  check("a long enough look at the cabinet tells you something", notes.length === 1, JSON.stringify(notes[0] ?? null));
  const before = notes.length;
  for (let t = 0; t < 1; t += 0.1) a.gaze("mirrorCab", 0.1);
  check("looking again does not repeat it", notes.length === before);
  check("a shut cabinet cannot be searched", !a.searchOk("mirrorCab").ok && /open|shut|closed/i.test(a.searchOk("mirrorCab").why), a.searchOk("mirrorCab").why);
  a.openPiece("mirrorCab");
  check("searching takes time: it is not on the record the instant it starts", a.search("mirrorCab").ok && recs.length === 0);
  for (let t = 0; t < 3; t += 0.1) a.update(0.1);
  const findings = recs.filter((r) => r.kind === "finding");
  check("once searched, the find reaches the call's record as a finding",
    findings.length === 1 && /^scene:/.test(findings[0].what), JSON.stringify(findings[0] ?? null));
  check("and the crew hear it said out loud", notes.some((n) => /oxycodone|bottle/i.test(n)));
  check("searching the same place twice adds nothing", !a.searchOk("mirrorCab").ok);
  check("a piece with nothing in it can be searched and yields nothing", (() => {
    const n0 = recs.length; a.search("tvStand"); for (let t = 0; t < 3; t += 0.1) a.update(0.1);
    return recs.length === n0;
  })());
}
{
  // The sharps and the time last seen: both are findings the handoff can only use once found.
  const { a, recs } = build();
  for (const id of ["counter", "coffeeTable"]) { a.openPiece(id); a.search(id); for (let t = 0; t < 3; t += 0.1) a.update(0.1); }
  check("a time last seen is only known once something that carries it is found",
    recs.some((r) => r.kind === "finding" && /lastSeen|seen/i.test(r.what)), recs.filter((r) => r.kind === "finding").map((r) => r.what).join(" "));
  const { a: b, recs: rb } = build();
  b.search("bathroomFloor"); for (let t = 0; t < 3; t += 0.1) b.update(0.1);
  check("the needle on the tile is recorded as a hazard as well as a finding",
    rb.some((r) => r.kind === "hazard") && rb.some((r) => r.kind === "finding"), rb.map((r) => r.kind).join(" "));
}
{
  const { a } = build();
  check("hands full means no searching", (() => {
    const busy = createApartmentSearch({ plan, scenarioKey: "od", crew: () => 2, handsFree: () => false });
    busy.openPiece("mirrorCab");
    return !busy.searchOk("mirrorCab").ok && /hand/i.test(busy.searchOk("mirrorCab").why);
  })(), a.searchOk("bathroomFloor").why || "");
}

// --- (d) furniture that must be moved, and the patient onto the floor -----------------------------
{
  const { a, notes } = build();
  check("the patient is on the bathroom floor where the scenario put them", a.patient.room === "bathroom", JSON.stringify(a.patient.local));
  check("the bathroom is too tight to work a code in", !a.roomToWork(), `${a.freeStations().length} free stations: ${a.freeStations().join(",")}`);
  check("he is not even lying flat: a 1.9 m adult does not fit between that toilet and that tub",
    !a.bodyFits(), `bathroom is ${(plan.rects.bathroom.x1 - plan.rects.bathroom.x0).toFixed(2)} x ${(plan.rects.bathroom.z1 - plan.rects.bathroom.z0).toFixed(2)} m`);
  check("nothing in there can be shoved out of the way either: it is all plumbed in",
    plan.props.filter((q) => q.room === "bathroom" && q.mass && q.h > STEP_OVER_H).length === 0,
    plan.props.filter((q) => q.room === "bathroom").map((q) => q.id).join(" "));
  const spots = a.workSpots();
  check("somewhere in the unit there is floor worth moving them to", spots.length > 0, spots.map((s) => s.room).join(", "));
  const to = spots.find((s) => s.room === "living") ?? spots[0];
  check("a dragged body needs a wider path than a walker", DRAG_PATH_R > WALK_R, `${DRAG_PATH_R} vs ${WALK_R} m`);
  const started = a.startDrag(to, plan.unitFloor, to.yaw);
  check("the crew can get them out of the bathroom to it", started.ok, started.why || "");
  check("it takes time, so the room is not instantly bigger", a.dragging && a.patient.room === "bathroom");
  for (let t = 0; t < 40; t += 0.1) a.update(0.1);
  check("and when they arrive there is room to work", a.roomToWork() && !a.dragging, `${a.freeStations().length} stations, said: ${JSON.stringify(notes.at(-1) ?? null)}`);
}
{
  // The same drag with the route blocked: a physical refusal, not a locked button.
  const { a } = build();
  const spot = a.workSpots()[0];
  const crate = a.piece("crate");
  const cx = crate.x, cz = crate.z;
  crate.x = plan.rooms.bathroom.x + 0.1; crate.z = plan.rooms.bathroom.z - 1.1;  // in the bathroom doorway
  const blocked = a.startDrag(spot, plan.unitFloor, spot.yaw);
  crate.x = cx; crate.z = cz;
  check("with something dumped in the doorway the drag is refused, with a reason", !blocked.ok && /mov|through|room/i.test(blocked.why), blocked.why);
  check("and once it is back where it was the same drag is allowed", a.startDrag(spot, plan.unitFloor, spot.yaw).ok);
}
{
  // Shoving a piece is work, and it measurably frees floor where a patient has to go.
  const { a } = build();
  const table = a.piece("coffeeTable"), couch = a.piece("couch");
  check("a coffee table is light enough for one person to shove", table.mass <= SHOVE_ONE_KG, `${table.mass} kg vs ${SHOVE_ONE_KG} kg`);
  check("a sofa bed is not, but two of them can move it", couch.mass > SHOVE_ONE_KG && couch.mass <= SHOVE_TWO_KG, `${couch.mass} kg`);
  check("one person trying it is told why it will not move", (() => {
    const solo = createApartmentSearch({ plan, scenarioKey: "od", crew: () => 1 });
    const r = solo.startShoveOk("couch");
    return !r.ok && /two|heav|own/i.test(r.why);
  })(), createApartmentSearch({ plan, scenarioKey: "od", crew: () => 1 }).startShoveOk("couch").why);
  // The patch of floor between the coffee table and the bathroom wall: the first place a crew
  // pulling someone out of that bathroom would put them down.
  const at = { x: table.x, z: table.z + 0.6 };
  const before = a.freeStations(at, 0, plan.unitFloor);
  check("with the table where it is, that floor will not take a resuscitation",
    !a.roomToWork(at, 0, plan.unitFloor) && before.length < 2, before.join(",") || "nothing clear");
  const x0 = table.x;
  a.startShove("coffeeTable");
  for (let t2 = 0; t2 < 4; t2 += 0.1) a.shove(0.1, 1, 0);
  a.endShove();
  check("the shove moves it for real, and takes seconds doing it", Math.abs(table.x - x0) > 0.8, `${x0.toFixed(2)} -> ${table.x.toFixed(2)} m`);
  const after = a.freeStations(at, 0, plan.unitFloor);
  check("and now there is floor beside the head to work from",
    a.roomToWork(at, 0, plan.unitFloor) && after.length > before.length, `${before.join(",") || "-"} -> ${after.join(",")}`);
  check("a piece cannot be shoved through a wall", (() => {
    const q = a.piece("tvStand"); const sx = q.x;
    a.startShove("tvStand");
    for (let t2 = 0; t2 < 8; t2 += 0.1) a.shove(0.1, 1, 0);
    a.endShove();
    return q.x + q.w / 2 <= plan.rects.unit.x1 + 1e-6 && q.x >= sx - 1e-6;
  })());
}

// --- (a) the landing: the boxes and the door that swings out onto it ------------------------------
{
  const { a } = build();
  const head = plan.rooms.stairHead, land = plan.rects.landing;
  const CHAIR_R = 0.33;    // [A] a folded stair chair stood on its wheels, 0.52 by 0.66 m
  const mine = (ps) => ps.filter((q) => (q.floor ?? plan.unitFloor) === plan.unitFloor);
  const open = mine([...a.props(), ...leafProps(plan, new Set(["apt2a"]))]);
  const shut = mine(a.props());
  // A chair has to be set down on the landing slab, not half over the shaft, so its whole footprint
  // must be clear of the stairwell as well as of the clutter.
  const chairStands = (x, z, props) => x - CHAIR_R >= land.x0 - 1e-9 && freeAt(plan, plan.unitFloor, x, z, CHAIR_R, props, STEP_OVER_H);
  const anyChairSpot = (props) => {
    for (let x = land.x0 + CHAIR_R; x <= land.x1 - CHAIR_R + 1e-9; x += 0.05)
      for (let z = land.z0 + CHAIR_R; z <= land.z1 - CHAIR_R + 1e-9; z += 0.05)
        if (chairStands(x, z, props)) return { x: +x.toFixed(2), z: +z.toFixed(2) };
    return null;
  };
  check("the apartment door swings out onto the landing, which is the whole problem with it",
    plan.doors.find((d) => d.id === "apt2a").opensOnto === "landing");
  check("while it stands open nobody gets between the stairs and the door",
    !connectedNear(plan, plan.unitFloor, head, { x: land.x1 - 0.35, z: -0.52 }, 0.25, { r: WALK_R, props: open, clears: STEP_OVER_H }),
    "0.44 m left round the leaf");
  check("shut it and the crew get through on foot",
    connectedNear(plan, plan.unitFloor, head, { x: land.x1 - 0.35, z: -0.52 }, 0.25, { r: WALK_R, props: shut, clears: STEP_OVER_H }));
  // The landing has room to park a chair at its far end, by the neighbour's door. What it has not
  // got, with the boxes where they are, is room to get the chair round them to the top of the flight.
  const chairToHead = (props) => connectedNear(plan, plan.unitFloor, { x: land.x1 - 0.35, z: -0.52 }, head, 0.3, { r: CHAIR_R, props, clears: STEP_OVER_H });
  check("there is somewhere to park a chair on the landing even with the boxes there",
    !!anyChairSpot(shut), JSON.stringify(anyChairSpot(shut)));
  check("but it cannot be got round them to the head of the flight",
    !chairToHead(shut), `boxes at ${a.piece("landingBoxes").x.toFixed(2)}, ${a.piece("landingBoxes").z.toFixed(2)}`);
  const boxes = a.piece("landingBoxes");
  const was = { x: boxes.x, z: boxes.z };
  boxes.x = plan.rooms.living.x; boxes.z = plan.rooms.living.z;      // carried inside, out of the way
  const spot = anyChairSpot(mine(a.props()));
  check("carry them into the flat and there is a place for it", !!spot, spot ? `${spot.x}, ${spot.z}` : "");
  check("and then a chair can be wheeled from the door to the head of the stairs", chairToHead(mine(a.props())));
  boxes.x = was.x; boxes.z = was.z;
  check("nudging them along the landing is not enough: they have to leave it", (() => {
    for (let x = land.x0 + 0.35; x <= land.x1 - 0.35 + 1e-9; x += 0.05) {
      const moved = mine(a.props()).map((q) => q.id === "landingBoxes" ? { ...q, x } : q);
      if (chairToHead(moved)) return false;
    }
    return true;
  })());
  check("the boxes are light enough for one person to carry", boxes.mass <= SHOVE_ONE_KG, `${boxes.mass} kg`);
  check("a walker can still squeeze past them to get to the door", connectedNear(plan, plan.unitFloor, head, { x: land.x1 - 0.35, z: -0.52 }, 0.25, { r: WALK_R, props: shut, clears: STEP_OVER_H }));
}

// --- carrying down: the chair has to reach the street --------------------------------------------
{
  const { a } = build();
  const boxes = a.piece("landingBoxes");
  boxes.x = plan.rooms.living.x; boxes.z = plan.rooms.living.z;
  check("the ground floor route from the stair foot out to the street takes a chair",
    connectedNear(plan, 0, plan.rooms.stairFoot, plan.rooms.entry, 0.3, { r: 0.33, props: a.props(), clears: STEP_OVER_H }));
  check("the stair head and the stair foot are a storey apart",
    Math.abs(floorY(plan.unitFloor) - floorY(0) - FLOOR_TO_FLOOR) < 1e-9, `${FLOOR_TO_FLOOR.toFixed(2)} m`);
  check("and the whole climb from the street to the unit is two flights a storey",
    plan.flights.filter((f) => f.floor === 0).length === plan.stairs.flightsPerFloor, `${plan.flights.length} flights in ${plan.storeys} storeys`);
}

// --- what the ring asks the search layer ----------------------------------------------------------
{
  const { a } = build();
  const spot = a.workSpots()[0];
  check("asking whether a drag would work does not start one",
    a.startDragOk(spot, plan.unitFloor, spot.yaw).ok && !a.dragging);
  check("and asking about nowhere is refused rather than thrown", !a.startDragOk(null).ok, a.startDragOk(null).why);
  check("a piece can be named in plain words", a.label("coffeeTable") === "coffee table", a.label("coffeeTable"));
  const entries = a.entriesFor("mirrorCab", plan.rooms.bathroom);
  check("a cabinet within reach offers opening it and going through it", entries.length === 2, entries.map((e) => e.id).join(" "));
  const far = a.entriesFor("mirrorCab", plan.rooms.bedroom);
  check("the same cabinet from the bedroom is out of reach", far.length === 1 && far[0].disabled(), far[0]?.reason ?? "");
  check("a fixed piece offers nothing to push", a.entriesFor("toilet", plan.rooms.bathroom).every((e) => !/push/.test(e.id)));
}

// --- the storeys above the call's own ------------------------------------------------------------
{
  const top = plan.storeys - 1;
  check("the stair keeps climbing past the call's floor", plan.flights.some((f) => f.floor >= plan.unitFloor), `${plan.flights.length} flights`);
  check("and there is floor to arrive on up there, not a hole", (plan.floors[top] ?? []).length > 0, `storey ${top}`);
  check("with a guard along the shaft on every landing",
    [...Array(plan.storeys - 1).keys()].slice(plan.unitFloor - 1).every((k) => plan.rails.some((r) => r.floor === k + 1)),
    plan.rails.map((r) => `floor ${r.floor}`).join(", "));
  check("both flats up there are locked, so the call cannot wander into one",
    plan.doors.filter((d) => d.floor === top).length === 2 && plan.doors.filter((d) => d.floor === top).every((d) => d.locked));
  check("and the call's own floor is not locked like them",
    plan.doors.some((d) => d.floor === plan.unitFloor && !d.locked && d.kind === "unit"));
}

// --- the walking surface agrees with the walker's reachability ------------------------------------
{
  const r = reachable(plan, plan.unitFloor, plan.rooms.landing, { r: WALK_R });
  check("the reachable floor of the unit is a real area, not a corridor of cells", r.cells.size > 1000, `${r.cells.size} cells of 0.05 m`);
  check("a walker standing in the middle of the couch is not on free floor",
    !freeAt(plan, plan.unitFloor, plan.props.find((q) => q.id === "couch").x, plan.props.find((q) => q.id === "couch").z, WALK_R));
}

// --- the footprints the maps actually hand it ------------------------------------------------------
// The suite above measures one size. The city picks whichever house is about the right distance from
// the station, so the plan has to hold up on that footprint too, and on the test map's.
for (const [name, w, d] of [["the city's own address", 13.4, 14.7], ["the test map's address", 11, 14]]) {
  const q2 = walkUpPlan(w / 2, d / 2, 3);
  check(`${name} takes a walk-up`, !!q2, `${w} x ${d} m`);
  if (!q2) continue;
  const a2 = createApartmentSearch({ plan: q2, scenarioKey: "od", crew: () => 2 });
  const bad = ["kitchen", "bathroom", "living", "nook", "bedroom", "closet"]
    .filter((id) => !connected(q2, q2.unitFloor, q2.rooms.landing, q2.rooms[id], { r: WALK_R }));
  check(`${name}: every room in the flat is reachable`, bad.length === 0, bad.join(", "));
  check(`${name}: the stair is still the chair's own flight`, q2.stairs.rise === RISE && q2.stairs.run === RUN);
  check(`${name}: the bathroom is still too tight to work in`, !a2.roomToWork());
  const sp = a2.workSpots();
  check(`${name}: there is still somewhere to move him to`, sp.length > 0, sp.map((s) => s.room).join(", "));
  check(`${name}: and he can be got there`, a2.startDragOk(sp[0], q2.unitFloor, sp[0].yaw).ok,
    a2.startDragOk(sp[0], q2.unitFloor, sp[0].yaw).why ?? "");
  const over2 = [];
  for (let i = 0; i < q2.props.length; i++) for (let j = i + 1; j < q2.props.length; j++) {
    const x = q2.props[i], y = q2.props[j];
    if ((x.floor ?? q2.unitFloor) !== (y.floor ?? q2.unitFloor)) continue;
    const xa = x.lift ?? 0, ya = y.lift ?? 0;
    if (xa + x.h <= ya + 1e-9 || ya + y.h <= xa + 1e-9) continue;
    const rx = propRect(x), ry = propRect(y);
    if (rx.x0 < ry.x1 - 1e-9 && ry.x0 < rx.x1 - 1e-9 && rx.z0 < ry.z1 - 1e-9 && ry.z0 < rx.z1 - 1e-9) over2.push(`${x.id}/${y.id}`);
  }
  check(`${name}: no two pieces stand in the same place`, over2.length === 0, over2.join(" "));
}

// ---- a body can actually get up it ----------------------------------------------------------
// The bug this was written for: the face under a half landing was built for EVERY landing, as a box
// filling the landing's whole footprint. Above the lowest landing there is no floor below it, only
// the shaft and the flight people climb, so that box walled off the landing and the top of the
// flight beneath it from the chest up and the player was stopped 0.25 m short of the first landing.
// Nothing measured a body against the stair, only feet against the treads, so nothing caught it.
//
// The body is the on-foot player's own collider: Babylon gives the camera an ellipsoid of radius
// 0.25 centred ON the camera, so it reaches from EYE_M/2 above the feet to EYE_M + EYE_M/2. The legs
// are not collided at all, which is why a stringer only starts where the walking line beside it
// passes knee height.
console.log("\n[A BODY ON THE STAIRS]");
{
  const R = 0.25, HALF_H = EYE_M / 2;
  // Everything solid the player can meet in the shaft: the stair's own pieces, the slab at every
  // storey with the hole cut out of it, and the walls with their door gaps left open.
  const solids = stairColliders(plan).map((c) => ({ ...c, name: c.kind }));
  const ring = (h) => h ? [[-plan.X, plan.X, -plan.Z, h.z0], [-plan.X, plan.X, h.z1, plan.Z],
    [-plan.X, h.x0, h.z0, h.z1], [h.x1, plan.X, h.z0, h.z1]] : [[-plan.X, plan.X, -plan.Z, plan.Z]];
  for (let k = 1; k < plan.storeys; k++) for (const [x0, x1, z0, z1] of ring(plan.hole))
    solids.push({ name: "slab", x0, x1, z0, z1, y0: k * FLOOR_TO_FLOOR - SLAB_T, y1: k * FLOOR_TO_FLOOR });
  for (let fl = 0; fl < plan.storeys; fl++) for (const w of (plan.walls[fl] ?? [])) {
    const t = (w.thick ?? WALL_T) / 2, y0 = fl * FLOOR_TO_FLOOR, y1 = y0 + CEILING;
    let cur = w.a; const segs = [];
    for (const [g0, g1] of (w.gaps ?? []).slice().sort((m, n) => m[0] - n[0])) { if (g0 > cur) segs.push([cur, g0]); cur = Math.max(cur, g1); }
    if (cur < w.b) segs.push([cur, w.b]);
    for (const [s0, s1] of segs) solids.push(w.axis === "x"
      ? { name: "wall", x0: s0, x1: s1, z0: w.fixed - t, z1: w.fixed + t, y0, y1 }
      : { name: "wall", x0: w.fixed - t, x1: w.fixed + t, z0: s0, z1: s1, y0, y1 });
  }
  const caught = (x, z, feet) => {
    const b0 = feet + EYE_M - HALF_H, b1 = feet + EYE_M + HALF_H;
    return solids.filter((o) => x + R > o.x0 && x - R < o.x1 && z + R > o.z0 && z - R < o.z1 && b1 > o.y0 && b0 < o.y1);
  };
  // The climb: up each flight on its centre line, across the half landing between them.
  const mid = (f) => (f.z0 + f.z1) / 2;
  const climb = [];
  for (let i = 0; i < plan.flights.length; i++) {
    const f = plan.flights[i];
    for (let u = 0; u <= FLIGHT_RUN + 1e-9; u += 0.05) climb.push([f.xFoot + f.dir * u, mid(f), f.base + flightHeight(u)]);
    const next = plan.flights[i + 1];
    if (!next) continue;
    const y = f.base + RISE * RISERS_PER_FLIGHT;
    const lx = (plan.half.x0 + plan.half.x1) / 2;
    const [za, zb] = mid(f) < mid(next) ? [mid(f), mid(next)] : [mid(next), mid(f)];
    for (let z = za; z <= zb + 1e-9; z += 0.05) climb.push([lx, z, y]);
  }
  const blocked = climb.filter(([x, z, y]) => caught(x, z, y).length > 0);
  check("a body the player's own size gets from the street door to the top flight",
    blocked.length === 0,
    blocked.length ? `${blocked.length} of ${climb.length} stopped, first at x ${blocked[0][0].toFixed(2)} by ${[...new Set(caught(...blocked[0]).map((o) => o.name))].join(",")}`
      : `${climb.length} points clear`);
  // And the face that IS built still does its job: a walker on the ground floor cannot get under
  // the lowest landing, which is the only one with floor beneath it.
  const under = caught((plan.half.x0 + plan.half.x1) / 2, 0, 0);
  check("but cannot walk in under the lowest landing", under.some((o) => o.name === "halfFace"),
    under.map((o) => o.name).join(",") || "nothing solid there");
  check("and only the landing with floor under it has a face",
    stairColliders(plan).filter((c) => c.kind === "halfFace").length === 1,
    `${stairColliders(plan).filter((c) => c.kind === "halfFace").length} of ${plan.storeys - 1} landings`);
  // The flight is wide enough for that body between its two stringers.
  const f0 = plan.flights[0];
  check("and the flight is wide enough to walk up between the stringers",
    f0.z1 - f0.z0 - 2 * R > 0.3, `${(f0.z1 - f0.z0 - 2 * R).toFixed(2)} m of free width`);
}

// ---------------------------------------------------------------------------
// The clue tables for the calls the house stages. Until these existed a player could open every
// cabinet and drawer on fourteen of the fifteen calls and find nothing, with the search, the props
// and the clue reading all built. Each check below is a trap somebody would otherwise fall into
// once, quietly.
{
  const slots = new Set(Object.values(walkUpPlan({ floors: 3 }).props ?? {})
    .map((pc) => pc?.search?.slot).filter(Boolean));
  // Slots whose prop rules a kind out. A medication clue on the coffee table would put a bent spoon
  // and a lighter in front of the player, which is a different story than the text is telling, and
  // the syringe on the bathroom floor is the same. Only these two are listed: a pill bottle or a
  // blister card can belong to either story, which is why the overdose call's own blister card in
  // the bin is paraphernalia and not a prescription, and a check that called that a clash was
  // wrong about the props rather than about the clue.
  const PROP_PARAPHERNALIA = new Set(["coffeeTable", "bathroomFloor"]);
  // The kinds the clue layer uses. A row with a kind outside this set is a typo: it reaches the
  // record and the chart draft as a finding like any other, so nothing breaks loudly, and the
  // reading that sorts clues by kind quietly never sees it.
  // The scene asks the search which row this call has for a slot, to decide whether a clue prop
  // belongs in this call at all (world/walkUpPropModels.js clueShows).
  {
    const { a: d } = build("od");
    check("the search can be asked what this call holds in a place",
      d.clueAt("mirrorCabinet")?.what === "medications", JSON.stringify(d.clueAt("mirrorCabinet")));
    check("and says nothing for a place this call holds nothing in",
      d.clueAt("crate") === null && d.clueAt("nowhere") === null);
    const { a: other } = build("hyperkalemiaMissedDialysis");
    check("it is this call's own row, not the overdose call's",
      other.clueAt("kitchenCabinet")?.what === "medications" && other.clueAt("coffeeTable") === null,
      JSON.stringify(other.clueAt("kitchenCabinet")));
  }
  const KINDS = new Set(["medications", "paraphernalia", "lastSeen", "treatment", null]);

  let badSlot = [], badKind = [], propClash = [], noMiss = [];
  for (const [key, rows] of Object.entries(CLUES)) {
    for (const [slot, clue] of Object.entries(rows)) {
      if (slot !== "bathroomFloor" && !slots.has(slot)) badSlot.push(`${key}.${slot}`);
      if (!KINDS.has(clue.what ?? null)) badKind.push(`${key}.${slot}=${clue.what}`);
      if (PROP_PARAPHERNALIA.has(slot) && clue.what && clue.what !== "paraphernalia")
        propClash.push(`${key}.${slot}: ${clue.what} where the props are drug paraphernalia`);
      if (!clue.text) badKind.push(`${key}.${slot} has no words`);
    }
    // A search that always turns something up teaches the player to search everything once and
    // stop reading. Every call keeps at least one slot that holds nothing.
    if (!Object.values(rows).some((c) => (c.what ?? null) === null)) noMiss.push(key);
  }
  check("every clue sits in a slot the house can search", badSlot.length === 0, badSlot.join(","));
  check("every clue is one of the kinds the clue layer uses", badKind.length === 0, badKind.join(","));
  check("no clue contradicts the prop its slot already shows", propClash.length === 0, propClash.join("; "));
  check("every call has somewhere that holds nothing", noMiss.length === 0, noMiss.join(","));
  check("the calls the house stages have clues", Object.keys(CLUES).length >= 5,
    Object.keys(CLUES).join(","));
  // Nothing here states a vital or a diagnosis: those belong to the engine and to the player.
  const said = Object.values(CLUES).flatMap((r) => Object.values(r)).map((c) => c.text ?? "").join(" ");
  // The tables are data, so the checks above are about the data. This one drives the real search on
  // one of the new calls, because a table nothing reaches is the same as no table.
  {
    const { a: dial, recs } = build("hyperkalemiaMissedDialysis");
    const piece = dial.props().find((pc) => pc?.search?.slot === "kitchenCabinet");
    check("a new call's cupboard holds its own clue", !!piece, piece ? piece.id : "no cupboard in the plan");
    if (piece) {
      dial.openPiece(piece.id);
      dial.search(piece.id, 0);
      dial.update(60, {});
      const found = dial.found().map((f) => f.what ?? "none");
      const said = recs.filter((r) => r.kind === "finding").map((r) => r.text ?? "").join(" ");
      check("searching it turns up the salt substitute", /potassium chloride/i.test(said), found.join(","));
      check("and it is recorded as a scene finding the report can read",
        recs.some((r) => r.kind === "finding" && /^scene:/.test(String(r.what ?? ""))));
    }
  }

  // Counted against the calls the house actually stages, not against the table's own length: a row
  // filed under a key no scenario uses is dead, and would otherwise pad the count that says how
  // furnished the house is.
  const staged = Object.keys(CLUES).filter((k) => k in STAGING);
  // Medical Education Mode runs every written case in this flat, not only the hand-staged ones.
  const stray = Object.keys(CLUES).filter((k) => !CASES.includes(k));
  check("every clue row names a case the house actually runs", stray.length === 0, stray.join(","));
  check("most of the calls the house stages now have something to find",
    staged.length >= 10, `${staged.length} of ${Object.keys(STAGING).length}`);

  // Sharps. Every one of them is a kind the call can name, and the ones that go with insulin are
  // only in the homes of patients whose own scenario says they take it.
  {
    const sharp = Object.entries(CLUES).flatMap(([k, rows]) => Object.entries(rows).filter(([, c]) => c.sharps).map(([slot, c]) => ({ k, slot, c })));
    check("more than one place in the overdose flat can stick a hand", sharp.filter((q) => q.k === "od").length >= 3,
      sharp.map((q) => `${q.k}.${q.slot}`).join(","));
    check("each names a sharp the call knows", sharp.every((q) => [undefined, "penNeedle", "lancet", "glass"].includes(q.c.sharp)));
    const insulin = sharp.filter((q) => /insulin|pen needle|lancet/i.test(q.c.text));
    const said = (k) => { const S = SCEN[k]; return [S.bystanders, ...S.dispatch, S.impression, S.title].join(" "); };
    check("insulin sharps only where the scenario itself says insulin or diabetic",
      insulin.length >= 3 && insulin.every((q) => /insulin|diabetic/i.test(said(q.k))), insulin.map((q) => q.k).join(","));
    check("no call without a story for one has a sharp in it", ["chronicBackPain", "covidPneumonia", "respArrest"].every((k) => !sharp.some((q) => q.k === k)));
    const { a: bed, recs } = build("od");
    bed.search("mattress"); bed.update(60, {});
    check("going through the bed turns up the needles in it", recs.some((r) => r.kind === "hazard" && /syringes/.test(r.text ?? "")));
  }

  // The backpack shows an inhaler AND a folded paper, both, whatever the row says. So a row there
  // only belongs to a call whose own story can account for an inhaler.
  const packs = Object.entries(CLUES).filter(([, rows]) => rows.backpack).map(([k]) => k);
  check("only a call that can account for an inhaler puts anything in the backpack",
    packs.every((k) => k === "od" || k === "copdExacerbationCall"), packs.join(","));

  // The one row that is deliberately at odds with what the patient says about herself. She tells
  // the crew "no medications"; the drawer has a bottle dispensed five months ago and nearly full.
  // Checked by driving the real search, so an edit that quietly resolves the disagreement trips it.
  {
    const { a: thy, recs } = build("hypothyroidSluggish");
    const drawer = thy.props().find((pc) => pc?.search?.slot === "dresser");
    check("the sluggish call has a drawer to go through", !!drawer, drawer ? drawer.id : "none");
    if (drawer) {
      thy.openPiece(drawer.id);
      thy.search(drawer.id, 0);
      thy.update(60, {});
      const said = recs.filter((r) => r.kind === "finding").map((r) => r.text ?? "").join(" ");
      check("and what is in it is at odds with her own account of her medicines",
        /levothyroxine/i.test(said) && /nearly full/i.test(said), said || "nothing recorded");
      check("recorded as a scene finding, so the handoff can carry it",
        recs.some((r) => r.kind === "finding" && String(r.what ?? "") === "scene:medications"),
        recs.filter((r) => r.kind === "finding").map((r) => r.what).join(","));
    }
  }

  // A device the patient is using at home is its own kind, and two more calls have one now.
  {
    const treat = Object.entries(CLUES).filter(([k]) => k in STAGING)
      .filter(([, rows]) => Object.values(rows).some((c) => c.what === "treatment")).map(([k]) => k);
    check("more than one call has something at home the hospital will ask about",
      treat.length >= 3, treat.join(","));
    const { a: cov, recs } = build("covidPneumonia");
    const crate = cov.props().find((pc) => pc?.search?.slot === "crate");
    if (crate) {
      cov.openPiece(crate.id);
      cov.search(crate.id, 0);
      cov.update(60, {});
      check("and searching for it turns up the oximeter her son used",
        recs.some((r) => r.kind === "finding" && /oximeter/i.test(r.text ?? "")),
        recs.filter((r) => r.kind === "finding").map((r) => r.text).join(" | ") || "nothing");
    } else {
      check("the house has a crate to search", false, "no crate in the plan");
    }
  }

  check("no clue reads out a vital sign", !/\b\d{2,3}\s?(?:over|\/)\s?\d{2,3}\b|\bspo2|\bsats? of\b|%/i.test(said),
    (said.match(/\b\d{2,3}\s?(?:over|\/)\s?\d{2,3}\b|%/i) ?? [""])[0]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
