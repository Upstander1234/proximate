// verifyPursuitPolicy.mjs: the pursuit policy and a pursuit that follows it: offenses allowed and
// declined, supervisor approval and its window, policy terminations, supervisor termination,
// stopped or lost on arrival, and save/restore.
// Plain node, pure modules only: gameMap, the dispatch core, the police modules and the dispatcher
// view. Its relative import graph reaches no protected physiology module.
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { reportedText } from "../dispatch/ui/view.js";
import { PATROL_FIELD_WORDS } from "../dispatch/police/patrolTypes.js";
import { attachPursuits, reviewPursuit, isPursuable, PURSUIT_POLICY } from "../dispatch/police/pursuit.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name}${extra ? ` (${extra})` : ""}`); } };

const map = gameMap();
const ADDR = map.callAddress;
const RELAXED = { ...PURSUIT_POLICY, maxSpeedMph: 500, maxSpeedOverMph: 500, maxDurationS: 99999, maxDistanceM: 9999999 };
const QUIET = { traffic: "light", weather: "clear", schoolZone: false, pedestrians: false, wrongWay: false, speedLimitMph: 30 };
// A far destination so a pursuit runs long enough to see approvals and reviews.
const addrPos = map.buildings.find((b) => b.id === ADDR);
const nodes = new Map(map.nodes.map((n) => [n.id, n]));
const posOf = (b) => b.pos ?? nodes.get(b.node);
const FAR = map.buildings.filter((b) => b.name && posOf(b) && b.id !== ADDR)
  .map((b) => ({ id: b.id, d: Math.hypot(posOf(b).x - addrPos.x, posOf(b).y - addrPos.y) }))
  .sort((a, b) => b.d - a.d)[0].id;

// 1. The policy rule on its own.
const base = { offense: "stolenVehicle", approved: true, elapsedS: 30, distanceM: 500, speedMph: 50, speedLimitMph: 35, schoolZone: false, pedestrians: false, wrongWay: false, traffic: "light", weather: "clear" };
let r = reviewPursuit(base);
check("serious offense within limits continues", r.decision === "continue" && r.reasons.length === 0);
for (const off of ["minorTraffic", "investigation", "misdemeanorWarrant"]) check(`${off} is declined`, reviewPursuit({ ...base, offense: off }).decision === "declined");
for (const off of PURSUIT_POLICY.serious) check(`${off} can be pursued`, isPursuable(off) && reviewPursuit({ ...base, offense: off }).decision === "continue");
const term = (over, policy) => reviewPursuit({ ...base, ...over }, policy);
const isTerm = (over, word, policy) => { const x = term(over, policy); return x.decision === "terminate" && x.reasons.some((s) => s.toLowerCase().includes(word)); };
check("waiting for approval inside the window is awaiting", reviewPursuit({ ...base, approved: false, elapsedS: 59 }).decision === "awaiting");
check("no approval by the window ends the pursuit", isTerm({ approved: false, elapsedS: 60 }, "approval"));
check("duration limit", isTerm({ elapsedS: 300 }, "minute"));
check("distance limit", isTerm({ distanceM: 5000 }, "km"));
check("absolute speed limit", isTerm({ speedMph: 86 }, "mph limit"));
check("speed more than 30 over the posted limit", isTerm({ speedMph: 66 }, "posted limit"));
check("25 over the posted limit is allowed", term({ speedMph: 60 }).decision === "continue");
check("school zone speeding", isTerm({ schoolZone: true, speedMph: 26 }, "school zone"));
check("school zone at 25 mph is allowed", term({ schoolZone: true, speedMph: 25 }).decision === "continue");
check("people on foot at speed", isTerm({ pedestrians: true, speedMph: 26 }, "foot"));
check("people on foot at 25 mph is allowed", term({ pedestrians: true, speedMph: 25 }).decision === "continue");
check("wrong-way driving", isTerm({ wrongWay: true }, "wrong way"));
check("heavy traffic", isTerm({ traffic: "heavy" }, "traffic"));
check("moderate traffic is allowed", term({ traffic: "moderate" }).decision === "continue");
check("fog", isTerm({ weather: "fog" }, "visibility"));
check("snow", isTerm({ weather: "snow" }, "visibility"));
check("rain is allowed", term({ weather: "rain" }).decision === "continue");
const many = term({ wrongWay: true, traffic: "heavy", weather: "fog", speedMph: 90 });
check("every broken limit is listed", many.decision === "terminate" && many.reasons.length >= 5, JSON.stringify(many.reasons));
check("policy reasons have no em dashes", !JSON.stringify(many.reasons).includes("\u2014"));
check("a stricter custom policy is respected", reviewPursuit({ ...base, speedMph: 50 }, { ...PURSUIT_POLICY, maxSpeedOverMph: 10 }).decision === "terminate");
check("a custom duration policy words the limit in minutes", reviewPursuit({ ...base, elapsedS: 120 }, { ...PURSUIT_POLICY, maxDurationS: 120 }).reasons.some((s) => s.includes("2 minute limit")));

// 2. Starting: declined offenses, a start refused for a non-police unit, the pursuit record.
const d = createDispatch({ map });
const p = attachPursuits(d, { rng: mulberry32(61) });
const refused = p.start({ unit: "patrol1", at: ADDR, offense: "minorTraffic" }, 0);
check("a minor traffic offense is not pursued", refused.started === false && refused.denied === true && refused.message.includes("not authorized") && d.incidents().length === 0 && d.unit("patrol1").status === "available");
const wrongUnit = p.start({ unit: "medic1", at: ADDR, offense: "stolenVehicle" }, 0);
check("a non-police unit cannot pursue", wrongUnit.started === false && wrongUnit.denied === false);
const r1 = p.start({ unit: "patrol1", at: ADDR, offense: "stolenVehicle", vehicle: { description: "silver sedan", plate: "4ABC123" }, reason: "stolen", destination: FAR }, 0, { conditions: QUIET, supervisor: false });
check("a serious offense starts a pursuit", r1.started === true && !!r1.incident);
let inc = d.incidentById(r1.incident);
check("pursuit incident has its own fields", inc.type === "pursuit" && inc.priority === 2 && inc.reported.patients?.value === 0 && inc.reported.pursuitReason?.value === "a stolen vehicle" && inc.reported.vehicle?.value === "silver sedan" && inc.reported.plate?.value === "4ABC123" && (inc.reported.pursuitStatus?.value ?? "").startsWith("started"));
check("pursuit fields read in words", Object.keys(inc.reported).filter((k) => !["address", "type", "priority", "patients"].includes(k)).every((k) => !!PATROL_FIELD_WORDS[k] && reportedText(d, k, inc.reported[k].value)[0] === PATROL_FIELD_WORDS[k]));
check("pursuing unit is assigned, enroute and driving", d.unit("patrol1").incident === r1.incident && d.unit("patrol1").status === "enroute" && !!d.tripOf("patrol1"));
check("pursuit is called in and acknowledged on the radio", d.radioLog(r1.incident).some((x) => x.from === "patrol1" && x.text.startsWith("In pursuit, a stolen vehicle, starting at ")) && d.radioLog(r1.incident).some((x) => x.from === "dispatch" && x.text === "Copy, pursuit. Supervisor is reviewing."));
const again = p.start({ unit: "patrol1", at: ADDR, offense: "violentFelony" }, 0);
check("a unit already in a pursuit cannot start another", again.started === false && again.message.includes("Already"));
for (let t = 1; t <= 25; t++) { d.step(t); p.step(t); }
let s = p.status("patrol1");
check("pursuit runs while waiting for the supervisor", s?.endedAt == null && s.approved === false && s.policyReview === "Awaiting supervisor approval" && s.distanceM > 0 && s.speedMph > 30 && s.elapsedS === 25);
check("status works by incident id and is null for unknown", p.status(r1.incident)?.unit === "patrol1" && p.status("nope") === null);
check("the supervisor approves once", p.approve("patrol1", 25) === true && p.approve("patrol1", 26) === false && p.deny("patrol1", 27) === false);
check("approval is filed and radioed", d.incidentById(r1.incident).reported.policyReview?.value === "Approved by supervisor" && d.incidentById(r1.incident).reported.pursuitStatus?.value === "approved by supervisor" && d.radioLog(r1.incident).some((x) => x.from === "dispatch" && x.text.startsWith("Pursuit approved.")));
check("the supervisor can terminate at any time", p.terminate("patrol1", 40, "Too dangerous in traffic") === true);
s = p.status("patrol1");
inc = d.incidentById(r1.incident);
check("supervisor termination ends the pursuit", s.endedAt === 40 && s.outcome === "Called off by supervisor" && s.endedBy === "supervisor" && s.disposition === "Pursuit called off" && inc.status === "closed" && inc.disposition === "Pursuit called off" && inc.reported.outcome?.value === "Called off by supervisor" && inc.reported.policyReview?.value === "Too dangerous in traffic" && inc.reported.endedBy?.value === "supervisor");
check("termination is radioed", d.radioLog(r1.incident).some((x) => x.from === "dispatch" && x.text === "Pursuit is terminated. Too dangerous in traffic."));
check("terminate, approve or deny after the end are refused", p.terminate("patrol1", 41) === false && p.approve("patrol1", 41) === false && p.deny("patrol1", 41) === false);
check("the unit stops and carries no incident", d.unit("patrol1").incident === null && d.tripOf("patrol1") !== null);
for (let t = 41; t <= 6000 && d.unit("patrol1").status !== "available"; t++) { d.step(t); p.step(t); }
check("the unit returns home available", d.unit("patrol1").status === "available" && d.tripOf("patrol1") === null);
p.dispose();

// 3. The supervisor denies the pursuit.
const d2 = createDispatch({ map });
const p2 = attachPursuits(d2, { rng: mulberry32(62) });
const r2 = p2.start({ unit: "patrol1", at: ADDR, offense: "violentFelony", destination: FAR }, 0, { conditions: QUIET, supervisor: false });
for (let t = 1; t <= 15; t++) { d2.step(t); p2.step(t); }
check("the supervisor can deny", p2.deny("patrol1", 15, "Foot pursuit only") === true);
const s2 = p2.status("patrol1");
check("a denied pursuit closes as not approved", s2.outcome === "Not approved" && s2.disposition === "Pursuit not approved" && s2.endedBy === "supervisor" && d2.incidentById(r2.incident).disposition === "Pursuit not approved" && d2.incidentById(r2.incident).reported.outcome?.value === "Not approved" && d2.radioLog(r2.incident).some((x) => x.text === "Pursuit is not approved. Foot pursuit only."));
check("nothing more happens after a denial", p2.deny("patrol1", 16) === false && p2.approve("patrol1", 16) === false && p2.terminate("patrol1", 16) === false);
p2.dispose();

// 4. No supervisor answer: policy ends the pursuit at the approval window. A 20 s window leaves
// room before the destination is reached.
const WINDOW = { ...PURSUIT_POLICY, approvalWindowS: 20 };
const d3 = createDispatch({ map });
const p3 = attachPursuits(d3, { rng: mulberry32(63), policy: WINDOW, autoApprove: false });
const r3 = p3.start({ unit: "patrol2", at: ADDR, offense: "felonyWarrant", destination: FAR }, 0, { conditions: QUIET });
for (let t = 1; t <= 19; t++) { d3.step(t); p3.step(t); }
check("the pursuit runs inside the approval window", p3.status("patrol2")?.endedAt == null && p3.status("patrol2").approved === false);
for (let t = 20; t <= 30; t++) { d3.step(t); p3.step(t); }
const s3 = p3.status("patrol2");
check("no approval in the window ends the pursuit by policy", s3.endedAt === 20 && s3.outcome === "Called off by policy" && s3.disposition === "Pursuit ended by policy" && s3.endedBy === "policy" && s3.policyReview === "No supervisor approval in time");
check("policy termination is filed and radioed", d3.incidentById(r3.incident).disposition === "Pursuit ended by policy" && d3.incidentById(r3.incident).reported.outcome?.value === "Called off by policy" && d3.radioLog(r3.incident).some((x) => x.from === "dispatch" && x.text === "Pursuit is terminated by policy: No supervisor approval in time. Discontinue."));
p3.dispose();

// 5. Policy ends a pursuit at its first review: heavy traffic, wrong-way, a school zone, fog.
const cases = [
  ["heavy traffic", { ...QUIET, traffic: "heavy" }, RELAXED, "Traffic is heavy", "Pursuit is terminated by policy: Traffic is heavy. Discontinue."],
  ["wrong-way driving", { ...QUIET, wrongWay: true }, RELAXED, "Driving the wrong way", null],
  ["a school zone", { ...QUIET, schoolZone: true, speedLimitMph: 5 }, { ...RELAXED, schoolZoneMaxMph: 5 }, "Speeding in a school zone", null],
  ["fog", { ...QUIET, weather: "fog" }, RELAXED, "Fog is limiting visibility", null],
];
for (const [label, conditions, policy, want, exactRadio] of cases) {
  const dc = createDispatch({ map });
  const pc = attachPursuits(dc, { rng: mulberry32(65), policy });
  const rc = pc.start({ unit: "patrol1", at: ADDR, offense: "recklessDriving", destination: FAR }, 0, { conditions });
  for (let t = 1; t <= 12; t++) { dc.step(t); pc.step(t); }
  const sc = pc.status("patrol1");
  check(`policy ends a pursuit for ${label} at the first review`, sc?.endedAt === 10 && sc.outcome === "Called off by policy" && sc.endedBy === "policy" && sc.policyReview.startsWith(want) && dc.incidentById(rc.incident).disposition === "Pursuit ended by policy" && dc.incidentById(rc.incident).reported.outcome?.value === "Called off by policy" && dc.radioLog(rc.incident).some((x) => x.from === "dispatch" && x.text.startsWith("Pursuit is terminated by policy: ")));
  if (exactRadio) check(`the ${label} termination is said in full`, dc.radioLog(rc.incident).some((x) => x.text === exactRadio));
  pc.dispose();
}

// 6. Auto supervisor approval arrives inside the supervisor reply window [10, 20] s.
const d5 = createDispatch({ map });
const p5 = attachPursuits(d5, { rng: mulberry32(77), policy: RELAXED, supervisorReplyS: [10, 20] });
const r5 = p5.start({ unit: "patrol2", at: ADDR, offense: "stolenVehicle", destination: FAR }, 0, { conditions: QUIET });
for (let t = 1; t <= 9; t++) { d5.step(t); p5.step(t); }
check("no approval by 9 s in this draw", p5.status("patrol2")?.approved === false);
for (let t = 10; t <= 25 && !p5.status("patrol2").approved; t++) { d5.step(t); p5.step(t); }
const s5 = p5.status("patrol2");
check("approval arrives inside the reply window", s5.approved === true && s5.approvedAt >= 10 && s5.approvedAt <= 20 && s5.endedAt == null && d5.incidentById(r5.incident).reported.pursuitStatus?.value === "approved by supervisor" && d5.radioLog(r5.incident).some((x) => x.from === "dispatch" && x.text.startsWith("Pursuit approved.")));
p5.dispose();

// 7. The vehicle is stopped or lost on arrival.
const seen = new Set();
let stopped = null, lost = null;
for (let seed = 1; seed <= 12; seed++) {
  const dd = createDispatch({ map });
  const pd = attachPursuits(dd, { rng: mulberry32(seed), policy: RELAXED });
  const rd = pd.start({ unit: "patrol1", at: ADDR, offense: "stolenVehicle", vehicle: { description: "blue van", plate: "7KLM224" }, destination: FAR }, 0, { conditions: QUIET });
  for (let t = 1; t <= 5000 && pd.status("patrol1")?.endedAt == null; t++) { dd.step(t); pd.step(t); }
  const sd = pd.status("patrol1");
  if (!sd?.endedAt) { pd.dispose(); continue; }
  seen.add(sd.outcome);
  if (sd.outcome === "Stopped, suspect in custody" && !stopped) stopped = { dd, pd, rd, sd };
  if (sd.outcome === "Lost, vehicle out of sight" && !lost) lost = { dd, pd, rd, sd };
  pd.dispose();
}
check(`arrivals end the pursuit as stopped or lost (${[...seen].join(", ")})`, seen.has("Stopped, suspect in custody") && seen.has("Lost, vehicle out of sight") && seen.size === 2);
if (stopped) {
  const { dd, pd, rd, sd } = stopped, incS = dd.incidentById(rd.incident);
  check("a stopped pursuit closes as an arrest", sd.disposition === "Arrest made" && sd.endedBy === "unit" && incS.status === "closed" && incS.disposition === "Arrest made" && incS.reported.outcome?.value === "Stopped, suspect in custody" && dd.radioLog(rd.incident).some((x) => x.from === "patrol1" && x.text === "The vehicle is stopped. One in custody."));
}
if (lost) {
  const { dd, pd, rd, sd } = lost, incL = dd.incidentById(rd.incident);
  check("a lost pursuit closes as lost", sd.disposition === "Pursuit lost" && sd.endedBy === "unit" && incL.status === "closed" && incL.disposition === "Pursuit lost" && incL.reported.outcome?.value === "Lost, vehicle out of sight" && dd.radioLog(rd.incident).some((x) => x.from === "patrol1" && x.text === "We lost them. Discontinuing."));
}

// 8. Save and restore in the middle of a pursuit.
const d6 = createDispatch({ map });
const p6 = attachPursuits(d6, { rng: mulberry32(78), policy: RELAXED });
const r6 = p6.start({ unit: "patrol3", at: ADDR, offense: "felonyWarrant", destination: FAR }, 0, { conditions: QUIET });
for (let t = 1; t <= 25; t++) { d6.step(t); p6.step(t); }
const snapD = JSON.parse(JSON.stringify(d6.save())), snapP = JSON.parse(JSON.stringify(p6.save()));
const d6b = createDispatch({ map, saved: snapD });
const p6b = attachPursuits(d6b, { rng: mulberry32(79), policy: RELAXED, saved: snapP });
const s6 = p6b.status("patrol3");
check("save/restore keeps the pursuit running", !!s6 && s6.endedAt == null && s6.incident === r6.incident && s6.approved === (snapP.pursuits[0].approvedAt != null) && s6.distanceM === Math.round(snapP.pursuits[0].distanceM) && p6b.status(r6.incident)?.unit === "patrol3");
for (let t = 26; t <= 6000 && p6b.status("patrol3")?.endedAt == null; t++) { d6b.step(t); p6b.step(t); }
check("the restored pursuit still ends on arrival", ["Stopped, suspect in custody", "Lost, vehicle out of sight"].includes(p6b.status("patrol3")?.outcome) && d6b.incidentById(r6.incident).status === "closed");
p6.dispose(); p6b.dispose(); p.dispose();

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
