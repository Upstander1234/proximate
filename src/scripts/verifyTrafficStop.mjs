// verifyTrafficStop.mjs: officer-initiated traffic and pedestrian stops, the records check, the
// outcomes, the flee handoff and save/restore.
// Plain node, pure modules only: gameMap, the dispatch core, the police stop module and the
// dispatcher view. Its relative import graph reaches no protected physiology module.
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { reportedText } from "../dispatch/ui/view.js";
import { PATROL_FIELD_WORDS } from "../dispatch/police/patrolTypes.js";
import { attachTrafficStops, createStop, drawVehicle, recordsCheck, outcomeFor, STOP_REASONS, MAX_ACTIVE } from "../dispatch/police/trafficStop.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name}${extra ? ` (${extra})` : ""}`); } };

const map = gameMap();
const ADDR = map.callAddress;
const PLATE_LETTERS = "ABCDEFGHJKLMNPRSTUVWXYZ";
const REG = ["valid", "expired", "suspended"], LIC = ["valid", "expired", "suspended", "none"], WAR = ["none", "misdemeanor", "felony"];
const OFF = ["violentFelony", "stolenVehicle", "felonyWarrant", "impairedDriving", "recklessDriving", "misdemeanorWarrant", "investigation", "minorTraffic"];

// 1. Vehicles.
const v1 = drawVehicle(mulberry32(5)), v2 = drawVehicle(mulberry32(5));
check("drawVehicle is deterministic", JSON.stringify(v1) === JSON.stringify(v2));
check("vehicle has body, color, description and plate", !!v1.body && !!v1.color && v1.description === `${v1.color} ${v1.body}` && /^\d[A-Z]{3}\d{3}$/.test(v1.plate) && [...v1.plate.slice(1, 4)].every((c) => PLATE_LETTERS.includes(c)), v1.plate);

// 2. Stops as drawn.
let stopOk = true, fledCount = 0, stolenCount = 0, warrantCount = 0;
for (let seed = 1; seed <= 200; seed++) {
  const stop = createStop({ rng: mulberry32(seed), kind: "vehicle", hour: 12 });
  const t = stop.truth;
  if (!STOP_REASONS.vehicle.some((r) => r.text === stop.reason.text)) stopOk = false;
  if (!stop.vehicle || !REG.includes(t.registration) || !LIC.includes(t.license) || !WAR.includes(t.warrant) || typeof t.stolen !== "boolean" || !OFF.includes(t.offense) || typeof t.flee !== "boolean") stopOk = false;
  if (t.stolen && t.offense !== "stolenVehicle") stopOk = false;
  if (!t.stolen && t.warrant === "felony" && t.offense !== "felonyWarrant") stopOk = false;
  if (!t.stolen && t.warrant === "misdemeanor" && t.offense !== "misdemeanorWarrant") stopOk = false;
  if (t.flee) fledCount++;
  if (t.stolen) stolenCount++;
  if (t.warrant !== "none") warrantCount++;
}
check("vehicle stops draw valid reasons, records and offenses", stopOk);
check(`the draw includes some runners, stolen cars and warrants (${fledCount}, ${stolenCount}, ${warrantCount})`, fledCount > 0 && stolenCount > 0 && warrantCount > 0);
let pedOk = true;
for (let seed = 1; seed <= 80; seed++) {
  const stop = createStop({ rng: mulberry32(seed), kind: "pedestrian", hour: 12 });
  if (stop.vehicle !== null || stop.truth.flee !== false || stop.truth.stolen !== false || !STOP_REASONS.pedestrian.some((r) => r.text === stop.reason.text)) pedOk = false;
}
check("pedestrian stops have no vehicle and nobody drives off", pedOk);

// 3. Records check in words.
const okRecord = { registration: "valid", license: "valid", warrant: "none", stolen: false };
const rc1 = recordsCheck(okRecord, "vehicle");
check("clean vehicle records", rc1.summary === "registration valid, license valid, no warrants" && rc1.stolen === false);
const rc2 = recordsCheck({ ...okRecord, registration: "expired", warrant: "felony", stolen: true }, "vehicle");
check("stolen car and felony warrant are on the return", rc2.summary.includes("registration expired") && rc2.summary.includes("felony warrant") && rc2.summary.includes("vehicle reported stolen") && rc2.stolen === true);
const rc3 = recordsCheck({ ...okRecord, license: "none", warrant: "misdemeanor" }, "pedestrian");
check("pedestrian ID check has no registration", rc3.summary === "license none, misdemeanor warrant" && rc3.registration === null);

// 4. Outcomes by hand.
const veh = (text, roll = 0.5, over = {}) => ({ kind: "vehicle", reason: STOP_REASONS.vehicle.find((r) => r.text === text), roll, ...over });
const ped = (text, roll = 0.5) => ({ kind: "pedestrian", reason: STOP_REASONS.pedestrian.find((r) => r.text === text), roll });
const clean = { registration: "valid", license: "valid", warrant: "none", stolen: false };
check("stolen car is an arrest", outcomeFor(veh("tail light out"), { ...clean, stolen: true }).key === "arrest" && outcomeFor(veh("tail light out"), { ...clean, stolen: true }).disposition === "Arrest made");
check("felony warrant is an arrest", outcomeFor(veh("tail light out"), { ...clean, warrant: "felony" }).key === "arrest");
check("misdemeanor warrant is an arrest", outcomeFor(ped("open container"), { ...clean, warrant: "misdemeanor" }).key === "arrest");
const noLic = outcomeFor(veh("tail light out"), { ...clean, license: "none" });
check("no license in a car: citation and tow", noLic.key === "citation" && noLic.text === "No license, citation issued, vehicle towed" && noLic.disposition === "Citation issued");
check("no license on foot: citation only", outcomeFor(ped("open container"), { ...clean, license: "none" }).text === "No license, citation issued");
check("suspended license in a car: citation and tow", outcomeFor(veh("tail light out"), { ...clean, license: "suspended" }).text === "License suspended, citation issued, vehicle towed");
check("expired registration: citation", outcomeFor(veh("tail light out"), { ...clean, registration: "expired" }).text === "Registration expired, citation issued");
check("suspended registration: citation", outcomeFor(veh("tail light out"), { ...clean, registration: "suspended" }).text === "Registration suspended, citation issued");
const eqOut = outcomeFor(veh("tail light out", 0.39), clean);
const eqOut2 = outcomeFor(veh("tail light out", 0.4), clean);
check("equipment stop: roll under 0.4 cites, at 0.4 warns", eqOut.key === "citation" && eqOut.text === "Citation issued, tail light out" && eqOut2.key === "warning" && eqOut2.text === "Warning given");
const mvOut = outcomeFor(veh("speeding", 0.59), clean), mvOut2 = outcomeFor(veh("speeding", 0.6), clean);
check("moving stop: roll under 0.6 cites, at 0.6 warns", mvOut.key === "citation" && mvOut.text === "Citation issued, speeding" && mvOut2.key === "warning");
const loiter = outcomeFor(ped("loitering after hours", 0), clean);
check("a warning-kind stop takes no action", loiter.key === "warning" && loiter.text === "No action taken");

// 5. Every drawn stop's outcome agrees with its records.
let sweepOk = true;
for (let seed = 1; seed <= 300; seed++) {
  const stop = createStop({ rng: mulberry32(seed), kind: seed % 5 === 0 ? "pedestrian" : "vehicle", hour: 12 });
  const chk = recordsCheck(stop.truth, stop.kind);
  const out = outcomeFor(stop, chk);
  const arrest = (stop.kind === "vehicle" && chk.stolen) || chk.warrant !== "none";
  if (arrest && out.key !== "arrest") sweepOk = false;
  if (!arrest && out.key === "arrest") sweepOk = false;
  if ((out.key === "arrest" && out.disposition !== "Arrest made") || (out.key === "citation" && out.disposition !== "Citation issued") || (out.key === "warning" && out.disposition !== "Completed")) sweepOk = false;
  if (!out.text || !out.radio || out.radio.includes("\u2014")) sweepOk = false;
}
check("outcomes match the records over 300 draws", sweepOk);

// 6. A stop on the board from start to finish.
const d = createDispatch({ map });
const stops = attachTrafficStops(d, { rng: mulberry32(21), auto: false });
const id = stops.start("patrol1", 0, { kind: "vehicle", at: ADDR });
check("start returns an incident", !!id);
let inc = d.incidentById(id);
check("stop incident has its own fields", inc.type === "trafficStop" && inc.priority === 4 && inc.reported.patients?.value === 0 && inc.reported.stopKind?.value === "traffic stop" && !!inc.reported.stopReason?.value && !!inc.reported.vehicle?.value && !!inc.reported.plate?.value);
check("stop fields read in words", ["stopKind", "stopReason", "vehicle", "plate"].every((k) => reportedText(d, k, inc.reported[k].value)[0] === PATROL_FIELD_WORDS[k]));
check("stop fields hide the hidden truth", !("flee" in inc.reported) && !("stolen" in inc.reported) && !("warrant" in inc.reported) && !("offense" in inc.reported));
check("unit is sent to the stop", d.unit("patrol1").status === "enroute" && d.unit("patrol1").incident === id && /^Out on a traffic stop at .+, .+\.$/.test(d.radioLog(id)[0]?.text ?? ""), d.radioLog(id)[0]?.text);
check("a second stop on the same unit is refused", stops.start("patrol1", 1, { at: ADDR }) === null);
check("a non-police unit cannot start a stop", stops.start("medic1", 1, { at: ADDR }) === null);
let st;
for (let t = 1; t <= 2000 && !(st = stops.status(id))?.closed; t++) { d.step(t); stops.step(t); }
st = stops.status(id);
check("stop closes with records and an outcome", st?.closed === true && !!st.outcome && !!st.records && !!st.records && st.phase === "deciding");
inc = d.incidentById(id);
check("stop record closed with disposition", inc.status === "closed" && inc.disposition === st.outcome.disposition && inc.reported.outcome?.value === st.outcome.text && inc.reported.records?.value === st.records && !!inc.reported.driver?.value);
check("stop radio has records check and outcome", d.radioLog(id).some((r) => r.text === `Records check: ${st.records}.`) && d.radioLog(id).some((r) => r.kind === "report" && r.from === "patrol1"));
for (let t = 2001; t <= 3500 && d.unit("patrol1").status !== "available"; t++) { d.step(t); stops.step(t); }
check("unit goes home and is available again", d.unit("patrol1").status === "available" && !d.unit("patrol1").incident && d.tripOf("patrol1") === null);
check("unknown stop status is null", stops.status("NW-9999") === null);

// 6b. A pedestrian stop on its own: no vehicle or plate fields, an ID check, and a close.
const dp = createDispatch({ map });
const sp = attachTrafficStops(dp, { rng: mulberry32(22), auto: false });
const pid = sp.start("patrol2", 0, { kind: "pedestrian", at: ADDR });
const pInc = pid && dp.incidentById(pid);
check("pedestrian stop incident has no vehicle fields", !!pInc && pInc.type === "pedestrianStop" && pInc.reported.stopKind?.value === "pedestrian stop" && !!pInc.reported.stopReason?.value && !("vehicle" in pInc.reported) && !("plate" in pInc.reported));
for (let t = 1; t <= 2000 && !sp.status(pid)?.closed; t++) { dp.step(t); sp.step(t); }
const pst = sp.status(pid);
check("pedestrian stop runs an ID check and closes", pst?.closed === true && pst.kind === "pedestrian" && pst.vehicle === null && /^license /.test(pst.records ?? "") && !!pst.outcome?.disposition && dp.incidentById(pid).status === "closed" && dp.radioLog(pid).some((r) => r.text === "Running the ID."));

// 7. A driver who flees: the stop closes and onFlee decides what happens next.
let fleeSeed = 0;
for (let s = 1; s <= 300 && !fleeSeed; s++) if (createStop({ rng: mulberry32(s), kind: "vehicle", hour: 12 }).truth.flee) fleeSeed = s;
check("some drivers flee in the draw", fleeSeed > 0);
const df = createDispatch({ map });
let fledInfo = null;
const sf = attachTrafficStops(df, { rng: mulberry32(fleeSeed), auto: false, onFlee: (info, t) => { fledInfo = { ...info, t }; return { denialText: "Pursuit is not authorized for a traffic infraction. I will attempt to locate the vehicle." }; } });
const fid = sf.start("patrol1", 0, { kind: "vehicle", at: ADDR });
for (let t = 1; t <= 2000 && !sf.status(fid)?.closed; t++) { df.step(t); sf.step(t); }
check("fleeing stop closes as Vehicle fled", sf.status(fid).outcome?.key === "fled" && df.incidentById(fid).disposition === "Vehicle fled" && df.incidentById(fid).reported.outcome?.value === "Vehicle fled during the stop");
check("onFlee gets unit, address, offense, vehicle and incident", fledInfo?.unit === "patrol1" && fledInfo.at === ADDR && !!fledInfo.offense && !!fledInfo.vehicle?.plate && fledInfo.incident === fid && fledInfo.t > 0);
check("the denial is said on the radio", df.radioLog(fid).some((r) => r.text === "Pursuit is not authorized for a traffic infraction. I will attempt to locate the vehicle."));
for (let t = 2001; t <= 3500 && df.unit("patrol1").status !== "available"; t++) { df.step(t); sf.step(t); }
check("unit goes home after a denial", df.unit("patrol1").status === "available");
const dt = createDispatch({ map });
const st2 = attachTrafficStops(dt, { rng: mulberry32(fleeSeed), auto: false, onFlee: () => ({ taken: true }) });
const tid = st2.start("patrol1", 0, { kind: "vehicle", at: ADDR });
for (let t = 1; t <= 2000 && !st2.status(tid)?.closed; t++) { dt.step(t); st2.step(t); }
check("a taken flee leaves the unit to the next module", st2.status(tid).outcome?.key === "fled" && st2.status(tid).closed === true && dt.unit("patrol1").status === "clear" && dt.tripOf("patrol1") === null);

// 8. Officer-initiated stops happen on their own, within the cap.
const da = createDispatch({ map });
const sa = attachTrafficStops(da, { rng: mulberry32(31), pace: 0.05, auto: true });
let peak = 0;
for (let t = 0; t <= 1800; t++) {
  da.step(t); sa.step(t);
  const n = sa.list().filter((s) => !s.closed).length;
  if (n > peak) peak = n;
}
const l = sa.list();
check(`officer-initiated stops run on their own (${l.length})`, l.length >= 2);
check("automatic stops are police traffic or pedestrian stops", l.every((s) => ["vehicle", "pedestrian"].includes(s.kind) && da.unit(s.unit)?.agency === "police") && da.incidents().every((i) => ["trafficStop", "pedestrianStop"].includes(i.type)));
check(`active stops stay within MAX_ACTIVE (${peak})`, peak <= MAX_ACTIVE && peak >= 1);
check("every automatic stop has a reason and closes", l.some((s) => s.closed) && l.every((s) => !!s.reason && (s.kind === "pedestrian" ? s.vehicle === null : !!s.vehicle?.plate)));

// 9. Save and restore in the middle of a stop.
const ds = createDispatch({ map });
const ss = attachTrafficStops(ds, { rng: mulberry32(41), auto: false });
const sid = ss.start("patrol1", 0, { kind: "vehicle", at: ADDR });
let midT = 0;
for (let t = 1; t <= 2000; t++) { ds.step(t); ss.step(t); if (ss.status(sid).phase === "records") { midT = t; break; } }
check("stop reaches the records phase", ss.status(sid).phase === "records" && midT > 0);
const snapD = JSON.parse(JSON.stringify(ds.save())), snapS = JSON.parse(JSON.stringify(ss.save()));
const ds2 = createDispatch({ map, saved: snapD });
const ss2 = attachTrafficStops(ds2, { rng: mulberry32(42), auto: false, saved: snapS });
check("restored stop keeps its phase and unit", ss2.status(sid)?.phase === "records" && ss2.status(sid).unit === "patrol1");
for (let t = midT + 1; t <= midT + 2000 && !ss2.status(sid)?.closed; t++) { ds2.step(t); ss2.step(t); }
check("restored stop finishes and closes", ss2.status(sid)?.closed === true && ds2.incidentById(sid).status === "closed" && !!ds2.incidentById(sid).reported.outcome?.value);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
