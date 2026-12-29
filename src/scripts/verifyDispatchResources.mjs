// verifyDispatchResources.mjs: what a call needs and which units are recommended for it.
// node src/scripts/verifyDispatchResources.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { needsFor } from "../dispatch/generate/needs.js";
import { coverageCost } from "../dispatch/generate/coverage.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// Needs.
const fall = needsFor("fall", {});
check("a plain fall is one basic ambulance", fall.wants.bls === 1 && !fall.wants.als && fall.priority === 3);
const worse = needsFor("fall", { conscious: "no" });
check("a fall with nobody awake gets paramedics and an engine", worse.wants.als === 1 && !worse.wants.bls && worse.wants.engine === 1 && worse.priority === 1);
check("not breathing is priority 1", needsFor("sick", { breathing: "no" }).priority === 1);
check("normal breathing changes nothing", needsFor("sick", { breathing: "normal", conscious: "yes", bleeding: "no" }).priority === 3);
check("violence brings police", needsFor("sick", { hazards: ["violence"] }).wants.police === 2);
check("somebody trapped brings a rescue", needsFor("mvc", { hazards: ["trapped"] }).wants.rescue === 1);
const many = needsFor("mvc", { patients: 4 });
check("four patients bring four ambulances and a supervisor", many.wants.als + many.wants.bls === 4 && many.wants.supervisor === 1, JSON.stringify(many.wants));
check("every reason is said without long dashes", [worse, many].every((x) => x.reasons.length && !x.reasons.join().includes("\u2014")));

// Recommendations on the city map.
const map = gameMap();
const d = createDispatch({ map });
const at = map.callAddress;
const open = (type, fields = {}) => d.create(null, { type, address: at, ...fields }, 1);
const need = (rec, n) => rec.needs.find((x) => x.need === n);
const id = open("fall");
let rec = d.recommend(id);
check("a fall is offered basic ambulances, with a list of what to add", need(rec, "bls").options.length > 0 && rec.add[0].need === "bls" && rec.add[0].count === 1 && !rec.short.length);
check("options are best first", rec.needs.every((n) => n.options.every((o, i, a) => !i || a[i - 1].score <= o.score)));
const pick = need(rec, "bls").options[0].unit;
d.assign(id, pick, 2);
rec = d.recommend(id);
check("once sent nothing more is asked", rec.add.length === 0 && need(rec, "bls").assigned[0] === pick);
d.report(id, { breathing: "no" }, { from: "caller", t: 3 });
rec = d.recommend(id);
check("new information asks for more", rec.priority === 1 && rec.add.some((a) => a.need === "als") && rec.add.some((a) => a.need === "engine") && rec.reasons.length > 0, JSON.stringify(rec.add));
check("the dispatcher can still send anything", d.assign(id, "patrol1", 4) || d.assign(id, d.units().find((u) => u.kind === "patrol").id, 4));

// Coverage.
const medics = d.units().filter((u) => u.kind === "ambALS" || u.kind === "ambBLS");
const node = (u) => d.geo.nearestNode(u.pos).id;
const homes = [...new Set(medics.map((u) => d.placeOf(u.home).node))];
const all = coverageCost(map, medics.map((u) => ({ id: u.id, node: node(u) })), { homes });
check("one of two ambulances in a station costs the city nothing", medics.filter((u) => u.home === "ems-1").every((u) => all.get(u.id).costS < 1));
const lone = coverageCost(map, medics.filter((u) => u.home !== "ems-1").map((u) => ({ id: u.id, node: node(u) })), { homes });
check("the only ambulance on its side of town costs something", [...lone.values()].some((c) => c.costS > 1 && c.worst?.addedS >= 120), JSON.stringify([...lone.values()].filter((c) => c.costS)));

// Shortage, diversion, mutual aid.
const e = createDispatch({ map });
const make = (type, fields = {}) => e.create(null, { type, address: at, ...fields }, 1);
const ambulances = e.units().filter((u) => u.kind === "ambALS" || u.kind === "ambBLS");
const low = make("fall", { priority: 4 });
for (const u of ambulances) e.assign(low, u.id, 2);
e.send(low, 3);
const arrest = make("cardiacArrest");
rec = e.recommend(arrest);
check("with every ambulance out the shortage is said", rec.short.includes("als") && rec.mutualAid.some((m) => m.kind === "ambALS"));
check("a unit on its way to a lesser call can be turned round", rec.divert.length > 0 && rec.divert[0].from === low);
check("an engine is still offered", need(rec, "engine").options.length > 0);
e.mutualAid("ambALS", 4);
check("mutual aid is then offered", need(e.recommend(arrest), "als").options.length === 1);
e.unassign(low, ambulances.find((u) => u.kind === "ambBLS").id, 5);
const second = make("cardiacArrest");
e.assign(arrest, "medic91", 6);
rec = e.recommend(second);
check("out of paramedics, a basic ambulance is offered as a stopgap", need(rec, "als").options.some((o) => o.fallback) && rec.short.includes("als"), JSON.stringify(need(rec, "als").options));
const t0 = performance.now();
for (let i = 0; i < 20; i++) d.recommend(id);
check("a recommendation is quick", (performance.now() - t0) / 20 < 100, `${((performance.now() - t0) / 20).toFixed(1)} ms`);

// The hour and the weather reach the roads.
const driveAt = (startHour, weather) => createDispatch({ map, startHour, weather }).eta("medic1", "west-community");
const night = driveAt(3, "clear"), rush = driveAt(17, "clear"), wet = driveAt(17, "rain");
check("rush hour slows the drive", rush > night * 1.1, `${Math.round(night)} s at 3 am, ${Math.round(rush)} s at 5 pm`);
check("rain slows it more", wet > rush, `${Math.round(wet)} s`);

// Hospitals.
const h = createDispatch({ map });
const where = (type, fields = {}) => h.recommend(h.create(null, { type, address: map.callAddress, ...fields }, 1)).hospitals;
const trauma = where("trauma"), kid = where("breathing", { age: 3 });
check("hospitals come with a drive time, the equipped ones first", trauma.length > 3 && trauma[0].suited && trauma.every((x, i) => x.etaS > 0 && (!i || trauma[i - 1].suited > x.suited || trauma[i - 1].etaS <= x.etaS)));
check("a child goes to a hospital that takes children", kid[0].suited && ["city-trauma", "childrens", "nsu-medical"].includes(kid[0].id), kid[0].id);
check("an adult is not offered the children's hospital", !trauma.some((x) => x.id === "childrens"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
