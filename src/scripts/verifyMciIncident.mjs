// verifyMciIncident.mjs: the shared incident state (casualty + mci domains), the MCI controller and
// the resource board over a real dispatch core and city map. Pure node: no browser, no engine.
//   node src/scripts/verifyMciIncident.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { attachMci } from "../mci/controller.js";
import { boardLines } from "../mci/board.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const noDash = (s) => !/[\u2013\u2014]/.test(String(s));
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re ? re.test(e.message) : true; } };
const sorted = (a) => JSON.stringify(a);

// ================= 4. Incident state, controller and resource board =================
const map = gameMap();
const at = map.callAddress;
const d = createDispatch({ map });
const mci = attachMci(d);
const id = d.create(null, { type: "mvc", address: at, patients: 5, priority: 1 }, 0);
const step = (t) => d.step(t);

step(60);
check("declare a mass casualty incident", mci.declare(id) === true && mci.declare(id) === false && mci.declaredIncidents().join() === id);
check("declaring a missing incident is refused", throws(() => mci.declare("NW-9999"), /no such incident/));
check("an undeclared incident has no plan but still reads as a board", mci.plan("NW-9999") === null && mci.board("NW-9999").declared === false);

const p1 = mci.addCasualty(id, { label: "Driver, red car" });
const p2 = mci.addCasualty(id, { label: "Back-seat passenger" });
const p3 = mci.addCasualty(id, { name: "Ana Ruiz" });
const p4 = mci.addCasualty(id, { label: "Second driver" });
const p5 = mci.addCasualty(id, { label: "Front passenger" });
check("five casualties added with P ids", [p1, p2, p3, p4, p5].join() === "P1,P2,P3,P4,P5");
let b = mci.board(id);
check("new casualties start untagged at the scene", b.counts.total === 5 && b.counts.untriaged === 5 && b.counts.byLocation.scene === 5);

step(90);
check("tag by START findings: fast breathing is Immediate", mci.tag(p1, { findings: { walking: false, breathing: true, respiratoryRate: 34 } }) === true);
step(95);
check("tag by START findings: apneic after one airway position is Expectant", mci.tag(p2, { findings: { walking: false, breathing: false, breathingAfterPosition: false } }) === true);
step(100);
check("tag by START findings: walking is Minor", mci.tag(p3, { findings: { walking: true } }) === true);
step(105);
check("tag by START findings: no radial pulse is Immediate", mci.tag(p4, { findings: { walking: false, breathing: true, respiratoryRate: 18, radialPulse: false } }) === true);
step(110);
check("tag by START findings: stable but not walking is Delayed", mci.tag(p5, { findings: { walking: false, breathing: true, respiratoryRate: 20, capillaryRefillS: 2, followsCommands: true } }) === true);
check("an incomplete START assessment is refused with the next question", throws(() => mci.tag(p5, { findings: { walking: false } }), /START triage is not complete: Is the casualty breathing\?/));
check("an unknown tag and an unknown casualty are refused", throws(() => mci.tag(p5, { tag: "purple" }), /unknown triage tag/) && throws(() => mci.tag("nobody", { tag: "minor" }), /no such casualty/));
check("the same tag again changes nothing", mci.tag(p1, { tag: "immediate" }) === false);
b = mci.board(id);
check("board counts five tagged casualties by category", b.counts.tagged === 5 && b.counts.untriaged === 0
  && sorted(b.counts.byTag) === sorted({ immediate: 2, delayed: 1, minor: 1, expectant: 1 }));
check("the triage objective is met", b.objectives.find((o) => o.id === "triage").status === "met");

// Casualty collection point and areas the player can set.
const places = mci.locations(id);
check("area places: the scene first, then the map's staging grounds", places.length === 1 + map.staging.length && places[0].key === "scene"
  && places[0].label === `At the scene: ${d.placeOf(at).name}` && places[0].x === d.placeOf(at).x && places[1].label === map.staging[0].name);
step(120);
check("set a casualty collection point at the scene", mci.setArea(id, "collection", { ...places[0], label: places[0].label }) === true);
step(125);
check("set an ambulance staging area on a staging ground", mci.setArea(id, "staging", { ...places[1], label: places[1].label }) === true
  && mci.setArea(id, "staging", { ...places[1], label: places[1].label }) === false);
check("unknown area kinds and missing coordinates are refused", throws(() => mci.setArea(id, "morgue", { x: 1, y: 2 }), /unknown incident area/)
  && throws(() => mci.setArea(id, "treatment", { label: "nowhere" }), /x and y/));
b = mci.board(id);
check("the board shows the areas and their set times", b.areas.collection?.label === places[0].label && b.areas.staging?.label === places[1].label && b.areasSet === 2
  && b.objectives.find((o) => o.id === "collection").status === "met");
check("clearing an area works and is idempotent", mci.clearArea(id, "staging") === true && mci.clearArea(id, "staging") === false);
step(130);
check("move a casualty to the collection point", mci.place(p1, "collection", { by: "dispatcher" }) === true && mci.place(p1, "collection") === false
  && throws(() => mci.place(p1, "morgue"), /unknown casualty placement/));
check("move another to the treatment area", mci.place(p4, "treatment") === true);
b = mci.board(id);
check("board location counts follow the placements", b.counts.byLocation.collection === 1 && b.counts.byLocation.treatment === 1 && b.counts.byLocation.scene === 3);

// Command roles and unified command.
const roster = d.units();
const ambs = roster.filter((u) => u.kind === "ambALS" || u.kind === "ambBLS");
check("the roster has at least three ambulances", ambs.length >= 3, `${ambs.length}`);
const [a1, a2, a3] = ambs;
step(140);
check("single command: incident commander then the medical roles", mci.setRole(id, "incidentCommander", { unit: a1.id }) === true
  && mci.setRole(id, "triage", { unit: a2.id }) === true && mci.setRole(id, "treatment", { unit: a3.id }) === true);
b = mci.board(id);
check("command is not ready until the transport officer is named", b.command.ready === false && b.command.roles.incidentCommander.name === a1.callsign
  && b.objectives.find((o) => o.id === "command").detail.includes("transport officer"));
step(145);
mci.setRole(id, "transport", { unit: a1.id });
b = mci.board(id);
check("single command with all four roles is ready", b.command.ready === true && b.command.mode === "single" && b.objectives.find((o) => o.id === "command").status === "met");
check("unified command needs two agencies", throws(() => mci.setCommand(id, { mode: "unified", agencies: ["ems"] }), /two agencies or more/));
check("unified command of EMS and Fire is ready without a separate commander", mci.setCommand(id, { mode: "unified", agencies: ["fire", "ems"] }) === true
  && mci.board(id).command.ready && mci.board(id).command.mode === "unified" && mci.board(id).command.agencies.join() === "ems,fire");
check("unknown roles are refused; a cleared role opens a gap", throws(() => mci.setRole(id, "chief", { unit: a1.id }), /unknown incident role/)
  && mci.clearRole(id, "triage") === true && mci.board(id).command.ready === false && mci.clearRole(id, "triage") === false);
mci.setRole(id, "triage", { unit: a2.id });

// Staged ambulances: on scene and free.
step(150);
for (const u of [a1, a2, a3]) { d.assign(id, u.id, 150); d.status(u.id, "onscene", { at, t: 150 }); }
b = mci.board(id);
check("three ambulances on scene are staged for loading", b.transport.ambulanceAtScene === 3 && b.transport.loads.length === 3);
check("loading order puts Immediate first, longest wait first, then Delayed, Minor, Expectant",
  b.transport.loads.map((l) => l.casualtyId).join() === [p1, p4, p5].join() && b.order.map((e) => e.id).join() === [p1, p4, p5, p3, p2].join());
check("the three loads go to three different hospitals", new Set(b.transport.loads.map((l) => l.hospitalId)).size === 3
  && b.transport.loads.every((l) => l.hospitalId && l.hospitalName && l.callsign && !l.overCapacity));

// Load, deliver, then stage another ambulance for the walking wounded.
step(300);
check("load the first casualty on the first staged ambulance", mci.load(p1, { unit: a1.id, hospital: b.transport.loads[0].hospitalId }) === true
  && mci.load(p1, { unit: a1.id, hospital: b.transport.loads[0].hospitalId }) === false);
b = mci.board(id);
check("aboard: the casualty leaves the board's waiting list and shows at its hospital", b.counts.byLocation.aboard === 1
  && b.hospitals.find((h) => h.id === b.rows.find((r) => r.id === p1).hospital)?.inbound === 1
  && b.rows.find((r) => r.id === p1).location === "aboard");
check("a unit already carrying a casualty is no longer staged", b.transport.ambulanceAtScene === 0 + 2 && b.transport.loads.map((l) => l.casualtyId).join() === [p4, p5].join());
step(320);
mci.load(p4, { unit: a2.id, hospital: b.transport.loads[0].hospitalId });
b = mci.board(id);
step(340);
mci.load(p5, { unit: a3.id, hospital: b.transport.loads[0].hospitalId });
b = mci.board(id);
check("all three ambulances committed: the walking wounded waits for transport", b.transport.ambulanceAtScene === 0 && b.transport.loads.length === 0
  && b.transport.waiting.some((w) => w.id === p3 && w.reason === "no ambulance staged") && b.transport.waiting.some((w) => w.id === p2 && w.reason === "expectant"));
check("three casualties are inbound across three hospitals", b.hospitals.filter((h) => h.inbound === 1).length === 3 && b.transport.ambulancesCommitted === 3);
step(900);
check("deliver the first casualty", mci.deliver(p1) === true && mci.deliver(p1) === false);
b = mci.board(id);
const h1row = b.hospitals.find((h) => h.delivered === 1);
check("delivered: counted at the hospital, out of the waiting order", b.counts.byLocation.delivered === 1 && h1row && h1row.inbound === 0 && h1row.total === 1
  && !b.order.some((e) => e.id === p1));
step(950); mci.deliver(p4);
step(980); mci.deliver(p5);
b = mci.board(id);
check("delivered units are not staged again for this incident", b.transport.ambulanceAtScene === 0 && b.counts.byLocation.delivered === 3);

// A fourth ambulance: mutual aid.
step(1000);
const aid = d.mutualAid("ambBLS", 1000, at);
d.assign(id, aid, 1000); d.status(aid, "onscene", { at, t: 1000 });
b = mci.board(id);
check("a mutual aid ambulance on scene is staged with the next casualty and destination", b.transport.loads.length === 1
  && b.transport.loads[0].casualtyId === p3 && b.transport.loads[0].ambulanceId === aid && b.transport.loads[0].order === 1);
step(1100);
mci.load(p3, { unit: aid, hospital: b.transport.loads[0].hospitalId });
step(1500); mci.deliver(p3);
b = mci.board(id);
check("all five accounted for: four delivered, one expectant on scene", b.counts.byLocation.delivered === 4 && b.counts.byLocation.scene === 1
  && b.objectives.find((o) => o.id === "accounted").status === "met"
  && b.objectives.find((o) => o.id === "priority").status === "met" && b.objectives.find((o) => o.id === "spread").status === "met");
check("the after-action report before demobilization says so", mci.afterAction(id).lines[1].includes("Not demobilized") && mci.afterAction(id).demobilizedAt === null);

// Identify a casualty and track missing people.
step(1600);
check("identify a casualty", mci.identify(p1, { name: "Sam Lee" }) === true && mci.identify(p1, { name: "Sam Lee" }) === false && throws(() => mci.identify(p1, { name: "  " }), /needs a name/));
const m1 = mci.reportMissing(id, { name: "Luis Ortega", description: "Boy, 8, blue jacket" });
const m2 = mci.reportMissing(id, { name: "Dana Cole", description: "Woman, 40s, gray coat" });
check("missing person reports get ids and show on the board", m1 === "M1" && m2 === "M2" && mci.board(id).family.reported === 2
  && mci.board(id).family.missing === 2 && mci.board(id).family.unidentified === 3);
check("missing person reports can be open only when the incident is declared", throws(() => mci.reportMissing("NW-9999", { name: "X" }), /no mass casualty incident/));
b = mci.board(id);
check("the family objective is open while anyone is missing", b.objectives.find((o) => o.id === "family").status === "open");
step(1620);
check("mark a missing person found safe", mci.missingStatus(id, m2, "located") === true && mci.missingStatus(id, m2, "located") === false);
step(1640);
check("reunite a missing child with the casualty they were looking for", mci.reunite(id, m1, { casualtyId: p3 }) === true && mci.reunite(id, m1, { casualtyId: p3 }) === false);
b = mci.board(id);
check("family counts follow: one reunified, one found safe, none missing", b.family.reunified === 1 && b.family.located === 1 && b.family.missing === 0
  && b.family.casualtiesReunified === 1 && b.rows.find((r) => r.id === p3).reunifiedAt === 1640 && b.objectives.find((o) => o.id === "family").status === "met");

// Demobilize and read the after-action report.
step(1800);
check("demobilize the incident", mci.demobilize(id) === true && mci.demobilize(id) === false);
b = mci.board(id);
check("demobilized: duration is declared to demobilized and every objective is settled", b.demobilized && b.durationS === 1740 && b.objectives.every((o) => o.status !== "open"));
const report = mci.afterAction(id);
check("after-action report: header, declaration and demobilization times at the shift's start hour",
  report.lines[0] === `After-action report: incident ${id}` && report.lines[1] === "Declared: 14:01:00. Demobilized: 14:30:00. Elapsed: 29 minutes."
  && report.lines[2] === "Casualties: 5. Tagged: 5 (Immediate 2, Delayed 1, Minor 1, Expectant 1). Not tagged: 0.", report.lines.slice(0, 3).join(" | "));
check("after-action report: loads in order with unit, hospital and arrival", report.text.includes("1. P1 (Sam Lee), Immediate, loaded 14:05:00 on medic1 to ") && report.text.includes(`, delivered 14:15:00.`)
  && report.loaded.map((l) => l.id).join() === [p1, p4, p5, p3].join() && report.loaded.every((l) => l.delivered && l.unit));
check("after-action report: triage order kept, hospitals listed, family and objectives", report.text.includes("Triage order: casualties were loaded in triage priority order.")
  && report.hospitals.reduce((n, h) => n + h.total, 0) === 4 && report.text.includes("Family reunification: 2 missing person reports (1 reunified, 1 found safe, 0 still missing)")
  && report.text.includes("Unidentified casualties: 3 of 5.") && report.text.includes("[Met] Resolve every missing person report") && report.objectives.every((o) => o.status === "met"));
check("after-action report text and board lines carry no long dashes", noDash(report.text) && boardLines(b).every(noDash));
check("the demobilization is noted in the incident timeline", d.timeline(id).some((e) => /Mass casualty incident demobilized/.test(e.text)));
check("the dispatch views still carry no truth", !JSON.stringify(mci.board(id)).includes('"scen"') && !JSON.stringify(report).includes('"scen"'));

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
