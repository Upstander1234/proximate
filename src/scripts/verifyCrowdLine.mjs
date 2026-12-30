// verifyCrowdLine.mjs: a crowd that grows, needs a police line, turns hostile without one, and
// disperses when a full line holds it.
// Plain node, pure modules only: gameMap, the dispatch core and the police crowd module. Its
// relative import graph reaches no protected physiology module.
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { CROWD, crowdNeeded, createCrowd, stepCrowd, attachCrowds } from "../dispatch/police/crowd.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name}${extra ? ` (${extra})` : ""}`); } };

const map = gameMap();
const ADDR = map.callAddress;

// 1. How many officers a line needs.
check("a small calm or tense crowd takes the minimum line", crowdNeeded({ size: 12, mood: "calm", opposing: false }) === CROWD.minLine && crowdNeeded({ size: 25, mood: "tense", opposing: false }) === 3);
check("a hostile crowd needs more officers", crowdNeeded({ size: 25, mood: "hostile", opposing: false }) === 4 && crowdNeeded({ size: 60, mood: "hostile", opposing: false }) === 8);
check("two opposing groups need one more officer", crowdNeeded({ size: 12, mood: "calm", opposing: true }) === 3 && crowdNeeded({ size: 25, mood: "tense", opposing: true }) === 4);

// 2. Crowds as made.
const g = createCrowd({ rng: () => 0.1, truth: { kind: "gathering" }, t: 0 });
check("gathering crowd size, mood and line", g.size === 13 && g.mood === "tense" && g.opposing === false && g.needed === 2 && g.resolved === false);
const o = createCrowd({ rng: () => 0.1, truth: { kind: "opposing" }, t: 0 });
check("opposing crowd is tense, opposed and needs one more", o.opposing === true && o.mood === "tense" && o.size >= 18 && o.size <= 30 && o.needed === Math.max(2, Math.ceil(o.size / CROWD.perOfficer)) + 1);
const h = createCrowd({ rng: () => 0.1, truth: { kind: "hostile" }, t: 0 });
check("hostile crowd starts hostile", h.mood === "hostile" && h.size >= 25 && h.size <= 40 && h.needed === Math.ceil(h.size / CROWD.perOfficerHostile));

// 3. Growth without police, up to the cap.
const c = createCrowd({ rng: () => 0.1, truth: { kind: "gathering" }, t: 0 });
let ev = stepCrowd(c, { t: 29, dt: 29, officers: 0 });
check("no wave before 30 s", c.size === 13 && ev.length === 0);
ev = stepCrowd(c, { t: 30, dt: 1, officers: 0 });
check("a wave arrives at 30 s", c.size === 15 && ev.some((e) => e.type === "grew" && e.size === 15));
for (let t = 35; t <= 800; t += 5) stepCrowd(c, { t, dt: 5, officers: 0 });
check("crowd stops at maxSize and never resolves without police", c.size === CROWD.maxSize && !c.resolved && c.mood === "tense");

// 4. A full line forms, holds and disperses the crowd.
const c2 = createCrowd({ rng: () => 0.1, truth: { kind: "gathering" }, t: 0 });
ev = stepCrowd(c2, { t: 0, dt: 0, officers: 2 });
check("a full line starts forming", ev.some((e) => e.type === "lineForming" && e.needed === 2) && c2.lineSince === 0 && c2.formed === false && c2.firstPoliceAt === 0);
ev = stepCrowd(c2, { t: 44, dt: 44, officers: 2 });
check("the line is not set before 45 s", c2.formed === false && !ev.some((e) => e.type === "lineFormed"));
ev = stepCrowd(c2, { t: 45, dt: 1, officers: 2 });
check("the line is set after 45 s", ev.some((e) => e.type === "lineFormed" && e.needed === 2) && c2.formed === true && c2.size === 15);
ev = stepCrowd(c2, { t: 134, dt: 89, officers: 2 });
check("the line holds while the crowd is still there", !c2.resolved && c2.holdS === 89 && ev.length === 0);
ev = stepCrowd(c2, { t: 135, dt: 1, officers: 2 });
check("a set line disperses the crowd after 90 s", c2.resolved === true && c2.outcome === "dispersed" && ev.some((e) => e.type === "dispersed" && e.at === 135));
check("the crowd does not grow while a line holds it", c2.size === 15);
check("a resolved crowd stops changing", stepCrowd(c2, { t: 300, dt: 165, officers: 0 }).length === 0 && c2.outcome === "dispersed");

// 5. A thin line is no line: calls for units, then the crowd turns hostile.
const c3 = createCrowd({ rng: () => 0.1, truth: { kind: "gathering" }, t: 0 });
ev = stepCrowd(c3, { t: 0, dt: 0, officers: 1 });
check("a thin line is not a line and asks for more", !c3.formed && c3.lineSince === null && ev.some((e) => e.type === "callForUnits" && e.shortfall === 1 && e.needed === 2));
ev = stepCrowd(c3, { t: 30, dt: 30, officers: 1 });
check("the shortfall is not keyed again before 60 s", !ev.some((e) => e.type === "callForUnits") && ev.some((e) => e.type === "grew"));
ev = stepCrowd(c3, { t: 60, dt: 30, officers: 1 });
check("the shortfall is keyed again at 60 s", ev.some((e) => e.type === "callForUnits" && e.shortfall === 1));
for (let t = 65; t < 150; t += 5) stepCrowd(c3, { t, dt: 5, officers: 1 });
check("the crowd is still tense just before 150 s", c3.mood === "tense");
ev = stepCrowd(c3, { t: 150, dt: 5, officers: 1 });
check("a crowd left without a line turns hostile at 150 s", c3.mood === "hostile" && ev.some((e) => e.type === "moodTurned" && e.mood === "hostile"));
check("the hostile crowd needs more officers", c3.needed === Math.max(2, Math.ceil(c3.size / CROWD.perOfficerHostile)) && c3.needed === 3);
ev = stepCrowd(c3, { t: 180, dt: 30, officers: 1 });
check("the hostile crowd keys the larger shortfall", ev.some((e) => e.type === "callForUnits" && e.officers === 1 && e.shortfall === c3.needed - 1));

// 6. A line that loses officers breaks.
const c4 = createCrowd({ rng: () => 0.1, truth: { kind: "gathering" }, t: 0 });
stepCrowd(c4, { t: 0, dt: 0, officers: 2 });
stepCrowd(c4, { t: 45, dt: 45, officers: 2 });
ev = stepCrowd(c4, { t: 50, dt: 5, officers: 1 });
check("a line that loses officers breaks", c4.formed === false && c4.holdS === 0 && ev.some((e) => e.type === "lineLost" && e.officers === 1 && e.needed === 2));

// 7. A crowd incident on the board: a full line disperses it (rng 0.1 gives 13 calm-line people).
const d = createDispatch({ map });
const crowds = attachCrowds(d, { rng: () => 0.1 });
const id = d.create(null, { type: "crowd", address: ADDR, priority: 2, patients: 0, crowdFor: "a street party", size: "about 15 people", mood: "noisy but calm" }, 0);
crowds.step(0);
let st = crowds.status(id);
check("a crowd incident starts a crowd with fields", !!st && st.size === 13 && st.mood === "tense" && st.needed === 2 && st.resolved === false);
check("crowd size, mood and line are reported", d.incidentById(id).reported.size?.value === "about 13 people" && d.incidentById(id).reported.mood?.value === "tense" && d.incidentById(id).reported.policeLine?.value === "none on scene");
d.assign(id, "patrol1", 1); d.status("patrol1", "enroute", { at: ADDR, t: 1 }); d.status("patrol1", "onscene", { t: 2 });
d.assign(id, "patrol2", 1); d.status("patrol2", "enroute", { at: ADDR, t: 1 }); d.status("patrol2", "onscene", { t: 2 });
let setSeen = false;
for (let t = 3; t <= 400 && !crowds.status(id)?.resolved; t++) {
  d.step(t); crowds.step(t);
  if ((d.incidentById(id).reported.policeLine?.value ?? "").startsWith("set,")) setSeen = true;
}
st = crowds.status(id);
check("a full line forms, holds and disperses the crowd", st.resolved === true && st.outcome === "Crowd dispersed" && setSeen && st.formed === true);
check("dispersed crowd closes the incident", d.incidentById(id).status === "closed" && d.incidentById(id).disposition === "Crowd dispersed" && d.incidentById(id).reported.outcome?.value === "Crowd dispersed");
check("crowd radio records the line events", d.radioLog(id).some((r) => r.text.startsWith("Forming a police line at ")) && d.radioLog(id).some((r) => r.text.startsWith("The police line is set at ")) && d.radioLog(id).some((r) => r.text.startsWith("The crowd is breaking up")));
check("crowd radio has no em dashes", !d.radioLog(id).some((r) => r.text.includes("\u2014")));

// 8. One officer cannot hold a big crowd: it grows hostile, asks for more, and settles once enough are there.
const d2 = createDispatch({ map });
const cw2 = attachCrowds(d2, { rng: () => 0.9 }); // 21 people, calm
const id2 = d2.create(null, { type: "crowd", address: ADDR, priority: 2, patients: 0 }, 0);
cw2.step(0);
let s2 = cw2.status(id2);
check("thin-line scenario starts big and calm", s2.size === 21 && s2.mood === "calm" && s2.needed === 2);
d2.assign(id2, "patrol1", 1); d2.status("patrol1", "enroute", { at: ADDR, t: 1 }); d2.status("patrol1", "onscene", { t: 2 });
let hostileSeen = false, shortSeen = false;
for (let t = 3; t <= 700; t++) {
  d2.step(t); cw2.step(t);
  const s = cw2.status(id2);
  if (s.mood === "hostile") hostileSeen = true;
  if ((d2.incidentById(id2).reported.policeLine?.value ?? "").includes("more needed")) shortSeen = true;
}
s2 = cw2.status(id2);
check("one officer cannot set a line: the crowd grows and turns hostile", hostileSeen && shortSeen && s2.resolved === false && s2.mood === "hostile" && s2.formed === false);
check("the hostile crowd has grown to the cap and needs eight officers", s2.size === CROWD.maxSize && s2.needed === 8 && s2.officers === 1);
for (const u of ["patrol2", "patrol3", "patrol4", "patrol5", "patrol6", "patrol7", "patrol8"]) {
  d2.assign(id2, u, 701); d2.status(u, "enroute", { at: ADDR, t: 701 }); d2.status(u, "onscene", { t: 702 });
}
let formedSeen = false;
for (let t = 702; t <= 1200 && !cw2.status(id2)?.resolved; t++) {
  d2.step(t); cw2.step(t);
  if (cw2.status(id2).formed) formedSeen = true;
}
s2 = cw2.status(id2);
check("eight officers set the line and disperse the hostile crowd", formedSeen && s2.resolved === true && s2.outcome === "Crowd dispersed" && s2.officers === 8);
check("hostile crowd closes with the line set and the size filed", d2.incidentById(id2).disposition === "Crowd dispersed" && d2.incidentById(id2).reported.mood?.value === "hostile" && (d2.incidentById(id2).reported.policeLine?.value ?? "").startsWith("set,") && d2.incidentById(id2).reported.size?.value === "about 60 people");
check("crowd radio reports the hostile turn, the shortfall and the line", d2.radioLog(id2).some((r) => r.text.startsWith("The crowd at ") && r.text.includes("turning hostile")) && d2.radioLog(id2).some((r) => r.text.includes("We are short at")) && d2.radioLog(id2).some((r) => r.text.startsWith("The police line is set at ")) && d2.radioLog(id2).some((r) => r.text.startsWith("We are short at ") && r.text.includes("We need 7 more officers.")));
check("crowd.status is null for an unknown incident", cw2.status("NW-9999") === null);

// 9. Save and restore.
const snap = JSON.parse(JSON.stringify(cw2.save()));
const d3 = createDispatch({ map, saved: JSON.parse(JSON.stringify(d2.save())) });
const cw3 = attachCrowds(d3, { rng: mulberry32(9), saved: snap });
check("save/restore keeps the crowd record", cw3.status(id2)?.resolved === true && cw3.status(id2).outcome === "Crowd dispersed" && JSON.stringify(cw3.save()) === JSON.stringify(snap));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
