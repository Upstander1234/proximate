// Mass casualty calls with several transport units requested and loaded in
// order, plus the active shooter and rectal foreign body scenarios in the pool.
import { readFileSync } from "node:fs";
import { createPileupPatients, SECOND_UNIT_ETA_S } from "../sim3d/call/pileupPatients.js";
import { SCEN } from "../data/scenarios.js";
import { JOBS } from "../campaign/life.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"} ${m}`); };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// Scenarios exist and use existing conditions only.
const shooter = SCEN.activeShooter, rectal = SCEN.rectalForeignBody;
ok(!!shooter && shooter.cat === "trauma", "the active shooter scenario exists");
ok(shooter?.patients?.length === 3 && shooter.patients.every((p) => p.id && p.role), "the active shooter has a three-casualty roster");
ok(shooter.patients.some((p) => p.condition === "abdominalGSW") && shooter.patients.some((p) => p.condition === "stabChestTension"), "the active shooter reuses existing conditions");
ok(!!rectal && rectal.cat === "medical" && rectal.probes && rectal.resolve, "the rectal foreign body scenario exists with its exam and resolution");
ok(read("../data/bodySystems.js").includes("activeShooter:\"Trauma\""), "the active shooter is mapped to a body system");
ok(read("../sim3d/call/scenario3d.js").includes("rectalForeignBody:"), "the rectal foreign body is staged for 3D calls");
ok(read("../sim3d/world/places/roadside.js").includes("activeShooter"), "the active shooter has a roadside 3D staging");
ok(read("../dispatch/generate/callTypes.js").includes("activeShooter") && read("../dispatch/caller/truth.js").includes("activeShooter"), "dispatch knows the active shooter call type and caller truth");
ok(JOBS.ems911.calls.includes("activeShooter") && JOBS.ems911.calls.includes("rectalForeignBody"), "the 911 call pool includes both scenarios");
ok(JOBS.ems911.calls.every((k) => SCEN[k]), "every 911 job call names a real scenario");

// Several transport units must be requested and loaded in order.
let t = 0;
const said = [], records = [];
let active = null;
const p = createPileupPatients({
  ids: ["yellow", "green"], order: ["yellow", "green"], names: { yellow: "the woman by the door", green: "the man with the arm wound" },
  unitCount: 2, now: () => t, activate: (id) => (active = id), readingOf: () => null,
  record: (k, x) => records.push({ k, ...x }), note: (s) => said.push(s),
});
ok(p.units.length === 2 && p.unitCount === 2, "a mass casualty call has two transport units");
ok(p.unit.phase === "none" && p.nextUnit()?.number === 1, "the first transport unit is not sent until requested");
ok(p.requestUnit(0) === true && p.units[0].phase === "enroute", "the player can request the first transport unit");
ok(p.requestUnit(0) === true && p.units[1].phase === "enroute", "the player can request the second transport unit");
ok(p.requestUnit(0) === false, "no more transport units can be requested after the last one");
t = SECOND_UNIT_ETA_S + 1;
ok(p.update(t) === "here" && p.units.every((u) => u.phase === "here"), "both requested units arrive after their ETA");
ok(said.some((s) => /second ambulance/i.test(s)) && said.filter((s) => /transport unit/i.test(s)).length >= 1, "each unit's arrival is announced");
ok(p.move("yellow", "board").ok && p.move("green", "cot").ok, "both casualties can be moved onto carrying surfaces");
const wrong = p.load("green", t);
ok(!wrong.ok && /first/i.test(wrong.why) && p.get("green").status === "cot", "loading out of START order is refused");
const l1 = p.load("yellow", t);
ok(l1.ok && l1.departed === "transport_1" && p.get("yellow").status === "loaded", "the first casualty loads into the first transport unit");
ok(!l1.leaves && p.allLoaded() === false, "the call continues until every casualty is loaded");
ok(p.load("green", t).ok && p.allLoaded() === true && p.units.every((u) => u.phase === "leaving"), "the second casualty loads into the second unit in order");
ok(said.some((s) => /transport unit 2/i.test(s)) && records.some((r) => r.k === "transportUnit"), "unit loading and requests are recorded");
t += 10;
p.update(t);
ok(p.units.every((u) => u.phase === "gone"), "loaded units drive away");

// The 3D call wires the request action, order refusal and multiple views.
const call3d = read("../sim3d/game/call3d.js");
ok(/createPileupPatients/.test(call3d) && /unitCount:\s*2/.test(call3d), "the 3D call builds two transport units for a multi-patient scene");
ok(/mci_request_transport/.test(call3d) && /requestUnit\(/.test(call3d), "the interaction ring lets the player request transport units");
ok(/Load \$\{who\.name\} into transport unit/.test(call3d) && /first\./.test(call3d), "the ring enforces loading order with a clear reason");
ok(/pileupViews/.test(call3d) && /ensurePileupView/.test(call3d), "each requested transport unit gets its own view");
ok(/mciPileup/.test(read("../sim3d/world/places/roadside.js")), "the pileup remains staged in 3D");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
