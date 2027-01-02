// verifyEmsDesk.mjs: the EMS room desk and where the report is written (W328). Pure: no browser.
// Rules in src/sim3d/call/emsDesk.js, the chart bonus in src/sim3d/call/careReport.js.
import { writePlace, writeBonus, writingSeconds, writePlaceLine, emsPieces, emsSeat, emsDeskCentre, WRITE_BONUS, WRITE_TIME_MULT, WRITE_PLACES } from "../sim3d/call/emsDesk.js";
import { chartScore } from "../sim3d/call/careReport.js";

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log("FAIL", msg); } };

ok(WRITE_PLACES.join(",") === "desk,cab,hallway", "the three writing places are the desk, the cab and the hallway");
ok(writePlace({ seatedAtDesk: true, inCab: true }) === "desk", "sitting at the desk wins over the cab");
ok(writePlace({ seatedAtDesk: false, inCab: true }) === "cab", "seated in the truck writes in the cab");
ok(writePlace({}) === "hallway", "on foot elsewhere writes in the hallway");

// The desk scores best, the cab a little, the hallway nothing.
ok(writeBonus("desk") === WRITE_BONUS.desk && writeBonus("desk") > writeBonus("cab") && writeBonus("cab") > writeBonus("hallway"), "the desk scores best, then the cab, then the hallway");
ok(writeBonus("hallway") === 0 && writeBonus("unknown") === 0, "the hallway and unknown places get no bonus");

// Writing is faster at the desk than the cab, and faster in the cab than the hallway.
const w = 200;
const tDesk = writingSeconds(w, "desk"), tCab = writingSeconds(w, "cab"), tHall = writingSeconds(w, "hallway");
ok(tDesk < tCab && tCab < tHall, "writing at the desk is fastest, the hallway slowest");
ok(WRITE_TIME_MULT.desk < WRITE_TIME_MULT.cab && WRITE_TIME_MULT.cab < WRITE_TIME_MULT.hallway, "the time multipliers order the same way");
ok(writingSeconds(0, "desk") === 0 && writingSeconds(100, "desk") < writingSeconds(200, "desk"), "longer text takes longer, nothing takes nothing");
ok(writePlaceLine("desk").includes("EMS room desk") && writePlaceLine("cab").includes("truck cab") && writePlaceLine("hallway").includes("hallway"), "each place has a review line");

// The existing chart audit score carries the writing bonus, with the same chart.
const review = { filed: true, missing: [], wrong: [], unsupported: [] };
ok(chartScore(review, "desk") === 100 && chartScore(review, "desk") >= chartScore(review, "hallway"), "a perfect chart is capped at 100");
const flawed = { filed: true, missing: ["allergies"], wrong: [], unsupported: [] };
const sDesk = chartScore(flawed, "desk"), sCab = chartScore(flawed, "cab"), sHall = chartScore(flawed, "hallway"), sNone = chartScore(flawed);
ok(sDesk > sCab && sCab > sHall && sHall === sNone, "the same chart scores best at the desk, then the cab, then the hallway");
ok(sDesk <= 100 && sHall < 100, "the desk bonus still respects the 100 cap and a flawed chart stays marked down");
ok(chartScore({ filed: false }, "desk") === 0, "an unfiled chart scores nothing, wherever it was written");

// Desk, chair, keyboard, login screen and paper forms are all pieces, and the seat is in front of the desk.
const at = { x: 2.7, z: 11.25 };
const pieces = emsPieces(at);
ok(pieces.length === 5, "the EMS room has five desk pieces");
const solid = pieces.filter((p) => p.solid);
ok(solid.length === 2, "the desk and chair are solid, the rest sit on top");
ok(pieces.some((p) => p.lift > 0 && p.h < 0.05 && p.color === "#D8DCE0"), "there is a keyboard on the desk");
ok(pieces.some((p) => p.lift > 0 && p.h > 0.2 && p.color === "#22313F"), "there is a login screen on the desk");
ok(pieces.some((p) => p.lift > 0 && p.h < 0.02 && p.color === "#F2F0E8"), "there are paper forms on the desk");
const seat = emsSeat(at), desk = emsDeskCentre(at);
ok(Math.abs(seat.z - desk.z) < 1.2 && seat.z < desk.z, "the chair sits in front of the desk on the corridor side");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
