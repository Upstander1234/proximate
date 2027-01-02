// verifyRoadShield.mjs: road-scene parking, wheels turned away and hi-vis vest (call/roadShield.js),
// scored in the existing scene-safety review (shift/shiftScore.js), plus the 3D and call wiring.
// node src/scripts/verifyRoadShield.mjs
import { readFileSync } from "node:fs";
import { isRoadPlace, roadHazard, createRoadShield, wheelSteerFor, POSITIONS, HAZARD_START,
  ALL_SAFE_HAZARD, SHIELD_RELIEF, WHEELS_RELIEF, VEST_RELIEF } from "../sim3d/call/roadShield.js";
import { rateCall, ROAD_SAFETY_COST } from "../sim3d/shift/shiftScore.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

// ---- road places ---------------------------------------------------------------------------------
check("the street places are road scenes", isRoadPlace("roadside") && isRoadPlace("curbside"));
check("a flat, office or null is not a road scene", !isRoadPlace("apartment") && !isRoadPlace("office") && !isRoadPlace(null));

// ---- the hazard rule -----------------------------------------------------------------------------
const none = roadHazard({});
check("nothing in place is the full hazard and names all three misses",
  near(none.hazard, HAZARD_START) && none.missing.map((m) => m.id).join() === "position,wheels,vest" && !none.settled);
const all = roadHazard({ position: "shield", wheelsTurned: true, vestOn: true });
check("shielding, wheels turned and vest on leave a quarter of the hazard", near(all.hazard, ALL_SAFE_HAZARD) && near(ALL_SAFE_HAZARD, 0.25) && all.settled && all.missing.length === 0);
check("the three reliefs add up to the starting hazard", near(SHIELD_RELIEF + WHEELS_RELIEF + VEST_RELIEF, HAZARD_START - ALL_SAFE_HAZARD));
const shieldOnly = roadHazard({ position: "shield" });
check("parking to shield alone reduces the hazard and still names wheels and vest",
  shieldOnly.hazard < HAZARD_START && near(shieldOnly.hazard, 1 - SHIELD_RELIEF) && shieldOnly.missing.map((m) => m.id).join() === "wheels,vest");
const kerb = roadHazard({ position: "kerb", wheelsTurned: true, vestOn: true });
check("parking tight to the kerb does not shield the patient", kerb.hazard > all.hazard && kerb.missing.some((m) => m.id === "position") && !kerb.shielded);
{
  let mono = true;
  for (const position of [null, "clear", "kerb"]) {
    const bare = roadHazard({ position });
    const withWheels = roadHazard({ position, wheelsTurned: true });
    const withBoth = roadHazard({ position, wheelsTurned: true, vestOn: true });
    if (!(withBoth.hazard < withWheels.hazard && withWheels.hazard < bare.hazard)) mono = false;
  }
  check("each extra item in place lowers the hazard", mono);
}
// Every pair of levers is two-sided: fires when it should, silent when it should not.
{
  const noVest = roadHazard({ position: "shield", walls: true, wheelsTurned: true, vestOn: false });
  check("missing the vest is named when the other two are in place", noVest.missing.map((m) => m.id).join() === "vest");
  const noWheels = roadHazard({ position: "shield", wheelsTurned: false, vestOn: true });
  check("missing the wheels is named when the other two are in place", noWheels.missing.map((m) => m.id).join() === "wheels");
}

// ---- the stateful rule and its record ------------------------------------------------------------
{
  const notes = [], records = [];
  let t = 5;
  const off = createRoadShield({ road: false, now: () => t, note: (x) => notes.push(x), record: (k, x) => records.push({ t, kind: k, ...x }) });
  check("a call off a road refuses every road action", off.park("shield").ok === false && off.putOnVest().ok === false && off.turnWheels().ok === false);
  check("a call off a road has no review to score", off.finalize().applies === false && records.length === 0);

  const rs = createRoadShield({ road: true, now: () => t, note: (x) => notes.push(x), record: (k, x) => records.push({ t, kind: k, ...x }) });
  check("wheels cannot be turned before the rig is parked", rs.turnWheels().ok === false && rs.state.wheelsTurned === false);
  check("a made-up parking position is refused", rs.park("sidewalk").ok === false && rs.state.parked === false);
  const parked = rs.park("shield");
  check("parking to shield is accepted and recorded", parked.ok && parked.shielded && rs.state.position === "shield" && records.some((r) => r.action === "park" && r.position === "shield"));
  check("the parking choices are clear labels", Object.values(POSITIONS).every((p) => p.id && /park/i.test(p.label)));
  check("wheel steer away is -1 when shielding and +1 clear of the scene", wheelSteerFor("shield") === -1 && wheelSteerFor("kerb") === -1 && wheelSteerFor("clear") === 1);
  const wheels = rs.turnWheels();
  check("turning the wheels away is accepted, steered away and recorded", wheels.ok && wheels.steer === -1 && rs.state.wheelsTurned && rs.wheelSteer === -1 && records.some((r) => r.action === "wheels"));
  check("turning the wheels twice is refused", rs.turnWheels().ok === false);
  const vest = rs.putOnVest();
  check("the hi-vis vest goes on and is recorded", vest.ok && rs.state.vestOn && records.some((r) => r.action === "vest"));
  check("putting the vest on twice is refused", rs.putOnVest().ok === false);
  const rev = rs.review();
  check("the completed road scene is settled with the lowest hazard", rev.applies && rev.settled && near(rev.hazard, ALL_SAFE_HAZARD) && rev.missing.length === 0);
  t = 99;
  const fin = rs.finalize();
  check("a clean road scene adds no missed record", fin.settled && !records.some((r) => r.action === "missed"));
  check("every action was noted and recorded", notes.length >= 4 && records.length === 3
    && records.map((r) => r.action).join() === "park,wheels,vest");
}
{
  const notes = [], records = [];
  const rs = createRoadShield({ road: true, now: () => 1, note: (x) => notes.push(x), record: (k, x) => records.push({ kind: k, ...x }) });
  rs.park("clear");
  rs.putOnVest();
  const fin = rs.finalize();
  const missed = records.filter((r) => r.action === "missed");
  check("missing the shield and the wheels stays on the call record", !fin.settled && fin.missing.map((m) => m.id).join() === "position,wheels" && missed.length === 1 && missed[0].missing.join() === "position,wheels");
  check("the missed record text is plain and has no em dash", /Road scene:/.test(missed[0].text) && !missed[0].text.includes("\u2014"));
  rs.finalize();
  check("finalize records the miss only once", records.filter((r) => r.action === "missed").length === 1);
}

// ---- the existing scene-safety score sees it -----------------------------------------------------
{
  const stable = { hr: 88, sbp: 128, spo2: 97, rr: 16, rhythm: "sinus" };
  const call = (o = {}) => ({ scen: "od", title: "Maria Lopez", complaint: "found unresponsive", kind: "ems", impression: "opioid", correct: true,
    died: false, vitals: stable, measured: ["pr", "bp", "spo2"], handoff: true, findings: 4, treatments: ["naloxone"],
    radio: { score: 100, via: "typed" }, chart: { score: 100 }, ...o });
  const clean = rateCall(call());
  const safe = rateCall(call({ sceneSafety: { applies: true, hazard: ALL_SAFE_HAZARD, missing: [] } }));
  const missOne = rateCall(call({ sceneSafety: { applies: true, hazard: 0.65, missing: [{ id: "wheels", text: "" }] } }));
  const missAll = rateCall(call({ sceneSafety: { applies: true, hazard: 0.85, missing: [{ id: "position" }, { id: "wheels" }, { id: "vest" }] } }));
  const off = rateCall(call({ sceneSafety: { applies: false, missing: [] } }));
  check("a road scene with everything in place keeps full care points", safe.practice === clean.practice && safe.gaps.length === 0);
  check("one missing road item costs care points", missOne.practice === clean.practice - ROAD_SAFETY_COST && missOne.gaps.includes("the front wheels were not turned away from traffic"));
  check("all three missing cost three times as much and name each gap", missAll.practice === clean.practice - 3 * ROAD_SAFETY_COST
    && missAll.gaps.includes("the parked rig did not shield the patient on the road") && missAll.gaps.includes("no hi-vis vest on at the road scene"));
  check("a call off a road and an old result without the review are not marked down", off.practice === clean.practice && off.gaps.length === 0);
  check("the patient stays as stable either way", missAll.stab === clean.stab);
  check("scene safety never pushes care below zero", rateCall(call({ sceneSafety: { applies: true, missing: Array(50).fill({ id: "vest" }) } })).practice >= 0);
}

// ---- wiring --------------------------------------------------------------------------------------
{
  const callSrc = read("../sim3d/game/call3d.js");
  check("the call creates the road shield rule and the 3D wheel steer and vest",
    callSrc.includes("createRoadShield") && callSrc.includes("isRoadPlace") && callSrc.includes("roadShield.park(")
    && callSrc.includes("Turn the front wheels away from traffic") && callSrc.includes("Put on the hi-vis vest")
    && callSrc.includes("veh.input.steer = roadShield.wheelSteer") && callSrc.includes("third.setVest("));
  check("the call result carries the scene safety review", /sceneSafety: roadSafety/.test(callSrc) && /roadShield\.finalize\(\)/.test(callSrc));
  const thirdSrc = read("../sim3d/player/thirdPerson.js");
  check("the player model draws a hi-vis vest when setVest is on", thirdSrc.includes("hi_vis_vest_cloth") && thirdSrc.includes("setVest(on)"));
  const reviewSrc = read("../sim3d/call/review.js");
  check("the call review prints the road safety record", /case "sceneSafety":/.test(reviewSrc));
  const scoreSrc = read("../sim3d/shift/shiftScore.js");
  check("the shift score reads sceneSafety", scoreSrc.includes("r.sceneSafety") && scoreSrc.includes("ROAD_SAFETY_COST"));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
